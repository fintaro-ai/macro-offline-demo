//! Pseudonymous ids for usage events.
//!
//! One function per id, shared by every writer, so the same person or team
//! hashes to the same value whichever service reports it. The keys are
//! `ANALYTICS_ID_SECRET` (users) and `ANALYTICS_TEAM_SECRET` (teams).

#[cfg(test)]
mod test;

use hmac::{Hmac, Mac};
use sha2::Sha256;

/// Hex characters of a user id. Umami's distinct id holds at most 50.
const USER_ID_LEN: usize = 32;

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
        let mut hex = hmac_hex(&self.user_key, user_id);
        hex.truncate(USER_ID_LEN);
        hex
    }

    /// The team's pseudonym: HMAC-SHA256 of the team id, lower hex, all 64
    /// characters.
    pub fn team_hash(&self, team_id: &str) -> String {
        hmac_hex(&self.team_key, team_id)
    }
}

fn hmac_hex(key: &[u8], message: &str) -> String {
    // HMAC accepts keys of any length, so this never fails.
    let Ok(mut mac) = Hmac::<Sha256>::new_from_slice(key) else {
        return String::new();
    };
    mac.update(message.as_bytes());
    hex::encode(mac.finalize().into_bytes())
}
