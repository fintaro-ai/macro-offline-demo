use super::select;

const WHISPER: &str = "http://whisper.example.com/v1";
const SHARED: &str = "http://models.example.com/v1";

#[test]
fn missing_shared_url_does_not_add_a_public_fallback() {
    assert_eq!(select(Some(WHISPER), None), Some((WHISPER, None)));
    assert_eq!(select(Some(WHISPER), Some(" ")), Some((WHISPER, None)));
    assert_eq!(select(None, None), None);
}

#[test]
fn dictation_audio_uses_only_configured_endpoints() {
    assert_eq!(select(None, Some(SHARED)), Some((SHARED, None)));
    assert_eq!(
        select(Some(WHISPER), Some(SHARED)),
        Some((WHISPER, Some(SHARED)))
    );
    assert_eq!(select(Some(SHARED), Some(SHARED)), Some((SHARED, None)));
}
