use anyhow::{Context, bail};
use url::Url;

#[cfg(test)]
mod test;

/// Validated browser and app return destinations, shared by sign-in and account linking.
#[derive(Clone, Default)]
pub(crate) struct OriginalUrlPolicy {
    origins: Vec<Url>,
    app_schemes: Vec<String>,
}

impl OriginalUrlPolicy {
    pub(crate) fn new(
        local_origin: Option<Url>,
        origins_json: Option<&str>,
        app_schemes_json: Option<&str>,
    ) -> anyhow::Result<Self> {
        let mut origins = Vec::new();
        if let Some(json) = origins_json {
            let configured: Vec<String> = serde_json::from_str(json)
                .context("FRONTEND_ORIGINS must be a JSON array of exact origins")?;
            for value in configured {
                let origin = Url::parse(&value).context("invalid FRONTEND_ORIGINS URL")?;
                let valid_scheme = origin.scheme() == "https"
                    || (origin.scheme() == "http" && is_local_browser_host(&origin));
                if value.trim() != value
                    || value
                        .chars()
                        .any(|character| character.is_control() || matches!(character, '@' | '\\'))
                    || value
                        .strip_prefix("https://")
                        .or_else(|| value.strip_prefix("http://"))
                        .is_none_or(|authority| {
                            authority
                                .strip_suffix('/')
                                .unwrap_or(authority)
                                .contains('/')
                        })
                    || !valid_scheme
                    || origin.host_str().is_none()
                    || origin.host_str().is_some_and(|host| host.contains('*'))
                    || !origin.username().is_empty()
                    || origin.password().is_some()
                    || origin.path() != "/"
                    || origin.query().is_some()
                    || origin.fragment().is_some()
                {
                    bail!(
                        "FRONTEND_ORIGINS entries must be exact HTTPS or loopback HTTP origins without credentials, paths, queries or fragments"
                    );
                }
                origins.push(origin);
            }
        }
        let app_schemes: Vec<String> = app_schemes_json
            .map(serde_json::from_str)
            .transpose()
            .context("APP_RETURN_SCHEMES must be a JSON array of app scheme names")?
            .unwrap_or_default();
        for scheme in &app_schemes {
            let callback = Url::parse(&format!("{scheme}://localhost"))
                .context("invalid APP_RETURN_SCHEMES entry")?;
            if callback.scheme() != scheme
                || callback.host_str() != Some("localhost")
                || matches!(
                    scheme.as_str(),
                    "http"
                        | "https"
                        | "file"
                        | "ftp"
                        | "ws"
                        | "wss"
                        | "javascript"
                        | "data"
                        | "blob"
                        | "about"
                )
            {
                bail!("APP_RETURN_SCHEMES entries must be lowercase custom app scheme names");
            }
        }

        // A Local stack can use its configured HTTPS frontend as a return origin.
        origins.extend(local_origin.filter(|origin| origin.scheme() == "https"));
        Ok(Self {
            origins,
            app_schemes,
        })
    }

    pub(crate) fn is_allowed(&self, url: &Url) -> bool {
        if !url.username().is_empty() || url.password().is_some() {
            return false;
        }

        let app_scheme = self.app_schemes.iter().any(|scheme| scheme == url.scheme());
        match url.scheme() {
            "http" | "https" => self
                .origins
                .iter()
                .any(|origin| origin.origin() == url.origin()),
            "tauri" => app_scheme && url.host_str() == Some("localhost") && url.port().is_none(),
            _ => {
                app_scheme
                    && url
                        .as_str()
                        .split_once(':')
                        .is_some_and(|(_, rest)| rest.starts_with("//"))
            }
        }
    }
}

fn is_local_browser_host(url: &Url) -> bool {
    matches!(url.host_str(), Some("localhost" | "tauri.localhost"))
}
