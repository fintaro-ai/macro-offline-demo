//! Time-bounded document grants derived from the caller's current access level.
//!
//! A signed token names the most a session may do. The document backend names
//! what its principal may do now. A session gets the lower of the two, for a
//! limited time, and is checked again while it stays open.

use serde::Serialize;

use super::permissions::{AccessLevel, AuthToken};

/// Seconds between checks of a document's open sessions. Checks run on the
/// five second session alarm, so this is every second tick.
pub const CHECK_INTERVAL_SECS: usize = 9;
/// Seconds a grant outlives the start of the last successful check. This is
/// how long open sessions ride out an unavailable document backend.
pub const GRANT_SECS: usize = 90;
/// Must stay well below the front worker's request timeout.
pub const CHECK_TIMEOUT_MS: u32 = 2_000;
/// The most principals the document backend answers in one request.
pub const MAX_PRINCIPALS_PER_CHECK: usize = 50;

/// Who a document token was minted for.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize)]
pub struct Principal {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub user_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub actor: Option<String>,
    /// Passed on as signed. The document backend decides what it means.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bot_scope: Option<String>,
}

impl Principal {
    pub fn of(claims: &AuthToken) -> Self {
        Self {
            user_id: claims.user_id.clone(),
            actor: claims.actor.clone(),
            bot_scope: claims.bot_scope.clone(),
        }
    }
}

/// The document backend's answer for one principal.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Answer {
    Known(Option<AccessLevel>),
    /// Its lookup failed, which is not a loss of access.
    Unavailable,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AccessCheckError {
    /// The principal has no access now.
    Denied,
    /// The current level is unknown.
    Unavailable,
}

/// The current level of one request's principal, looked up before the request
/// is authorized.
#[derive(Clone, Debug)]
pub enum CurrentAccess {
    Known {
        document_id: String,
        principal: Principal,
        level: Option<AccessLevel>,
        checked_at: usize,
    },
    Unavailable,
}

impl CurrentAccess {
    /// Limit verified claims to the current level and bound them in time.
    pub fn grant(&self, claims: AuthToken) -> Result<AuthToken, AccessCheckError> {
        let Self::Known {
            document_id,
            principal,
            level,
            checked_at,
        } = self
        else {
            return Err(AccessCheckError::Unavailable);
        };
        if *document_id != claims.document_id || *principal != Principal::of(&claims) {
            return Err(AccessCheckError::Unavailable);
        }
        let current = level.clone().ok_or(AccessCheckError::Denied)?;
        Ok(AuthToken {
            access_level: claims.access_level.min(current),
            expires_at: Some(checked_at + GRANT_SECS),
            ..claims
        })
    }
}

/// The expiry of an open session after a successful check. A session never
/// changes its level in place: one that lost any of it ends, and the client
/// reconnects at the level it has now.
pub fn refreshed_expiry(
    held: &AccessLevel,
    current: Option<&AccessLevel>,
    checked_at: usize,
) -> Option<usize> {
    current
        .is_some_and(|current| current >= held)
        .then_some(checked_at + GRANT_SECS)
}

/// When a document's open sessions are checked next. Kept in memory, so an
/// object that was evicted checks at its first alarm. A check that did not
/// answer for every principal leaves it due, so the next alarm repeats it.
/// Requests never consult it.
#[derive(Debug, Default)]
pub struct CheckSchedule {
    next_refresh: usize,
}

impl CheckSchedule {
    pub fn refresh_due(&self, now: usize) -> bool {
        now >= self.next_refresh
    }

    pub fn refreshed(&mut self, checked_at: usize) {
        self.next_refresh = checked_at + CHECK_INTERVAL_SECS;
    }
}

#[cfg(test)]
mod test;
