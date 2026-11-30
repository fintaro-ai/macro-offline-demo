use super::absolute_resource_metadata_url;
use axum::{
    body::Body,
    http::{Request, header::HOST},
};

fn request_with_host(host: &str, proto: Option<&str>) -> Request<Body> {
    let mut builder = Request::builder()
        .uri("/mcp")
        .method("GET")
        .header(HOST, host);
    if let Some(proto) = proto {
        builder = builder.header("x-forwarded-proto", proto);
    }
    builder.body(Body::empty()).unwrap()
}

#[test]
fn resource_metadata_uses_path_style_well_known_on_the_gateway_host() {
    let request = request_with_host("gateway.macro.com", Some("https"));
    assert_eq!(
        absolute_resource_metadata_url(&request),
        "https://gateway.macro.com/mcp/.well-known/oauth-protected-resource"
    );
}

#[test]
fn resource_metadata_uses_path_style_well_known_on_the_legacy_host() {
    let request = request_with_host("mcp-server.macro.com", Some("https"));
    assert_eq!(
        absolute_resource_metadata_url(&request),
        "https://mcp-server.macro.com/mcp/.well-known/oauth-protected-resource"
    );
}

#[test]
fn resource_metadata_defaults_to_http_without_forwarded_proto() {
    let request = request_with_host("dev-gateway.macro.com", None);
    assert_eq!(
        absolute_resource_metadata_url(&request),
        "http://dev-gateway.macro.com/mcp/.well-known/oauth-protected-resource"
    );
}

const PRIVATE: &str = include_str!(
    "../../../../../tooling/xtask/crates/xtask_local/src/local/identity/macro-api-token.local.private.pem"
);
const PUBLIC: &str = include_str!(
    "../../../../../tooling/xtask/crates/xtask_local/src/local/identity/macro-api-token.local.public.pem"
);

fn agent_token(scope: Option<&str>) -> String {
    macro_auth::macro_api_token::encode_macro_api_token(
        macro_auth::macro_api_token::EncodeMacroApiTokenArgs {
            fusionauth_id: "fixture".into(),
            macro_user_id: "macro|owner@example.com".into(),
            organization_id: None,
            issuer: "fixture".into(),
            private_key: PRIVATE.into(),
            expiry_seconds: 60,
            agent_id: Some(uuid::Uuid::from_u128(3)),
            agent_via: None,
            agent_correlation_id: Some(uuid::Uuid::from_u128(1)),
            agent_session_id: None,
            routine_id: None,
            agent_scope: scope.map(str::to_owned),
        },
    )
    .unwrap()
}

/// MCP accepts no credential signed with a session's scope: its tools run at
/// one path and their own credentials would carry no scope.
#[tokio::test]
async fn a_scoped_code_mode_credential_is_refused() {
    use crate::{
        domain::{
            access_token_clients::AccessTokenClients,
            ports::{ClientRegistrationStore, RefreshTokenBindingStore},
        },
        test_support::FakeClientRegistry,
    };
    use axum::http::StatusCode;
    use std::sync::Arc;
    use tower::ServiceExt;

    let registry = Arc::new(FakeClientRegistry::default());
    let auth = super::BearerAuth {
        jwt_args: macro_auth::middleware::decode_jwt::JwtValidationArgs::testing_macro_token(
            "fixture", PUBLIC,
        ),
        clients: AccessTokenClients::new(
            Arc::clone(&registry) as Arc<dyn RefreshTokenBindingStore>,
            registry as Arc<dyn ClientRegistrationStore>,
        ),
        user_api_keys: None,
        agents: Arc::new(crate::test_support::FakeOwnAgents),
    };
    let app = axum::Router::new()
        .route("/mcp", axum::routing::post(|| async { StatusCode::OK }))
        .layer(axum::middleware::from_fn_with_state(
            auth,
            super::validate_bearer,
        ));
    for (scope, expected) in [
        (Some("generation"), StatusCode::FORBIDDEN),
        (Some("no_send"), StatusCode::FORBIDDEN),
        (Some("newer"), StatusCode::FORBIDDEN),
        (None, StatusCode::OK),
    ] {
        let response = app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/mcp")
                    .header(
                        axum::http::header::AUTHORIZATION,
                        format!("Bearer {}", agent_token(scope)),
                    )
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(response.status(), expected, "{scope:?}");
    }
}

/// A Macro API token leaves the caller's opaque ids for the MCP route's
/// spans: the root FusionAuth id it was signed for, and no OAuth client.
#[tokio::test]
async fn an_api_token_carries_the_callers_opaque_ids() {
    use crate::{
        domain::{
            access_token_clients::AccessTokenClients,
            ports::{ClientRegistrationStore, RefreshTokenBindingStore},
        },
        test_support::FakeClientRegistry,
    };
    use std::sync::{Arc, Mutex};
    use tower::ServiceExt;

    let registry = Arc::new(FakeClientRegistry::default());
    let auth = super::BearerAuth {
        jwt_args: macro_auth::middleware::decode_jwt::JwtValidationArgs::testing_macro_token(
            "fixture", PUBLIC,
        ),
        clients: AccessTokenClients::new(
            Arc::clone(&registry) as Arc<dyn RefreshTokenBindingStore>,
            registry as Arc<dyn ClientRegistrationStore>,
        ),
        user_api_keys: None,
        agents: Arc::new(crate::test_support::FakeOwnAgents),
    };
    let seen = Arc::new(Mutex::new(None));
    let recorded = Arc::clone(&seen);
    let app = axum::Router::new()
        .route(
            "/mcp",
            axum::routing::post(move |request: Request<Body>| async move {
                *recorded.lock().unwrap() =
                    request.extensions().get::<super::McpCallerIds>().cloned();
            }),
        )
        .layer(axum::middleware::from_fn_with_state(
            auth,
            super::validate_bearer,
        ));

    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/mcp")
                .header(
                    axum::http::header::AUTHORIZATION,
                    format!("Bearer {}", agent_token(None)),
                )
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), axum::http::StatusCode::OK);
    assert_eq!(
        seen.lock().unwrap().take(),
        Some(super::McpCallerIds {
            fusionauth_user_id: Some("fixture".to_owned()),
            oauth_client_id: None,
        })
    );
}

mod agent_selection {
    use super::super::{BearerAuth, SignedInCaller, validate_bearer};
    use crate::test_support::{AGENT_OWNER, FakeOwnAgents, Harness, OWN_AGENT_ID};
    use ai_toolset::ToolCaller;
    use axum::{
        Router,
        body::{Body, to_bytes},
        http::{Request, StatusCode, header::AUTHORIZATION},
        routing::get,
    };
    use bot_id::BotId;
    use macro_auth::macro_api_token::{EncodeMacroApiTokenArgs, encode_macro_api_token};
    use macro_auth::middleware::decode_jwt::JwtValidationArgs;
    use std::sync::Arc;
    use tower::ServiceExt;
    use uuid::Uuid;

    const PRIVATE: &str = include_str!(
        "../../../../../tooling/xtask/crates/xtask_local/src/local/identity/macro-api-token.local.private.pem"
    );
    const PUBLIC: &str = include_str!(
        "../../../../../tooling/xtask/crates/xtask_local/src/local/identity/macro-api-token.local.public.pem"
    );

    /// A Macro API token for [`AGENT_OWNER`], signed for `agent` if any.
    fn token(agent: Option<Uuid>) -> String {
        encode_macro_api_token(EncodeMacroApiTokenArgs {
            fusionauth_id: "fixture".into(),
            macro_user_id: AGENT_OWNER.into(),
            organization_id: None,
            issuer: "fixture".into(),
            private_key: PRIVATE.into(),
            expiry_seconds: 60,
            agent_id: agent,
            agent_via: None,
            agent_correlation_id: None,
            agent_session_id: None,
            routine_id: None,
            agent_scope: None,
        })
        .unwrap()
    }

    /// Sends `request` through the bearer middleware to a route answering
    /// with the caller it attached.
    async fn send(request: Request<Body>) -> (StatusCode, String) {
        let auth = BearerAuth {
            jwt_args: JwtValidationArgs::testing_macro_token("fixture", PUBLIC),
            clients: Harness::new().service.access_token_clients(),
            user_api_keys: None,
            agents: Arc::new(FakeOwnAgents),
        };
        let app = Router::new()
            .route(
                "/mcp",
                get(|request: Request<Body>| async move {
                    let caller = request.extensions().get::<ToolCaller>();
                    let signed_in = request.extensions().get::<SignedInCaller>();
                    match (caller, signed_in) {
                        (Some(caller), Some(SignedInCaller(signed_in))) => {
                            format!("{caller:?} signed in as {signed_in:?}")
                        }
                        (Some(caller), None) => format!("{caller:?}"),
                        (None, _) => "no caller".to_owned(),
                    }
                }),
            )
            .layer(axum::middleware::from_fn_with_state(auth, validate_bearer));

        let response = app.oneshot(request).await.unwrap();
        let status = response.status();
        let body = to_bytes(response.into_body(), 64 * 1024).await.unwrap();
        (status, String::from_utf8(body.to_vec()).unwrap())
    }

    fn request(uri: &str, bearer: &str) -> axum::http::request::Builder {
        Request::builder()
            .uri(uri)
            .method("GET")
            .header(AUTHORIZATION, format!("Bearer {bearer}"))
    }

    fn agent_caller(id: Uuid) -> String {
        format!("{:?}", ToolCaller::Agent(BotId::new_from_uuid(id)))
    }

    /// An own agent selected over a pasted key, which stays the signed-in
    /// caller for what the client is offered.
    fn selected_over_api_key(id: Uuid) -> String {
        format!("{} signed in as {:?}", agent_caller(id), ToolCaller::ApiKey)
    }

    #[tokio::test]
    async fn without_an_agent_the_user_credential_stays_the_users() {
        let (status, body) = send(request("/mcp", &token(None)).body(Body::empty()).unwrap()).await;

        assert_eq!(status, StatusCode::OK);
        assert_eq!(body, format!("{:?}", ToolCaller::ApiKey));
    }

    #[tokio::test]
    async fn an_own_agent_named_in_the_url_or_header_becomes_the_caller() {
        let id = OWN_AGENT_ID.to_string();
        let requests = [
            request("/mcp?agent=assistant", &token(None)),
            request(&format!("/mcp?agent={id}"), &token(None)),
            request("/mcp", &token(None)).header("x-macro-agent", "@Assistant"),
            request("/mcp?agent=assistant", &token(None)).header("x-macro-agent", "assistant"),
        ];

        for builder in requests {
            let (status, body) = send(builder.body(Body::empty()).unwrap()).await;

            assert_eq!(status, StatusCode::OK);
            assert_eq!(body, selected_over_api_key(OWN_AGENT_ID));
        }
    }

    #[tokio::test]
    async fn an_agent_the_user_does_not_own_is_refused() {
        let (status, _) = send(
            request("/mcp?agent=someone-elses", &token(None))
                .body(Body::empty())
                .unwrap(),
        )
        .await;

        assert_eq!(status, StatusCode::FORBIDDEN);
    }

    #[tokio::test]
    async fn a_shared_handle_is_ambiguous_and_a_failed_lookup_unavailable() {
        let (ambiguous, _) = send(
            request("/mcp?agent=twin", &token(None))
                .body(Body::empty())
                .unwrap(),
        )
        .await;
        let (unavailable, _) = send(
            request("/mcp?agent=unreachable", &token(None))
                .body(Body::empty())
                .unwrap(),
        )
        .await;

        assert_eq!(ambiguous, StatusCode::CONFLICT);
        assert_eq!(unavailable, StatusCode::SERVICE_UNAVAILABLE);
    }

    #[tokio::test]
    async fn conflicting_or_malformed_selections_are_bad_requests() {
        let requests = [
            request("/mcp?agent=assistant&agent=other", &token(None)),
            request("/mcp?agent=assistant", &token(None)).header("x-macro-agent", "other"),
            request("/mcp?agent=two%20words", &token(None)),
            request("/mcp?agent=", &token(None)),
        ];

        for builder in requests {
            let (status, _) = send(builder.body(Body::empty()).unwrap()).await;

            assert_eq!(status, StatusCode::BAD_REQUEST);
        }
    }

    #[tokio::test]
    async fn a_credential_signed_for_an_agent_keeps_it_and_cannot_name_another() {
        let signed = Uuid::from_u128(7);

        let (same, same_body) = send(
            request(&format!("/mcp?agent={signed}"), &token(Some(signed)))
                .body(Body::empty())
                .unwrap(),
        )
        .await;
        assert_eq!(same, StatusCode::OK);
        assert_eq!(same_body, agent_caller(signed));

        let (kept, body) = send(
            request("/mcp", &token(Some(signed)))
                .body(Body::empty())
                .unwrap(),
        )
        .await;
        let (refused, _) = send(
            request("/mcp?agent=assistant", &token(Some(signed)))
                .body(Body::empty())
                .unwrap(),
        )
        .await;

        assert_eq!(kept, StatusCode::OK);
        assert_eq!(body, agent_caller(signed));
        assert_eq!(refused, StatusCode::FORBIDDEN);
    }

    #[tokio::test]
    async fn an_unauthenticated_request_is_challenged_before_any_agent_lookup() {
        let response = send(
            Request::builder()
                .uri("/mcp?agent=unreachable")
                .method("GET")
                .body(Body::empty())
                .unwrap(),
        )
        .await;

        assert_eq!(response.0, StatusCode::UNAUTHORIZED);
    }
}
