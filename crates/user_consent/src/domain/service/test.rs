use std::sync::Mutex;

use chrono::Utc;
use macro_user_id::user_id::MacroUserIdStr;

use crate::domain::analytics_id::AnalyticsIdKey;
use crate::domain::models::*;
use crate::domain::ports::{UserConsentRepo, UserConsentService};
use crate::domain::service::UserConsentServiceImpl;

#[derive(Default)]
struct FakeRepo {
    log: Mutex<Vec<(String, ConsentDecision)>>,
}

impl UserConsentRepo for FakeRepo {
    type Err = std::io::Error;

    async fn user_exists(&self, user_id: &MacroUserIdStr<'_>) -> Result<bool, Self::Err> {
        Ok(user_id.as_ref() != "macro|nobody@example.com")
    }

    async fn append(
        &self,
        user_id: &MacroUserIdStr<'_>,
        decision: &ConsentDecision,
    ) -> Result<(), Self::Err> {
        self.log
            .lock()
            .unwrap()
            .push((user_id.as_ref().to_string(), decision.clone()));
        Ok(())
    }

    async fn latest(
        &self,
        user_id: &str,
        purpose: ConsentPurpose,
    ) -> Result<Option<PurposeState>, Self::Err> {
        Ok(self
            .log
            .lock()
            .unwrap()
            .iter()
            .rev()
            .find(|(u, d)| u == user_id && d.purpose == purpose)
            .map(|(_, d)| PurposeState {
                granted: d.granted,
                text_version: d.text_version.clone(),
                decided_at: Utc::now(),
            }))
    }

    async fn purge_ended(&self, _retention_days: i32) -> Result<u64, Self::Err> {
        Ok(0)
    }
}

fn service() -> UserConsentServiceImpl<FakeRepo> {
    UserConsentServiceImpl::new(FakeRepo::default(), AnalyticsIdKey::new("secret").unwrap())
}

fn user(id: &str) -> MacroUserIdStr<'_> {
    MacroUserIdStr::parse_from_str(id).unwrap()
}

fn decision(purpose: ConsentPurpose, granted: bool, source: ConsentSource) -> ConsentDecision {
    ConsentDecision {
        purpose,
        granted,
        text_version: "2026-11-draft".into(),
        app_version: "1.0.0".into(),
        client: "web".into(),
        source,
    }
}

#[tokio::test]
async fn nothing_decided_has_no_id_and_no_objection() {
    let s = service();
    let state = s.state(&user("macro|a@example.com")).await.unwrap();
    assert_eq!(state, ConsentState::default());
    assert!(!s.has_objected("macro|a@example.com").await.unwrap());
}

#[tokio::test]
async fn granting_statistik_delivers_the_analytics_id() {
    let s = service();
    let u = user("macro|a@example.com");
    let state = s
        .record(
            &u,
            decision(
                ConsentPurpose::Statistik,
                true,
                ConsentSource::Registrierung,
            ),
        )
        .await
        .unwrap();
    assert_eq!(
        state.analytics_id.as_deref(),
        Some(s.analytics_id("macro|a@example.com").as_str())
    );
    assert!(!s.has_objected("macro|a@example.com").await.unwrap());
    assert_eq!(s.repo.log.lock().unwrap().len(), 1);
}

#[tokio::test]
async fn refusing_and_revoking_each_write_a_proof_and_object() {
    let s = service();
    let u = user("macro|a@example.com");
    s.record(
        &u,
        decision(ConsentPurpose::Statistik, false, ConsentSource::Dialog),
    )
    .await
    .unwrap();
    assert!(s.has_objected("macro|a@example.com").await.unwrap());

    s.record(
        &u,
        decision(
            ConsentPurpose::Statistik,
            true,
            ConsentSource::Einstellungen,
        ),
    )
    .await
    .unwrap();
    assert!(!s.has_objected("macro|a@example.com").await.unwrap());

    let state = s
        .record(
            &u,
            decision(
                ConsentPurpose::Statistik,
                false,
                ConsentSource::Einstellungen,
            ),
        )
        .await
        .unwrap();
    assert!(state.analytics_id.is_none());
    assert!(s.has_objected("macro|a@example.com").await.unwrap());
    assert_eq!(s.repo.log.lock().unwrap().len(), 3);
}

#[tokio::test]
async fn heatmaps_need_statistik() {
    let s = service();
    let u = user("macro|a@example.com");
    let err = s
        .record(
            &u,
            decision(ConsentPurpose::Heatmaps, true, ConsentSource::Dialog),
        )
        .await
        .unwrap_err();
    assert!(matches!(err, UserConsentError::Invalid(_)));
    assert!(s.repo.log.lock().unwrap().is_empty());
}

#[tokio::test]
async fn revoking_statistik_also_ends_heatmaps() {
    let s = service();
    let u = user("macro|a@example.com");
    s.record(
        &u,
        decision(ConsentPurpose::Statistik, true, ConsentSource::Dialog),
    )
    .await
    .unwrap();
    s.record(
        &u,
        decision(ConsentPurpose::Heatmaps, true, ConsentSource::Dialog),
    )
    .await
    .unwrap();
    let state = s
        .record(
            &u,
            decision(
                ConsentPurpose::Statistik,
                false,
                ConsentSource::Einstellungen,
            ),
        )
        .await
        .unwrap();
    assert!(!state.heatmaps.unwrap().granted);
}

#[tokio::test]
async fn unknown_user_and_blank_versions_are_refused() {
    let s = service();
    let err = s
        .record(
            &user("macro|nobody@example.com"),
            decision(ConsentPurpose::Statistik, true, ConsentSource::Dialog),
        )
        .await
        .unwrap_err();
    assert!(matches!(err, UserConsentError::UserNotFound));

    let mut blank = decision(ConsentPurpose::Statistik, true, ConsentSource::Dialog);
    blank.text_version = " ".into();
    let err = s
        .record(&user("macro|a@example.com"), blank)
        .await
        .unwrap_err();
    assert!(matches!(err, UserConsentError::Invalid(_)));
}
