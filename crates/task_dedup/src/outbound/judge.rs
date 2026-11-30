//! Duplicate judge adapters.

use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use agent::structured_output::{DynamicSchema, dynamic_structured_completion};
use agent::{AgentError, Message, PredefinedModel};
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::domain::models::JudgeResult;
use crate::domain::ports::TaskDuplicateJudge;

static DUPLICATE_JUDGE_SYSTEM_PROMPT: &str = r#"You judge whether two tasks are duplicates.

A duplicate means completing one task would substantially complete the other with no major additional decisions or work.

For product or software tasks, use this framework before deciding. Identify each task's concrete unit of work:
- user-visible outcome
- primary action or behavior
- object/entity being changed
- trigger or interaction
- required implementation area

Return true only when the tasks describe the same user-visible outcome and same primary behavior, even if worded differently.

Return false when tasks merely:
- mention the same product, feature area, app, or inspiration source
- affect the same entity but require different behaviors
- share keywords but have different user outcomes
- are part of the same larger project
- could both be implemented in the same screen but are separate deliverables

Example false case:
Task A: "Email separated by today, past 7 days, etc like superhuman"
Task B: "restore the superhuman j/k for emails"
Reason: false because Task A is time-based email grouping, while Task B is keyboard navigation through emails. They share the email feature area and Superhuman reference, but differ in outcome, behavior, interaction, and implementation area.

In the reason, briefly compare the concrete categories that matter most for the decision."#;

/// Failures closer together than this belong to one burst: the judge runs once
/// per candidate, so a missing key would otherwise warn on every candidate.
const FAILURE_BURST_GAP: Duration = Duration::from_secs(60);

/// Tells the first failure of a burst from the rest, so the warning is logged
/// once per burst.
#[derive(Default)]
struct FailureBursts {
    last_failure: Mutex<Option<Instant>>,
}

impl FailureBursts {
    /// Records a failure at `now`; true when it starts a new burst.
    fn starts_burst(&self, now: Instant) -> bool {
        let mut last_failure = self
            .last_failure
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        let starts_burst = last_failure
            .is_none_or(|previous| now.saturating_duration_since(previous) >= FAILURE_BURST_GAP);
        *last_failure = Some(now);

        starts_burst
    }
}

/// Why a model request failed, in words that carry no task text and no key.
fn failure_reason(error: &anyhow::Error) -> &'static str {
    match error.downcast_ref::<AgentError>() {
        Some(AgentError::ProviderNotConfigured(_)) => "the model's provider has no API key",
        Some(AgentError::EnvVar(_)) => "a required model API key is not set",
        _ => "the model request failed",
    }
}

/// Judge that decides duplicates via the agent structured completion path.
///
/// When the model call fails it defaults to *not* a duplicate, so an outage
/// can't fabricate matches. The first failure of a burst is logged as a
/// warning, so a deployment without the model's key is visible.
pub struct AgentDuplicateJudge {
    model: PredefinedModel,
    recorder: std::sync::Arc<dyn ai_usage::UsageRecorder>,
    failures: FailureBursts,
}

#[derive(Debug, Deserialize, Serialize)]
struct DuplicateJudgeOutput {
    is_duplicate: bool,
    reason: String,
}

impl AgentDuplicateJudge {
    /// Creates a new judge using the fast agent model.
    pub fn new(recorder: std::sync::Arc<dyn ai_usage::UsageRecorder>) -> Self {
        Self {
            model: PredefinedModel::Fast,
            recorder,
            failures: FailureBursts::default(),
        }
    }

    /// Creates a new judge with an explicit agent model.
    pub fn with_model(
        model: PredefinedModel,
        recorder: std::sync::Arc<dyn ai_usage::UsageRecorder>,
    ) -> Self {
        Self {
            model,
            recorder,
            failures: FailureBursts::default(),
        }
    }

    /// The not-a-duplicate answer for a failed judgement, warning on the first
    /// failure of a burst. `now` is when the failure happened.
    fn failed(&self, cause: &'static str, reason: &str, now: Instant) -> JudgeResult {
        if self.failures.starts_burst(now) {
            tracing::warn!(
                model = %self.model,
                cause,
                "duplicate judge unavailable; treating tasks as not duplicates"
            );
        }

        self.unavailable(reason)
    }

    fn unavailable(&self, reason: &str) -> JudgeResult {
        JudgeResult {
            is_duplicate: false,
            model: Some(self.model.to_string()),
            reason: Some(reason.to_string()),
        }
    }
}

#[async_trait]
impl TaskDuplicateJudge for AgentDuplicateJudge {
    async fn judge(&self, left: &str, right: &str) -> JudgeResult {
        let model_name = self.model.to_string();
        let prompt = format!("Task A:\n{left}\n\nTask B:\n{right}");
        let schema = DynamicSchema {
            name: "TaskDuplicateJudgeOutput".to_string(),
            description: Some(
                "Judgement for whether two task descriptions represent the same work.".to_string(),
            ),
            schema: json!({
                "type": "object",
                "additionalProperties": false,
                "required": ["is_duplicate", "reason"],
                "properties": {
                    "is_duplicate": {
                        "type": "boolean",
                        "description": "True only if completing one task would substantially complete the other."
                    },
                    "reason": {
                        "type": "string",
                        "description": "A concise reason for the judgement."
                    }
                }
            }),
        };

        let value = dynamic_structured_completion(
            self.model,
            DUPLICATE_JUDGE_SYSTEM_PROMPT,
            vec![Message::user(prompt)],
            schema,
            self.recorder.as_ref(),
            ai_usage::UsageContext::system(ai_usage::AiFeature::Automation),
        )
        .await;

        let value = match value {
            Ok(value) => value,
            Err(error) => {
                return self.failed(
                    failure_reason(&error),
                    "judge request failed; treated as not duplicate",
                    Instant::now(),
                );
            }
        };

        match serde_json::from_value::<DuplicateJudgeOutput>(value) {
            Ok(parsed) => JudgeResult {
                is_duplicate: parsed.is_duplicate,
                model: Some(model_name),
                reason: Some(parsed.reason),
            },
            Err(_) => self.failed(
                "the model answered in an unexpected format",
                "judge JSON parse failed; treated as not duplicate",
                Instant::now(),
            ),
        }
    }
}

/// Deterministic judge for tests: treats two tasks as duplicates when their
/// texts contain the same set of word tokens, ignoring order and case. Order
/// independence matters because a candidate's text is reconstructed by joining
/// its embedded fields, whose order is not guaranteed.
pub struct LocalDuplicateJudge;

/// Lowercased word tokens of `text`, sorted, for order-insensitive comparison.
fn token_bag(text: &str) -> Vec<String> {
    let mut tokens = text
        .split(|ch: char| !ch.is_alphanumeric())
        .filter(|token| !token.is_empty())
        .map(str::to_lowercase)
        .collect::<Vec<_>>();
    tokens.sort();
    tokens
}

impl LocalDuplicateJudge {
    /// Creates a local judge.
    pub fn new() -> Self {
        Self
    }
}

impl Default for LocalDuplicateJudge {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl TaskDuplicateJudge for LocalDuplicateJudge {
    async fn judge(&self, left: &str, right: &str) -> JudgeResult {
        JudgeResult {
            is_duplicate: token_bag(left) == token_bag(right),
            model: None,
            reason: Some("local token-bag judge".to_string()),
        }
    }
}

#[cfg(test)]
mod test;
