use crate::secret::SecretString;
use anyhow::{Context, Result, ensure};
use url::Url;

pub const ISSUER: &str = "https://auth.fintaro.ai";
pub const FRONTEND: &str = "https://macro-test.servas.ai";
pub const AUDIENCE: &str = "22222222-2222-4222-8222-222222222222";
pub const MACRO_ISSUER: &str = "macro-test.servas.ai";

#[derive(Clone)]
pub struct Config {
    pub client_id: String,
    pub client_secret: Option<SecretString>,
    pub project_id: String,
    pub project_audiences: Vec<String>,
    pub organization_id: String,
    pub callback_url: Url,
    pub frontend_url: Url,
    pub post_logout_url: Url,
    pub signing_key: SecretString,
    pub tenant_id: String,
    pub database_url: SecretString,
    pub bind_address: String,
}

impl Config {
    #[expect(
        clippy::disallowed_methods,
        reason = "Opt-in isolated test bootstrap reads only explicit local environment, never hosted defaults or Doppler"
    )]
    pub fn from_env() -> Result<Self> {
        let required = |name: &str| std::env::var(name).with_context(|| format!("missing {name}"));
        let client_secret = std::env::var("ZITADEL_CLIENT_SECRET")
            .ok()
            .map(SecretString::from);
        match required("ZITADEL_CLIENT_AUTH_METHOD")?.as_str() {
            "none" => ensure!(
                client_secret.is_none(),
                "public client must not configure a client secret"
            ),
            "client_secret_basic" => ensure!(
                client_secret
                    .as_ref()
                    .is_some_and(|secret| !secret.expose().is_empty()),
                "confidential client requires a nonempty client secret"
            ),
            _ => anyhow::bail!("ZITADEL_CLIENT_AUTH_METHOD must be none or client_secret_basic"),
        }
        let config = Self {
            client_id: required("ZITADEL_CLIENT_ID")?,
            client_secret,
            project_id: required("ZITADEL_PROJECT_ID")?,
            project_audiences: serde_json::from_str(&required("ZITADEL_PROJECT_AUDIENCES")?)
                .context("invalid project audience list")?,
            organization_id: required("ZITADEL_ORGANIZATION_ID")?,
            callback_url: required("AUTH_NEXT_CALLBACK_URL")?.parse()?,
            frontend_url: required("AUTH_NEXT_FRONTEND_URL")?.parse()?,
            post_logout_url: required("AUTH_NEXT_POST_LOGOUT_URL")?.parse()?,
            signing_key: required("AUTH_NEXT_MACRO_SIGNING_KEY")?.into(),
            tenant_id: required("AUTH_NEXT_MACRO_TENANT_ID")?,
            database_url: required("DATABASE_URL")?.into(),
            bind_address: std::env::var("AUTH_NEXT_BIND")
                .unwrap_or_else(|_| "127.0.0.1:8080".into()),
        };
        config.validate()?;
        Ok(config)
    }

    pub fn validate(&self) -> Result<()> {
        ensure!(
            self.frontend_url.as_str().trim_end_matches('/') == FRONTEND,
            "next authentication is restricted to the macro-test frontend"
        );
        ensure!(
            self.callback_url.as_str() == format!("{FRONTEND}/auth/oauth/redirect"),
            "callback must be the registered exact macro-test callback"
        );
        ensure!(
            self.post_logout_url.as_str() == format!("{FRONTEND}/app/login"),
            "post logout URL must be registered macro-test login"
        );
        ensure!(
            self.signing_key.expose().len() >= 32,
            "Macro signing key must contain at least 32 bytes"
        );
        ensure!(
            !self.client_id.is_empty()
                && !self.project_id.is_empty()
                && !self.organization_id.is_empty(),
            "identity configuration must be nonempty"
        );
        ensure!(
            (2..=17).contains(&self.project_audiences.len())
                && self
                    .project_audiences
                    .iter()
                    .collect::<std::collections::BTreeSet<_>>()
                    .len()
                    == self.project_audiences.len()
                && self.project_audiences.iter().all(|value| !value.is_empty()
                    && value.len() <= 200
                    && value
                        .chars()
                        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_'))
                && self.project_audiences.contains(&self.client_id)
                && self.project_audiences.contains(&self.project_id),
            "require the explicit unique project and client audience set"
        );
        ensure!(
            self.tenant_id == "11111111-1111-4111-8111-111111111111",
            "Macro tenant must match the isolated FusionAuth application contract"
        );
        Ok(())
    }

    pub fn return_url(&self, original: Option<&str>) -> Result<Url> {
        let target = match original {
            None | Some("") => self.frontend_url.join("/app")?,
            Some(path) if path.starts_with('/') && !path.starts_with("//") => {
                self.frontend_url.join(path)?
            }
            Some(absolute) => Url::parse(absolute).context("invalid return URL")?,
        };
        ensure!(
            target.origin() == self.frontend_url.origin(),
            "return URL must use the frontend origin"
        );
        ensure!(
            target.username().is_empty() && target.password().is_none(),
            "credentials forbidden in return URL"
        );
        ensure!(
            target.fragment().is_none(),
            "return URL fragments forbidden"
        );
        Ok(target)
    }
}
