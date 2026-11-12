/// AI-backed summarizer implementing [`CallSummarizer`](crate::domain::ports::CallSummarizer).
pub mod ai_call_summarizer;
/// Flag-gated channel threads implementing [`ChannelThreads`](crate::domain::ports::ChannelThreads).
pub mod channel_threads;
/// LiveKit RTC client adapter implementing [`CallRtcClient`](crate::domain::ports::CallRtcClient).
pub mod livekit_rtc_client;
/// Postgres-backed repository implementing [`CallRepository`](crate::domain::ports::CallRepository).
pub mod pg_call_repo;
/// Atomic import persistence and owner-scoped reads.
pub mod pg_imported_call_repo;
/// Postgres-backed repository implementing [`VoiceRepository`](crate::domain::ports::VoiceRepository).
pub mod pg_voice_repo;
/// Per-caller remote flag for explicit programmatic call routes.
pub mod programmatic_calls;
/// S3-backed recording storage implementing [`RecordingStorage`](crate::domain::ports::RecordingStorage).
pub mod s3_recording_storage;

/// Durable speaking participant lifecycle.
pub mod pg_voice_participant_repo;
/// Fail-closed per-account speaking participant flag.
pub mod speaking_participants;
/// Pinned public-key verification of the approved vcd owner.
pub mod voice_owner;
