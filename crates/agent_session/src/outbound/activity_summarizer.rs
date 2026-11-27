//! Gateway-backed activity summaries: the live status line over a running
//! session's tool calls.
//!
//! A failed or rate-limited call degrades to no line: viewers keep the label
//! their client derives from the fold itself, and the next call retries.

use crate::domain::activity_summary::{ActivityDigest, ActivitySummarizer};
use agent::complete_with_openai_gateway;
use ai_usage::{UsageContext, UsageRecorder};
use std::sync::Arc;

/// A small model for short status text on the interactive path.
const ACTIVITY_SUMMARY_MODEL: &str = "openai/gpt-5.4-mini";
const ACTIVITY_SUMMARY_SYSTEM_PROMPT: &str = include_str!("activity_summarizer_prompt.md");
/// Longest line kept, in characters; the prompt asks for far less.
const MAX_SUMMARY_CHARS: usize = 60;

/// Summarizes with [`ACTIVITY_SUMMARY_MODEL`], recording usage through `recorder`.
#[derive(Clone)]
pub struct GatewayActivitySummarizer {
    recorder: Arc<dyn UsageRecorder>,
}

impl GatewayActivitySummarizer {
    /// Build a summarizer that records model usage through `recorder`.
    #[must_use]
    pub fn new(recorder: Arc<dyn UsageRecorder>) -> Self {
        Self { recorder }
    }
}

impl ActivitySummarizer for GatewayActivitySummarizer {
    #[tracing::instrument(
        name = "agent.session.activity_summary.complete",
        skip_all,
        err,
        fields(gen_ai.request.model = ACTIVITY_SUMMARY_MODEL)
    )]
    async fn summarize(
        &self,
        usage: UsageContext,
        previous: Option<&str>,
        digest: &ActivityDigest,
    ) -> Result<Option<String>, rootcause::Report> {
        let input = serde_json::json!({
            "previous": previous,
            "steps": digest.steps,
        });
        let response = complete_with_openai_gateway(
            ACTIVITY_SUMMARY_MODEL,
            ACTIVITY_SUMMARY_SYSTEM_PROMPT,
            &input.to_string(),
            24,
            None,
            self.recorder.as_ref(),
            usage,
        )
        .await
        .map_err(|error| rootcause::report!(error))?;
        Ok(clean_summary(&response))
    }
}

fn clean_summary(raw: &str) -> Option<String> {
    let line = raw.lines().find(|line| !line.trim().is_empty())?;
    let line = line.trim().trim_matches(['"', '\'']).trim();
    // The line is a status, not a tally: a trailing count the model adds goes.
    let line = lazy_regex::regex_replace!(r"\s*\(\d+\)\s*(…|\.\.\.)?$", line, "$1");
    if !line.chars().any(char::is_alphanumeric) {
        return None;
    }

    Some(line.chars().take(MAX_SUMMARY_CHARS).collect())
}

#[cfg(test)]
mod test;
