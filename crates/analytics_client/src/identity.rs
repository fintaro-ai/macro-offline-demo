//! Pseudonymous ids for usage events.
//!
//! One function per id, shared by every writer, so the same person or team
//! hashes to the same value whichever service reports it. The keys are
//! `ANALYTICS_ID_SECRET` (users) and `ANALYTICS_TEAM_SECRET` (teams).

#[cfg(test)]
mod test;

/// Keys for the pseudonymous user and team ids.
#[derive(Clone)]
pub struct AnalyticsIdKeys {
    user_key: Vec<u8>,
    team_key: Vec<u8>,
}

impl std::fmt::Debug for AnalyticsIdKeys {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("AnalyticsIdKeys").finish_non_exhaustive()
    }
}

impl AnalyticsIdKeys {
    /// Builds the keys from the two secrets.
    pub fn new(user_secret: &str, team_secret: &str) -> Self {
        Self {
            user_key: user_secret.as_bytes().to_vec(),
            team_key: team_secret.as_bytes().to_vec(),
        }
    }

    /// The user's pseudonymous id: HMAC-SHA256 of the user id as UTF-8, lower
    /// hex, first 32 characters.
    pub fn user_id(&self, user_id: &str) -> String {
        analytics_id::user_id(&self.user_key, user_id)
    }

    /// The team's pseudonym: HMAC-SHA256 of the team id, lower hex, all 64
    /// characters.
    pub fn team_hash(&self, team_id: &str) -> String {
        analytics_id::team_hash(&self.team_key, team_id)
    }
}
