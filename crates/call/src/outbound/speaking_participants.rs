//! Per-account fail-closed speaking participant rollout.

use crate::domain::voice_participant::VoiceParticipantGate;
use feature_flags::FeatureFlags;
use macro_user_id::user_id::MacroUserIdStr;

/// Evaluates the same speaking participant key as the web client.
pub struct FlaggedSpeakingParticipants<F>(pub F);

#[async_trait::async_trait]
impl<F: FeatureFlags + Send + Sync + 'static> VoiceParticipantGate
    for FlaggedSpeakingParticipants<F>
{
    async fn enabled_for(&self, caller: MacroUserIdStr<'_>) -> bool {
        match self.0.load(&caller).await {
            Ok(flags) => flags.is_enabled("enable-speaking-call-participant"),
            Err(_) => false,
        }
    }
}
