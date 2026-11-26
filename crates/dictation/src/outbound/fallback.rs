//! A [`TranscriptionProvider`] that retries a failed recording on a second
//! provider, so dictation keeps working while the preferred endpoint (e.g. a
//! self-hosted Whisper server) is unreachable.

use crate::domain::{DictationError, Recording, Transcript, TranscriptionProvider};

/// Transcribes with `primary`, and with `fallback` when `primary` fails.
pub struct FallbackTranscriber<Primary, Fallback> {
    primary: Primary,
    fallback: Option<Fallback>,
}

impl<Primary, Fallback> FallbackTranscriber<Primary, Fallback> {
    /// Use only `primary` until a fallback is added.
    pub fn new(primary: Primary) -> Self {
        Self {
            primary,
            fallback: None,
        }
    }

    /// Retry provider failures of the primary on `fallback`.
    #[must_use]
    pub fn with_fallback(self, fallback: Fallback) -> Self {
        Self {
            fallback: Some(fallback),
            ..self
        }
    }
}

impl<Primary, Fallback> TranscriptionProvider for FallbackTranscriber<Primary, Fallback>
where
    Primary: TranscriptionProvider,
    Fallback: TranscriptionProvider,
{
    /// Both providers are metered as the primary's model, so they must serve
    /// the same one.
    fn model_id(&self) -> &'static str {
        self.primary.model_id()
    }

    async fn transcribe(&self, recording: Recording) -> Result<Transcript, DictationError> {
        let Some(fallback) = &self.fallback else {
            return self.primary.transcribe(recording).await;
        };
        // Only provider failures are worth a second attempt: validation
        // errors would fail the same way on the fallback.
        match self.primary.transcribe(recording.clone()).await {
            Err(DictationError::Provider) => {
                tracing::warn!("primary transcription provider failed; using the fallback");
                fallback.transcribe(recording).await
            }
            result => result,
        }
    }
}

#[cfg(test)]
mod test;
