use axum::{
    Router,
    body::Body,
    http::{Request, StatusCode, header::AUTHORIZATION},
    middleware::from_fn_with_state,
    routing::get,
};
use macro_authorization::{INTERNAL_API_KEY_HEADER, INTERNAL_MACRO_USER_ID_HEADER};
use macro_middleware::cloud_storage::document::ensure_document_exists;
use sqlx::PgPool;
use tower::ServiceExt;

use super::handler;
use crate::api::documents::get_batch_preview::test::{
    INTERNAL_KEY, MEMBER, OTHER, OWNER, TEAMMATE, test_state, token,
};

enum Caller {
    SignedOut,
    User(&'static str),
    InternalService,
    InternalFor(&'static str),
}

/// The route as `internal.rs` mounts it, asked for each numbered fixture document.
async fn statuses(pool: PgPool, caller: Caller, numbers: &[&str]) -> Vec<StatusCode> {
    // The fixture's documents are Markdown; the route only serves PDFs.
    sqlx::query(r#"UPDATE "Document" SET "fileType" = 'pdf'"#)
        .execute(&pool)
        .await
        .unwrap();
    sqlx::query(
        r#"INSERT INTO "DocumentInstance" ("documentId", sha) SELECT id, id FROM "Document""#,
    )
    .execute(&pool)
    .await
    .unwrap();
    let app = Router::new()
        .route(
            "/documents/{document_id}/full_pdf_modification_data",
            get(handler).layer(from_fn_with_state(
                pool.clone(),
                ensure_document_exists::handler,
            )),
        )
        .with_state(test_state(pool));

    let mut statuses = Vec::new();
    for number in numbers {
        let request = Request::builder().uri(format!(
            "/documents/d7000000-0000-0000-0000-0000000000{number}/full_pdf_modification_data"
        ));
        let request = match caller {
            Caller::SignedOut => request,
            Caller::User(user) => request.header(AUTHORIZATION, format!("Bearer {}", token(user))),
            Caller::InternalService => request.header(INTERNAL_API_KEY_HEADER, INTERNAL_KEY),
            Caller::InternalFor(user) => request
                .header(INTERNAL_API_KEY_HEADER, INTERNAL_KEY)
                .header(INTERNAL_MACRO_USER_ID_HEADER, user),
        };
        let response = app
            .clone()
            .oneshot(request.body(Body::empty()).unwrap())
            .await
            .unwrap();
        statuses.push(response.status());
    }
    statuses
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../../crates/entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn owner_reads_own_documents(pool: PgPool) {
    assert_eq!(
        statuses(pool, Caller::User(OWNER), &["01", "07"]).await,
        [StatusCode::OK, StatusCode::OK]
    );
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../../crates/entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn user_reads_documents_shared_with_them(pool: PgPool) {
    assert_eq!(
        statuses(pool, Caller::User(TEAMMATE), &["01", "02", "07"]).await,
        [
            StatusCode::UNAUTHORIZED,
            StatusCode::OK,
            StatusCode::UNAUTHORIZED
        ]
    );
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../../crates/entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn channel_member_reads_documents_shared_with_the_channel(pool: PgPool) {
    assert_eq!(
        statuses(pool, Caller::User(MEMBER), &["02", "04"]).await,
        [StatusCode::UNAUTHORIZED, StatusCode::OK]
    );
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../../crates/entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn user_of_another_team_reads_shared_documents(pool: PgPool) {
    assert_eq!(
        statuses(pool, Caller::User(OTHER), &["01", "02", "05", "09"]).await,
        [
            StatusCode::UNAUTHORIZED,
            StatusCode::UNAUTHORIZED,
            StatusCode::OK,
            StatusCode::OK
        ]
    );
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../../crates/entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn signed_out_caller_must_sign_in(pool: PgPool) {
    assert_eq!(
        statuses(pool, Caller::SignedOut, &["01", "05"]).await,
        [StatusCode::UNAUTHORIZED, StatusCode::UNAUTHORIZED]
    );
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../../crates/entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn internal_service_for_a_user_reads_as_that_user(pool: PgPool) {
    assert_eq!(
        statuses(pool, Caller::InternalFor(TEAMMATE), &["01", "02"]).await,
        [StatusCode::UNAUTHORIZED, StatusCode::OK]
    );
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../../crates/entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn internal_service_without_a_user_reads_every_document(pool: PgPool) {
    assert_eq!(
        statuses(pool, Caller::InternalService, &["01", "07"]).await,
        [StatusCode::OK, StatusCode::OK]
    );
}

#[sqlx::test(
    migrations = "../../crates/macro_db_client/migrations",
    fixtures(
        path = "../../../../../../crates/entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn missing_document_is_not_found(pool: PgPool) {
    assert_eq!(
        statuses(pool, Caller::InternalService, &["99"]).await,
        [StatusCode::NOT_FOUND]
    );
}
