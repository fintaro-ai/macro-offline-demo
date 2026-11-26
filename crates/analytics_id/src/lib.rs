//! The one HMAC for the pseudonymous usage ids.
//!
//! Browser ids (consent service) and server ids (`analytics_client`) both come
//! from here, so the same person or team hashes to the same value everywhere.
//! Do not write a second implementation.

#[cfg(test)]
mod test;

use hmac::{Hmac, Mac};
use sha2::Sha256;

/// Hex characters of a user id. Umami's distinct id holds at most 50.
pub const USER_ID_LEN: usize = 32;

/// The user's pseudonymous id: HMAC-SHA256 of the user id as UTF-8 under `key`
/// (`ANALYTICS_ID_SECRET`), lower hex, first [`USER_ID_LEN`] characters.
pub fn user_id(key: &[u8], user_id: &str) -> String {
    let mut hex = hmac_hex(key, user_id);
    hex.truncate(USER_ID_LEN);
    hex
}

/// The team's pseudonym: HMAC-SHA256 of the team id under `key`
/// (`ANALYTICS_TEAM_SECRET`), lower hex, all 64 characters.
pub fn team_hash(key: &[u8], team_id: &str) -> String {
    hmac_hex(key, team_id)
}

fn hmac_hex(key: &[u8], message: &str) -> String {
    // HMAC accepts keys of any length, so this never fails.
    let Ok(mut mac) = Hmac::<Sha256>::new_from_slice(key) else {
        return String::new();
    };
    mac.update(message.as_bytes());
    hex::encode(mac.finalize().into_bytes())
}
