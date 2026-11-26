#![cfg(feature = "analytics")]

use std::io::Error;
use std::sync::{
    Arc,
    atomic::{AtomicBool, Ordering},
};

use analytics_client::{AnalyticsClient, AnalyticsClientConfig, UmamiConfig, UsageEvent};
use macro_env::Environment;
use macro_user_id::user_id::MacroUserIdStr;
use user_consent::domain::models::{ConsentDecision, ConsentPurpose, PurposeState};
use user_consent::domain::ports::UserConsentRepo;
use user_consent::objection_lookup::ObjectionLookup;
use wiremock::{
    Mock, MockServer, ResponseTemplate,
    matchers::{method, path},
};

struct ConsentStore {
    unavailable: Arc<AtomicBool>,
}

impl UserConsentRepo for ConsentStore {
    type Err = Error;

    async fn latest(
        &self,
        _: &str,
        purpose: ConsentPurpose,
    ) -> Result<Option<PurposeState>, Error> {
        assert!(matches!(purpose, ConsentPurpose::Widerspruch));
        if self.unavailable.load(Ordering::SeqCst) {
            return Err(Error::other("consent store unavailable"));
        }
        Ok(None)
    }

    async fn user_exists(&self, _: &MacroUserIdStr<'_>) -> Result<bool, Error> {
        Err(Error::other("unexpected user lookup"))
    }

    async fn append(&self, _: &MacroUserIdStr<'_>, _: &ConsentDecision) -> Result<(), Error> {
        Err(Error::other("unexpected consent write"))
    }

    async fn purge_ended(&self, _: i32) -> Result<u64, Error> {
        Err(Error::other("unexpected consent purge"))
    }
}

#[tokio::test]
async fn events_omit_identifiers_after_a_store_failure_even_with_a_cached_answer() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/api/send"))
        .respond_with(ResponseTemplate::new(200))
        .expect(3)
        .mount(&server)
        .await;

    let unavailable = Arc::new(AtomicBool::new(false));
    let umami = UmamiConfig::from_optional(
        Some(&server.uri()),
        Some("test-site"),
        Some("an"),
        Some("test-user-key"),
        Some("test-team-key"),
        None,
        Environment::Local,
        Arc::new(ObjectionLookup::new(ConsentStore {
            unavailable: unavailable.clone(),
        })),
    )
    .expect("enable Umami with identifiers");
    let analytics = AnalyticsClient::new(AnalyticsClientConfig {
        umami: Some(umami),
        ..Default::default()
    });
    let cached_user =
        UsageEvent::new("team_join", Some("macro|cached@example.test")).team(Some("test-team"));
    let uncached_user =
        UsageEvent::new("team_join", Some("macro|uncached@example.test")).team(Some("test-team"));

    analytics
        .track_umami(&cached_user)
        .await
        .expect("send before outage");
    unavailable.store(true, Ordering::SeqCst);
    analytics
        .track_umami(&uncached_user)
        .await
        .expect("send during outage for uncached user");
    analytics
        .track_umami(&cached_user)
        .await
        .expect("send during outage for cached user");

    let requests = server
        .received_requests()
        .await
        .expect("capture the requests");
    assert_eq!(requests.len(), 3);
    let sent_identifiers: Vec<_> = requests
        .iter()
        .map(|request| {
            let body: serde_json::Value =
                serde_json::from_slice(&request.body).expect("Umami JSON");
            let payload = body
                .get("payload")
                .and_then(serde_json::Value::as_object)
                .expect("Umami payload");
            let data = payload
                .get("data")
                .and_then(serde_json::Value::as_object)
                .expect("event data");
            assert_eq!(
                payload.get("name").and_then(serde_json::Value::as_str),
                Some("team_join")
            );
            (payload.contains_key("id"), data.contains_key("team"))
        })
        .collect();
    assert_eq!(
        sent_identifiers,
        [(true, true), (false, false), (false, false)],
        "presence of (id, team) before outage, after failed lookup, and after reusing the cache"
    );
}
