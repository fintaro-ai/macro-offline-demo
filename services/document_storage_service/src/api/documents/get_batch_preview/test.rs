use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

use axum::{
    Router,
    body::Body,
    http::{
        Request, StatusCode,
        header::{AUTHORIZATION, CONTENT_TYPE},
    },
};
use axum::{extract::FromRef, routing::post};
use http_body_util::BodyExt;
use jsonwebtoken::{Algorithm, EncodingKey, Header};
use macro_auth::middleware::decode_jwt::{JwtValidationArgs, MacroAccessToken};
use macro_authorization::{
    INTERNAL_API_KEY_HEADER, INTERNAL_MACRO_USER_ID_HEADER, InternalAuthConfig,
    MacroAuthJwtValidator, MacroAuthorizationServiceImpl, MacroAuthorizationState, NoBotAuthorizer,
    NoUserApiKeyAuthorizer,
};
use serde_json::{Value, json};
use sqlx::PgPool;
use tower::ServiceExt;

use super::get_batch_preview_handler;
use crate::api::{
    MACRO_INTERNAL_USER_ID,
    context::{AuthorizationService, EntityAccessService},
};

pub(crate) const INTERNAL_KEY: &str = "test-internal-key";

#[derive(Clone, FromRef)]
pub(crate) struct TestState {
    db: PgPool,
    access: Arc<EntityAccessService>,
    authorization: MacroAuthorizationState<AuthorizationService>,
}

/// The authorization setup of `server.rs`, where an internal caller that names
/// no user acts as the internal account.
pub(crate) fn test_state(pool: PgPool) -> TestState {
    TestState {
        db: pool.clone(),
        access: Arc::new(EntityAccessService::new(
            entity_access::outbound::PgAccessRepository::new(pool),
        )),
        authorization: MacroAuthorizationState::new(Arc::new(MacroAuthorizationServiceImpl::new(
            MacroAuthJwtValidator::new(JwtValidationArgs::new_testing()),
            InternalAuthConfig {
                api_key: INTERNAL_KEY.into(),
                default_user_id: Some(MACRO_INTERNAL_USER_ID.into()),
            },
            NoBotAuthorizer,
            NoUserApiKeyAuthorizer,
        ))),
    }
}

async fn app(pool: PgPool) -> Router {
    Router::new()
        .route("/preview", post(get_batch_preview_handler))
        .with_state(test_state(pool))
}

pub(crate) fn token(user: &str) -> String {
    let expires_in_an_hour = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_secs() as usize
        + 3_600;
    let claims = MacroAccessToken {
        aud: String::new(),
        exp: expires_in_an_hour,
        tid: "test-tenant".into(),
        iss: String::new(),
        email: user.trim_start_matches("macro|").into(),
        fusion_user_id: "test-fusion-user".into(),
        macro_user_id: user.into(),
        macro_organization_id: None,
        root_macro_id: None,
    };
    let mut header = Header::new(Algorithm::HS256);
    header.kid = Some("test-access-token".into());
    jsonwebtoken::encode(&header, &claims, &EncodingKey::from_secret(b"")).unwrap()
}

pub(crate) const OWNER: &str = "macro|owner@preview.test";
pub(crate) const TEAMMATE: &str = "macro|teammate@preview.test";
pub(crate) const MEMBER: &str = "macro|member@preview.test";
pub(crate) const OTHER: &str = "macro|other@preview.test";

#[derive(Clone, Copy)]
enum Caller {
    SignedOut,
    User(&'static str),
    InternalService,
    InternalFor(&'static str),
}

fn item(number: &str) -> String {
    match number {
        "legacy" => "legacy-item".to_owned(),
        _ => format!("d7000000-0000-0000-0000-0000000000{number}"),
    }
}

/// The previews of one request, as `number: name` or `number: response type`.
async fn preview(pool: &PgPool, caller: Caller, numbers: &[&str]) -> Vec<String> {
    let ids: Vec<String> = numbers.iter().map(|number| item(number)).collect();
    let mut request = Request::builder()
        .method("POST")
        .uri("/preview")
        .header(CONTENT_TYPE, "application/json");
    request = match caller {
        Caller::SignedOut => request,
        Caller::User(user) => request.header(AUTHORIZATION, format!("Bearer {}", token(user))),
        Caller::InternalService => request.header(INTERNAL_API_KEY_HEADER, INTERNAL_KEY),
        Caller::InternalFor(user) => request
            .header(INTERNAL_API_KEY_HEADER, INTERNAL_KEY)
            .header(INTERNAL_MACRO_USER_ID_HEADER, user),
    };
    let response = app(pool.clone())
        .await
        .oneshot(
            request
                .body(Body::from(json!({"document_ids": ids}).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    let body: Value = serde_json::from_slice(&body).unwrap();

    let mut previews: Vec<String> = body["previews"]
        .as_array()
        .unwrap()
        .iter()
        .map(|preview| {
            let id = preview["document_id"].as_str().unwrap();
            let number = match id {
                "legacy-item" => "legacy",
                _ => &id[id.len() - 2..],
            };
            let kind = preview["type"].as_str().unwrap();
            let shown = match kind {
                "access" => preview["document_name"].as_str().unwrap(),
                // Any other answer carries the id and nothing else.
                _ => {
                    assert_eq!(preview, &json!({"type": kind, "document_id": id}));
                    kind
                }
            };
            format!("{number}: {shown}")
        })
        .collect();
    previews.sort();
    previews
}

/// Checks a caller's answer for every fixture item, asked both as one batch (a
/// message's mentions) and one id at a time (a pasted link).
async fn assert_previews(pool: &PgPool, caller: Caller, expected: &[&str]) {
    let numbers = [
        "01", "02", "03", "04", "05", "06", "07", "08", "09", "99", "legacy",
    ];
    let mention = preview(pool, caller, &numbers).await;

    let mut link = Vec::new();
    for number in numbers {
        link.extend(preview(pool, caller, &[number]).await);
    }
    link.sort();

    assert_eq!((mention, link), (strings(expected), strings(expected)));
}

fn strings(values: &[&str]) -> Vec<String> {
    values.iter().map(|value| value.to_string()).collect()
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../../crates/entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn owner_previews_own_items(pool: PgPool) {
    assert_previews(
        &pool,
        Caller::User(OWNER),
        &[
            "01: document 01",
            "02: document 02",
            "03: document 03",
            "04: document 04",
            "05: document 05",
            "06: document 06",
            "07: document 07",
            "08: document 08",
            "09: document 09",
            "99: does_not_exist",
            "legacy: document legacy",
        ],
    )
    .await;
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../../crates/entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn teammate_previews_what_the_team_can_view(pool: PgPool) {
    assert_previews(
        &pool,
        Caller::User(TEAMMATE),
        &[
            "01: no_access",
            "02: document 02",
            "03: document 03",
            "04: no_access",
            "05: document 05",
            "06: document 06",
            "07: does_not_exist",
            "08: document 08",
            "09: no_access",
            "99: does_not_exist",
            "legacy: no_access",
        ],
    )
    .await;
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../../crates/entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn channel_member_previews_what_the_channel_can_view(pool: PgPool) {
    assert_previews(
        &pool,
        Caller::User(MEMBER),
        &[
            "01: no_access",
            "02: no_access",
            "03: no_access",
            "04: document 04",
            "05: document 05",
            "06: no_access",
            "07: does_not_exist",
            "08: no_access",
            "09: no_access",
            "99: does_not_exist",
            "legacy: no_access",
        ],
    )
    .await;
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../../crates/entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn user_of_another_team_previews_shared_items(pool: PgPool) {
    assert_previews(
        &pool,
        Caller::User(OTHER),
        &[
            "01: no_access",
            "02: no_access",
            "03: no_access",
            "04: no_access",
            "05: document 05",
            "06: no_access",
            "07: does_not_exist",
            "08: no_access",
            "09: document 09",
            "99: does_not_exist",
            "legacy: no_access",
        ],
    )
    .await;
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../../crates/entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn signed_out_caller_previews_link_shared_items(pool: PgPool) {
    assert_previews(
        &pool,
        Caller::SignedOut,
        &[
            "01: no_access",
            "02: no_access",
            "03: no_access",
            "04: no_access",
            "05: document 05",
            "06: no_access",
            "07: does_not_exist",
            "08: no_access",
            "09: no_access",
            "99: does_not_exist",
            "legacy: no_access",
        ],
    )
    .await;
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../../crates/entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn internal_service_for_a_user_previews_as_that_user(pool: PgPool) {
    assert_previews(
        &pool,
        Caller::InternalFor(TEAMMATE),
        &[
            "01: no_access",
            "02: document 02",
            "03: document 03",
            "04: no_access",
            "05: document 05",
            "06: document 06",
            "07: does_not_exist",
            "08: document 08",
            "09: no_access",
            "99: does_not_exist",
            "legacy: no_access",
        ],
    )
    .await;
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../../crates/entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn internal_service_without_a_user_previews_as_the_internal_account(pool: PgPool) {
    assert_previews(
        &pool,
        Caller::InternalService,
        &[
            "01: no_access",
            "02: no_access",
            "03: no_access",
            "04: no_access",
            "05: document 05",
            "06: no_access",
            "07: does_not_exist",
            "08: no_access",
            "09: no_access",
            "99: does_not_exist",
            "legacy: no_access",
        ],
    )
    .await;
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../../crates/entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn mixed_batch_answers_each_id_once(pool: PgPool) {
    let previews = preview(
        &pool,
        Caller::User(TEAMMATE),
        &["02", "01", "99", "02", "07", "05"],
    )
    .await;

    assert_eq!(
        previews,
        strings(&[
            "01: no_access",
            "02: document 02",
            "05: document 05",
            "07: does_not_exist",
            "99: does_not_exist",
        ])
    );
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../../crates/entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn batch_is_limited_to_500_ids(pool: PgPool) {
    let mut statuses = Vec::new();
    for count in [500, 501] {
        let ids: Vec<String> = (0..count).map(|n| format!("missing-{n}")).collect();
        let request = Request::builder()
            .method("POST")
            .uri("/preview")
            .header(CONTENT_TYPE, "application/json")
            .body(Body::from(json!({"document_ids": ids}).to_string()))
            .unwrap();
        let response = app(pool.clone()).await.oneshot(request).await.unwrap();
        statuses.push(response.status());
    }
    assert_eq!(statuses, [StatusCode::OK, StatusCode::BAD_REQUEST]);
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../../crates/entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn batch_checks_each_of_500_existing_ids(pool: PgPool) {
    let ids: Vec<String> = sqlx::query_scalar(
        r#"INSERT INTO "Document" (id, name, "fileType", owner)
           SELECT 'd8000000-0000-0000-0000-' || lpad(n::text, 12, '0'), 'limit', 'md', $1
           FROM generate_series(1, 500) AS n
           RETURNING id"#,
    )
    .bind(OWNER)
    .fetch_all(&pool)
    .await
    .unwrap();
    let request = Request::builder()
        .method("POST")
        .uri("/preview")
        .header(CONTENT_TYPE, "application/json")
        .body(Body::from(json!({"document_ids": ids}).to_string()))
        .unwrap();
    let response = app(pool).await.oneshot(request).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    let body: Value = serde_json::from_slice(&body).unwrap();
    let previews = body["previews"].as_array().unwrap();
    let refused = previews
        .iter()
        .filter(|preview| preview["type"] == "no_access");

    assert_eq!((previews.len(), refused.count()), (500, 500));
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../../crates/entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn user_header_counts_only_with_the_internal_key(pool: PgPool) {
    let mut answers = Vec::new();
    for key in [None, Some("another-key")] {
        let mut request = Request::builder()
            .method("POST")
            .uri("/preview")
            .header(CONTENT_TYPE, "application/json")
            .header(INTERNAL_MACRO_USER_ID_HEADER, TEAMMATE);
        if let Some(key) = key {
            request = request.header(INTERNAL_API_KEY_HEADER, key);
        }
        let request = request
            .body(Body::from(
                json!({"document_ids": [item("02")]}).to_string(),
            ))
            .unwrap();
        let response = app(pool.clone()).await.oneshot(request).await.unwrap();
        let status = response.status();
        let body = response.into_body().collect().await.unwrap().to_bytes();
        let preview = (status == StatusCode::OK).then(|| {
            let body: Value = serde_json::from_slice(&body).unwrap();
            body["previews"][0]["type"].clone()
        });
        answers.push((status, preview));
    }

    assert_eq!(
        answers,
        [
            (StatusCode::OK, Some(json!("no_access"))),
            (StatusCode::UNAUTHORIZED, None),
        ]
    );
}
