use std::{
    sync::Arc,
    time::{SystemTime, UNIX_EPOCH},
};

use axum::{
    Router,
    body::{Body, to_bytes},
    extract::FromRef,
    http::{
        Method, Request, StatusCode,
        header::{AUTHORIZATION, CONTENT_TYPE},
        request::Builder,
    },
    response::Response,
    routing::{get, patch},
};
use channels::{
    domain::{
        models::{ReferenceShareOutcome, ReferencedShareItem},
        ports::ChannelReferenceSharePermissions,
    },
    outbound::pg_channel_reference_share_permissions::PgChannelReferenceSharePermissions,
};
use entity_access::{
    domain::service::EntityAccessServiceImpl, inbound::axum_extractors::ThreadAccessLevelExtractor,
    outbound::PgAccessRepository,
};
use jsonwebtoken::{Algorithm, EncodingKey, Header};
use macro_auth::middleware::decode_jwt::{JwtValidationArgs, MacroAccessToken};
use macro_authorization::{
    INTERNAL_API_KEY_HEADER, INTERNAL_MACRO_USER_ID_HEADER, InternalAuthConfig,
    MacroAuthJwtValidator, MacroAuthorizationServiceImpl, MacroAuthorizationState, NoBotAuthorizer,
    NoUserApiKeyAuthorizer,
};
use macro_db_client::share_permission::channel_permission::get::get_channel_share_permissions_by_channel_id;
use model::thread::response::GetThreadUserAccessLevelResponse;
use models_permissions::share_permission::access_level::{
    AccessLevel, OwnerAccessLevel, ViewAccessLevel,
};
use sqlx::PgPool;
use tower::ServiceExt;
use uuid::Uuid;

use super::{
    edit_thread::{PatchThreadRequestV2, edit_thread_handler},
    get_thread_access_level, with_ensured_thread,
};
use crate::api::{
    MACRO_INTERNAL_USER_ID,
    context::{AuthorizationService, EntityAccessService},
};

const INTERNAL_KEY: &str = "test-internal-key";
const USER: &str = "macro|viewer@batch.test";
const THREAD: &str = "e2000000-0000-0000-0000-000000000011";
const LEGACY_THREAD: &str = "E2000000000000000000000000000011";
const LEGACY_PERMISSION: &str = "legacy-thread-permission";
const CHANNEL: &str = "c0000000-0000-0000-0000-000000000001";
const CHANNEL_MEMBER: &str = "macro|stranger@batch.test";
const OUTSIDE_CHANNEL: &str = "macro|outsider@batch.test";
/// Another person's thread, in an inbox delegated to `USER`.
const DELEGATED_THREAD: &str = "e2000000-0000-0000-0000-000000000012";
/// Another person's thread, shared at edit with a channel `USER` is in.
const SHARED_THREAD: &str = "e2000000-0000-0000-0000-000000000013";
/// Another person's thread, shared with nobody.
const PRIVATE_THREAD: &str = "e2000000-0000-0000-0000-000000000014";
const MISSING_THREAD: &str = "e2000000-0000-0000-0000-000000000099";

#[derive(Clone, FromRef)]
struct TestState {
    db: PgPool,
    access: Arc<EntityAccessService>,
    authorization: MacroAuthorizationState<AuthorizationService>,
}

/// What `PATCH /threads/{thread_id}` asks of its caller.
type EditThread =
    ThreadAccessLevelExtractor<OwnerAccessLevel, EntityAccessService, AuthorizationService>;
/// The least that `GET /internal/threads/{thread_id}/access_level` answers.
type ReadThread =
    ThreadAccessLevelExtractor<ViewAccessLevel, EntityAccessService, AuthorizationService>;

async fn send(pool: &PgPool, request: Request<Body>) -> StatusCode {
    send_response(pool, request).await.status()
}

async fn send_response(pool: &PgPool, request: Request<Body>) -> Response {
    let authorization: MacroAuthorizationState<AuthorizationService> =
        MacroAuthorizationState::new(Arc::new(MacroAuthorizationServiceImpl::new(
            MacroAuthJwtValidator::new(JwtValidationArgs::new_testing()),
            InternalAuthConfig {
                api_key: INTERNAL_KEY.into(),
                default_user_id: Some(MACRO_INTERNAL_USER_ID.to_string()),
            },
            NoBotAuthorizer,
            NoUserApiKeyAuthorizer,
        )));
    let state = TestState {
        db: pool.clone(),
        access: Arc::new(EntityAccessServiceImpl::new(PgAccessRepository::new(
            pool.clone(),
        ))),
        authorization: authorization.clone(),
    };
    Router::new()
        .route(
            "/threads/{thread_id}",
            with_ensured_thread::<EditThread, _, _>(
                patch(edit_thread_handler),
                state.clone(),
                pool.clone(),
                authorization.clone(),
            ),
        )
        .route(
            "/internal/threads/{thread_id}/access_level",
            with_ensured_thread::<ReadThread, _, _>(
                get(get_thread_access_level::handler),
                state.clone(),
                pool.clone(),
                authorization,
            ),
        )
        .with_state(state)
        .oneshot(request)
        .await
        .unwrap()
}

fn request(method: Method, thread: &str) -> Builder {
    Request::builder()
        .method(method)
        .uri(format!("/threads/{thread}"))
        .header(CONTENT_TYPE, "application/json")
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
    let body = if builder.method_ref() == Some(&Method::PATCH) {
        Body::from("{}")
    } else {
        Body::empty()
    };
    builder
        .header(AUTHORIZATION, format!("Bearer {token}"))
        .body(body)
        .unwrap()
}

fn access_level_request(thread: &str) -> Builder {
    Request::builder()
        .method(Method::GET)
        .uri(format!("/internal/threads/{thread}/access_level"))
}

fn access_level_for_user(thread: &str, user: &str) -> Request<Body> {
    access_level_request(thread)
        .header(INTERNAL_API_KEY_HEADER, INTERNAL_KEY)
        .header(INTERNAL_MACRO_USER_ID_HEADER, user)
        .body(Body::empty())
        .unwrap()
}

async fn effective_access_level(pool: &PgPool, request: Request<Body>) -> AccessLevel {
    let response = send_response(pool, request).await;
    assert_eq!(response.status(), StatusCode::OK);
    let body = to_bytes(response.into_body(), 1024).await.unwrap();
    serde_json::from_slice::<GetThreadUserAccessLevelResponse>(&body)
        .unwrap()
        .user_access_level
}

async fn stored_permission_keys(pool: &PgPool) -> Vec<String> {
    sqlx::query_scalar(r#"SELECT "threadId" FROM "EmailThreadPermission""#)
        .fetch_all(pool)
        .await
        .unwrap()
}

/// The permission rows and user grants stored for any thread.
async fn stored_for_any_thread(pool: &PgPool) -> (i64, i64) {
    let permissions = sqlx::query_scalar(r#"SELECT count(*) FROM "EmailThreadPermission""#)
        .fetch_one(pool)
        .await
        .unwrap();
    let grants = sqlx::query_scalar(
        "SELECT count(*) FROM entity_access WHERE entity_type = 'email_thread' AND source_type = 'user'",
    )
    .fetch_one(pool)
    .await
    .unwrap();
    (permissions, grants)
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
        .body(Body::from("{}"))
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
async fn an_invalid_thread_id_is_refused_and_stores_nothing(pool: PgPool) {
    let user = signed_in(request(Method::PATCH, "not-a-uuid"));

    assert_eq!(send(&pool, user).await, StatusCode::BAD_REQUEST);
    assert_eq!(stored(&pool).await, (0, 0));
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../crates/entity_access/fixtures",
        scripts("documents_access")
    )
)]
async fn a_thread_the_caller_may_not_edit_stores_nothing(pool: PgPool) {
    for thread in [SHARED_THREAD, PRIVATE_THREAD, MISSING_THREAD] {
        let user = signed_in(request(Method::PATCH, thread));

        assert_eq!(
            send(&pool, user).await,
            StatusCode::UNAUTHORIZED,
            "{thread}"
        );
        assert_eq!(stored_for_any_thread(&pool).await, (0, 0), "{thread}");
    }
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../crates/entity_access/fixtures",
        scripts("documents_access")
    )
)]
async fn a_thread_the_caller_may_not_read_stores_nothing(pool: PgPool) {
    for thread in [PRIVATE_THREAD, MISSING_THREAD] {
        let user = signed_in(access_level_request(thread));

        assert_eq!(
            send(&pool, user).await,
            StatusCode::UNAUTHORIZED,
            "{thread}"
        );
        assert_eq!(stored_for_any_thread(&pool).await, (0, 0), "{thread}");
    }
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../crates/entity_access/fixtures",
        scripts("documents_access")
    )
)]
async fn an_internal_access_lookup_without_a_user_stores_nothing(pool: PgPool) {
    let without_user = access_level_request(THREAD)
        .header(INTERNAL_API_KEY_HEADER, INTERNAL_KEY)
        .body(Body::empty())
        .unwrap();

    assert_eq!(send(&pool, without_user).await, StatusCode::UNAUTHORIZED);
    assert_eq!(stored_for_any_thread(&pool).await, (0, 0));
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../crates/entity_access/fixtures",
        scripts("documents_access")
    )
)]
async fn a_delegate_of_the_inbox_creates_the_thread(pool: PgPool) {
    let user = signed_in(request(Method::PATCH, DELEGATED_THREAD));

    assert_eq!(send(&pool, user).await, StatusCode::OK);
    assert_eq!(stored_for_any_thread(&pool).await, (1, 1));
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../crates/entity_access/fixtures",
        scripts("documents_access")
    )
)]
async fn whoever_may_read_a_thread_creates_it_by_reading_its_level(pool: PgPool) {
    let for_user = access_level_for_user(SHARED_THREAD, USER);

    assert_eq!(send(&pool, for_user).await, StatusCode::OK);
    assert_eq!(stored_for_any_thread(&pool).await, (1, 1));
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../crates/entity_access/fixtures",
        scripts("documents_access")
    )
)]
async fn existing_sharing_can_be_read_while_an_edit_holds_the_thread_lock(
    pool: PgPool,
) -> anyhow::Result<()> {
    assert_eq!(
        send(&pool, signed_in(access_level_request(THREAD))).await,
        StatusCode::OK
    );

    let mut edit = pool.begin().await?;
    sqlx::query!(
        "SELECT pg_advisory_xact_lock(hashtextextended('email-thread-sharing:' || $1::uuid::text, 0))",
        Uuid::parse_str(THREAD)?,
    )
    .execute(edit.as_mut())
    .await?;

    assert_eq!(
        send(&pool, signed_in(access_level_request(THREAD))).await,
        StatusCode::OK
    );
    edit.rollback().await?;
    Ok(())
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../crates/entity_access/fixtures",
        scripts("documents_access")
    )
)]
async fn a_thread_shared_under_another_spelling_keeps_one_row(pool: PgPool) {
    let sharing = PgChannelReferenceSharePermissions::new(
        pool.clone(),
        Arc::new(EntityAccessServiceImpl::new(PgAccessRepository::new(
            pool.clone(),
        ))),
    );
    let actor = macro_user_id::user_id::MacroUserIdStr::try_from(USER.to_owned()).unwrap();
    let channel = Uuid::parse_str("c0000000-0000-0000-0000-000000000001").unwrap();
    for spelling in [THREAD.to_uppercase(), THREAD.replace('-', "")] {
        let item = ReferencedShareItem::from_raw(spelling.clone(), "thread").unwrap();
        let shared = sharing
            .update_channel_share_permissions_for_referenced_items(
                actor.clone(),
                channel,
                vec![item],
            )
            .await
            .unwrap();
        assert_eq!(
            shared[0].outcome,
            ReferenceShareOutcome::Shared,
            "{spelling}"
        );

        for thread in [THREAD.to_owned(), THREAD.to_uppercase()] {
            let user = signed_in(request(Method::PATCH, &thread));
            assert_eq!(send(&pool, user).await, StatusCode::OK, "{thread}");
        }
    }
    assert_eq!(stored_permission_keys(&pool).await, [THREAD]);
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        "../../../../../crates/entity_access/fixtures/documents_access.sql",
        "fixtures/legacy_thread_permission.sql"
    )
)]
async fn a_new_channel_share_reuses_the_only_legacy_thread_permission(pool: PgPool) {
    assert_eq!(stored_permission_keys(&pool).await, [LEGACY_THREAD]);
    assert_eq!(
        send(&pool, access_level_for_user(THREAD, CHANNEL_MEMBER)).await,
        StatusCode::UNAUTHORIZED
    );

    let sharing = PgChannelReferenceSharePermissions::new(
        pool.clone(),
        Arc::new(EntityAccessServiceImpl::new(PgAccessRepository::new(
            pool.clone(),
        ))),
    );
    let actor = macro_user_id::user_id::MacroUserIdStr::try_from(USER.to_owned()).unwrap();
    let channel = Uuid::parse_str(CHANNEL).unwrap();
    let item = ReferencedShareItem::from_raw(THREAD.to_owned(), "thread").unwrap();
    let shared = sharing
        .update_channel_share_permissions_for_referenced_items(actor, channel, vec![item])
        .await
        .unwrap();
    assert_eq!(shared[0].outcome, ReferenceShareOutcome::Shared);
    let grants = get_channel_share_permissions_by_channel_id(&pool, CHANNEL)
        .await
        .unwrap();
    assert_eq!(grants.len(), 1);
    assert_eq!(grants[0].share_permission_id, LEGACY_PERMISSION);
    assert_eq!(stored_permission_keys(&pool).await, [LEGACY_THREAD]);
    assert_eq!(
        send(&pool, access_level_for_user(THREAD, CHANNEL_MEMBER)).await,
        StatusCode::OK
    );
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        "../../../../../crates/entity_access/fixtures/documents_access.sql",
        "fixtures/legacy_thread_permission.sql",
        "fixtures/thread_sharing_across_aliases.sql"
    )
)]
async fn patch_revokes_effective_link_and_channel_access_across_aliases(pool: PgPool) {
    assert_eq!(
        effective_access_level(&pool, access_level_for_user(THREAD, OUTSIDE_CHANNEL)).await,
        AccessLevel::View
    );
    assert_eq!(
        effective_access_level(&pool, access_level_for_user(THREAD, CHANNEL_MEMBER)).await,
        AccessLevel::Edit
    );

    let payload = serde_json::json!({
        "sharePermission": {
            "linkShare": null,
            "channelSharePermissions": [{ "channelId": CHANNEL, "operation": "remove" }],
        }
    });
    let revoke = signed_in(request(Method::PATCH, THREAD)).map(|_| Body::from(payload.to_string()));
    assert_eq!(send(&pool, revoke).await, StatusCode::OK);

    for user in [OUTSIDE_CHANNEL, CHANNEL_MEMBER] {
        for id in [THREAD, LEGACY_THREAD] {
            assert_eq!(
                send(&pool, access_level_for_user(id, user)).await,
                StatusCode::UNAUTHORIZED,
                "{user} through {id}"
            );
        }
    }
    assert!(
        get_channel_share_permissions_by_channel_id(&pool, CHANNEL)
            .await
            .unwrap()
            .is_empty()
    );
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
