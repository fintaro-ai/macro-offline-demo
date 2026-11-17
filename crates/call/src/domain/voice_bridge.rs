//! Separate authorization for the single vcd media participant.
use super::{models::CallError, voice_participant::*};
use serde::Serialize;
use sha2::{Digest, Sha256};
use uuid::Uuid;

/// Verification must establish signature, issuer, audience, expiry, regular owner and vc.user.
#[cfg(feature = "ports")]
#[async_trait::async_trait]
pub trait VoiceOwnerVerifier: Send + Sync + 'static {
    /// Verify the approved subject and return its signed expiry to bound the room grant.
    async fn verify(&self, token: &str) -> Result<chrono::DateTime<chrono::Utc>, CallError>;
}

/// Approved owner binding, installed only after the regular-owner handoff.
#[cfg(feature = "ports")]
pub struct VoiceBridge {
    /// Exact approved Zitadel subject, never taken from a worker request.
    pub owner_sub: String,
    /// Operator-configured vcd target alias for this backend's SFU.
    pub target: String,
    /// Cryptographic verifier for the approved owner.
    pub verifier: std::sync::Arc<dyn VoiceOwnerVerifier>,
}

#[cfg(feature = "ports")]
impl VoiceBridge {
    /// One identity per persisted bot nonce, stable through pause and renewal.
    pub fn identity(&self, nonce: Uuid) -> String {
        format!(
            "vcd-{:x}-{nonce}",
            Sha256::digest(self.owner_sub.as_bytes())
        )
    }
}

/// Ephemeral grant response; deliberately has no Debug implementation.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceRoomGrant {
    /// The same authoritative control snapshot used to mint this grant.
    #[serde(flatten)]
    pub control: VoiceWorkerControl,
    /// Exact configured vcd address, never a user-supplied URL.
    pub address: String,
    /// Secret room JWT; process memory and inherited pipe only.
    pub token: String,
    /// Required signed source and lease policy version.
    pub policy_version: u8,
}
