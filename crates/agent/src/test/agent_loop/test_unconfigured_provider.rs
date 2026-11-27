//! A model whose provider has no key in this deployment fails the turn. It
//! never runs on another provider, which would send the prompt to a vendor the
//! caller did not choose.

use super::test_prompt_cache::{ScriptedProvider, run_session, text_response};
use crate::AgentError;

#[tokio::test]
async fn unconfigured_provider_fails_the_turn_and_sends_nothing() {
    // The scripted transport would answer a request on any provider, so an
    // empty request log shows nothing was sent.
    let transport = ScriptedProvider::new([text_response("this must not be asked for")]);

    let (bodies, collected) = run_session(
        &transport,
        "cerebras/gpt-oss-120b",
        crate::SystemPrompt::default(),
        "private task text",
    )
    .await;

    assert!(bodies.is_empty(), "sent {bodies:?}");
    assert!(
        matches!(
            collected.error,
            Some(AgentError::ProviderNotConfigured(ref model)) if model == "cerebras/gpt-oss-120b"
        ),
        "{:?}",
        collected.error
    );
}

#[tokio::test]
async fn unknown_provider_still_runs_on_the_default_model() {
    let transport = ScriptedProvider::new([text_response("answered")]);

    let (bodies, collected) = run_session(
        &transport,
        "unregistered-provider/some-model",
        crate::SystemPrompt::default(),
        "hello",
    )
    .await;

    assert_eq!(bodies.len(), 1);
    assert!(collected.error.is_none(), "{:?}", collected.error);
}
