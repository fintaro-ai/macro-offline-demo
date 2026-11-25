//! The pseudonymous analytics id: one function and one secret for the
//! browser and for server events.

#[cfg(test)]
mod test;

use hmac::{Hmac, Mac};
use sha2::Sha256;

/// Length of the analytics id in hex characters.
pub const ANALYTICS_ID_LEN: usize = 32;

/// The secret that keys [`AnalyticsIdKey::analytics_id`] (`ANALYTICS_ID_SECRET`).
#[derive(Clone)]
pub struct AnalyticsIdKey(Vec<u8>);

impl std::fmt::Debug for AnalyticsIdKey {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("AnalyticsIdKey(..)")
    }
}

impl AnalyticsIdKey {
    /// Wrap the configured secret.
    ///
    /// # Errors
    /// If the secret is blank.
    pub fn new(secret: &str) -> Result<Self, &'static str> {
        if secret.trim().is_empty() {
            return Err("ANALYTICS_ID_SECRET must not be blank");
        }
        Ok(Self(secret.as_bytes().to_vec()))
    }

    /// HMAC-SHA256 of the user id, as hex cut to [`ANALYTICS_ID_LEN`] characters.
    pub fn analytics_id(&self, user_id: &str) -> String {
        let mut mac = Hmac::<Sha256>::new_from_slice(&self.0).expect("HMAC takes any key length");
        mac.update(user_id.as_bytes());
        let mut id = hex::encode(mac.finalize().into_bytes());
        id.truncate(ANALYTICS_ID_LEN);
        id
    }
}
