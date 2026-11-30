//! Inspect browser recording containers without transcoding or temporary files,
//! and remux WebM/Opus into Ogg/Opus losslessly.

use crate::domain::{AudioFormat, DictationError, Recording, RecordingInspector};
use bytes::Bytes;
use opus_pure::{OggOpusWriter, OpusHead};
use std::{
    io::{Cursor, ErrorKind},
    ops::Range,
    time::Duration,
};
use symphonia::core::{
    codecs::{CodecParameters, audio::well_known::CODEC_ID_OPUS},
    errors::Error,
    formats::{FormatOptions, probe::Hint},
    io::MediaSourceStream,
    meta::MetadataOptions,
};

/// Symphonia demuxes WebM/Opus, MP4/AAC, Ogg/Opus, and WAV in memory.
/// Reading packet timestamps does not require an Opus decoder or re-encoding.
pub struct SymphoniaRecordingInspector;

impl RecordingInspector for SymphoniaRecordingInspector {
    #[tracing::instrument(name = "dictation.inspect_audio", skip_all, err, fields(
        audio.format = recording.format().extension(),
        audio.bytes = recording.bytes().len(),
    ))]
    async fn duration(&self, recording: Recording) -> Result<Duration, DictationError> {
        // Container parsing is CPU work; it must not block the async executor.
        // Blocking tasks do not inherit the request's tracing context.
        let span = tracing::Span::current();
        tokio::task::spawn_blocking(move || span.in_scope(|| inspect(recording)))
            .await
            .map_err(|error| {
                tracing::error!(panicked = error.is_panic(), "audio inspection task failed");
                DictationError::InvalidAudio
            })?
    }
}

#[tracing::instrument(name = "dictation.parse_audio", skip_all, err, fields(
    audio.duration_seconds = tracing::field::Empty,
    audio.packet_count = tracing::field::Empty,
    dictation.inspection_stage = "probe",
))]
fn inspect(recording: Recording) -> Result<Duration, DictationError> {
    let span = tracing::Span::current();
    let mut hint = Hint::new();
    hint.with_extension(recording.format().extension());
    let (bytes, format, _) = recording.into_parts();
    let source = MediaSourceStream::new(Box::new(Cursor::new(bytes)), Default::default());
    let mut reader = symphonia::default::get_probe()
        .probe(
            &hint,
            source,
            FormatOptions::default(),
            MetadataOptions::default(),
        )
        .map_err(|_| DictationError::InvalidAudio)?;
    span.record("dictation.inspection_stage", "track");
    let track = reader
        .tracks()
        .iter()
        .find(|track| {
            track
                .codec_params
                .as_ref()
                .is_some_and(CodecParameters::is_audio)
        })
        .ok_or(DictationError::InvalidAudio)?;
    let track_id = track.id;
    let codec = track
        .codec_params
        .as_ref()
        .and_then(CodecParameters::audio)
        .ok_or(DictationError::InvalidAudio)?
        .codec;
    let time_base = track.time_base.ok_or(DictationError::InvalidAudio)?;
    let mut end = 0.0_f64;
    let mut first = None;
    let mut packet_count = 0_u64;
    span.record("dictation.inspection_stage", "packets");
    loop {
        let packet = match reader.next_packet() {
            Ok(Some(packet)) => packet,
            Ok(None) => break,
            // MediaRecorder leaves its streaming WebM segment open at EOF.
            Err(Error::IoError(error))
                if format == AudioFormat::Webm && error.kind() == ErrorKind::UnexpectedEof =>
            {
                break;
            }
            Err(_) => return Err(DictationError::InvalidAudio),
        };
        if packet.track_id == track_id {
            packet_count += 1;
            let timestamp = time_base
                .calc_time(packet.pts)
                .ok_or(DictationError::InvalidAudio)?
                .as_secs_f64();
            // Chrome omits BlockDuration/DefaultDuration. Read Opus framing
            // through the codec library; no decoding or handwritten bit parser.
            let duration = if packet.dur.is_zero() && codec == CODEC_ID_OPUS {
                let samples = opus_pure::packet::samples_48k(&packet.data)
                    .map_err(|_| DictationError::InvalidAudio)?;
                samples as f64 / 48_000.0
            } else {
                time_base
                    .calc_duration(packet.dur)
                    .ok_or(DictationError::InvalidAudio)?
                    .as_secs_f64()
            };
            first.get_or_insert(timestamp);
            end = end.max(timestamp + duration);
        }
    }
    span.record("audio.packet_count", packet_count);
    span.record("dictation.inspection_stage", "duration");
    let seconds = end - first.ok_or(DictationError::InvalidAudio)?;
    if seconds <= 0.0 {
        return Err(DictationError::InvalidAudio);
    }
    let duration =
        Duration::try_from_secs_f64(seconds).map_err(|_| DictationError::InvalidAudio)?;
    span.record("audio.duration_seconds", duration.as_secs_f64());
    span.record("dictation.inspection_stage", "complete");
    Ok(duration)
}

/// Repackage the Opus packets of a WebM recording into an Ogg/Opus stream.
///
/// Lossless: packets are copied, never decoded or re-encoded. Ogg/Opus carries
/// its timeline in granule positions, so gateways that meter audio by duration
/// (New API cannot parse WebM) read the real length. Non-Opus WebM, a missing
/// audio track or a malformed stream is an error; the caller decides on a
/// fallback.
pub fn webm_opus_to_ogg(bytes: Bytes) -> Result<Bytes, DictationError> {
    let mut hint = Hint::new();
    hint.with_extension("webm");
    let source = MediaSourceStream::new(Box::new(Cursor::new(bytes)), Default::default());
    let mut reader = symphonia::default::get_probe()
        .probe(
            &hint,
            source,
            FormatOptions::default(),
            MetadataOptions::default(),
        )
        .map_err(|_| DictationError::InvalidAudio)?;
    let (track_id, head) = {
        let track = reader
            .tracks()
            .iter()
            .find(|track| {
                track
                    .codec_params
                    .as_ref()
                    .is_some_and(CodecParameters::is_audio)
            })
            .ok_or(DictationError::InvalidAudio)?;
        let params = track
            .codec_params
            .as_ref()
            .and_then(CodecParameters::audio)
            .ok_or(DictationError::InvalidAudio)?;
        if params.codec != CODEC_ID_OPUS {
            return Err(DictationError::UnsupportedAudio);
        }
        let channels = params
            .channels
            .as_ref()
            .map_or(1, |channels| channels.count());
        (track.id, opus_head(params.extra_data.as_deref(), channels)?)
    };
    let mut writer =
        OggOpusWriter::new(Vec::new(), head).map_err(|_| DictationError::InvalidAudio)?;
    let mut packets = 0_u64;
    loop {
        let packet = match reader.next_packet() {
            Ok(Some(packet)) => packet,
            Ok(None) => break,
            // MediaRecorder leaves its streaming WebM segment open at EOF.
            Err(Error::IoError(error)) if error.kind() == ErrorKind::UnexpectedEof => break,
            Err(_) => return Err(DictationError::InvalidAudio),
        };
        if packet.track_id == track_id {
            writer
                .write_packet(&packet.data)
                .map_err(|_| DictationError::InvalidAudio)?;
            packets += 1;
        }
    }
    if packets == 0 {
        return Err(DictationError::InvalidAudio);
    }
    let ogg = writer.finish().map_err(|_| DictationError::InvalidAudio)?;
    Ok(Bytes::from(ogg))
}

/// Fragmented MP4, as WebKit's MediaRecorder writes it, declares a zero
/// `mvhd` duration because the length is unknown when `moov` is written.
/// Billing proxies that meter `/audio/transcriptions` by that field then book
/// nothing, so write the inspected duration into it. The edit is in place and
/// the same width, so no box size or `trun` data offset changes.
///
/// Returns `None` when the file already declares a duration.
pub fn mp4_with_duration(bytes: Bytes) -> Result<Option<Bytes>, DictationError> {
    let moov = find_box(&bytes, 0..bytes.len(), b"moov").ok_or(DictationError::InvalidAudio)?;
    let mvhd = find_box(&bytes, moov, b"mvhd").ok_or(DictationError::InvalidAudio)?;
    let body = &bytes[mvhd.clone()];
    // version(1) flags(3), then v0: created u32, modified u32, timescale u32,
    // duration u32; v1: created u64, modified u64, timescale u32, duration u64.
    let (timescale_at, width) = match body.first() {
        Some(0) => (12, 4),
        Some(1) => (20, 8),
        _ => return Err(DictationError::InvalidAudio),
    };
    let duration_at = timescale_at + 4;
    let field = body
        .get(duration_at..duration_at + width)
        .ok_or(DictationError::InvalidAudio)?;
    if field.iter().any(|byte| *byte != 0) {
        return Ok(None);
    }
    let timescale = u32::from_be_bytes(
        body[timescale_at..duration_at]
            .try_into()
            .map_err(|_| DictationError::InvalidAudio)?,
    );
    if timescale == 0 {
        return Err(DictationError::InvalidAudio);
    }
    let seconds = inspect(Recording::new(bytes.clone(), None)?)?.as_secs_f64();
    let ticks = (seconds * f64::from(timescale)).round() as u64;
    let mut patched = bytes.to_vec();
    let start = mvhd.start + duration_at;
    if width == 4 {
        let ticks = u32::try_from(ticks).map_err(|_| DictationError::InvalidAudio)?;
        patched[start..start + 4].copy_from_slice(&ticks.to_be_bytes());
    } else {
        patched[start..start + 8].copy_from_slice(&ticks.to_be_bytes());
    }
    Ok(Some(Bytes::from(patched)))
}

/// The body range of the first `kind` box among the boxes spanning `within`.
fn find_box(data: &[u8], within: Range<usize>, kind: &[u8; 4]) -> Option<Range<usize>> {
    let mut offset = within.start;
    while offset.checked_add(8)? <= within.end {
        let size = u32::from_be_bytes(data[offset..offset + 4].try_into().ok()?);
        let (end, header) = match size {
            0 => (within.end, 8),
            1 => {
                let large = data.get(offset + 8..offset + 16)?;
                let size = usize::try_from(u64::from_be_bytes(large.try_into().ok()?)).ok()?;
                (offset.checked_add(size)?, 16)
            }
            size => (offset.checked_add(usize::try_from(size).ok()?)?, 8),
        };
        if end > within.end || end < offset + header {
            return None;
        }
        if &data[offset + 4..offset + 8] == kind {
            return Some(offset + header..end);
        }
        offset = end;
    }
    None
}

/// The `OpusHead` from Matroska `CodecPrivate` (RFC 7845 §5.1), or a default
/// header when the muxer omitted it. Browsers record mono or stereo, which is
/// mapping family 0; other families are rejected rather than guessed.
fn opus_head(codec_private: Option<&[u8]>, channels: usize) -> Result<OpusHead, DictationError> {
    match codec_private {
        Some(data) if data.len() >= 19 && data.starts_with(b"OpusHead") => {
            let channel_count = data[9];
            let mapping_family = data[18];
            if mapping_family != 0 || !(1..=2).contains(&channel_count) {
                return Err(DictationError::UnsupportedAudio);
            }
            let mut head = OpusHead::new(
                channel_count,
                u32::from_le_bytes([data[12], data[13], data[14], data[15]]),
            )
            .map_err(|_| DictationError::InvalidAudio)?;
            head.pre_skip = u16::from_le_bytes([data[10], data[11]]);
            head.output_gain_q8 = i16::from_le_bytes([data[16], data[17]]);
            Ok(head)
        }
        Some(_) => Err(DictationError::InvalidAudio),
        None => {
            let channel_count =
                u8::try_from(channels).map_err(|_| DictationError::UnsupportedAudio)?;
            OpusHead::new(channel_count, 48_000).map_err(|_| DictationError::UnsupportedAudio)
        }
    }
}

#[cfg(test)]
mod test;
