//! Ports (trait contracts) for the consent domain.

use macro_user_id::user_id::MacroUserIdStr;

use crate::domain::models::{
    ConsentDecision, ConsentPurpose, ConsentState, PurposeState, UserConsentError,
};

/// Outbound persistence port for consent proof.
pub trait UserConsentRepo: Send + Sync + 'static {
    /// The error type returned by repository operations.
    type Err: std::error::Error + Send + Sync + 'static;

    /// Whether the user exists.
    fn user_exists(
        &self,
        user_id: &MacroUserIdStr<'_>,
    ) -> impl Future<Output = Result<bool, Self::Err>> + Send;

    /// Append one decision.
    fn append(
        &self,
        user_id: &MacroUserIdStr<'_>,
        decision: &ConsentDecision,
    ) -> impl Future<Output = Result<(), Self::Err>> + Send;

    /// The latest decision for a purpose, if any.
    fn latest(
        &self,
        user_id: &str,
        purpose: ConsentPurpose,
    ) -> impl Future<Output = Result<Option<PurposeState>, Self::Err>> + Send;

    /// Delete the whole history of every user and purpose whose consent ended
    /// (latest decision is a refusal or revocation) more than `retention_days`
    /// ago, and every row older than that which a newer row of the same user
    /// and purpose supersedes (the latest row stays; terms acceptances are
    /// kept). Returns the number of rows deleted.
    fn purge_ended(
        &self,
        retention_days: i32,
    ) -> impl Future<Output = Result<u64, Self::Err>> + Send;
}

/// Inbound service port used by drivers (HTTP) and other services.
pub trait UserConsentService: Send + Sync + 'static {
    /// The caller's current consent, with the analytics id when granted.
    fn state(
        &self,
        user_id: &MacroUserIdStr<'_>,
    ) -> impl Future<Output = Result<ConsentState, UserConsentError>> + Send;

    /// Record a decision and return the new state.
    fn record(
        &self,
        user_id: &MacroUserIdStr<'_>,
        decision: ConsentDecision,
    ) -> impl Future<Output = Result<ConsentState, UserConsentError>> + Send;

    /// Whether the person objects to their user id on server events: the
    /// Settings switch is on, or an objection by email was entered. Declining
    /// or revoking client measurement is not an objection. Never decided is `false`.
    fn has_objected(
        &self,
        user_id: &str,
    ) -> impl Future<Output = Result<bool, UserConsentError>> + Send;

    /// The analytics id for a user id, the same function the browser's id uses.
    /// Callers must check [`UserConsentService::has_objected`] first.
    fn analytics_id(&self, user_id: &str) -> String;

    /// The retention sweep; see [`UserConsentRepo::purge_ended`].
    fn purge_ended(&self) -> impl Future<Output = Result<u64, UserConsentError>> + Send;
}
