//! Call capture configuration is independent of existing recording playback.

use call::domain::models::EgressS3Config;

pub(crate) struct CallMediaConfiguration {
    pub storage: Option<EgressS3Config>,
    pub capture: Option<EgressS3Config>,
    pub transcription_agent: Option<String>,
}

impl CallMediaConfiguration {
    pub(crate) fn new(
        storage: Option<EgressS3Config>,
        recording_enabled: bool,
        transcription_agent: Option<String>,
    ) -> Self {
        let capture = if recording_enabled {
            storage.clone()
        } else {
            None
        };
        let transcription_agent = if capture.is_some() {
            transcription_agent
        } else {
            None
        };
        Self {
            storage,
            capture,
            transcription_agent,
        }
    }
}

#[cfg(test)]
mod test;
