use super::*;

fn keys() -> AnalyticsIdKeys {
    AnalyticsIdKeys::new("u", "t")
}

#[test]
fn ids_off_means_no_id_and_no_team() {
    let event = UsageEvent::new("team_join", Some("macro|a@example.com")).team(Some("team-1"));
    let p = pseudonyms(&event, &keys(), false, false);
    assert_eq!(
        p,
        Pseudonyms {
            id: None,
            team: None
        }
    );
}

#[test]
fn objection_means_no_id_and_no_team() {
    let event = UsageEvent::new("team_join", Some("macro|a@example.com")).team(Some("team-1"));
    let p = pseudonyms(&event, &keys(), true, true);
    assert_eq!(
        p,
        Pseudonyms {
            id: None,
            team: None
        }
    );
    let data = data(&event, Environment::Production, &p, false);
    assert!(!data.contains_key("team"));
}

#[test]
fn ids_on_hashes_both() {
    let event = UsageEvent::new("team_join", Some("macro|a@example.com")).team(Some("team-1"));
    let p = pseudonyms(&event, &keys(), true, false);
    assert_eq!(p.id.as_deref().map(str::len), Some(32));
    assert_eq!(p.team.as_deref().map(str::len), Some(64));
}

#[test]
fn payload_data_never_holds_plaintext_ids() {
    let event = UsageEvent::new("team_join", Some("macro|a@example.com"))
        .team(Some("team-1"))
        .client(UsageClient::Web)
        .detail(UsageDetail::Plan(UsagePlan::Team));
    let p = pseudonyms(&event, &keys(), true, false);
    let data = serde_json::to_string(&data(&event, Environment::Local, &p, false)).unwrap();
    let all = format!("{data}{}", p.id.unwrap());
    assert!(!all.contains("a@example.com"));
    assert!(!all.contains("team-1"));
    assert!(data.contains(r#""plan":"team""#));
    assert!(data.contains(r#""client":"web""#));
    assert!(data.contains(r#""intern":false"#));
    assert!(data.contains(r#""env":"local""#));
}

#[test]
fn internal_is_decided_by_the_domain_list() {
    let domains = vec!["example.test".to_owned()];
    assert!(is_internal(Some("macro|a@Example.test"), &domains));
    assert!(!is_internal(Some("macro|a@example.com"), &domains));
    assert!(!is_internal(Some("macro|a@sub.example.test"), &domains));
    assert!(!is_internal(None, &domains));
    assert!(!is_internal(Some("a@example.test"), &[]));
}

fn api_event(user: &str, route: &str) -> UsageEvent<'static> {
    let user: &'static str = Box::leak(user.to_owned().into_boxed_str());
    UsageEvent::new("api", Some(user))
        .detail(UsageDetail::Route(RouteTemplate::new(route).unwrap()))
}

#[test]
fn event_names_are_a_fixed_list() {
    assert!(is_allowed_event("api"));
    assert!(is_allowed_event("sign_up"));
    assert!(!is_allowed_event("search_for_secret_plans"));
    assert!(!is_allowed_event(""));
}

#[test]
fn route_templates_refuse_ids_and_free_text() {
    assert!(RouteTemplate::new("/documents/:id/versions").is_some());
    assert!(RouteTemplate::new("/documents/{document_id}").is_some());
    assert!(RouteTemplate::new("/documents/123").is_none());
    assert!(RouteTemplate::new("/user/stripe/checkoutv2").is_some());
    assert!(RouteTemplate::new("/documents/deadbeef12").is_none());
    assert!(RouteTemplate::new("/documents/3f2504e0-4f89-11d3-9a0c-0305e82c3301").is_none());
    assert!(RouteTemplate::new("/search?q=secret").is_none());
    assert!(RouteTemplate::new("/mail/a@example.com").is_none());
    assert!(RouteTemplate::new("documents").is_none());
    assert!(RouteTemplate::new(&format!("/{}", "a".repeat(120))).is_none());
    assert!(RouteTemplate::new(&format!("/{}", "a".repeat(40))).is_none());
}

#[test]
fn app_version_is_digits_and_dots() {
    assert!(AppVersion::new("1.42.0").is_some());
    assert!(AppVersion::new("1.42.0-beta").is_none());
    assert!(AppVersion::new("a@b.c").is_none());
    assert!(AppVersion::new("").is_none());
}

#[test]
fn api_events_are_sent_once_per_user_route_and_minute() {
    let throttle = Throttle::default();
    let t = 60 * 16_667;
    assert!(throttle.allow(&api_event("u1", "/documents/:id"), t));
    assert!(!throttle.allow(&api_event("u1", "/documents/:id"), t + 30));
    assert!(throttle.allow(&api_event("u1", "/tasks/:id"), t + 30));
    assert!(throttle.allow(&api_event("u2", "/documents/:id"), t + 30));
    assert!(throttle.allow(&api_event("u1", "/documents/:id"), t + 60));
}

#[test]
fn active_is_sent_once_per_day() {
    let throttle = Throttle::default();
    let t = 86_400 * 10;
    let active = || UsageEvent::new("aktiv", Some("u1"));
    assert!(throttle.allow(&active(), t));
    assert!(!throttle.allow(&active(), t + 3_600));
    assert!(throttle.allow(&active(), t + 86_400));
}

#[test]
fn other_events_are_not_throttled() {
    let throttle = Throttle::default();
    let e = UsageEvent::new("login", Some("u1"));
    assert!(throttle.allow(&e, 5));
    assert!(throttle.allow(&e, 5));
}

#[test]
fn api_payload_holds_only_allowlisted_values() {
    let event = api_event("macro|a@example.com", "/documents/:id")
        .client(UsageClient::DesktopMacos)
        .detail(UsageDetail::Method(UsageMethod::Get))
        .detail(UsageDetail::Status(UsageStatusClass::ClientError))
        .detail(UsageDetail::Error(UsageErrorCode::NotFound))
        .detail(UsageDetail::Duration(UsageDuration::from_millis(250)))
        .detail(UsageDetail::Version(AppVersion::new("1.2.3").unwrap()));
    let p = pseudonyms(&event, &keys(), true, true);
    let data = serde_json::to_string(&data(&event, Environment::Local, &p, false)).unwrap();
    assert!(data.contains(r#""route":"/documents/:id""#));
    assert!(data.contains(r#""client":"desktop-macos""#));
    assert!(data.contains(r#""dauer":"<500ms""#));
    assert!(data.contains(r#""status":"4xx""#));
    assert!(!data.contains("example.com"));
    assert!(!data.contains(r#""team""#));
}

#[test]
fn duration_buckets() {
    assert_eq!(UsageDuration::from_millis(99), UsageDuration::Under100Ms);
    assert_eq!(UsageDuration::from_millis(100), UsageDuration::Under500Ms);
    assert_eq!(UsageDuration::from_millis(1999), UsageDuration::Under2S);
    assert_eq!(UsageDuration::from_millis(2000), UsageDuration::Over2S);
}

#[test]
fn status_and_error_buckets() {
    assert_eq!(
        UsageStatusClass::from_status(204),
        Some(UsageStatusClass::Success)
    );
    assert_eq!(UsageStatusClass::from_status(302), None);
    assert_eq!(
        UsageStatusClass::from_status(503),
        Some(UsageStatusClass::ServerError)
    );
    assert_eq!(UsageErrorCode::from_status(200), None);
    assert_eq!(
        UsageErrorCode::from_status(404),
        Some(UsageErrorCode::NotFound)
    );
    assert_eq!(
        UsageErrorCode::from_status(504),
        Some(UsageErrorCode::Timeout)
    );
    assert_eq!(
        UsageErrorCode::from_status(500),
        Some(UsageErrorCode::Internal)
    );
    assert_eq!(
        UsageErrorCode::from_status(422),
        Some(UsageErrorCode::Other)
    );
}

#[test]
fn route_group_skips_gateway_prefix() {
    let group = |t: &str| UsageRouteGroup::from_template(&RouteTemplate::new(t).unwrap());
    assert_eq!(group("/documents/:document_id"), UsageRouteGroup::Documents);
    assert_eq!(group("/dss/documents/{id}"), UsageRouteGroup::Documents);
    assert_eq!(group("/auth/login/passwordless"), UsageRouteGroup::Account);
    assert_eq!(group("/something/else"), UsageRouteGroup::Other);
}

#[test]
fn http_method_only_known() {
    assert_eq!(UsageMethod::from_http("PATCH"), Some(UsageMethod::Patch));
    assert_eq!(UsageMethod::from_http("OPTIONS"), None);
}

#[test]
fn a_full_throttle_drops_new_keys_instead_of_letting_them_pass() {
    let throttle = Throttle::default();
    let t = 1_000_000;
    for i in 0..super::THROTTLE_MAX_KEYS {
        assert!(throttle.allow(&api_event(&format!("u{i}"), "/documents/:id"), t));
    }
    assert!(!throttle.allow(&api_event("extra", "/documents/:id"), t));
    assert!(!throttle.allow(&api_event("u0", "/documents/:id"), t));
}

fn payload(event: &UsageEvent<'_>) -> String {
    let p = pseudonyms(event, &keys(), true, true);
    serde_json::to_string(&data(event, Environment::Local, &p, false)).unwrap()
}

#[test]
fn the_part_two_events_are_on_the_allowlist() {
    for name in [
        "ai_message_sent",
        "ai_run_started",
        "ai_run_finished",
        "agent_run_started",
        "agent_run_finished",
        "integration_connected",
        "integration_disconnected",
        "mcp_initialize",
        "mcp_tool_call",
        "sync_finished",
        "subscription_step",
    ] {
        assert!(is_allowed_event(name), "{name}");
    }
}

#[test]
fn an_unknown_tool_name_becomes_other() {
    assert_eq!(
        UsageTool::from_name("ContentSearch"),
        UsageTool::ContentSearch
    );
    assert_eq!(
        UsageTool::from_name("secret-tool-of-a-client"),
        UsageTool::Other
    );
    let event = UsageEvent::new("mcp_tool_call", Some("macro|a@example.com"))
        .detail(UsageDetail::Tool(UsageTool::from_name("my secret tool")));
    let data = payload(&event);
    assert!(data.contains(r#""werkzeug":"other""#));
    assert!(!data.contains("secret"));
}

#[test]
fn an_integration_event_carries_provider_and_type_only() {
    assert_eq!(UsageProvider::from_slug("Slack"), UsageProvider::Slack);
    assert_eq!(
        UsageProvider::from_slug("mcp.my-private.example"),
        UsageProvider::Other
    );
    let event = UsageEvent::new("integration_connected", Some("macro|a@example.com"))
        .detail(UsageDetail::Provider(UsageProvider::from_slug(
            "mcp.my-private.example",
        )))
        .detail(UsageDetail::Connection(UsageConnectionType::McpServer));
    let data = payload(&event);
    assert!(data.contains(r#""anbieter":"other""#));
    assert!(data.contains(r#""verbindung":"mcp_server""#));
    assert!(!data.contains("private"));
}

#[test]
fn an_ai_run_event_carries_model_class_duration_and_error_class_only() {
    let event = UsageEvent::new("ai_run_finished", Some("macro|a@example.com"))
        .detail(UsageDetail::Model(UsageModelFamily::Reasoning))
        .detail(UsageDetail::Duration(UsageDuration::from_millis(2500)))
        .detail(UsageDetail::Outcome(UsageOutcome::Failure))
        .detail(UsageDetail::Error(UsageErrorCode::Timeout));
    let data = payload(&event);
    for part in [
        r#""modellklasse":"reasoning""#,
        r#""dauer":">=2s""#,
        r#""ergebnis":"failure""#,
        r#""fehler":"timeout""#,
    ] {
        assert!(data.contains(part), "{part}");
    }
}

#[test]
fn a_sync_event_carries_kind_and_outcome_only() {
    let event = UsageEvent::new("sync_finished", Some("macro|a@example.com"))
        .detail(UsageDetail::Sync(UsageSyncKind::Calendar))
        .detail(UsageDetail::Outcome(UsageOutcome::Success));
    let data = payload(&event);
    assert!(data.contains(r#""sync":"calendar""#));
    assert!(data.contains(r#""ergebnis":"success""#));
}

#[test]
fn a_subscription_step_carries_step_and_plan_never_an_amount() {
    let event = UsageEvent::new("subscription_step", Some("macro|a@example.com"))
        .detail(UsageDetail::Step(UsageSubscriptionStep::PaymentFailed))
        .detail(UsageDetail::Plan(UsagePlan::Team));
    let data = payload(&event);
    assert!(data.contains(r#""schritt":"payment_failed""#));
    assert!(!data.contains("betrag") && !data.contains("amount"));
}

#[test]
fn model_family_comes_from_the_id_and_the_id_is_not_sent() {
    assert_eq!(
        UsageModelFamily::from_model_id("claude-haiku-5-5"),
        UsageModelFamily::Fast
    );
    assert_eq!(
        UsageModelFamily::from_model_id("claude-opus-5-5"),
        UsageModelFamily::Reasoning
    );
    assert_eq!(
        UsageModelFamily::from_model_id("claude-sonnet-5-5"),
        UsageModelFamily::Standard
    );
    assert_eq!(
        UsageModelFamily::from_model_id("custom-x"),
        UsageModelFamily::Standard
    );
}

#[test]
fn an_error_class_is_a_fixed_word_never_a_message() {
    let event = UsageEvent::new("agent_run_finished", Some("macro|a@example.com"))
        .detail(UsageDetail::ErrorClass(UsageErrorClass::ToolError));
    assert!(payload(&event).contains(r#""fehlerklasse":"tool_error""#));
}

#[test]
fn stop_reasons_map_to_classes() {
    assert_eq!(UsageErrorClass::from_stop_reason("end_turn"), None);
    assert_eq!(
        UsageErrorClass::from_stop_reason("cancelled"),
        Some(UsageErrorClass::Cancelled)
    );
    assert_eq!(
        UsageErrorClass::from_stop_reason("error"),
        Some(UsageErrorClass::ModelError)
    );
    // A reason the runtime made up cannot reach the payload.
    assert_eq!(
        UsageErrorClass::from_stop_reason("secret@example.com"),
        Some(UsageErrorClass::Other)
    );
}

#[test]
fn http_statuses_map_to_classes() {
    assert_eq!(
        UsageErrorClass::from_http_status(401),
        UsageErrorClass::Auth
    );
    assert_eq!(
        UsageErrorClass::from_http_status(429),
        UsageErrorClass::RateLimited
    );
    assert_eq!(
        UsageErrorClass::from_http_status(503),
        UsageErrorClass::ProviderUnavailable
    );
    assert_eq!(
        UsageErrorClass::from_http_status(418),
        UsageErrorClass::Other
    );
}

#[test]
fn creation_events_have_allowlisted_names_and_only_common_fields() {
    for name in [
        "document_created",
        "task_created",
        "project_created",
        "db_row_created",
    ] {
        let event = UsageEvent::new(name, Some("macro|person@example.test"));
        assert!(is_allowed_event(event.name));
        let ids = pseudonyms(&event, &keys(), false, false);
        assert_eq!(
            Value::Object(data(&event, Environment::Develop, &ids, false)),
            serde_json::json!({"env": "dev", "client": "api", "intern": false}),
        );
    }
}

#[test]
fn search_event_sends_only_bucketed_result_count() {
    for (count, expected) in [
        (0, "0"),
        (1, "1-9"),
        (9, "1-9"),
        (10, ">=10"),
        (100, ">=10"),
    ] {
        let event = UsageEvent::search_executed(Some("macro|person@example.test"), count);
        assert_eq!(event.name, "search_executed");
        assert!(is_allowed_event(event.name));
        let ids = pseudonyms(&event, &keys(), false, false);
        assert_eq!(
            Value::Object(data(&event, Environment::Develop, &ids, false)),
            serde_json::json!({
                "env": "dev", "client": "api", "intern": false, "treffer": expected,
            }),
        );
    }
}

#[test]
fn uploaded_file_sends_only_closed_mime_and_size_buckets() {
    for (mime, bytes, group, size) in [
        (Some("application/pdf"), 99_999, "document", "<100kb"),
        (Some("IMAGE/PNG; charset=binary"), 100_000, "image", "<5mb"),
        (Some("video/mp4"), 4_999_999, "video", "<5mb"),
        (Some("audio/mpeg"), 5_000_000, "audio", "<50mb"),
        (
            Some("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
            49_999_999,
            "spreadsheet",
            "<50mb",
        ),
        (
            Some("application/vnd.ms-powerpoint"),
            50_000_000,
            "presentation",
            ">=50mb",
        ),
        (Some("application/zip"), 0, "archive", "<100kb"),
        (Some("confidential.pdf"), 0, "other", "<100kb"),
        (None, 0, "other", "<100kb"),
    ] {
        let event = UsageEvent::file_uploaded(Some("macro|person@example.test"), mime, Some(bytes));
        assert_eq!(event.name, "file_uploaded");
        assert!(is_allowed_event(event.name));
        let ids = pseudonyms(&event, &keys(), false, false);
        assert_eq!(
            Value::Object(data(&event, Environment::Develop, &ids, false)),
            serde_json::json!({
                "env": "dev", "client": "api", "intern": false,
                "dateityp_gruppe": group, "groesse": size,
            }),
        );
    }
}

#[test]
fn converted_docx_uses_the_original_group_and_unknown_size() {
    let event = UsageEvent::file_uploaded(
        None,
        Some("application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
        None,
    );
    let ids = pseudonyms(&event, &keys(), true, false);
    assert_eq!(
        Value::Object(data(&event, Environment::Develop, &ids, false)),
        serde_json::json!({
            "env": "dev", "client": "api", "intern": false,
            "dateityp_gruppe": "document", "groesse": "unbekannt",
        }),
    );
}
