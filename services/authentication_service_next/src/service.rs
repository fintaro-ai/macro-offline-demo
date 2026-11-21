//! Authentication use cases and token policy; HTTP is a thin adapter over this service.
use crate::{
    config::{AUDIENCE, Config, MACRO_ISSUER},
    model::{AuthStore, LoginTransaction, Profile, Session, UserTokensResponse, VerifiedIdentity},
    oidc::Authorization,
    oidc::Oidc,
    store::PgStore,
};
use anyhow::{Context, Result, ensure};
use chrono::{DateTime, Duration, Utc};
use openidconnect::CsrfToken;
use serde::Serialize;
use sha2::{Digest, Sha256};
use url::Url;

pub const ACCESS_SECONDS: i64 = 900;
pub const SESSION_DAYS: i64 = 30;

pub trait IdentityProvider: Clone + Send + Sync + 'static {
    fn authorize(&self) -> Authorization;
    fn exchange(
        &self,
        code: String,
        verifier: String,
        nonce: String,
    ) -> impl std::future::Future<Output = Result<VerifiedIdentity>> + Send;
    fn logout_url(&self) -> Url;
}

impl IdentityProvider for Oidc {
    fn authorize(&self) -> Authorization {
        Oidc::authorize(self)
    }
    async fn exchange(
        &self,
        code: String,
        verifier: String,
        nonce: String,
    ) -> Result<VerifiedIdentity> {
        Oidc::exchange(self, code, verifier, nonce).await
    }
    fn logout_url(&self) -> Url {
        Oidc::logout_url(self)
    }
}

impl AuthStore for PgStore {
    async fn put_transaction(&self, transaction: LoginTransaction) -> Result<()> {
        PgStore::put_transaction(self, transaction).await
    }
    async fn consume_transaction(
        &self,
        state: &str,
        browser: &str,
    ) -> Result<Option<LoginTransaction>> {
        PgStore::consume_transaction(self, state, browser).await
    }
    async fn resolve_identity(&self, identity: VerifiedIdentity) -> Result<Profile> {
        PgStore::resolve_identity(self, identity).await
    }
    async fn create_session(
        &self,
        profile: &Profile,
        refresh: &str,
        expires_at: DateTime<Utc>,
    ) -> Result<Session> {
        PgStore::create_session(self, profile, refresh, expires_at).await
    }
    async fn rotate_session(&self, old: &str, new: &str) -> Result<Option<Session>> {
        PgStore::rotate_session(self, old, new).await
    }
    async fn revoke_session(&self, refresh: &str) -> Result<()> {
        PgStore::revoke_session(self, refresh).await
    }
}

pub struct AuthService<S: AuthStore, O: IdentityProvider> {
    pub config: Config,
    store: S,
    oidc: O,
}

pub struct LoginStart {
    pub url: Url,
    pub browser_binding: String,
}

pub struct LoginComplete {
    pub target: Url,
    pub tokens: UserTokensResponse,
    pub expires_at: DateTime<Utc>,
}

impl<S: AuthStore, O: IdentityProvider> AuthService<S, O> {
    pub fn new(config: Config, store: S, oidc: O) -> Self {
        Self {
            config,
            store,
            oidc,
        }
    }

    #[tracing::instrument(skip_all, err)]
    pub async fn begin_login(
        &self,
        original_url: Option<&str>,
        is_mobile: bool,
    ) -> Result<LoginStart> {
        ensure!(
            !is_mobile,
            "native handoff requires a verifier and is not enabled"
        );
        // Existing browser clients encode original_url twice; the HTTP parser decodes
        // the outer layer. Decode at most one more, then enforce the exact origin.
        let decoded = original_url.map(urlencoding::decode).transpose()?;
        let return_url = self.config.return_url(decoded.as_deref())?;
        let authorization = self.oidc.authorize();
        let browser_binding = CsrfToken::new_random_len(32).secret().clone();
        self.store
            .put_transaction(LoginTransaction {
                state_hash: hash(&authorization.state),
                browser_hash: hash(&browser_binding),
                nonce: authorization.nonce,
                pkce_verifier: authorization.verifier,
                return_url: return_url.to_string(),
                expires_at: Utc::now() + Duration::minutes(5),
            })
            .await?;
        Ok(LoginStart {
            url: authorization.url,
            browser_binding,
        })
    }

    #[tracing::instrument(skip_all, err)]
    pub async fn finish_login(
        &self,
        state: &str,
        browser: &str,
        code: Option<String>,
        denied: bool,
    ) -> Result<LoginComplete> {
        // Every callback consumes state before denial/code checks, including browser mismatch.
        let transaction = self
            .store
            .consume_transaction(&hash(state), &hash(browser))
            .await?
            .context("invalid login transaction")?;
        ensure!(!denied, "authorization denied");
        let code = code
            .filter(|code| !code.is_empty())
            .context("missing authorization code")?;
        let identity = self
            .oidc
            .exchange(code, transaction.pkce_verifier, transaction.nonce)
            .await?;
        let profile = self.store.resolve_identity(identity).await?;
        let refresh = CsrfToken::new_random_len(32).secret().clone();
        let session = self
            .store
            .create_session(
                &profile,
                &hash(&refresh),
                Utc::now() + Duration::days(SESSION_DAYS),
            )
            .await?;
        let tokens = self.mint_tokens(&session, refresh)?;
        let target = self.config.return_url(Some(&transaction.return_url))?;
        Ok(LoginComplete {
            target,
            tokens,
            expires_at: session.expires_at,
        })
    }

    #[tracing::instrument(skip_all, err)]
    pub async fn refresh(&self, old: &str) -> Result<(UserTokensResponse, DateTime<Utc>)> {
        let new = CsrfToken::new_random_len(32).secret().clone();
        let session = self
            .store
            .rotate_session(&hash(old), &hash(&new))
            .await?
            .context("invalid refresh token")?;
        Ok((self.mint_tokens(&session, new)?, session.expires_at))
    }

    #[tracing::instrument(skip_all, err)]
    pub async fn logout(&self, refresh: Option<&str>) -> Result<Url> {
        if let Some(refresh) = refresh {
            self.store.revoke_session(&hash(refresh)).await?;
        }
        Ok(self.oidc.logout_url())
    }

    fn mint_tokens(&self, session: &Session, refresh: String) -> Result<UserTokensResponse> {
        let Profile {
            fusion_user_id,
            macro_user_id,
            root_macro_id,
            organization_id,
            email,
        } = &session.profile;
        let now = Utc::now().timestamp();
        ensure!(session.expires_at.timestamp() > now, "session expired");
        let claims = MacroClaims {
            aud: AUDIENCE,
            iss: MACRO_ISSUER,
            tid: &self.config.tenant_id,
            sub: fusion_user_id.to_string(),
            fusion_user_id: fusion_user_id.to_string(),
            macro_user_id,
            root_macro_id: root_macro_id.map(|id| id.to_string()),
            macro_organization_id: *organization_id,
            email,
            iat: now,
            exp: (now + ACCESS_SECONDS).min(session.expires_at.timestamp()),
        };
        // Legacy consumers use kid to distinguish HMAC access tokens from RSA API tokens.
        let mut header = jsonwebtoken::Header::new(jsonwebtoken::Algorithm::HS256);
        header.kid = Some("macro-auth-next".into());
        let access_token = jsonwebtoken::encode(
            &header,
            &claims,
            &jsonwebtoken::EncodingKey::from_secret(self.config.signing_key.as_bytes()),
        )?;
        Ok(UserTokensResponse {
            access_token,
            refresh_token: refresh,
        })
    }
}

#[derive(Serialize)]
struct MacroClaims<'a> {
    aud: &'static str,
    iss: &'static str,
    tid: &'a str,
    sub: String,
    fusion_user_id: String,
    macro_user_id: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    root_macro_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    macro_organization_id: Option<i32>,
    email: &'a str,
    iat: i64,
    exp: i64,
}

pub fn hash(value: &str) -> String {
    hex::encode(Sha256::digest(value.as_bytes()))
}

#[cfg(test)]
mod test;
