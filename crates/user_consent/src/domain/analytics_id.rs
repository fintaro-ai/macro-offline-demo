//! The pseudonymous analytics id: one function and one secret for the
//! browser and for server events.

#[cfg(test)]
mod test;

/// Length of the analytics id in hex characters.
pub const ANALYTICS_ID_LEN: usize = ::analytics_id::USER_ID_LEN;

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

    /// The pseudonymous id of `user_id`, from the shared `analytics_id` crate.
    pub fn analytics_id(&self, user_id: &str) -> String {
        ::analytics_id::user_id(&self.0, user_id)
    }
}
