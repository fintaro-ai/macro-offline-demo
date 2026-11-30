//! The transcription use case.

use super::{
    models::{DictationError, LanguageHint, MAX_AUDIO_DURATION, Recording, Transcript},
    ports::{
        ClientLanguageOnly, DictationService, LanguagePreferences, RecordingInspector,
        TranscriptionProvider,
    },
};
use ai_usage::{AiFeature, UsageContext, UsageRecorder};
use bytes::Bytes;
use macro_user_id::user_id::MacroUserIdStr;
use std::{sync::Arc, time::Duration};
use tokio::sync::Semaphore;

/// Upper bound on in-flight inspections/provider requests per service process.
const MAX_CONCURRENT_TRANSCRIPTIONS: usize = 16;
/// Dictation for authenticated users on every plan.
pub struct DictationServiceImpl<P, I, L = ClientLanguageOnly> {
    provider: P,
    inspector: I,
    preferences: L,
    recorder: Arc<dyn UsageRecorder>,
    capacity: Semaphore,
}

impl<P: TranscriptionProvider, I: RecordingInspector> DictationServiceImpl<P, I> {
    /// Build a service with a bounded number of concurrent provider requests.
    pub fn new(provider: P, inspector: I, recorder: Arc<dyn UsageRecorder>) -> Self {
        Self {
            provider,
            inspector,
            preferences: ClientLanguageOnly,
            recorder,
            capacity: Semaphore::new(MAX_CONCURRENT_TRANSCRIPTIONS),
        }
    }
}

impl<P, I, L> DictationServiceImpl<P, I, L> {
    /// Recognize the language stored for the user before the client's hint.
    pub fn with_language_preferences<N>(self, preferences: N) -> DictationServiceImpl<P, I, N> {
        DictationServiceImpl {
            provider: self.provider,
            inspector: self.inspector,
            preferences,
            recorder: self.recorder,
            capacity: self.capacity,
        }
    }

    #[cfg(test)]
    pub(super) fn capacity(&self) -> &Semaphore {
        &self.capacity
    }
}

impl<P: TranscriptionProvider, I: RecordingInspector, L: LanguagePreferences> DictationService
    for DictationServiceImpl<P, I, L>
{
    #[tracing::instrument(name = "dictation.transcribe", skip_all, err, fields(
        user_id = %user,
        audio.bytes = audio.len(),
        audio.format = tracing::field::Empty,
        dictation.language = tracing::field::Empty,
        dictation.language_source = tracing::field::Empty,
        audio.duration_seconds = tracing::field::Empty,
        dictation.stage = "validation",
        dictation.in_flight = tracing::field::Empty,
    ))]
    async fn transcribe(
        &self,
        user: MacroUserIdStr<'static>,
        audio: Bytes,
        language: Option<LanguageHint>,
    ) -> Result<Transcript, DictationError> {
        let span = tracing::Span::current();
        let (language, source) = match self.preferences.language(&user).await {
            Some(preferred) => (Some(preferred), "profile"),
            None if language.is_some() => (language, "client"),
            None => (None, "none"),
        };
        if let Some(language) = &language {
            span.record("dictation.language", language.as_str());
        }
        span.record("dictation.language_source", source);
        let recording = Recording::new(audio, language)?;
        span.record("audio.format", recording.format().extension());
        span.record("dictation.stage", "admission");
        let _permit = self.capacity.try_acquire().map_err(|_| {
            tracing::warn!(
                limit = MAX_CONCURRENT_TRANSCRIPTIONS,
                "dictation capacity exhausted"
            );
            DictationError::Busy
        })?;
        span.record(
            "dictation.in_flight",
            MAX_CONCURRENT_TRANSCRIPTIONS - self.capacity.available_permits(),
        );
        span.record("dictation.stage", "inspection");
        let duration = self.inspector.duration(recording.clone()).await?;
        span.record("audio.duration_seconds", duration.as_secs_f64());
        if duration.is_zero() {
            return Err(DictationError::InvalidAudio);
        }
        if duration > MAX_AUDIO_DURATION {
            return Err(DictationError::TooLong);
        }
        span.record("dictation.stage", "provider");
        let transcript = self.provider.transcribe(recording).await?;
        span.record("dictation.stage", "usage");
        let duration = Duration::try_from_secs_f32(transcript.duration_seconds)
            .map_err(|_| DictationError::Provider)?;
        self.recorder.record(
            UsageContext::new(AiFeature::Dictation, user)
                .into_audio_event(self.provider.model_id().to_owned(), duration),
        );
        span.record("dictation.stage", "complete");
        Ok(Transcript {
            text: transcript.text.trim().to_owned(),
            duration_seconds: transcript.duration_seconds,
        })
    }
}

#[cfg(test)]
mod test;
