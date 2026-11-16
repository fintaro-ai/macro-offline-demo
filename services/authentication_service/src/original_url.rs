use anyhow::{Context, bail};
use url::Url;

#[cfg(test)]
mod test;

/// Validated browser return destinations, shared by sign-in and account linking.
#[derive(Clone, Default)]
pub(crate) struct OriginalUrlPolicy {
    origins: Vec<Url>,
}

impl OriginalUrlPolicy {
    pub(crate) fn new(
        local_origin: Option<Url>,
        origins_json: Option<&str>,
    ) -> anyhow::Result<Self> {
        let mut origins = Vec::new();
        if let Some(json) = origins_json {
            let configured: Vec<String> = serde_json::from_str(json)
                .context("FRONTEND_ORIGINS must be a JSON array of exact HTTPS origins")?;
            for value in configured {
                let origin = Url::parse(&value).context("invalid FRONTEND_ORIGINS URL")?;
                if value.trim() != value
                    || value
                        .chars()
                        .any(|character| character.is_control() || matches!(character, '@' | '\\'))
                    || value.strip_prefix("https://").is_none_or(|authority| {
                        authority
                            .strip_suffix('/')
                            .unwrap_or(authority)
                            .contains('/')
                    })
                    || origin.scheme() != "https"
                    || origin.host_str().is_none()
                    || origin.host_str().is_some_and(|host| host.contains('*'))
                    || !origin.username().is_empty()
                    || origin.password().is_some()
                    || origin.path() != "/"
                    || origin.query().is_some()
                    || origin.fragment().is_some()
                {
                    bail!(
                        "FRONTEND_ORIGINS entries must be exact HTTPS origins without credentials, paths, queries or fragments"
                    );
                }
                origins.push(origin);
            }
        }
        // Preserve the existing local proxy origin, including its scheme and port.
        origins.extend(local_origin);
        Ok(Self { origins })
    }

    pub(crate) fn is_allowed(&self, url: &Url) -> bool {
        if url.scheme() == "https"
            && url.username().is_empty()
            && url.password().is_none()
            && self
                .origins
                .iter()
                .any(|origin| origin.origin() == url.origin())
        {
            return true;
        }

        match url.scheme() {
            // The app owns the custom scheme and handles all macro URI routes itself.
            "macro" => true,
            "tauri" => url.host_str() == Some("localhost"),
            "http" => matches!(url.host_str(), Some("localhost" | "tauri.localhost")),
            "https" => matches!(
                url.host_str(),
                Some(
                    "localhost"
                        | "tauri.localhost"
                        | "dev.macro.com"
                        | "macro.com"
                        | "www.macro.com"
                )
            ),
            _ => false,
        }
    }
}
