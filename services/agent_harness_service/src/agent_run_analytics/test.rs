use agent_fold::domain::model::TurnId;
use agent_runtime_protocol::domain::action::AgentActionId;
use agent_session::domain::events::{
    InFlightTurnSummary, SessionIdentity, SessionOpenedMetadata, SessionStoppedMetadata,
    TurnEndedMetadata, TurnStartedMetadata,
};
use bots::domain::models::BotId;
use macro_user_id::{cowlike::CowLike, user_id::MacroUserIdStr};

use super::*;

fn owner() -> MacroUserIdStr<'static> {
    MacroUserIdStr::parse_from_str("macro|owner@example.com")
        .expect("valid user id")
        .into_owned()
}

fn identity() -> SessionIdentity {
    SessionIdentity {
        session_id: AgentSessionId::TEST_A,
        session_name: "Private plan for the merger".to_owned(),
        bot_id: BotId::TEST_A,
        bot_name: "Coder".to_owned(),
        owner_id: owner(),
        origin: None,
        audience: vec![owner()],
        source: agent_session::domain::model::SessionSource::User,
    }
}

fn opened(model: &str) -> AgentSessionLifecycleEvent {
    AgentSessionLifecycleEvent::Opened(SessionOpenedMetadata {
        identity: identity(),
        model: model.to_owned(),
        harness: "claude_code".to_owned(),
    })
}

fn started() -> AgentSessionLifecycleEvent {
    AgentSessionLifecycleEvent::TurnStarted(TurnStartedMetadata {
        identity: identity(),
        turn: TurnId(0),
        action_id: AgentActionId::mint(),
        actor: Some(owner()),
        announcement_message_id: None,
    })
}

fn ended(stop_reason: &str) -> AgentSessionLifecycleEvent {
    AgentSessionLifecycleEvent::TurnEnded(TurnEndedMetadata {
        identity: identity(),
        turn: TurnId(0),
        action_id: AgentActionId::mint(),
        actor: Some(owner()),
        announcement_message_id: None,
        stop_reason: stop_reason.to_owned(),
        queued_remaining: 0,
    })
}

#[test]
fn a_started_turn_carries_only_the_model_family() {
    let tracker = AgentRunTracker::default();
    assert_eq!(tracker.observe(&opened("claude-opus-5-5")), None);
    let event = tracker.observe(&started()).expect("an event");
    assert_eq!(event.name, "agent_run_started");
    assert_eq!(
        event.details,
        vec![UsageDetail::Model(UsageModelFamily::Reasoning)]
    );
}

#[test]
fn a_finished_turn_carries_duration_and_outcome_and_no_class_on_success() {
    let tracker = AgentRunTracker::default();
    tracker.observe(&opened("claude-haiku-5-5"));
    tracker.observe(&started());
    let event = tracker.observe(&ended("end_turn")).expect("an event");
    assert_eq!(event.name, "agent_run_finished");
    assert_eq!(
        event.details,
        vec![
            UsageDetail::Model(UsageModelFamily::Fast),
            UsageDetail::Duration(UsageDuration::Under100Ms),
            UsageDetail::Outcome(UsageOutcome::Success),
        ]
    );
}

#[test]
fn an_error_stop_reason_becomes_a_failure_with_a_class() {
    let tracker = AgentRunTracker::default();
    let event = tracker.observe(&ended("error")).expect("an event");
    assert_eq!(
        event.details,
        vec![
            UsageDetail::Model(UsageModelFamily::Unknown),
            UsageDetail::Outcome(UsageOutcome::Failure),
            UsageDetail::ErrorClass(UsageErrorClass::ModelError),
        ]
    );
}

#[test]
fn a_stop_during_a_turn_is_a_failed_run_and_forgets_the_session() {
    let tracker = AgentRunTracker::default();
    tracker.observe(&opened("claude-sonnet-5-5"));
    tracker.observe(&started());
    let stopped = AgentSessionLifecycleEvent::Stopped(SessionStoppedMetadata {
        identity: identity(),
        reason: "transport lost for secret-person".to_owned(),
        turn_in_flight: Some(InFlightTurnSummary {
            turn: TurnId(0),
            action_id: AgentActionId::mint(),
            actor: None,
            announcement_message_id: None,
        }),
    });
    let event = tracker.observe(&stopped).expect("an event");
    assert!(
        event
            .details
            .contains(&UsageDetail::Outcome(UsageOutcome::Failure))
    );
    assert!(tracker.sessions.lock().expect("lock").is_empty());
}

#[test]
fn no_detail_can_carry_names_prompts_or_reasons() {
    let tracker = AgentRunTracker::default();
    tracker.observe(&opened("some-private-model-name"));
    let event = tracker
        .observe(&ended("free text with secret-person"))
        .expect("an event");
    let shown = format!("{:?}", event.details);
    assert!(!shown.contains("secret-person"));
    assert!(!shown.contains("private"));
    assert!(!shown.contains("merger"));
}

#[test]
fn a_turn_of_a_session_opened_before_a_restart_still_has_a_duration() {
    let tracker = AgentRunTracker::default();
    let started_event = tracker.observe(&started()).expect("an event");
    assert_eq!(
        started_event.details,
        vec![UsageDetail::Model(UsageModelFamily::Unknown)]
    );
    let event = tracker.observe(&ended("end_turn")).expect("an event");
    assert!(
        event
            .details
            .contains(&UsageDetail::Duration(UsageDuration::Under100Ms))
    );
}
