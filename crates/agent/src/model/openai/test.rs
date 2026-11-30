use crate::model::types::Model;

#[test]
fn compatible_providers_keep_the_catalog_name() {
    use rig_core::providers::openai;
    use std::sync::Arc;

    let client = Arc::new(
        openai::CompletionsClient::builder()
            .api_key("test")
            .build()
            .unwrap(),
    );
    for (routed, wire) in [
        ("cerebras/gpt-oss-120b", "gpt-oss-120b"),
        ("local/llama-3.3-70b", "llama-3.3-70b"),
    ] {
        let model = super::OpenAiChatCompletionsModel::new(
            Model::try_from(routed).unwrap(),
            client.clone(),
        );
        assert_eq!(model.completion().0.model, wire);
    }
}

#[test]
fn compatible_transport_omits_native_tool_pixels_on_live_results_and_replay() {
    use rig_core::{
        OneOrMany,
        completion::CompletionRequest,
        message::{Message, ToolResultContent, UserContent},
    };
    let image = crate::tool_media::model_output(serde_json::json!({"revision":"frozen", "modelMedia":[{"type":"image","mediaType":"image/png","data":"iVBORw0KGgo="}]})).expect("bounded image");
    let request = CompletionRequest {
        model: None,
        preamble: None,
        chat_history: OneOrMany::one(Message::User {
            content: OneOrMany::one(UserContent::tool_result_with_call_id(
                "render",
                "call-1".to_owned(),
                image.into_content(),
            )),
        }),
        documents: vec![],
        tools: vec![],
        temperature: None,
        max_tokens: None,
        tool_choice: None,
        additional_params: None,
        output_schema: None,
        record_telemetry_content: false,
    };
    let adapted = super::compatible_media(request);
    let Message::User { content } = adapted.chat_history.first_ref() else {
        panic!("user tool result")
    };
    let UserContent::ToolResult(result) = content.first_ref() else {
        panic!("tool result")
    };
    assert!(
        result
            .content
            .iter()
            .all(|part| !matches!(part, ToolResultContent::Image(_)))
    );
    let wire = serde_json::to_string(&adapted.chat_history).expect("serialize");
    assert!(wire.contains("frozen"));
    assert!(wire.contains("cannot inspect tool images"));
    assert!(!wire.contains("iVBOR"));
    // Every request is adapted at the provider boundary, including stored history.
    assert_eq!(
        serde_json::to_string(&super::compatible_media(adapted).chat_history).expect("replay"),
        wire
    );
}
