use crate::AgentError;
use crate::model::anthropic_prompt_layout::AnthropicPromptLayout;
use crate::model::router::*;
use crate::model::types::Model;
use crate::model::{PredefinedModel, ReasoningEffort};
use rig_core::providers::{anthropic, gemini, openai};

fn test_router() -> ModelRouter {
    test_router_with_openai_base("https://api.openai.com/v1")
}

fn test_router_with_openai_base(base_url: &str) -> ModelRouter {
    let anthropic = anthropic::Client::builder()
        .api_key("test-anthropic-key")
        .http_client(AnthropicPromptLayout::default())
        .build()
        .unwrap();
    let openai = openai::Client::builder()
        .api_key("test-openai-key")
        .base_url(base_url)
        .build()
        .unwrap();
    let compatible = openai::CompletionsClient::builder()
        .api_key("test-compatible-key")
        .base_url("http://localhost:11434/v1")
        .build()
        .unwrap();

    ModelRouter::new(anthropic, openai).with_openai_client("local", compatible)
}

#[test]
fn openai_provider_routes_to_responses() {
    let router = test_router();

    assert!(matches!(
        router.route("openai/gpt-5.5").unwrap(),
        RoutedModel::OpenAiResponses(_)
    ));
}

#[test]
fn unroutable_ids_fall_back_to_the_smart_model() {
    let router = test_router();

    // Ids stored before dynamic model routing (bare api names, semantic tier
    // names) and ids naming an unregistered provider are all unroutable. Each
    // must fail to route, then fall back to the known Smart model — and the
    // fallback must put the *bare* api id on the wire: a provider-qualified
    // `anthropic/...` string 404s on the Anthropic API.
    let unroutable = [
        "claude-opus-4-6", // bare api id of a retired model
        "claude-opus-4-8", // bare api id of a current model
        "smart",           // semantic tier name
        "",                // empty
        "unregistered-provider/some-model",
    ];

    let smart = Model::from(PredefinedModel::Smart);
    for id in unroutable {
        assert!(router.route(id).is_err(), "`{id}` should not route");

        let RoutedModel::Anthropic(fallback) = router.route_or_default(id).unwrap() else {
            panic!("`{id}` fallback should be native Anthropic");
        };
        let wire_id = fallback.completion().model;
        assert_eq!(
            wire_id,
            smart.name(),
            "`{id}` must fall back to the Smart model's bare api id, got `{wire_id}`"
        );
    }
}

#[test]
fn registered_openai_compatible_provider_routes_to_chat_completions() {
    let router = test_router();

    assert!(matches!(
        router.route("local/llama-3.3-70b").unwrap(),
        RoutedModel::OpenAiChatCompletions(_)
    ));
}

#[test]
fn removed_provider_is_not_registered() {
    let router = ModelRouter::from_keys(keys()).unwrap();
    assert!(matches!(
        router.route("fireworks/kimi-k3"),
        Err(AgentError::UnknownModel(_))
    ));
}

#[test]
fn background_inference_requires_an_openai_gateway_and_an_openai_model() {
    let model = "openai/gpt-5.4-mini";
    let gateway_url = "https://gateway.example.invalid/v1";
    let plaintext_url = "http://gateway.example.invalid/v1";
    let nonstandard_port_url = "https://gateway.example.invalid:8443/v1";
    let direct = test_router();
    let empty_config = test_router().with_openai_gateway_url(Some(""));
    let plaintext_gateway =
        test_router_with_openai_base(plaintext_url).with_openai_gateway_url(Some(plaintext_url));
    let nonstandard_port = test_router_with_openai_base(nonstandard_port_url)
        .with_openai_gateway_url(Some(nonstandard_port_url));
    let gateway =
        test_router_with_openai_base(gateway_url).with_openai_gateway_url(Some(gateway_url));
    let other_provider = test_router_with_openai_base("https://other.example.invalid/v1")
        .with_openai_gateway_url(Some(gateway_url));
    let misleading_host =
        test_router_with_openai_base("https://gateway.example.invalid.example.org/v1")
            .with_openai_gateway_url(Some(gateway_url));

    assert!(direct.route_openai_gateway(model).is_err());
    assert!(empty_config.route_openai_gateway(model).is_err());
    assert!(plaintext_gateway.route_openai_gateway(model).is_err());
    assert!(nonstandard_port.route_openai_gateway(model).is_err());
    assert!(other_provider.route_openai_gateway(model).is_err());
    assert!(misleading_host.route_openai_gateway(model).is_err());
    assert!(gateway.route_openai_gateway("fireworks/bait").is_err());
    assert!(matches!(
        gateway.route_openai_gateway(model),
        Ok(RoutedModel::OpenAiResponses(_))
    ));
}

#[test]
fn google_provider_routes_to_native_gemini() {
    let router = test_router().with_gemini_client(
        gemini::Client::builder()
            .api_key("test-google-key")
            .build()
            .unwrap(),
    );

    let routed = router.route("google/gemini-3.8-flash").unwrap();
    assert!(matches!(routed, RoutedModel::Gemini(_)));
    assert_eq!(routed.provider(), "google");
    assert_eq!(routed.model_name(), "gemini-3.8-flash");
}

#[test]
fn google_provider_without_a_client_is_unroutable() {
    assert!(test_router().route("google/gemini-3.8-flash").is_err());
}

#[test]
fn selected_effort_is_mapped_to_each_provider_request_shape() {
    let router = test_router();

    let RoutedModel::Anthropic(anthropic) = router.route("anthropic/claude-sonnet-5-5").unwrap()
    else {
        panic!("sonnet should use the native Anthropic client");
    };
    let params = anthropic
        .thinking_params(Some(ReasoningEffort::Low))
        .expect("sonnet supports thinking and effort");
    assert_eq!(params["thinking"]["type"], "adaptive");
    assert_eq!(params["output_config"]["effort"], "low");

    let RoutedModel::OpenAiResponses(openai) = router.route("openai/gpt-5.5").unwrap() else {
        panic!("GPT-5.5 should use OpenAI Responses");
    };
    let params = openai
        .thinking_params(Some(ReasoningEffort::Medium))
        .expect("GPT-5.5 supports reasoning effort");
    assert_eq!(params["reasoning"]["effort"], "medium");
}

#[test]
fn unsupported_anthropic_models_do_not_receive_effort() {
    let router = test_router();
    let RoutedModel::Anthropic(haiku) = router.route("anthropic/claude-haiku-4-5").unwrap() else {
        panic!("haiku should use the native Anthropic client");
    };

    let params = haiku
        .thinking_params(Some(ReasoningEffort::Low))
        .expect("haiku retains its thinking configuration");
    assert!(params.get("output_config").is_none());
}

#[test]
fn haiku_5_uses_adaptive_thinking_and_haiku_4_keeps_a_budget() {
    let router = test_router();
    let RoutedModel::Anthropic(haiku5) = router.route("anthropic/claude-haiku-5-5").unwrap() else {
        panic!("haiku 5.5 should use the native Anthropic client");
    };
    let params = haiku5.thinking_params(None).expect("haiku 5.5 thinks");
    assert_eq!(params["thinking"]["type"], "adaptive");
    assert!(params["thinking"].get("budget_tokens").is_none());

    let RoutedModel::Anthropic(haiku4) = router.route("anthropic/claude-haiku-4-5").unwrap() else {
        panic!("haiku 4.5 should use the native Anthropic client");
    };
    let params = haiku4.thinking_params(None).expect("haiku 4.5 thinks");
    assert_eq!(params["thinking"]["type"], "enabled");
    assert_eq!(params["thinking"]["budget_tokens"], 10_000);
}

#[test]
fn native_effort_profiles_preserve_defaults_and_provider_boundaries() {
    let router = test_router();
    let RoutedModel::OpenAiResponses(mini) = router.route("openai/gpt-5-mini").unwrap() else {
        panic!("Responses");
    };
    assert_eq!(
        mini.thinking_params(Some(ReasoningEffort::Default))
            .unwrap()["reasoning"]["effort"],
        "low"
    );
    assert_eq!(
        mini.thinking_params(Some(ReasoningEffort::Minimal))
            .unwrap()["reasoning"]["effort"],
        "minimal"
    );
    assert!(ReasoningEffort::supported("compatible/gpt-5-mini").is_empty());
    assert!(ReasoningEffort::supported("anthropic/claude-haiku-4-5").is_empty());
    // Retired Anthropic ids are no longer offered, so they advertise no effort.
    assert!(ReasoningEffort::supported("anthropic/claude-sonnet-5").is_empty());
    assert!(ReasoningEffort::supported("anthropic/claude-opus-5").is_empty());
    assert!(ReasoningEffort::supported("openai/unknown").is_empty());
    for model in [
        "anthropic/claude-sonnet-5-5",
        "anthropic/claude-opus-5-5",
        "openai/gpt-5.5",
        "openai/gpt-5-mini",
        "openai/gpt-6.2-sol",
        "openai/gpt-6-luna",
        "anthropic/claude-haiku-5-5",
        "openai/gpt-6-astra",
    ] {
        assert!(!ReasoningEffort::supported(model).is_empty(), "{model}");
        for effort in ReasoningEffort::supported(model) {
            let params = match router.route(model).unwrap() {
                RoutedModel::Anthropic(model) => model.thinking_params(Some(*effort)).unwrap(),
                RoutedModel::OpenAiResponses(model) => {
                    model.thinking_params(Some(*effort)).unwrap()
                }
                _ => panic!("native model"),
            };
            if *effort != ReasoningEffort::Default {
                let actual = if model.starts_with("anthropic/") {
                    &params["output_config"]["effort"]
                } else {
                    &params["reasoning"]["effort"]
                };
                assert_eq!(actual, effort.as_str(), "{model}");
            } else if model.starts_with("anthropic/") {
                assert!(params.get("output_config").is_none());
            }
        }
    }
}

#[test]
fn google_fallback_serves_google_ids_with_anthropic() {
    let router = test_router()
        .with_google_fallback("anthropic/claude-haiku-5-5")
        .unwrap();

    let RoutedModel::Anthropic(model) = router.route("google/gemini-3.8-flash").unwrap() else {
        panic!("google id should route to Anthropic when a fallback is set");
    };
    assert_eq!(model.completion().model, "claude-haiku-5-5");
}

#[test]
fn google_fallback_rejects_non_anthropic_ids() {
    assert!(
        test_router()
            .with_google_fallback("google/gemini-3.8-flash")
            .is_err()
    );
    assert!(test_router().with_google_fallback("haiku").is_err());
}

#[test]
fn brief_structured_answers_lower_only_gemini_thinking() {
    use crate::structured_output::CompletionThinking;
    let gemini = gemini::Client::builder()
        .api_key("test-gemini-key")
        .build()
        .unwrap();
    let router = test_router().with_gemini_client(gemini);
    let params = |model: &str, thinking: CompletionThinking| {
        thinking.params_for(&router.route_or_default(model).unwrap())
    };
    assert_eq!(
        params("google/gemini-3.8-flash", CompletionThinking::Low),
        Some(serde_json::json!({
            "generationConfig": { "thinkingConfig": { "thinkingLevel": "low" } }
        }))
    );
    assert_eq!(
        params("google/gemini-3.8-flash", CompletionThinking::Default),
        None
    );
    assert_eq!(
        params("anthropic/claude-sonnet-5-5", CompletionThinking::Low),
        None
    );
}

fn keys() -> ProviderKeys<'static> {
    ProviderKeys {
        anthropic: "test-anthropic-key",
        openai: "test-openai-key",
        cerebras: Some("test-cerebras-key"),
        google: Some("test-google-key"),
        google_fallback: None,
    }
}

#[test]
fn router_with_every_key_serves_every_provider() {
    let router = ModelRouter::from_keys(keys()).unwrap();

    assert!(matches!(
        router.route("anthropic/claude-sonnet-5-5"),
        Ok(RoutedModel::Anthropic(_))
    ));
    assert!(matches!(
        router.route("openai/gpt-5.5"),
        Ok(RoutedModel::OpenAiResponses(_))
    ));
    assert!(matches!(
        router.route("cerebras/gpt-oss-120b"),
        Ok(RoutedModel::OpenAiChatCompletions(_))
    ));
    assert!(matches!(
        router.route("google/gemini-3.8-flash"),
        Ok(RoutedModel::Gemini(_))
    ));
}

#[test]
fn cerebras_placeholders_do_not_register_the_provider() {
    for placeholder in ["local-cerebras-key", "unused-cerebras-key"] {
        let router = ModelRouter::from_keys(ProviderKeys {
            cerebras: Some(placeholder),
            ..keys()
        })
        .unwrap();
        assert!(matches!(
            router.route("cerebras/gpt-oss-120b"),
            Err(AgentError::ProviderNotConfigured(_))
        ));
    }
}

#[test]
fn a_missing_or_blank_optional_key_leaves_only_its_provider_unrouted() {
    let cerebras_ids = ["cerebras/gpt-oss-120b"];
    let google_ids = ["google/gemini-3.8-flash"];

    for blank in [None, Some(""), Some("  \n")] {
        let without_cerebras = ModelRouter::from_keys(ProviderKeys {
            cerebras: blank,
            ..keys()
        })
        .unwrap();
        let without_google = ModelRouter::from_keys(ProviderKeys {
            google: blank,
            ..keys()
        })
        .unwrap();

        for id in cerebras_ids {
            assert!(matches!(
                without_cerebras.route(id),
                Err(AgentError::ProviderNotConfigured(_))
            ));
            assert!(without_google.route(id).is_ok());
        }
        for id in google_ids {
            assert!(matches!(
                without_google.route(id),
                Err(AgentError::ProviderNotConfigured(_))
            ));
            assert!(without_cerebras.route(id).is_ok());
        }
    }
}

#[test]
fn router_builds_with_only_the_required_keys() {
    let router = ModelRouter::from_keys(ProviderKeys {
        cerebras: None,
        google: None,
        ..keys()
    })
    .unwrap();

    assert!(router.route("anthropic/claude-sonnet-5-5").is_ok());
    assert!(router.route("openai/gpt-5.5").is_ok());
}

#[test]
fn a_missing_required_key_fails_the_build() {
    for (anthropic, openai) in [("", "test-openai-key"), ("test-anthropic-key", "  ")] {
        let built = ModelRouter::from_keys(ProviderKeys {
            anthropic,
            openai,
            ..keys()
        });

        assert!(built.is_err(), "anthropic `{anthropic}`, openai `{openai}`");
    }
}

#[test]
fn an_unconfigured_provider_is_never_rerouted_to_another_one() {
    let router = ModelRouter::from_keys(ProviderKeys {
        cerebras: None,
        google: None,
        ..keys()
    })
    .unwrap();

    for id in ["cerebras/gpt-oss-120b", "google/gemini-3.8-flash"] {
        assert!(
            matches!(
                router.route_or_default(id),
                Err(AgentError::ProviderNotConfigured(_))
            ),
            "`{id}` must fail, not fall back"
        );
    }

    // An id no provider claims still falls back, as before.
    assert!(matches!(
        router.route_or_default("unregistered-provider/some-model"),
        Ok(RoutedModel::Anthropic(_))
    ));
}

#[test]
fn google_ids_use_the_anthropic_fallback_without_a_google_key() {
    let router = ModelRouter::from_keys(ProviderKeys {
        google: None,
        google_fallback: Some("anthropic/claude-haiku-5-5"),
        ..keys()
    })
    .unwrap();

    let RoutedModel::Anthropic(routed) = router.route("google/gemini-3.8-flash").unwrap() else {
        panic!("google ids should be served by the configured Anthropic fallback");
    };
    assert_eq!(routed.completion().model, "claude-haiku-5-5");
}

#[test]
fn an_invalid_google_fallback_fails_the_build() {
    let built = ModelRouter::from_keys(ProviderKeys {
        google: None,
        google_fallback: Some("openai/gpt-5.5"),
        ..keys()
    });

    assert!(built.is_err());
}

#[test]
fn haiku_5_5_thinks_adaptively_and_takes_effort() {
    let router = test_router();
    let RoutedModel::Anthropic(haiku) = router.route("anthropic/claude-haiku-5-5").unwrap() else {
        panic!("haiku should use the native Anthropic client");
    };
    let params = haiku
        .thinking_params(Some(ReasoningEffort::Low))
        .expect("Haiku 5.5 supports thinking and effort");
    assert_eq!(params["thinking"]["type"], "adaptive");
    assert!(params["thinking"].get("budget_tokens").is_none());
    assert_eq!(params["output_config"]["effort"], "low");
}

#[test]
fn luna_defaults_to_low_effort_like_the_mini_it_replaces() {
    let router = test_router();
    let RoutedModel::OpenAiResponses(luna) = router.route("openai/gpt-6-luna").unwrap() else {
        panic!("GPT-6 Luna should use OpenAI Responses");
    };
    assert_eq!(
        luna.thinking_params(Some(ReasoningEffort::Default))
            .unwrap()["reasoning"]["effort"],
        "low"
    );
    assert_eq!(
        luna.thinking_params(Some(ReasoningEffort::None)).unwrap()["reasoning"]["effort"],
        "none"
    );
    let RoutedModel::OpenAiResponses(sol) = router.route("openai/gpt-6.2-sol").unwrap() else {
        panic!("GPT-6.2 Sol should use OpenAI Responses");
    };
    // GPT-6.2 Sol rejects `none`, so it is never sent.
    assert_eq!(
        sol.thinking_params(Some(ReasoningEffort::None)).unwrap()["reasoning"]["effort"],
        "high"
    );
}
