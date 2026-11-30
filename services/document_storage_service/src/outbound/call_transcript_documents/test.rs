use std::collections::HashMap;

use call::domain::meetings::GuestId;
use call::domain::models::{
    CallDiscussion, CallRecord, CallRecordGuest, CallRecordParticipant, CallRecordTranscriptSegment,
};
use chrono::{DateTime, Duration, TimeZone, Utc};
use uuid::Uuid;

use super::{DOCUMENT_TIME_ZONE, speaker_names, transcript_document, transcript_document_id};

const GUEST: Uuid = uuid::uuid!("01a21500-0000-7000-8000-000000000001");

fn start() -> DateTime<Utc> {
    Utc.with_ymd_and_hms(2026, 11, 26, 13, 0, 0)
        .single()
        .unwrap_or_default()
}

fn segment(
    sequence_num: i32,
    speaker_id: &str,
    seconds: i64,
    content: &str,
) -> CallRecordTranscriptSegment {
    CallRecordTranscriptSegment {
        recording_phase_id: None,
        transcript_id: Uuid::now_v7(),
        segment_id: None,
        speaker_id: speaker_id.to_owned(),
        diarized_speaker_id: None,
        content: content.to_owned(),
        started_at: start() + Duration::seconds(seconds),
        ended_at: None,
        sequence_num,
    }
}

fn record() -> CallRecord {
    let call_id = Uuid::now_v7();
    CallRecord {
        discussion: CallDiscussion::CallChat { call_id },
        recording_phases: Vec::new(),
        call_id,
        channel_id: None,
        room_name: None,
        created_by: "macro|host@example.com".to_owned(),
        started_at: start(),
        ended_at: Some(start() + Duration::minutes(72)),
        duration_ms: Some(72 * 60_000),
        egress_id: None,
        recording_started_at: Some(start() + Duration::seconds(5)),
        recording_key: None,
        preview_key: None,
        recording_url: None,
        recording_preview_url: None,
        channel_name: None,
        custom_name: Some("Kundentermin".to_owned()),
        summary: Some("Wir haben den Vertrag besprochen.".to_owned()),
        team_share_access_level: None,
        share_with_team: false,
        is_active: false,
        status: None,
        user_access_level: None,
        viewer_has_declined: false,
        participants: vec![CallRecordParticipant {
            user_id: "macro|host@example.com".to_owned(),
            joined_at: start(),
            left_at: None,
        }],
        guests: vec![CallRecordGuest {
            id: GuestId::from_uuid(GUEST),
            display_name: "Kundin".to_owned(),
            joined_at: start(),
            left_at: None,
        }],
        transcript: vec![
            segment(1, "macro|host@example.com", 5, "Hallo zusammen."),
            segment(2, "macro|host@example.com", 9, "Fangen wir an."),
            segment(3, &GUEST.to_string(), 20, "Gerne."),
            segment(4, "macro|host@example.com", 3_700, "  "),
            segment(5, "macro|someone@example.com", 3_725, "Danke."),
        ],
        source: None,
    }
}

fn names() -> HashMap<String, String> {
    let members = HashMap::from([(
        "macro|host@example.com".to_owned(),
        "Host Person".to_owned(),
    )]);
    speaker_names(&record(), members)
}

#[test]
fn writes_summary_and_one_paragraph_per_turn() {
    let document = transcript_document(&record(), &names(), DOCUMENT_TIME_ZONE);

    assert_eq!(document.title, "Kundentermin · Transkript 26.11.2026");
    assert_eq!(
        document.markdown,
        "# Kundentermin\n\n\
         **Datum:** 26.11.2026, 14:00–15:12 (72 min)  \n\
         **Teilnehmer:** Host Person, Kundin (Gast)\n\
         \n## Zusammenfassung\n\nWir haben den Vertrag besprochen.\n\
         \n## Transkript\n\
         \n**[00:00] Host Person:** Hallo zusammen. Fangen wir an.\n\
         \n**[00:15] Kundin (Gast):** Gerne.\n\
         \n**[1:02:00] someone@example.com:** Danke.\n"
    );
}

#[test]
fn leaves_out_a_missing_summary_and_names_an_unnamed_call() {
    let mut record = record();
    record.summary = None;
    record.custom_name = None;

    let document = transcript_document(&record, &names(), DOCUMENT_TIME_ZONE);

    assert_eq!(document.title, "Call · Transkript 26.11.2026");
    assert!(!document.markdown.contains("Zusammenfassung"));
    assert!(document.markdown.starts_with("# Call\n"));
}

#[test]
fn derives_one_document_id_per_call() {
    let call_id = Uuid::now_v7();

    assert_eq!(
        transcript_document_id(call_id),
        transcript_document_id(call_id)
    );
    assert_ne!(
        transcript_document_id(call_id),
        transcript_document_id(Uuid::now_v7())
    );
}
