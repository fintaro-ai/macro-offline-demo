//! Minimal read-only provider lifecycle adapter. No operator credential is accepted.
use crate::{
    config::{Config, ISSUER},
    model::{DisabledLifecycle, LifecycleGate, LifecycleStatus, SessionSubject},
    secret::SecretString,
};
use anyhow::{Context, Result, ensure};
use chrono::{DateTime, Utc};
use openidconnect::reqwest;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{sync::Arc, time::Duration};
use tokio::sync::Mutex;
use url::Url;

/// Composition choice. Disabled mode never invents a lifecycle guarantee.
#[derive(Clone)]
pub enum Lifecycle {
    Disabled,
    Reader(Reader),
}
impl LifecycleGate for Lifecycle {
    async fn check(&self, identity: &SessionSubject) -> Result<LifecycleStatus> {
        match self {
            Self::Disabled => DisabledLifecycle.check(identity).await,
            Self::Reader(reader) => reader.check(identity).await,
        }
    }
}
impl Lifecycle {
    /// Enabling the gate requires a complete dedicated viewer key and exact scope.
    #[expect(
        clippy::disallowed_methods,
        reason = "Explicit opt-in test runtime configuration only"
    )]
    pub fn from_env(config: &Config) -> Result<Self> {
        match std::env::var("AUTH_NEXT_LIFECYCLE_ENABLED").as_deref() {
            Err(std::env::VarError::NotPresent) | Ok("false") => {
                ensure!(
                    std::env::var_os("AUTH_NEXT_LIFECYCLE_KEY_FILE").is_none(),
                    "lifecycle key requires enabled gate"
                );
                Ok(Self::Disabled)
            }
            Ok("true") => {
                use std::io::Read;
                use std::os::unix::fs::PermissionsExt;
                let path = std::env::var("AUTH_NEXT_LIFECYCLE_KEY_FILE")
                    .context("lifecycle key file required")?;
                let file = std::fs::File::open(path).context("lifecycle key unavailable")?;
                ensure!(
                    file.metadata()?.is_file(),
                    "lifecycle key must be a regular file"
                );
                ensure!(
                    file.metadata()?.permissions().mode() & 0o007 == 0,
                    "lifecycle key must not be world accessible"
                );
                let mut bytes = Vec::new();
                file.take(65537).read_to_end(&mut bytes)?;
                ensure!(bytes.len() <= 65536, "lifecycle key exceeds size limit");
                let key: MachineKey = serde_json::from_slice(&bytes)
                    .map_err(|_| anyhow::anyhow!("invalid lifecycle key file"))?;
                Reader::new(config, key, Url::parse(ISSUER)?).map(Self::Reader)
            }
            _ => anyhow::bail!("invalid lifecycle enablement"),
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MachineKey {
    user_id: String,
    key_id: String,
    key: SecretString,
    expiration_date: DateTime<Utc>,
    issuer: String,
    org_id: String,
    project_id: String,
    role: String,
}

/// Dedicated project-viewer client; its provider token is cached for at most 60s.
#[derive(Clone)]
pub struct Reader {
    http: reqwest::Client,
    endpoint: Url,
    key: Arc<MachineKey>,
    token: Arc<Mutex<Option<CachedToken>>>,
}
struct CachedToken {
    value: SecretString,
    expires_at: i64,
}

impl Reader {
    fn new(config: &Config, key: MachineKey, endpoint: Url) -> Result<Self> {
        ensure!(
            key.issuer == ISSUER
                && key.org_id == config.organization_id
                && key.project_id == config.project_id
                && key.role == "PROJECT_OWNER_VIEWER",
            "lifecycle reader scope mismatch"
        );
        ensure!(
            !key.user_id.is_empty() && !key.key_id.is_empty() && key.expiration_date > Utc::now(),
            "lifecycle reader key unavailable"
        );
        jsonwebtoken::EncodingKey::from_rsa_pem(key.key.expose().as_bytes())
            .map_err(|_| anyhow::anyhow!("invalid lifecycle signing key"))?;
        let http = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(Duration::from_secs(2))
            .timeout(Duration::from_secs(3))
            .build()?;
        Ok(Self {
            http,
            endpoint,
            key: Arc::new(key),
            token: Arc::new(Mutex::new(None)),
        })
    }

    #[tracing::instrument(name = "lifecycle.token", skip_all, err)]
    async fn access_token(&self) -> Result<SecretString> {
        let mut cache = self.token.lock().await;
        let now = Utc::now().timestamp();
        ensure!(
            self.key.expiration_date.timestamp() > now + 5,
            "lifecycle key expired"
        );
        if let Some(token) = cache.as_ref().filter(|token| token.expires_at > now + 5) {
            return Ok(token.value.clone());
        }
        #[derive(Serialize)]
        struct Assertion<'a> {
            iss: &'a str,
            sub: &'a str,
            aud: &'a str,
            iat: i64,
            exp: i64,
        }
        let mut header = jsonwebtoken::Header::new(jsonwebtoken::Algorithm::RS256);
        header.kid = Some(self.key.key_id.clone());
        let assertion = jsonwebtoken::encode(
            &header,
            &Assertion {
                iss: &self.key.user_id,
                sub: &self.key.user_id,
                aud: ISSUER,
                iat: now,
                exp: (now + 90).min(self.key.expiration_date.timestamp()),
            },
            &jsonwebtoken::EncodingKey::from_rsa_pem(self.key.key.expose().as_bytes())?,
        )?;
        let form = url::form_urlencoded::Serializer::new(String::new())
            .append_pair("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer")
            .append_pair("scope", "openid urn:zitadel:iam:org:project:id:zitadel:aud")
            .append_pair("assertion", &assertion)
            .finish();
        let response = self
            .http
            .post(self.endpoint.join("/oauth/v2/token")?)
            .header("Content-Type", "application/x-www-form-urlencoded")
            .body(form)
            .send()
            .await
            .map_err(|_| anyhow::anyhow!("lifecycle token unavailable"))?;
        ensure!(
            response.status().is_success(),
            "lifecycle token unavailable"
        );
        let body = read_body(response).await?;
        let value = body
            .get("access_token")
            .and_then(Value::as_str)
            .filter(|token| !token.is_empty())
            .context("invalid lifecycle token response")?
            .to_owned();
        let ttl = body
            .get("expires_in")
            .and_then(Value::as_i64)
            .filter(|ttl| *ttl > 10)
            .context("invalid lifecycle token expiry")?;
        ensure!(
            body.get("token_type")
                .and_then(Value::as_str)
                .is_some_and(|kind| kind.eq_ignore_ascii_case("Bearer")),
            "invalid lifecycle token type"
        );
        *cache = Some(CachedToken {
            value: value.clone().into(),
            expires_at: (now + ttl.min(60)).min(self.key.expiration_date.timestamp()),
        });
        Ok(value.into())
    }

    #[tracing::instrument(name = "lifecycle.user", skip_all, err)]
    async fn read_user(
        &self,
        identity: &SessionSubject,
        token: &str,
    ) -> Result<(reqwest::StatusCode, Value)> {
        // Path-segment escaping preserves opaque subjects; no URL string concatenation.
        let mut user_url = self.endpoint.join("/management/v1/users/")?;
        user_url
            .path_segments_mut()
            .map_err(|_| anyhow::anyhow!("invalid lifecycle URL"))?
            .pop_if_empty()
            .push(&identity.subject);
        let response = self
            .http
            .get(user_url)
            .bearer_auth(token)
            .header("x-zitadel-orgid", &self.key.org_id)
            .send()
            .await
            .map_err(|_| anyhow::anyhow!("lifecycle user unavailable"))?;
        let status = response.status();
        if status == reqwest::StatusCode::UNAUTHORIZED {
            *self.token.lock().await = None;
        }
        let body = read_body(response).await?;
        Ok((status, body))
    }

    #[tracing::instrument(name = "lifecycle.grants", skip_all, err)]
    async fn read_grants(&self, identity: &SessionSubject, token: &str) -> Result<Value> {
        let query = json!({"query":{"limit":"100"}, "queries":[
            {"userIdQuery":{"userId":identity.subject}},
            {"projectIdQuery":{"projectId":self.key.project_id}}
        ]});
        let response = self
            .http
            .post(self.endpoint.join("/management/v1/users/grants/_search")?)
            .bearer_auth(token)
            .header("x-zitadel-orgid", &self.key.org_id)
            .header("Content-Type", "application/json")
            .body(serde_json::to_vec(&query)?)
            .send()
            .await
            .map_err(|_| anyhow::anyhow!("lifecycle grants unavailable"))?;
        if response.status() == reqwest::StatusCode::UNAUTHORIZED {
            *self.token.lock().await = None;
        }
        ensure!(
            response.status().is_success(),
            "lifecycle grants unavailable"
        );
        let body = read_body(response).await?;
        Ok(body)
    }

    #[tracing::instrument(name = "lifecycle.project", skip_all, err)]
    async fn project_status(&self, token: &str) -> Result<LifecycleStatus> {
        let mut project_url = self.endpoint.join("/management/v1/projects/")?;
        project_url
            .path_segments_mut()
            .map_err(|_| anyhow::anyhow!("invalid lifecycle URL"))?
            .pop_if_empty()
            .push(&self.key.project_id);
        let mut headers = axum::http::HeaderMap::new();
        macro_tower_layers::inject_trace_headers(&mut headers);
        let response = self
            .http
            .get(project_url)
            .headers(headers)
            .bearer_auth(token)
            .header("x-zitadel-orgid", &self.key.org_id)
            .send()
            .await
            .map_err(|_| anyhow::anyhow!("lifecycle project unavailable"))?;
        let status = response.status();
        if status == reqwest::StatusCode::UNAUTHORIZED {
            *self.token.lock().await = None;
        }
        let body = read_body(response).await?;
        if status == reqwest::StatusCode::NOT_FOUND
            && body.get("code").and_then(Value::as_i64) == Some(5)
        {
            return Ok(LifecycleStatus::Denied);
        }
        ensure!(status.is_success(), "lifecycle project unavailable");
        let project = body
            .get("project")
            .context("invalid lifecycle project response")?;
        ensure!(
            project.get("id").and_then(Value::as_str) == Some(self.key.project_id.as_str())
                && project
                    .pointer("/details/resourceOwner")
                    .and_then(Value::as_str)
                    == Some(self.key.org_id.as_str()),
            "lifecycle project scope mismatch"
        );
        match project.get("state").and_then(Value::as_str) {
            Some("PROJECT_STATE_ACTIVE") => Ok(LifecycleStatus::Active),
            Some("PROJECT_STATE_INACTIVE") => Ok(LifecycleStatus::Denied),
            _ => anyhow::bail!("unknown lifecycle project state"),
        }
    }

    async fn check_inner(&self, identity: &SessionSubject) -> Result<LifecycleStatus> {
        ensure!(
            identity.issuer == ISSUER
                && !identity.subject.is_empty()
                && identity.subject.len() <= 200,
            "lifecycle identity scope mismatch"
        );
        let token = self.access_token().await?;
        let (status, body) = self.read_user(identity, token.expose()).await?;
        if status == reqwest::StatusCode::NOT_FOUND
            && body.get("code").and_then(Value::as_i64) == Some(5)
        {
            return Ok(LifecycleStatus::Denied);
        }
        ensure!(status.is_success(), "lifecycle user unavailable");
        let user = body
            .get("user")
            .context("invalid lifecycle user response")?;
        ensure!(
            user.get("id").and_then(Value::as_str) == Some(identity.subject.as_str())
                && user
                    .pointer("/details/resourceOwner")
                    .and_then(Value::as_str)
                    == Some(self.key.org_id.as_str()),
            "lifecycle user scope mismatch"
        );
        match user.get("state").and_then(Value::as_str) {
            Some("USER_STATE_ACTIVE") => {}
            Some(
                "USER_STATE_INACTIVE"
                | "USER_STATE_DELETED"
                | "USER_STATE_LOCKED"
                | "USER_STATE_SUSPEND"
                | "USER_STATE_INITIAL",
            ) => return Ok(LifecycleStatus::Denied),
            _ => anyhow::bail!("unknown lifecycle user state"),
        }
        let body = self.read_grants(identity, token.expose()).await?;
        let empty = Vec::new();
        let rows = match body.get("result") {
            Some(Value::Array(rows)) => rows,
            None => &empty,
            _ => anyhow::bail!("invalid lifecycle grant response"),
        };
        let total = body
            .pointer("/details/totalResult")
            .and_then(Value::as_str)
            .and_then(|total| total.parse::<usize>().ok())
            .context("invalid lifecycle grant count")?;
        ensure!(
            total == rows.len() && total < 100,
            "lifecycle grant result incomplete"
        );
        let mut authorized = false;
        for row in rows {
            ensure!(
                row.get("userId").and_then(Value::as_str) == Some(identity.subject.as_str())
                    && row.get("projectId").and_then(Value::as_str)
                        == Some(self.key.project_id.as_str())
                    && row.get("orgId").and_then(Value::as_str) == Some(self.key.org_id.as_str()),
                "lifecycle grant scope mismatch"
            );
            let state = row
                .get("state")
                .and_then(Value::as_str)
                .context("missing lifecycle grant state")?;
            ensure!(
                matches!(
                    state,
                    "USER_GRANT_STATE_ACTIVE" | "USER_GRANT_STATE_INACTIVE"
                ),
                "unknown lifecycle grant state"
            );
            let roles = row
                .get("roleKeys")
                .and_then(Value::as_array)
                .context("missing lifecycle grant roles")?;
            ensure!(
                roles.iter().all(Value::is_string),
                "invalid lifecycle grant role"
            );
            authorized |= state == "USER_GRANT_STATE_ACTIVE"
                && roles.iter().any(|role| role.as_str() == Some("macro-user"));
        }
        if !authorized {
            return Ok(LifecycleStatus::Denied);
        }
        self.project_status(token.expose()).await
    }
}

impl LifecycleGate for Reader {
    #[tracing::instrument(skip_all, err)]
    async fn check(&self, identity: &SessionSubject) -> Result<LifecycleStatus> {
        // Bounds token-lock contention plus all provider requests as one operation.
        tokio::time::timeout(Duration::from_secs(8), self.check_inner(identity))
            .await
            .map_err(|_| anyhow::anyhow!("lifecycle check unavailable"))?
            .map_err(|_| anyhow::anyhow!("lifecycle check unavailable"))
    }
}

async fn read_body(mut response: reqwest::Response) -> Result<Value> {
    let mut bytes = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|_| anyhow::anyhow!("lifecycle response unavailable"))?
    {
        ensure!(
            bytes.len() + chunk.len() <= 65536,
            "lifecycle response exceeds limit"
        );
        bytes.extend_from_slice(&chunk);
    }
    serde_json::from_slice(&bytes).map_err(|_| anyhow::anyhow!("invalid lifecycle response"))
}

#[cfg(test)]
mod test;
