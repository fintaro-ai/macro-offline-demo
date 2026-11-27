use super::model_config_options;
use agent_fold::domain::model_selection::model_selection;

#[test]
fn routed_options_use_house_names() {
    let options = model_config_options(
        "google/gemini-3.8-flash",
        &["google/gemini-3.8-flash", "anthropic/claude-sonnet-5-5"],
    );
    let selection = model_selection(&options).expect("a model select");
    assert_eq!(selection.current, "google/gemini-3.8-flash");
    assert_eq!(
        selection
            .options
            .iter()
            .map(|model| (model.id.as_str(), model.name.as_str()))
            .collect::<Vec<_>>(),
        vec![
            ("google/gemini-3.8-flash", "Gemini 3.8 Flash"),
            ("anthropic/claude-sonnet-5-5", "anthropic/claude-sonnet-5-5"),
        ]
    );
}

#[test]
fn model_image_capability_survives_acp_projection() {
    let options = model_config_options(
        "cerebras/gpt-oss-120b",
        &[
            "cerebras/gpt-oss-120b",
            "google/gemini-3.8-flash",
            "anthropic/claude-sonnet-5-5",
            "custom/model",
        ],
    );
    let models = model_selection(&options).unwrap().options;
    assert_eq!(
        models
            .iter()
            .map(|model| model.supports_images)
            .collect::<Vec<_>>(),
        vec![Some(false), Some(true), Some(true), None]
    );
    assert!(
        models[0]
            .description
            .as_deref()
            .unwrap()
            .contains("Text only")
    );
}

#[test]
fn speed_is_advertised_only_for_supported_models_with_current_value() {
    use agent::{ModelSpeed, ReasoningEffort};
    use agent_client_protocol::schema::v1::{SessionConfigKind, SessionConfigSelectOptions};
    for (model, speed) in [
        ("openai/gpt-6-astra", ModelSpeed::Ultrafast),
        ("openai/gpt-6.1-sol", ModelSpeed::Ultrafast),
    ] {
        let options =
            super::session_config_options(model, &[model], ReasoningEffort::Default, speed);
        let option = options
            .iter()
            .find(|option| option.id.to_string() == "speed")
            .unwrap();
        let SessionConfigKind::Select(select) = &option.kind else {
            panic!("speed must be selectable")
        };
        assert_eq!(select.current_value.to_string(), speed.as_str());
        let SessionConfigSelectOptions::Ungrouped(choices) = &select.options else {
            panic!("speed choices are flat")
        };
        assert_eq!(
            choices
                .iter()
                .map(|choice| choice.value.to_string())
                .collect::<Vec<_>>(),
            ["standard", "priority", "ultrafast"]
        );
    }
    assert!(super::speed_config_option("anthropic/claude-opus-5-5", ModelSpeed::Fast).is_none());
    assert!(
        super::speed_config_option("anthropic/claude-sonnet-5-5", ModelSpeed::Standard).is_none()
    );
}
