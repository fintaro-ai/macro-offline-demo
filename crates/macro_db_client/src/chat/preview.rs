use std::collections::HashSet;

use macro_user_id::user_id::MacroUserIdStr;
use model::chat::preview::{ChatPreviewData, ChatPreviewV2, WithChatId};

/// The given chats as `viewer_id` finds them. Only its owner can still open a
/// chat in the trash, so for anyone else it reads as not existing. Does not
/// check access.
#[tracing::instrument(skip(db, viewer_id))]
pub async fn batch_get_document_preview_v2(
    db: &sqlx::Pool<sqlx::Postgres>,
    chat_ids: &[String],
    viewer_id: Option<&MacroUserIdStr<'_>>,
) -> anyhow::Result<Vec<ChatPreviewV2>> {
    let viewer_id: Option<&str> = viewer_id.map(|id| id.as_ref());
    let found_chats: Vec<ChatPreviewData> = sqlx::query_as!(
        ChatPreviewData,
        r#"
            SELECT
                c.id as chat_id,
                c.name as chat_name,
                c."userId" as owner,
                c."updatedAt"::timestamptz as "updated_at"
            FROM
                "Chat" c
            WHERE
                c."id" = ANY($1)
                AND (c."deletedAt" IS NULL OR c."userId" = $2)
        "#,
        chat_ids,
        viewer_id,
    )
    .fetch_all(db)
    .await?;

    let found: HashSet<String> = found_chats.iter().map(|row| row.chat_id.clone()).collect();

    let result: Vec<ChatPreviewV2> = chat_ids
        .iter()
        .map(|id| {
            if !found.contains(id) {
                ChatPreviewV2::DoesNotExist(WithChatId {
                    chat_id: id.clone(),
                })
            } else {
                let row = found_chats.iter().find(|r| r.chat_id == *id).unwrap();

                ChatPreviewV2::Found(row.clone())
            }
        })
        .collect();

    Ok(result)
}
