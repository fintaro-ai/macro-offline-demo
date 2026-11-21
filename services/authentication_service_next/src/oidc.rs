//! OIDC protocol adapter. Only verified ID-token claims cross this boundary.
use crate::{
    config::{Config, ISSUER},
    model::VerifiedIdentity,
};
use anyhow::{Context, Result, ensure};
use openidconnect::{
    AccessTokenHash, AuthorizationCode, ClientId, ClientSecret, CsrfToken, EndpointMaybeSet,
    EndpointNotSet, EndpointSet, IdToken, IssuerUrl, Nonce, OAuth2TokenResponse, PkceCodeChallenge,
    PkceCodeVerifier, RedirectUrl, Scope, TokenResponse,
    core::{
        CoreAuthenticationFlow, CoreClient, CoreGenderClaim, CoreJweContentEncryptionAlgorithm,
        CoreJwsSigningAlgorithm, CoreProviderMetadata,
    },
    reqwest,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;
use url::Url;

type DiscoveredClient = CoreClient<
    EndpointSet,
    EndpointNotSet,
    EndpointNotSet,
    EndpointNotSet,
    EndpointMaybeSet,
    EndpointMaybeSet,
>;
type ZitadelIdToken = IdToken<
    ZitadelClaims,
    CoreGenderClaim,
    CoreJweContentEncryptionAlgorithm,
    CoreJwsSigningAlgorithm,
>;

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct ZitadelClaims {
    #[serde(flatten)]
    pub claims: BTreeMap<String, Value>,
}
impl openidconnect::AdditionalClaims for ZitadelClaims {}

#[derive(Clone)]
pub struct Oidc {
    client: DiscoveredClient,
    http: reqwest::Client,
    config: Config,
    end_session: Url,
}

pub struct Authorization {
    pub url: Url,
    pub state: String,
    pub nonce: String,
    pub verifier: String,
}

impl Oidc {
    pub fn discover(config: Config) -> impl std::future::Future<Output = Result<Self>> {
        Self::discover_inner(config)
    }

    async fn discover_inner(config: Config) -> Result<Self> {
        let http = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .timeout(std::time::Duration::from_secs(15))
            .build()?;
        let metadata =
            CoreProviderMetadata::discover_async(IssuerUrl::new(ISSUER.into())?, &http).await?;
        // Pin every discovered credential destination to the canonical provider origin.
        for endpoint in [
            Some(metadata.authorization_endpoint().url()),
            metadata.token_endpoint().map(|u| u.url()),
            Some(metadata.jwks_uri().url()),
        ]
        .into_iter()
        .flatten()
        {
            ensure!(
                endpoint.origin() == Url::parse(ISSUER)?.origin(),
                "OIDC endpoint origin mismatch"
            );
        }
        let document_bytes = http
            .get(format!("{ISSUER}/.well-known/openid-configuration"))
            .send()
            .await?
            .error_for_status()?
            .bytes()
            .await?;
        let document: Value = serde_json::from_slice(&document_bytes)?;
        let end_session = Url::parse(
            document
                .get("end_session_endpoint")
                .and_then(Value::as_str)
                .context("missing end session endpoint")?,
        )?;
        ensure!(
            end_session.origin() == Url::parse(ISSUER)?.origin(),
            "logout endpoint origin mismatch"
        );
        let client = CoreClient::from_provider_metadata(
            metadata,
            ClientId::new(config.client_id.clone()),
            config.client_secret.clone().map(ClientSecret::new),
        )
        .set_redirect_uri(RedirectUrl::new(config.callback_url.to_string())?);
        Ok(Self {
            client,
            http,
            config,
            end_session,
        })
    }

    pub fn authorize(&self) -> Authorization {
        let (challenge, verifier) = PkceCodeChallenge::new_random_sha256();
        let (url, state, nonce) = self
            .client
            .authorize_url(
                CoreAuthenticationFlow::AuthorizationCode,
                || CsrfToken::new_random_len(32),
                || Nonce::new_random_len(32),
            )
            .add_scope(Scope::new("email".into()))
            .add_scope(Scope::new("profile".into()))
            .add_scope(Scope::new(
                "urn:zitadel:iam:org:project:role:macro-user".into(),
            ))
            .add_scope(Scope::new("urn:zitadel:iam:org:projects:roles".into()))
            .add_scope(Scope::new(format!(
                "urn:zitadel:iam:org:project:id:{}:aud",
                self.config.project_id
            )))
            .set_pkce_challenge(challenge)
            .url();
        Authorization {
            url,
            state: state.secret().clone(),
            nonce: nonce.secret().clone(),
            verifier: verifier.secret().clone(),
        }
    }

    #[tracing::instrument(skip_all, err)]
    pub(crate) async fn exchange(
        &self,
        code: String,
        verifier: String,
        nonce: String,
    ) -> Result<VerifiedIdentity> {
        let response = self
            .client
            .exchange_code(AuthorizationCode::new(code))?
            .set_pkce_verifier(PkceCodeVerifier::new(verifier))
            .request_async(&self.http)
            .await
            .map_err(|_| anyhow::anyhow!("OIDC code exchange failed"))?;
        let raw = response.id_token().context("missing ID token")?.to_string();
        let id_token: ZitadelIdToken = raw
            .parse()
            .map_err(|_| anyhow::anyhow!("invalid ID token"))?;
        let project_audiences = self.config.project_audiences.clone();
        let verifier = self
            .client
            .id_token_verifier()
            .set_allowed_algs([CoreJwsSigningAlgorithm::RsaSsaPkcs1V15Sha256])
            // Project role scopes add the project's registered application audiences.
            // Trust only the explicit operator-verified set; the library still requires
            // this client, and the authorized party is checked below for every token.
            .set_other_audience_verifier_fn(move |audience| {
                project_audiences
                    .iter()
                    .any(|value| value.as_str() == audience.as_str())
            });
        let claims = id_token
            .claims(&verifier, &Nonce::new(nonce))
            .map_err(|_| anyhow::anyhow!("ID token verification failed"))?;
        if let Some(expected) = claims.access_token_hash() {
            let actual = AccessTokenHash::from_token(
                response.access_token(),
                id_token.signing_alg()?,
                id_token.signing_key(&verifier)?,
            )?;
            ensure!(expected == &actual, "access token hash mismatch");
        }
        // The library validates issuer/audience/signature/expiry/nonce. It does not
        // enforce azp for a single audience, so reject a substituted authorized party.
        if let Some(party) = claims.authorized_party() {
            ensure!(
                party.as_str() == self.config.client_id,
                "authorized party mismatch"
            );
        } else {
            ensure!(
                claims.audiences().len() == 1,
                "multiple audiences require an authorized party"
            );
        }
        ensure!(!claims.subject().as_str().is_empty(), "missing subject");
        authorize_role(
            &claims.additional_claims().claims,
            &self.config.project_id,
            &self.config.organization_id,
        )?;
        ensure!(
            claims.email_verified() == Some(true),
            "verified email required for new local profiles"
        );
        let email = claims
            .email()
            .context("email required")?
            .as_str()
            .to_owned();
        ensure!(
            email.len() <= 320 && email.contains('@'),
            "invalid email profile"
        );
        Ok(VerifiedIdentity {
            issuer: ISSUER.into(),
            subject: claims.subject().as_str().into(),
            email,
            email_verified: true,
            project_id: self.config.project_id.clone(),
            organization_id: self.config.organization_id.clone(),
        })
    }

    pub fn logout_url(&self) -> Url {
        let mut url = self.end_session.clone();
        url.query_pairs_mut()
            .append_pair("client_id", &self.config.client_id)
            .append_pair(
                "post_logout_redirect_uri",
                self.config.post_logout_url.as_str(),
            );
        url
    }
}

pub fn authorize_role(
    claims: &BTreeMap<String, Value>,
    project: &str,
    organization: &str,
) -> Result<()> {
    // The generic claim refers to the application's own project. Require the explicit
    // project claim as well so a misconfigured application cannot admit another project.
    let scoped = format!("urn:zitadel:iam:org:project:{project}:roles");
    for key in ["urn:zitadel:iam:org:project:roles", scoped.as_str()] {
        let organizations = claims
            .get(key)
            .and_then(|roles| roles.get("macro-user"))
            .and_then(Value::as_object)
            .context("required project role missing")?;
        ensure!(
            organizations
                .get(organization)
                .and_then(Value::as_str)
                .is_some_and(|domain| !domain.is_empty()),
            "role organization mismatch"
        );
    }
    Ok(())
}

#[cfg(test)]
pub(crate) mod test;
