//! Usage events for agent runs: `agent_run_started` when a turn is handed to
//! the runtime and `agent_run_finished` when it ends, taken from the session
//! lifecycle facts. Only the model family, a duration bucket, the outcome and
//! a fixed error class leave; never a prompt, a name, a session id or the
//! agent's answer.

#[cfg(test)]
mod test;

use std::{collections::HashMap, future::Future, pin::Pin, sync::Mutex, time::Instant};

use agent_session::domain::events::AgentSessionLifecycleEvent;
use agent_session::domain::model::AgentSessionId;
use agent_session::domain::ports::AgentSessionLifecyclePublisher;
use analytics_client::{
    UsageDetail, UsageDuration, UsageErrorClass, UsageModelFamily, UsageOutcome,
};
use macro_user_id::user_id::MacroUserIdStr;

use crate::product_analytics::ProductAnalytics;

/// Most sessions remembered at once; past it new ones are not tracked rather
/// than growing memory.
const MAX_TRACKED_SESSIONS: usize = 50_000;

/// A usage event to send: who, which, with what details.
#[derive(Debug, PartialEq)]
pub(crate) struct AgentRunEvent {
    pub owner: MacroUserIdStr<'static>,
    pub name: &'static str,
    pub details: Vec<UsageDetail>,
}

#[derive(Default)]
struct SessionRun {
    model: Option<UsageModelFamily>,
    turn_started: Option<Instant>,
}

/// Turns lifecycle facts into agent run events, remembering per session the
/// model family and when the running turn started.
#[derive(Default)]
pub(crate) struct AgentRunTracker {
    sessions: Mutex<HashMap<AgentSessionId, SessionRun>>,
}

impl AgentRunTracker {
    /// The usage event `event` warrants, if any.
    pub(crate) fn observe(&self, event: &AgentSessionLifecycleEvent) -> Option<AgentRunEvent> {
        let Ok(mut sessions) = self.sessions.lock() else {
            return None;
        };
        let session_id = event.session_id();
        let owner = event.identity().owner_id.clone();
        match event {
            AgentSessionLifecycleEvent::Opened(opened) => {
                if sessions.len() < MAX_TRACKED_SESSIONS {
                    sessions.insert(
                        session_id,
                        SessionRun {
                            model: Some(UsageModelFamily::from_model_id(&opened.model)),
                            turn_started: None,
                        },
                    );
                }
                None
            }
            AgentSessionLifecycleEvent::TurnStarted(_) => {
                // A session opened before this process started has no entry;
                // track it from its first turn so the end still has a duration.
                // Its model family is `Unknown` (only `Opened` names the model).
                let tracked =
                    sessions.len() < MAX_TRACKED_SESSIONS || sessions.contains_key(&session_id);
                let run = tracked.then(|| sessions.entry(session_id).or_default());
                let model = run
                    .as_deref()
                    .and_then(|run| run.model)
                    .unwrap_or(UsageModelFamily::Unknown);
                if let Some(run) = run {
                    run.turn_started = Some(Instant::now());
                }
                Some(AgentRunEvent {
                    owner,
                    name: "agent_run_started",
                    details: vec![UsageDetail::Model(model)],
                })
            }
            AgentSessionLifecycleEvent::TurnEnded(ended) => {
                let run = sessions.get_mut(&session_id);
                let model = run.as_deref().and_then(|run| run.model);
                let started = run.and_then(|run| run.turn_started.take());
                let class = UsageErrorClass::from_stop_reason(&ended.stop_reason);
                Some(finished(owner, model, started, class))
            }
            AgentSessionLifecycleEvent::Stopped(stopped) => {
                let run = sessions.remove(&session_id);
                // A turn cut off by the stop is a failed run.
                stopped.turn_in_flight.as_ref()?;
                let model = run.as_ref().and_then(|run| run.model);
                let started = run.and_then(|run| run.turn_started);
                Some(finished(
                    owner,
                    model,
                    started,
                    Some(UsageErrorClass::Other),
                ))
            }
            AgentSessionLifecycleEvent::Deleted(_) => {
                sessions.remove(&session_id);
                None
            }
            AgentSessionLifecycleEvent::CommandRejected(_)
            | AgentSessionLifecycleEvent::Settled(_)
            | AgentSessionLifecycleEvent::WaitingForInput(_)
            | AgentSessionLifecycleEvent::InputReceived(_)
            | AgentSessionLifecycleEvent::Mentioned(_)
            | AgentSessionLifecycleEvent::Renamed(_) => None,
        }
    }
}

fn finished(
    owner: MacroUserIdStr<'static>,
    model: Option<UsageModelFamily>,
    started: Option<Instant>,
    class: Option<UsageErrorClass>,
) -> AgentRunEvent {
    let mut details = vec![UsageDetail::Model(
        model.unwrap_or(UsageModelFamily::Unknown),
    )];
    details.extend(
        started
            .map(|at| UsageDetail::Duration(UsageDuration::from_millis(at.elapsed().as_millis()))),
    );
    details.push(UsageDetail::Outcome(if class.is_some() {
        UsageOutcome::Failure
    } else {
        UsageOutcome::Success
    }));
    details.extend(class.map(UsageDetail::ErrorClass));
    AgentRunEvent {
        owner,
        name: "agent_run_finished",
        details,
    }
}

/// An [`AgentSessionLifecyclePublisher`] that forwards every fact to `inner`
/// and sends the matching usage event in the background.
pub(crate) struct AgentRunAnalytics<Inner> {
    inner: Inner,
    analytics: ProductAnalytics,
    tracker: AgentRunTracker,
}

impl<Inner> AgentRunAnalytics<Inner> {
    pub(crate) fn new(inner: Inner, analytics: ProductAnalytics) -> Self {
        Self {
            inner,
            analytics,
            tracker: AgentRunTracker::default(),
        }
    }
}

impl<Inner: AgentSessionLifecyclePublisher> AgentSessionLifecyclePublisher
    for AgentRunAnalytics<Inner>
{
    fn publish(
        &self,
        event: AgentSessionLifecycleEvent,
    ) -> Pin<Box<dyn Future<Output = ()> + Send + '_>> {
        if self.analytics.is_enabled()
            && let Some(run) = self.tracker.observe(&event)
        {
            self.analytics.track_with_usage(
                run.owner,
                run.name,
                serde_json::Map::new(),
                run.details,
            );
        }
        self.inner.publish(event)
    }
}
