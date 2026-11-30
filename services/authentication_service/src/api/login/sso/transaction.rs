//! One-use browser-bound SSO transactions. The verifier and login options stay server-side.
use super::SsoState;
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use cookie::{Cookie, SameSite};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

pub(crate) const SSO_COOKIE: &str = "__Host-macro_sso";
const SSO_COOKIE_TTL: time::Duration = time::Duration::minutes(10);
pub(crate) const SSO_TTL_SECONDS: u64 = SSO_COOKIE_TTL.whole_seconds().unsigned_abs();

pub(crate) fn sso_cookie(value: impl Into<String>) -> Cookie<'static> {
    Cookie::build((SSO_COOKIE, value.into()))
        .path("/")
        .secure(true)
        .http_only(true)
        .same_site(SameSite::Lax)
        .max_age(SSO_COOKIE_TTL)
        .build()
}

#[derive(Serialize, Deserialize)]
pub(crate) struct SsoTransaction {
    pub state: SsoState,
    pub verifier: String,
    pub nonce: String,
}

pub(crate) fn random_token() -> String {
    let mut bytes = [0u8; 32];
    rand::rng().fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}

pub(crate) fn valid_token(value: &str) -> bool {
    value.len() == 43
        && URL_SAFE_NO_PAD
            .decode(value)
            .is_ok_and(|bytes| bytes.len() == 32)
}

pub(crate) fn cache_key(state: &str, browser: &str) -> Option<String> {
    if !valid_token(state) || !valid_token(browser) {
        return None;
    }
    Some(format!(
        "sso_login:{}",
        URL_SAFE_NO_PAD.encode(Sha256::digest(format!("{state}.{browser}")))
    ))
}

pub(crate) fn rate_limit_key(ip: &str) -> String {
    format!(
        "sso_start:{}",
        URL_SAFE_NO_PAD.encode(Sha256::digest(ip.as_bytes()))
    )
}

impl SsoTransaction {
    pub fn new(state: SsoState) -> Self {
        Self {
            state,
            verifier: random_token(),
            nonce: random_token(),
        }
    }
    pub fn challenge(&self) -> String {
        URL_SAFE_NO_PAD.encode(Sha256::digest(self.verifier.as_bytes()))
    }
}

#[cfg(test)]
mod test;
