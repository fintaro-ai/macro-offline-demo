use super::*;
use bytes::Bytes;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

/// Minimal Ogg page header so container detection accepts the recording.
const OGG_HEADER: &[u8] = b"OggS\x00\x02\x00\x00\x00\x00\x00\x00\x00\x00";

type Answer = fn() -> Result<&'static str, DictationError>;

struct Fake {
    answer: Answer,
    calls: AtomicUsize,
}

impl Fake {
    fn new(answer: Answer) -> Arc<Self> {
        Arc::new(Self {
            answer,
            calls: AtomicUsize::new(0),
        })
    }

    fn calls(&self) -> usize {
        self.calls.load(Ordering::SeqCst)
    }
}

impl TranscriptionProvider for Arc<Fake> {
    fn model_id(&self) -> &'static str {
        "whisper-1"
    }

    async fn transcribe(&self, _recording: Recording) -> Result<Transcript, DictationError> {
        self.calls.fetch_add(1, Ordering::SeqCst);
        (self.answer)().map(|text| Transcript {
            text: text.to_owned(),
            duration_seconds: 1.0,
        })
    }
}

fn recording() -> Recording {
    Recording::new(Bytes::from_static(OGG_HEADER), None).unwrap()
}

#[tokio::test]
async fn answers_from_the_primary_without_touching_the_fallback() {
    let (primary, fallback) = (Fake::new(|| Ok("primary")), Fake::new(|| Ok("fallback")));
    let transcriber = FallbackTranscriber::new(primary.clone()).with_fallback(fallback.clone());

    let transcript = transcriber.transcribe(recording()).await.unwrap();

    assert_eq!(transcript.text, "primary");
    assert_eq!(fallback.calls(), 0);
}

#[tokio::test]
async fn retries_a_provider_failure_on_the_fallback() {
    let primary = Fake::new(|| Err(DictationError::Provider));
    let fallback = Fake::new(|| Ok("fallback"));
    let transcriber = FallbackTranscriber::new(primary.clone()).with_fallback(fallback.clone());

    let transcript = transcriber.transcribe(recording()).await.unwrap();

    assert_eq!(transcript.text, "fallback");
    assert_eq!((primary.calls(), fallback.calls()), (1, 1));
}

#[tokio::test]
async fn returns_other_errors_without_a_second_attempt() {
    let primary = Fake::new(|| Err(DictationError::InvalidAudio));
    let fallback = Fake::new(|| Ok("fallback"));
    let transcriber = FallbackTranscriber::new(primary.clone()).with_fallback(fallback.clone());

    assert_eq!(
        transcriber.transcribe(recording()).await,
        Err(DictationError::InvalidAudio)
    );
    assert_eq!(fallback.calls(), 0);
}

#[tokio::test]
async fn reports_the_primary_failure_without_a_fallback() {
    let primary = Fake::new(|| Err(DictationError::Provider));
    let transcriber = FallbackTranscriber::<_, Arc<Fake>>::new(primary);

    assert_eq!(
        transcriber.transcribe(recording()).await,
        Err(DictationError::Provider)
    );
}
