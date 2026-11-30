use std::ops::Deref;

use serde::{Deserialize, Serialize};
use thiserror::Error;
use url::Url;

#[cfg(test)]
mod test;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(transparent)]
#[non_exhaustive]
pub struct MacroScheme(pub Url);

impl MacroScheme {
    pub fn new(mut url: Url) -> Result<Self, SchemeError> {
        let "macro" = url.scheme() else {
            return Err(SchemeError::InvalidScheme {
                expected: "macro".to_string(),
                found: url.scheme().to_string(),
            });
        };

        // The native router is rooted at `/`. Strip the web base only from
        // hostless links, and keep the result a local route.
        if url.host_str().is_none()
            && let Some(path) = url.path().strip_prefix("/app")
        {
            if path.is_empty() {
                url.set_path("/");
            } else if path.starts_with('/') && !path.starts_with("//") && !path.starts_with("/\\") {
                let path = path.to_owned();
                url.set_path(&path);
            }
        }

        Ok(Self(url))
    }
    /// turn a http(s) url into a macro scheme url
    #[tracing::instrument(skip(url), err)]
    pub fn from_url(url: &Url) -> Result<Self, SchemeError> {
        let ("http" | "https" | "tauri") = url.scheme() else {
            return Err(SchemeError::InvalidScheme {
                expected: "http(s) or tauri".to_string(),
                found: url.scheme().to_string(),
            });
        };

        // A webview URL carries its route in the fragment (`tauri://localhost/#/mail`).
        // Any other fragment belongs to the route, like a booking receipt's token.
        let (route, fragment) = match url.fragment() {
            Some(route) if route.starts_with('/') => route
                .split_once('#')
                .map_or((route, None), |(route, fragment)| (route, Some(fragment))),
            fragment => (url.path(), fragment),
        };
        let mut rest = route.trim_start_matches('/');
        // Mobile router uses '/' as base, so strip the 'app' prefix from universal links
        if let Some(stripped) = rest.strip_prefix("app/") {
            rest = stripped;
        } else if rest == "app" {
            rest = "";
        }
        let query = url.query();
        let mut inner = match query {
            Some(q) => format!("macro:///{rest}?{q}"),
            None => format!("macro:///{rest}"),
        }
        .parse::<Url>()?;
        inner.set_fragment(fragment);
        Ok(MacroScheme(inner))
    }
}

impl AsRef<str> for MacroScheme {
    fn as_ref(&self) -> &str {
        self.0.as_str()
    }
}

impl Deref for MacroScheme {
    type Target = Url;

    fn deref(&self) -> &Self::Target {
        &self.0
    }
}

#[derive(Debug, Error)]
pub enum SchemeError {
    #[error("The input url did not have a fragment")]
    MissingPathOrFragment,
    #[error("{0}")]
    Parse(#[from] url::ParseError),
    #[error("Invalid scheme received. Expected {expected}, found {found}")]
    InvalidScheme { expected: String, found: String },
}
