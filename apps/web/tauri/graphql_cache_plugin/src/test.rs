use super::{CacheLifecycle, CacheState, EngineHandle, InitializedCache, MutationSettledEvent};
use serde_json::json;
use std::time::{Duration, Instant};

#[test]
fn permanent_settlement_preserves_optional_domain_code_on_the_native_wire() {
    for code in [None, Some("DRAFT_ALREADY_SENT"), Some("INTERNAL")] {
        let event = MutationSettledEvent {
            transaction_id: "1".into(),
            mutation_uuid: Some("draft-handle".into()),
            status: "permanently-failed",
            error: Some("server rejected draft".into()),
            error_code: code.map(str::to_owned),
            replacement_transaction_id: None,
        };
        let mut expected = json!({
            "transactionId": "1", "mutationUuid": "draft-handle",
            "status": "permanently-failed", "error": "server rejected draft",
        });
        if let Some(code) = code {
            expected["errorCode"] = json!(code);
        }
        assert_eq!(serde_json::to_value(event).unwrap(), expected);
    }
}

#[test]
fn shutdown_waits_until_the_deadline_when_a_command_retains_the_engine() {
    let storage = cache_turso::TursoStorage::open_in_memory("scope-1").unwrap();
    let in_flight = EngineHandle::new(storage, None);
    let state = CacheState::default();
    *state.0.lock().unwrap() = CacheLifecycle::Running(Some(InitializedCache {
        scope: "scope-1".into(),
        handle: in_flight.clone(),
    }));

    let timeout = Duration::from_millis(25);
    let started = Instant::now();
    let result = state.shutdown_within(timeout);
    let elapsed = started.elapsed();

    assert_eq!(
        result.unwrap_err(),
        "graphql cache still has active command handles"
    );
    assert!(elapsed >= timeout, "shutdown gave up early");
    assert!(pollster::block_on(in_flight.current_storage_generation()).is_ok());
}
