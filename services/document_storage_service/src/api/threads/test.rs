use std::{
    sync::Arc,
    time::{SystemTime, UNIX_EPOCH},
};

use axum::{
    Extension, Router,
    body::Body,
    http::{Method, Request, StatusCode, header::AUTHORIZATION, request::Builder},
    routing::patch,
};
use jsonwebtoken::{Algorithm, EncodingKey, Header};
use macro_auth::middleware::decode_jwt::{JwtValidationArgs, MacroAccessToken};
use macro_authorization::{
    INTERNAL_API_KEY_HEADER, INTERNAL_MACRO_USER_ID_HEADER, InternalAuthConfig,
    MacroAuthJwtValidator, MacroAuthorizationExtractor, MacroAuthorizationServiceImpl,
    MacroAuthorizationState, NoBotAuthorizer, NoUserApiKeyAuthorizer, UserOrInternal,
};
use model::thread::EmailThreadPermission;
use sqlx::PgPool;
use tower::ServiceExt;

use super::{edit_thread::PatchThreadRequestV2, with_ensured_thread};
use crate::api::context::AuthorizationService;

const INTERNAL_KEY: &str = "test-internal-key";
const USER: &str = "macro|viewer@batch.test";
const THREAD: &str = "e2000000-0000-0000-0000-000000000011";

async fn signed_in_handler(
    _user: MacroAuthorizationExtractor<AuthorizationService, UserOrInternal>,
    Extension(_permission): Extension<EmailThreadPermission>,
) -> StatusCode {
    StatusCode::OK
}

async fn send(pool: &PgPool, request: Request<Body>) -> StatusCode {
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
    Router::new()
        .route(
            "/threads/{thread_id}",
            with_ensured_thread(
                patch(signed_in_handler),
                pool.clone(),
                authorization.clone(),
            ),
        )
        .with_state(authorization)
        .oneshot(request)
        .await
        .unwrap()
        .status()
}

fn request(method: Method, thread: &str) -> Builder {
    Request::builder()
        .method(method)
        .uri(format!("/threads/{thread}"))
}

fn signed_in(builder: Builder) -> Request<Body> {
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
        email: "viewer@batch.test".into(),
        fusion_user_id: "test-fusion-user".into(),
        macro_user_id: USER.into(),
        macro_organization_id: None,
        root_macro_id: None,
    };
    let mut header = Header::new(Algorithm::HS256);
    header.kid = Some("test-access-token".into());
    let token = jsonwebtoken::encode(&header, &claims, &EncodingKey::from_secret(b"")).unwrap();
    builder
        .header(AUTHORIZATION, format!("Bearer {token}"))
        .body(Body::empty())
        .unwrap()
}

/// The permission rows and owner grants stored for the thread, in any spelling.
async fn stored(pool: &PgPool) -> (i64, i64) {
    let permissions = sqlx::query_scalar(
        r#"SELECT count(*) FROM "EmailThreadPermission" WHERE lower("threadId") = $1"#,
    )
    .bind(THREAD)
    .fetch_one(pool)
    .await
    .unwrap();
    let grants =
        sqlx::query_scalar("SELECT count(*) FROM entity_access WHERE entity_id::text = $1")
            .bind(THREAD)
            .fetch_one(pool)
            .await
            .unwrap();
    (permissions, grants)
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../crates/entity_access/fixtures",
        scripts("documents_access")
    )
)]
async fn an_anonymous_request_stores_nothing(pool: PgPool) {
    let anonymous = request(Method::PATCH, THREAD).body(Body::empty()).unwrap();

    assert_eq!(send(&pool, anonymous).await, StatusCode::UNAUTHORIZED);
    assert_eq!(stored(&pool).await, (0, 0));
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../crates/entity_access/fixtures",
        scripts("documents_access")
    )
)]
async fn an_internal_request_without_a_user_stores_nothing(pool: PgPool) {
    let without_user = request(Method::PATCH, THREAD)
        .header(INTERNAL_API_KEY_HEADER, INTERNAL_KEY)
        .body(Body::empty())
        .unwrap();

    assert_eq!(send(&pool, without_user).await, StatusCode::UNAUTHORIZED);
    assert_eq!(stored(&pool).await, (0, 0));
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../crates/entity_access/fixtures",
        scripts("documents_access")
    )
)]
async fn another_method_stores_nothing(pool: PgPool) {
    let anonymous = request(Method::PUT, THREAD).body(Body::empty()).unwrap();
    let user = signed_in(request(Method::PUT, THREAD));

    assert_eq!(send(&pool, anonymous).await, StatusCode::METHOD_NOT_ALLOWED);
    assert_eq!(send(&pool, user).await, StatusCode::METHOD_NOT_ALLOWED);
    assert_eq!(stored(&pool).await, (0, 0));
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../crates/entity_access/fixtures",
        scripts("documents_access")
    )
)]
async fn a_signed_in_request_creates_the_thread_once(pool: PgPool) {
    for _ in 0..2 {
        let user = signed_in(request(Method::PATCH, THREAD));
        assert_eq!(send(&pool, user).await, StatusCode::OK);
        assert_eq!(stored(&pool).await, (1, 1));
    }
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../crates/entity_access/fixtures",
        scripts("documents_access")
    )
)]
async fn an_internal_request_for_a_user_creates_the_thread(pool: PgPool) {
    let for_user = request(Method::PATCH, THREAD)
        .header(INTERNAL_API_KEY_HEADER, INTERNAL_KEY)
        .header(INTERNAL_MACRO_USER_ID_HEADER, USER)
        .body(Body::empty())
        .unwrap();

    assert_eq!(send(&pool, for_user).await, StatusCode::OK);
    assert_eq!(stored(&pool).await, (1, 1));
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../crates/entity_access/fixtures",
        scripts("documents_access")
    )
)]
async fn spellings_of_one_thread_id_share_one_row(pool: PgPool) {
    for thread in [THREAD.to_uppercase(), THREAD.to_string()] {
        let user = signed_in(request(Method::PATCH, &thread));
        assert_eq!(send(&pool, user).await, StatusCode::OK, "{thread}");
    }

    assert_eq!(stored(&pool).await, (1, 1));
    let key: String = sqlx::query_scalar(r#"SELECT "threadId" FROM "EmailThreadPermission""#)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(key, THREAD);
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../crates/entity_access/fixtures",
        scripts("documents_access")
    )
)]
async fn an_invalid_thread_id_is_an_error_and_stores_nothing(pool: PgPool) {
    let user = signed_in(request(Method::PATCH, "not-a-uuid"));

    assert_eq!(send(&pool, user).await, StatusCode::INTERNAL_SERVER_ERROR);
    assert_eq!(stored(&pool).await, (0, 0));
}

/// The project extractor finds a body's project by this key in its serialized form.
#[test]
fn patch_thread_serializes_its_project_as_project_id() {
    let body = serde_json::json!({ "projectId": "project-1" });
    let typed: PatchThreadRequestV2 = serde_json::from_value(body).unwrap();

    assert_eq!(
        serde_json::to_value(typed).unwrap()["projectId"],
        "project-1"
    );
}
