use crate::error_handler::error_handler;
use anyhow::Context;
use axum::extract::{Path, Request, State};
use axum::http::StatusCode;
use axum::middleware::Next;
use axum::response::Response;
use serde::Deserialize;
use sqlx::PgPool;

#[derive(Deserialize)]
pub struct ThreadParams {
    pub thread_id: String,
}

#[derive(Clone)]
/// The preferred sharing row for an authorized email thread.
pub struct ThreadSharePermissionId(pub String);

/// Loads or initializes sharing after the route authorizes the thread.
pub async fn handler(
    State(db): State<PgPool>,
    Path(ThreadParams { thread_id }): Path<ThreadParams>,
    mut req: Request,
    next: Next,
) -> Result<Response, Response> {
    let permission_id = insert_thread_share_permissions(&db, &thread_id)
        .await
        .map_err(|e| {
            tracing::error!(error=?e, "failed to ensure thread exists");
            error_handler("unknown error occurred", StatusCode::INTERNAL_SERVER_ERROR)
        })?;

    req.extensions_mut().insert(permission_id);
    Ok(next.run(req).await)
}

/// Find a thread's preferred sharing row, creating one if needed.
pub async fn insert_thread_share_permissions(
    db: &PgPool,
    thread_id: &str,
) -> anyhow::Result<ThreadSharePermissionId> {
    let thread_id = macro_uuid::string_to_uuid(thread_id).context("invalid thread id")?;
    if let Some(permission_id) =
        share_permission_db_utils::thread::permission_ids(db, thread_id, Some(1))
            .await?
            .into_iter()
            .next()
    {
        return Ok(ThreadSharePermissionId(permission_id));
    }

    let mut transaction = db.begin().await?;
    let permission_id =
        share_permission_db_utils::thread::ensure(&mut transaction, thread_id).await?;
    transaction.commit().await?;
    Ok(ThreadSharePermissionId(permission_id))
}
