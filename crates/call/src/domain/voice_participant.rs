//! Fenced, ephemeral speaking participant controls. No conversation content is stored.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Hard lifetime of a generation; provider connection recycling cannot extend it.
pub const MAX_SESSION_SECONDS: i64 = 600;
/// A worker stops provider work within this bound after losing control access.
pub const LEASE_SECONDS: i64 = 10;
/// A dispatch must be claimed promptly; no same-generation worker replacement is allowed.
pub const STARTUP_SECONDS: i64 = 30;

/// Desired provider lifecycle; scalar wire format is shared with the worker protocol.
#[derive(
    Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, strum::AsRefStr, strum::EnumString,
)]
#[cfg_attr(feature = "inbound", derive(utoipa::ToSchema))]
#[serde(rename_all = "snake_case")]
#[strum(serialize_all = "snake_case")]
pub enum VoiceDesiredStatus {
    /// Provider work may run within its lease.
    Running,
    /// Provider and media are closed until resumed with fresh context.
    Paused,
    /// Permanently fenced for this generation.
    Removed,
}

/// Content-free worker observation and public lifecycle status.
#[derive(
    Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, strum::AsRefStr, strum::EnumString,
)]
#[cfg_attr(feature = "inbound", derive(utoipa::ToSchema))]
#[serde(rename_all = "snake_case")]
#[strum(serialize_all = "snake_case")]
pub enum VoiceParticipantPhase {
    /// Gateway admission unavailable.
    Unavailable,
    /// No participant has been added.
    Absent,
    /// Awaiting dispatch, provider startup or command acknowledgment.
    Connecting,
    /// Receiving authorized microphones.
    Listening,
    /// Publishing a response.
    Speaking,
    /// Provider and media closed while pause or global mute is active.
    Paused,
    /// Removal awaiting worker shutdown or lease expiry.
    Stopping,
    /// Media and provider have stopped.
    Stopped,
    /// Sanitized operational failure.
    Error,
}

/// Allowlisted operational failure categories; never provider error payloads.
#[derive(
    Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, strum::AsRefStr, strum::EnumString,
)]
#[cfg_attr(feature = "inbound", derive(utoipa::ToSchema))]
#[serde(rename_all = "snake_case")]
#[strum(serialize_all = "snake_case")]
pub enum VoiceFailure {
    /// No worker claimed within the startup bound.
    StartupTimeout,
    /// The admitted worker lost its control lease.
    WorkerLost,
    /// Provider failed without fallback or retry.
    ProviderError,
    /// Hard lifetime reached.
    Expired,
    /// Last authorized human departed.
    NoHumans,
    /// Dispatch creation could not be reconciled.
    DispatchError,
}

/// Public projection of the durable lifecycle.
#[derive(Debug, Clone, Serialize)]
#[cfg_attr(feature = "inbound", derive(utoipa::ToSchema))]
#[serde(rename_all = "camelCase")]
pub struct VoiceParticipantStatus {
    /// Current fencing generation; absent before the first add.
    pub generation: Option<Uuid>,
    /// Monotonically increasing command version, including across re-add.
    pub control_version: i64,
    /// Connecting, listening, speaking, paused, stopping, stopped, error, absent or unavailable.
    pub status: VoiceParticipantPhase,
    /// Whether provider work is paused; resume starts fresh context.
    pub paused: bool,
    /// Global output mute closes provider and media; resume starts fresh context.
    pub muted: bool,
    /// Server-selected bot identity, never an inviting human's identity.
    pub bot_identity: Option<String>,
    /// Absolute hard stop for this generation.
    pub expires_at: Option<DateTime<Utc>>,
    /// Sanitized category, never provider payloads.
    pub failure: Option<VoiceFailure>,
    /// Operational gateway admission has been explicitly configured.
    pub provider_available: bool,
}

/// Add or idempotently return the current participant.
#[derive(Debug, Clone, Deserialize)]
#[cfg_attr(feature = "inbound", derive(utoipa::ToSchema))]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VoiceParticipantAddRequest {
    /// Required when re-adding a stopped generation; omitted only for first add.
    pub generation: Option<Uuid>,
}

/// Explicit global desired controls, fenced against stale tabs.
#[derive(Debug, Clone, Deserialize)]
#[cfg_attr(feature = "inbound", derive(utoipa::ToSchema))]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VoiceParticipantUpdateRequest {
    /// Generation shown by the client.
    pub generation: Uuid,
    /// Control snapshot version shown by the client; stale snapshots are rejected.
    pub expected_control_version: i64,
    /// Close provider work and stop both media directions while paused.
    pub paused: bool,
    /// Cancel the current response and close provider and media while globally muted.
    pub muted: bool,
}

/// Remove only the specified generation.
#[derive(Debug, Clone, Deserialize)]
#[cfg_attr(feature = "inbound", derive(utoipa::ToSchema))]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VoiceParticipantRemoveRequest {
    /// Generation shown by the client.
    pub generation: Uuid,
}

/// Authenticated worker control message; contains no provider credentials or content.
#[derive(Debug, Clone, Deserialize)]
#[cfg_attr(feature = "inbound", derive(utoipa::ToSchema))]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VoiceWorkerRequest {
    /// Fencing generation from explicit dispatch metadata.
    pub generation: Uuid,
    /// Unique process/session nonce, stable across heartbeat retries.
    pub worker_id: Uuid,
    /// Exact LiveKit dispatch identifier.
    pub dispatch_id: String,
    /// Applied status; only a closed provider may acknowledge paused/stopped.
    pub observed_status: Option<VoiceParticipantPhase>,
    /// Command version fully applied by this worker.
    pub control_version: Option<i64>,
}

/// Lease and server-authorized input identities for one worker.
#[derive(Debug, Serialize)]
#[cfg_attr(feature = "inbound", derive(utoipa::ToSchema))]
#[serde(rename_all = "camelCase")]
pub struct VoiceWorkerControl {
    /// Current fencing generation.
    pub generation: Uuid,
    /// Desired controls version.
    pub control_version: i64,
    /// Running, paused or removed.
    pub desired_status: VoiceDesiredStatus,
    /// Close provider and media while globally muted.
    pub muted: bool,
    /// Server-assigned identity.
    pub bot_identity: String,
    /// Stored active call room, never supplied by browser or worker.
    pub room_name: String,
    /// Absolute hard deadline.
    pub expires_at: DateTime<Utc>,
    /// Remaining lease measured from backend database time; the worker anchors it at request start.
    pub lease_seconds: f64,
    /// Remaining generation lifetime from the same database clock; never derive authority from wall clocks.
    pub expires_in_seconds: f64,
    /// Signed-in human RTC identities authorized by the backend.
    pub human_identities: Vec<String>,
}

/// Internal persisted lifecycle facts.
#[derive(Debug, Clone)]
pub struct VoiceParticipantSession {
    /// Nonpersisted database timestamp from the row read; projection never trusts the DSS wall clock.
    pub as_of: DateTime<Utc>,
    /// Owning call.
    pub call_id: Uuid,
    /// Fencing generation.
    pub generation: Uuid,
    /// Running, paused or removed.
    pub desired_status: VoiceDesiredStatus,
    /// Global output mute.
    pub muted: bool,
    /// Unique bot for this generation.
    pub bot_id: Uuid,
    /// Reconciled dispatch, if known.
    pub dispatch_id: Option<String>,
    /// One admitted process for the lifetime of this generation.
    pub worker_id: Option<Uuid>,
    /// Last lease granted to that process.
    pub lease_until: Option<DateTime<Utc>>,
    /// Hard deadline.
    pub expires_at: DateTime<Utc>,
    /// Initial generation admission time.
    pub started_at: DateTime<Utc>,
    /// Desired version, never reset across generations.
    pub control_version: i64,
    /// Last fully applied version.
    pub observed_version: i64,
    /// Sanitized worker status.
    pub observed_status: VoiceParticipantPhase,
    /// Sanitized failure category.
    pub failure: Option<VoiceFailure>,
}

impl VoiceParticipantSession {
    /// Public status reflects actual shutdown acknowledgment, not just SFU removal.
    pub fn status(&self, provider_available: bool) -> VoiceParticipantStatus {
        let now = self.as_of;
        let lease_active = self.lease_until.is_some_and(|until| until > now);
        let status = if self.desired_status == VoiceDesiredStatus::Removed {
            if lease_active
                && (self.observed_status != VoiceParticipantPhase::Stopped
                    || self.observed_version < self.control_version)
            {
                VoiceParticipantPhase::Stopping
            } else if self.failure.is_some() {
                VoiceParticipantPhase::Error
            } else {
                VoiceParticipantPhase::Stopped
            }
        } else if self.expires_at <= now
            || self.failure.is_some()
            || (self.worker_id.is_some() && !lease_active)
        {
            VoiceParticipantPhase::Error
        } else if self.observed_version < self.control_version {
            VoiceParticipantPhase::Connecting
        } else {
            self.observed_status
        };
        VoiceParticipantStatus {
            generation: Some(self.generation),
            control_version: self.control_version,
            status,
            paused: self.desired_status == VoiceDesiredStatus::Paused,
            muted: self.muted,
            bot_identity: Some(format!("bot|{}", self.bot_id)),
            expires_at: Some(self.expires_at),
            failure: self.failure,
            provider_available,
        }
    }
}

/// An explicit worker control operation.
#[derive(Debug, Clone, Copy)]
pub enum VoiceWorkerOperation {
    /// Bind the generation before opening any provider or RTC connection.
    Claim,
    /// Renew only the same live owner and apply observed scalar state.
    Heartbeat,
    /// Acknowledge that all media/provider work has stopped.
    Release,
}

/// Durable cross-replica lifecycle; all compare-and-set operations are atomic.
#[cfg(feature = "ports")]
#[cfg_attr(test, mockall::automock)]
#[async_trait::async_trait]
pub trait VoiceParticipantRepository: Send + Sync + 'static {
    /// Read one call's state.
    async fn get(
        &self,
        call_id: Uuid,
    ) -> Result<Option<VoiceParticipantSession>, super::models::CallError>;
    /// Allocate at most one generation and return whether this caller won dispatch ownership.
    async fn ensure(
        &self,
        call_id: Uuid,
        generation: Option<Uuid>,
        max_sessions: i64,
    ) -> Result<(VoiceParticipantSession, bool), super::models::CallError>;
    /// Apply explicit desired controls for a current generation.
    async fn update(
        &self,
        call_id: Uuid,
        request: VoiceParticipantUpdateRequest,
    ) -> Result<VoiceParticipantSession, super::models::CallError>;
    /// Fence before any external removal. Failure is an allowlisted category.
    async fn remove(
        &self,
        call_id: Uuid,
        generation: Uuid,
        failure: Option<VoiceFailure>,
    ) -> Result<VoiceParticipantSession, super::models::CallError>;
    /// Store only a dispatch still belonging to this live generation.
    async fn set_dispatch(
        &self,
        call_id: Uuid,
        generation: Uuid,
        dispatch_id: &str,
    ) -> Result<bool, super::models::CallError>;
    /// Prune at most one bounded batch after tombstone safety retention; retain active-call versions.
    async fn prune(&self) -> Result<(), super::models::CallError>;
    /// Atomically claim, renew, or release the current process's lease.
    async fn worker(
        &self,
        call_id: Uuid,
        request: &VoiceWorkerRequest,
        operation: VoiceWorkerOperation,
    ) -> Result<VoiceParticipantSession, super::models::CallError>;
}

/// Per-account rollout; distinct from programmatic call availability.
#[cfg(feature = "ports")]
#[async_trait::async_trait]
pub trait VoiceParticipantGate: Send + Sync + 'static {
    /// Defaults off when unavailable.
    async fn enabled_for(&self, user: macro_user_id::user_id::MacroUserIdStr<'_>) -> bool;
}

/// Speaking participant dependencies composed by the host service.
#[cfg(feature = "ports")]
pub(crate) struct SpeakingParticipant {
    pub repo: std::sync::Arc<dyn VoiceParticipantRepository>,
    pub gate: std::sync::Arc<dyn VoiceParticipantGate>,
    pub agent_name: String,
    pub worker_secret: String,
    pub provider_available: bool,
    pub max_sessions: i64,
    pub bridge: Option<std::sync::Arc<super::voice_bridge::VoiceBridge>>,
}

#[cfg(test)]
mod test;

/// Explicit named dispatch belonging to a generation.
#[derive(Debug, Clone)]
pub struct VoiceDispatch {
    /// Server dispatch identifier.
    pub id: String,
    /// Call scope decoded from dispatch metadata.
    pub call_id: Uuid,
    /// Exact fencing generation.
    pub generation: Uuid,
}
