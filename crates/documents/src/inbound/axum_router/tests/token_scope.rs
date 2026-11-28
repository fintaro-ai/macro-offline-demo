//! The scope that each route signs into the token of its caller.

use super::*;

/// The callers a route signs for, with the scope their tokens name.
fn callers() -> [(Authenticate, Value); 6] {
    [
        (with_jwt, Value::Null),
        (with_internal_caller, Value::Null),
        (with_agent, json!("agent")),
        (with_user_bot, json!("user")),
        (with_team_bot, json!("team")),
        (with_team_bot_for_user, json!("team")),
    ]
}

fn with_agent(builder: Builder) -> Builder {
    builder.header("authorization", format!("Bearer {AGENT_JWT_TOKEN}"))
}

fn with_team_bot_for_user(builder: Builder) -> Builder {
    with_team_bot(builder).header(BOT_FOR_MACRO_USER_ID_HEADER, JWT_USER_ID)
}

async fn serve(app: Router) -> String {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
    url
}

/// A router that creates documents without a service outside the test.
async fn creating_router() -> Router {
    let sync = serve(Router::new().route(
        "/document/{document_id}/initialize",
        axum::routing::post(|| async { StatusCode::OK }),
    ))
    .await;
    // The duplicate check of a new task waits here until the test ends.
    let lexical = serve(Router::new().fallback(std::future::pending::<StatusCode>)).await;
    let (mut state, documents, _, _) = test_state(NonUserOwners::Enabled);
    let lexical = Arc::new(LexicalClient::new("unused".to_string(), lexical));
    state.lexical_client = lexical.clone();
    state.creator = DocumentCreator::new(
        documents,
        LexicalSyncMarkdownInitializer::new(
            lexical.as_ref().clone(),
            SyncServiceClient::new("unused".to_string(), sync),
        ),
        ReqwestDocumentBytesUploader::default(),
        LexicalCommsMentionTracker::new(state.pool.clone(), lexical),
    );
    router_for(state)
}

#[tokio::test]
async fn create_routes_name_the_scope_of_the_caller() {
    let router = creating_router().await;
    let mut named = Vec::new();
    let mut expected = Vec::new();
    for (path, body) in [
        ("/create_markdown", json!({ "documentName": "notes" })),
        ("/create_canvas", json!({ "documentName": "board" })),
        (
            "/create_task",
            json!({ "taskName": "work", "shareWithTeam": false }),
        ),
    ] {
        for (index, (authenticate, scope)) in callers().into_iter().enumerate() {
            let request =
                authenticate(Request::post(path).header("content-type", "application/json"))
                    .body(Body::from(body.to_string()))
                    .unwrap();
            let (status, response) = send(&router, request).await;
            assert_eq!(status, StatusCode::OK, "{path} caller {index}: {response}");
            let claims: Value = macro_sync_service_jwt::decode(
                response["token"].as_str().unwrap(),
                "unused-jwt-secret",
            )
            .unwrap();
            named.push((path, index, claims["bot_scope"].clone()));
            expected.push((path, index, scope));
        }
    }
    assert_eq!(named, expected);
}

#[cfg(feature = "ai_tools")]
#[tokio::test]
async fn a_text_comment_names_the_scope_of_the_caller() {
    let received = Arc::new(Mutex::new(Vec::new()));
    let sink = received.clone();
    // The worker keeps the token and refuses the mark, so nothing is posted.
    let worker = serve(Router::new().route(
        "/comment-mark",
        axum::routing::post(move |axum::Json(body): axum::Json<Value>| {
            let sink = sink.clone();
            async move {
                sink.lock().unwrap().push(body);
                (
                    StatusCode::UNPROCESSABLE_ENTITY,
                    axum::Json(json!({ "error": "not found" })),
                )
            }
        }),
    ))
    .await;
    let (mut state, documents, _, _) = test_state(NonUserOwners::Disabled);
    *documents.file_type.lock().unwrap() = Some(FileType::Md);
    state.editing_worker = Arc::new(
        crate::outbound::editing_worker_client::ReqwestEditingWorkerClient::from_url(worker),
    );
    let router = router_for(state);

    let mut expected = Vec::new();
    for (authenticate, scope) in callers() {
        let request = authenticate(
            Request::post("/019fd3b9-3c6c-7c05-89c2-a27f01218141/comments/text")
                .header("content-type", "application/json"),
        )
        .body(Body::from(
            json!({ "content": "a comment", "quote": "some text" }).to_string(),
        ))
        .unwrap();
        send_status(&router, request).await;
        expected.push(scope);
    }
    let named: Vec<Value> = received
        .lock()
        .unwrap()
        .iter()
        .map(|body| {
            let claims: Value = macro_sync_service_jwt::decode(
                body["documentToken"].as_str().unwrap(),
                "unused-jwt-secret",
            )
            .unwrap();
            claims["bot_scope"].clone()
        })
        .collect();
    assert_eq!(named, expected);
}
