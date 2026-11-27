use std::sync::{
    Arc,
    atomic::{AtomicBool, AtomicUsize, Ordering},
};

use analytics_client::{
    AnalyticsClient, AnalyticsClientConfig, ConsentLookup, UmamiConfig, UsageEvent,
};
use chrono::Utc;
use macro_env::Environment;
use macro_user_id::user_id::MacroUserIdStr;
use wiremock::{
    Mock, MockServer, ResponseTemplate,
    matchers::{method, path},
};

use super::*;
use crate::domain::models::{ConsentDecision, PurposeState};

#[derive(Debug, thiserror::Error)]
#[error("store down")]
struct Down;

/// Latest decision per purpose, a call counter and a switch for an outage.
#[derive(Clone, Default)]
struct FakeRepo {
    decisions: Arc<Mutex<HashMap<&'static str, bool>>>,
    calls: Arc<AtomicUsize>,
    down: Arc<AtomicBool>,
}

impl FakeRepo {
    fn decide(&self, purpose: ConsentPurpose, granted: bool) {
        self.decisions
            .lock()
            .unwrap()
            .insert(purpose.as_str(), granted);
    }
}

impl UserConsentRepo for FakeRepo {
    type Err = Down;

    async fn user_exists(&self, _: &MacroUserIdStr<'_>) -> Result<bool, Down> {
        Ok(true)
    }

    async fn append(&self, _: &MacroUserIdStr<'_>, _: &ConsentDecision) -> Result<(), Down> {
        Ok(())
    }

    async fn latest(&self, _: &str, purpose: ConsentPurpose) -> Result<Option<PurposeState>, Down> {
        self.calls.fetch_add(1, Ordering::SeqCst);
        if self.down.load(Ordering::SeqCst) {
            return Err(Down);
        }
        Ok(self
            .decisions
            .lock()
            .unwrap()
            .get(purpose.as_str())
            .map(|granted| PurposeState {
                granted: *granted,
                text_version: "v1".into(),
                decided_at: Utc::now(),
            }))
    }

    async fn purge_ended(&self, _: i32) -> Result<u64, Down> {
        Ok(0)
    }
}

#[tokio::test]
async fn never_decided_is_no_objection() {
    let lookup = ObjectionLookup::new(FakeRepo::default());
    assert!(!lookup.objected("u").await);
}

#[tokio::test]
async fn the_objection_switch_is_an_objection() {
    let repo = FakeRepo::default();
    repo.decide(ConsentPurpose::Widerspruch, true);
    assert!(ObjectionLookup::new(repo).objected("u").await);
}

#[tokio::test]
async fn switching_the_objection_off_ends_it() {
    let repo = FakeRepo::default();
    repo.decide(ConsentPurpose::Widerspruch, false);
    assert!(!ObjectionLookup::new(repo).objected("u").await);
}

#[tokio::test]
async fn declining_the_bar_is_not_an_objection() {
    let repo = FakeRepo::default();
    repo.decide(ConsentPurpose::Statistik, false);
    repo.decide(ConsentPurpose::Heatmaps, false);
    assert!(!ObjectionLookup::new(repo).objected("u").await);
}

#[tokio::test]
async fn an_answer_is_cached_until_it_expires() {
    let repo = FakeRepo::default();
    let lookup = ObjectionLookup::with_ttl(repo.clone(), Duration::from_millis(50));
    assert!(!lookup.objected("u").await);
    repo.decide(ConsentPurpose::Widerspruch, true);
    assert!(!lookup.objected("u").await, "still the cached answer");
    assert_eq!(repo.calls.load(Ordering::SeqCst), 1);
    tokio::time::sleep(Duration::from_millis(80)).await;
    assert!(
        lookup.objected("u").await,
        "objection applies after the ttl"
    );
}

#[tokio::test]
async fn an_unreadable_store_fails_closed_and_is_not_cached() {
    let repo = FakeRepo::default();
    repo.down.store(true, Ordering::SeqCst);
    let lookup = ObjectionLookup::new(repo.clone());
    assert!(lookup.objected("u").await);
    repo.down.store(false, Ordering::SeqCst);
    assert!(!lookup.objected("u").await, "recovers on the next event");
}

async fn sent_payload(repo: FakeRepo) -> serde_json::Value {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/api/send"))
        .respond_with(ResponseTemplate::new(200))
        .mount(&server)
        .await;
    let umami = UmamiConfig::from_optional(
        Some(&server.uri()),
        Some("site"),
        Some("an"),
        Some("u"),
        Some("t"),
        None,
        Environment::Local,
        Arc::new(ObjectionLookup::new(repo)),
    )
    .unwrap();
    AnalyticsClient::new(AnalyticsClientConfig {
        umami: Some(umami),
        ..Default::default()
    })
    .track_umami(&UsageEvent::new("team_join", Some("macro|a@example.com")).team(Some("team-1")))
    .await
    .unwrap();
    let requests = server.received_requests().await.unwrap();
    serde_json::from_slice::<serde_json::Value>(&requests[0].body).unwrap()["payload"].clone()
}

#[tokio::test]
async fn event_of_an_objecting_user_has_no_id_and_no_team() {
    let repo = FakeRepo::default();
    repo.decide(ConsentPurpose::Widerspruch, true);
    let payload = sent_payload(repo).await;
    assert!(payload.get("id").is_none());
    assert!(payload["data"].get("team").is_none());
}

#[tokio::test]
async fn event_without_objection_has_id_and_team() {
    let payload = sent_payload(FakeRepo::default()).await;
    assert!(payload.get("id").is_some());
    assert!(payload["data"].get("team").is_some());
}

#[tokio::test]
async fn event_after_declining_the_bar_still_has_id_and_team() {
    let repo = FakeRepo::default();
    repo.decide(ConsentPurpose::Statistik, false);
    let payload = sent_payload(repo).await;
    assert!(payload.get("id").is_some());
    assert!(payload["data"].get("team").is_some());
}

#[tokio::test]
async fn event_with_an_unreadable_store_has_no_id_and_no_team() {
    let repo = FakeRepo::default();
    repo.down.store(true, Ordering::SeqCst);
    let payload = sent_payload(repo).await;
    assert!(payload.get("id").is_none());
    assert!(payload["data"].get("team").is_none());
}
