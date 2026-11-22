use std::sync::{Arc, Mutex};

use axum::{
    body::{Body, to_bytes},
    http::{Request, StatusCode, header::CONTENT_TYPE},
};
use entity_access::{domain::service::EntityAccessServiceImpl, outbound::PgAccessRepository};
use macro_auth::middleware::decode_jwt::JwtValidationArgs;
use macro_authorization::{
    INTERNAL_API_KEY_HEADER, INTERNAL_MACRO_USER_ID_HEADER, InternalAuthConfig,
    MacroAuthJwtValidator, MacroAuthorizationServiceImpl, MacroAuthorizationState, NoBotAuthorizer,
    NoUserApiKeyAuthorizer,
};
use sqlx::PgPool;
use sync_service_hex::{
    domain::ports::SyncWakeupService,
    inbound::axum_router::{SyncServiceRouterState, sync_service_router},
};
use tower::ServiceExt;

use super::EntityWakeupAccess;
use crate::api::context::AuthorizationService;

const INTERNAL_KEY: &str = "test-internal-key";
const VIEWER: &str = "macro|viewer@batch.test";

fn document(number: u32) -> String {
    format!("d0000000-0000-0000-0000-{number:012}")
}

/// Records what would be woken up.
#[derive(Default)]
struct RecordingWakeups(Mutex<Vec<String>>);

impl SyncWakeupService for RecordingWakeups {
    fn bulk_wakeup(&self, document_ids: Vec<String>) -> usize {
        let count = document_ids.len();
        self.0.lock().unwrap().extend(document_ids);
        count
    }
}

/// Sends a wakeup and returns its status, reported count and dispatched ids.
async fn wakeup(
    pool: PgPool,
    user: Option<&str>,
    document_ids: Vec<String>,
) -> (StatusCode, Option<usize>, Vec<String>) {
    let service = Arc::new(RecordingWakeups::default());
    let authorization: MacroAuthorizationState<AuthorizationService> =
        MacroAuthorizationState::new(Arc::new(MacroAuthorizationServiceImpl::new(
            MacroAuthJwtValidator::new(JwtValidationArgs::new_testing()),
            InternalAuthConfig {
                api_key: INTERNAL_KEY.into(),
                default_user_id: None,
            },
            NoBotAuthorizer,
            NoUserApiKeyAuthorizer,
        )));
    let mut request = Request::post("/wakeup")
        .header(CONTENT_TYPE, "application/json")
        .header(INTERNAL_API_KEY_HEADER, INTERNAL_KEY);
    if let Some(user) = user {
        request = request.header(INTERNAL_MACRO_USER_ID_HEADER, user);
    }
    let body = serde_json::json!({ "document_ids": document_ids }).to_string();
    let response = sync_service_router::<_, _, _, ()>(SyncServiceRouterState {
        service: service.clone(),
        access: Arc::new(EntityWakeupAccess(Arc::new(EntityAccessServiceImpl::new(
            PgAccessRepository::new(pool),
        )))),
        authorization_state: authorization,
    })
    .oneshot(request.body(Body::from(body)).unwrap())
    .await
    .unwrap();

    let status = response.status();
    let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
    let dispatched = serde_json::from_slice::<serde_json::Value>(&body)
        .ok()
        .and_then(|body| body["dispatched"].as_u64())
        .map(|count| count as usize);
    let mut woken = service.0.lock().unwrap().clone();
    woken.sort();
    (status, dispatched, woken)
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../crates/entity_access/fixtures",
        scripts("documents_access")
    )
)]
async fn viewable_documents_are_woken_up(pool: PgPool) {
    let ids: Vec<String> = [1, 2, 4, 5, 7, 9].map(document).to_vec();

    let response = wakeup(pool, Some(VIEWER), ids.clone()).await;

    assert_eq!(response, (StatusCode::ACCEPTED, Some(6), ids));
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../crates/entity_access/fixtures",
        scripts("documents_access")
    )
)]
async fn only_documents_the_user_may_view_are_woken_up(pool: PgPool) {
    let ids = [1, 6, 8, 9, 10, 25].map(document).to_vec();

    let response = wakeup(pool, Some(VIEWER), ids).await;

    let expected = vec![document(1), document(9)];
    assert_eq!(response, (StatusCode::ACCEPTED, Some(2), expected));
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../crates/entity_access/fixtures",
        scripts("documents_access")
    )
)]
async fn each_document_id_is_woken_up_once_in_canonical_form(pool: PgPool) {
    let own = document(1);
    let ids = vec![
        own.to_uppercase(),
        own.clone(),
        "not-a-uuid".to_string(),
        String::new(),
    ];

    let response = wakeup(pool, Some(VIEWER), ids).await;

    assert_eq!(response, (StatusCode::ACCEPTED, Some(1), vec![own]));
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../crates/entity_access/fixtures",
        scripts("documents_access")
    )
)]
async fn a_full_batch_of_one_hundred_ids_is_considered(pool: PgPool) {
    let mut ids: Vec<String> = (1000..1099).map(document).collect();
    ids.push(document(1));

    let (status, _, woken) = wakeup(pool, Some(VIEWER), ids).await;

    assert_eq!(status, StatusCode::ACCEPTED);
    assert!(woken.contains(&document(1)));
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../crates/entity_access/fixtures",
        scripts("documents_access")
    )
)]
async fn ids_after_the_first_hundred_are_not_considered(pool: PgPool) {
    let mut ids: Vec<String> = (1000..1100).map(document).collect();
    ids.push(document(1));

    let response = wakeup(pool, Some(VIEWER), ids).await;

    assert_eq!(response, (StatusCode::ACCEPTED, Some(0), Vec::new()));
}

#[sqlx::test(migrations = "../../crates/macro_db_client/migrations")]
async fn a_failed_access_lookup_wakes_nothing(pool: PgPool) {
    pool.close().await;

    let (status, _, woken) = wakeup(pool, Some(VIEWER), vec![document(1)]).await;

    assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR);
    assert!(woken.is_empty());
}

#[sqlx::test(migrations = "../../crates/macro_db_client/migrations")]
async fn a_wakeup_needs_a_user(pool: PgPool) {
    let (status, _, woken) = wakeup(pool, None, vec![document(1)]).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert!(woken.is_empty());
}
