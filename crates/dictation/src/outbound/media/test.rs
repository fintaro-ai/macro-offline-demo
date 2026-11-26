use super::*;
use bytes::Bytes;

#[tokio::test]
async fn inspects_real_browser_containers_without_decoding_or_transcoding() {
    for bytes in [
        include_bytes!("../../../tests/fixtures/tone.webm").as_slice(),
        include_bytes!("../../../tests/fixtures/tone.ogg").as_slice(),
        include_bytes!("../../../tests/fixtures/tone.mp4").as_slice(),
        include_bytes!("../../../tests/fixtures/tone.wav").as_slice(),
    ] {
        let recording = Recording::new(Bytes::from_static(bytes), None).unwrap();
        let format = recording.format();
        let duration = SymphoniaRecordingInspector
            .duration(recording)
            .await
            .unwrap();
        // Codec framing/padding differs; each fixture contains 100 ms of audio.
        assert!(
            (0.09..0.25).contains(&duration.as_secs_f64()),
            "{format:?}: {duration:?}"
        );
    }
}

#[tokio::test]
async fn inspects_a_chrome_media_recorder_stream_without_container_duration() {
    let recording = Recording::new(
        Bytes::from_static(include_bytes!("../../../tests/fixtures/chrome.webm")),
        None,
    )
    .unwrap();
    let duration = SymphoniaRecordingInspector
        .duration(recording)
        .await
        .unwrap();
    assert_eq!(duration, Duration::from_millis(240));
}

#[tokio::test]
async fn rejects_header_only_audio() {
    let recording = Recording::new(
        Bytes::from_static(b"OggS\x00\x02\x00\x00\x00\x00\x00\x00\x00\x00"),
        None,
    )
    .unwrap();
    assert_eq!(
        SymphoniaRecordingInspector.duration(recording).await,
        Err(DictationError::InvalidAudio)
    );
}

#[tokio::test]
async fn identifies_long_compressed_audio_even_below_the_byte_limit() {
    let recording = Recording::new(
        Bytes::from_static(include_bytes!("../../../tests/fixtures/long.ogg")),
        None,
    )
    .unwrap();
    let duration = SymphoniaRecordingInspector
        .duration(recording)
        .await
        .unwrap();
    assert!(duration > crate::domain::MAX_AUDIO_DURATION);
}

#[tokio::test]
async fn remuxes_browser_webm_to_ogg_opus_without_changing_the_timeline() {
    for webm in [
        include_bytes!("../../../tests/fixtures/tone.webm").as_slice(),
        include_bytes!("../../../tests/fixtures/chrome.webm").as_slice(),
    ] {
        let original = Recording::new(Bytes::from_static(webm), None).unwrap();
        let expected = SymphoniaRecordingInspector
            .duration(original)
            .await
            .unwrap();

        let ogg = webm_opus_to_ogg(Bytes::from_static(webm)).unwrap();

        assert!(ogg.starts_with(b"OggS"));
        let remuxed = Recording::new(ogg.clone(), None).unwrap();
        assert_eq!(remuxed.format(), AudioFormat::Ogg);
        let duration = SymphoniaRecordingInspector.duration(remuxed).await.unwrap();
        assert!(
            (duration.as_secs_f64() - expected.as_secs_f64()).abs() < 0.03,
            "{duration:?} vs {expected:?}"
        );
        // Lossless: the Opus packets are byte-identical to the WebM blocks.
        let mut reader = opus_pure::OggOpusReader::new(Cursor::new(ogg.to_vec())).unwrap();
        let mut ogg_packets = Vec::new();
        while let Some(packet) = reader.read_packet().unwrap() {
            ogg_packets.push(packet.data);
        }
        let mut webm_packets = Vec::new();
        let source = MediaSourceStream::new(
            Box::new(Cursor::new(Bytes::from_static(webm))),
            Default::default(),
        );
        let mut hint = Hint::new();
        hint.with_extension("webm");
        let mut demuxer = symphonia::default::get_probe()
            .probe(
                &hint,
                source,
                FormatOptions::default(),
                MetadataOptions::default(),
            )
            .unwrap();
        loop {
            match demuxer.next_packet() {
                Ok(Some(packet)) => webm_packets.push(packet.data.to_vec()),
                Ok(None) => break,
                Err(Error::IoError(error)) if error.kind() == ErrorKind::UnexpectedEof => break,
                Err(error) => panic!("{error}"),
            }
        }
        assert_eq!(ogg_packets, webm_packets);
    }
}

#[test]
fn refuses_to_remux_truncated_webm() {
    let webm = include_bytes!("../../../tests/fixtures/tone.webm");
    assert!(webm_opus_to_ogg(Bytes::copy_from_slice(&webm[..48])).is_err());
}
