//! Durable identity and authentication state shared with the PostgreSQL adapter.
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Bounded login persistence failures; HTTP responses never expose storage details.
#[derive(Debug)]
pub enum LoginTransactionError {
    /// All shared persistent login slots are occupied.
    Capacity { retry_after_seconds: u64 },
    /// Persistence failed; no browser transaction cookie may be issued.
    Unavailable,
}

impl std::fmt::Display for LoginTransactionError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            Self::Capacity { .. } => "login transaction capacity reached",
            Self::Unavailable => "login transaction storage unavailable",
        })
    }
}

impl std::error::Error for LoginTransactionError {}

#[derive(Clone)]
pub struct LoginTransaction {
    pub state_hash: String,
    pub browser_hash: String,
    pub nonce: String,
    pub pkce_verifier: String,
    pub return_url: String,
    pub expires_at: DateTime<Utc>,
}

pub struct VerifiedIdentity {
    pub issuer: String,
    pub subject: String,
    pub email: String,
    pub email_verified: bool,
    pub project_id: String,
    pub organization_id: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Profile {
    pub fusion_user_id: Uuid,
    pub macro_user_id: String,
    pub root_macro_id: Option<Uuid>,
    pub organization_id: Option<i32>,
    pub email: String,
}

#[derive(Clone)]
pub struct Session {
    pub id: Uuid,
    pub profile: Profile,
    pub expires_at: DateTime<Utc>,
    pub generation: i64,
}

#[derive(Serialize)]
pub struct UserTokensResponse {
    pub access_token: String,
    pub refresh_token: String,
}

/// Immutable provider identity selected from a validated current refresh family.
#[derive(Clone)]
pub struct SessionSubject {
    pub issuer: String,
    pub subject: String,
}

/// Current provider policy result. Errors mean unknown, never a definitive denial.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum LifecycleStatus {
    Active,
    Denied,
}

/// Read current provider state for the stored immutable identity before rotation.
pub trait LifecycleGate: Clone + Send + Sync + 'static {
    fn check(
        &self,
        identity: &SessionSubject,
    ) -> impl std::future::Future<Output = anyhow::Result<LifecycleStatus>> + Send;
}

/// Explicit compatibility mode; production readiness requires an enabled reader.
#[derive(Clone)]
pub struct DisabledLifecycle;
impl LifecycleGate for DisabledLifecycle {
    async fn check(&self, _identity: &SessionSubject) -> anyhow::Result<LifecycleStatus> {
        Ok(LifecycleStatus::Active)
    }
}

/// Transient lifecycle or persistence failure; the browser keeps its current credentials.
#[derive(Debug)]
pub struct RefreshUnavailable;

impl std::fmt::Display for RefreshUnavailable {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("refresh temporarily unavailable")
    }
}

impl std::error::Error for RefreshUnavailable {}

/// Persistence port. Implementations consume login state and rotate refresh families atomically.
pub trait AuthStore: Clone + Send + Sync + 'static {
    fn put_transaction(
        &self,
        transaction: LoginTransaction,
    ) -> impl std::future::Future<Output = anyhow::Result<()>> + Send;
    fn consume_transaction(
        &self,
        state_hash: &str,
        browser_hash: &str,
    ) -> impl std::future::Future<Output = anyhow::Result<Option<LoginTransaction>>> + Send;
    fn resolve_identity(
        &self,
        identity: VerifiedIdentity,
    ) -> impl std::future::Future<Output = anyhow::Result<Profile>> + Send;
    fn create_session(
        &self,
        profile: &Profile,
        refresh_hash: &str,
        expires_at: DateTime<Utc>,
    ) -> impl std::future::Future<Output = anyhow::Result<Session>> + Send;
    /// Validate without rotating; invalid/reused known tokens must commit family revocation.
    fn inspect_refresh(
        &self,
        refresh_hash: &str,
    ) -> impl std::future::Future<Output = anyhow::Result<Option<SessionSubject>>> + Send;
    /// Revoke only this exact provider identity; the mapping stays usable after reactivation.
    fn revoke_identity_sessions(
        &self,
        identity: &SessionSubject,
    ) -> impl std::future::Future<Output = anyhow::Result<()>> + Send;
    fn rotate_session(
        &self,
        refresh_hash: &str,
        new_refresh_hash: &str,
    ) -> impl std::future::Future<Output = anyhow::Result<Option<Session>>> + Send;
    fn revoke_session(
        &self,
        refresh_hash: &str,
    ) -> impl std::future::Future<Output = anyhow::Result<()>> + Send;
}
