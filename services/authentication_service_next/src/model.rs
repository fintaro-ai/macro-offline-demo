//! Durable identity and authentication state shared with the PostgreSQL adapter.
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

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
