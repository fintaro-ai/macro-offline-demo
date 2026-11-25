//! Outbound adapters implementing the dictation ports.

#[cfg(feature = "outbound")]
pub mod media;
#[cfg(feature = "postgres")]
pub mod pg_language_preferences;
#[cfg(feature = "outbound")]
pub mod whisper;

#[cfg(feature = "outbound")]
pub use media::SymphoniaRecordingInspector;
#[cfg(feature = "postgres")]
pub use pg_language_preferences::PgLanguagePreferences;
#[cfg(feature = "outbound")]
pub use whisper::{OpenaiApiKey, WhisperTranscriber};
