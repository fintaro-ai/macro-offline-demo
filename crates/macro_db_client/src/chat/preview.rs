use std::collections::HashMap;

use macro_user_id::user_id::MacroUserIdStr;
use model::chat::preview::{ChatPreviewData, ChatPreviewV2, WithChatId};

/// The given chats as `viewer_id` finds them. Only its owner can still open a
/// chat in the trash, so for anyone else it carries only its id. Does not
/// check access.
#[tracing::instrument(skip(db, viewer_id))]
pub async fn batch_get_document_preview_v2(
    db: &sqlx::Pool<sqlx::Postgres>,
    chat_ids: &[String],
    viewer_id: Option<&MacroUserIdStr<'_>>,
) -> anyhow::Result<Vec<ChatPreviewV2>> {
    let viewer_id: Option<&str> = viewer_id.map(|id| id.as_ref());
    let rows = sqlx::query!(
        r#"
            SELECT
                c.id as chat_id,
                c.name as chat_name,
                c."userId" as owner,
                c."updatedAt"::timestamptz as "updated_at",
                (c."deletedAt" IS NULL OR c."userId" = $2) IS NOT TRUE as "in_others_trash!"
            FROM
                "Chat" c
            WHERE
                c."id" = ANY($1)
        "#,
        chat_ids,
        viewer_id,
    )
    .fetch_all(db)
    .await?;

    let found: HashMap<&str, _> = rows.iter().map(|row| (row.chat_id.as_str(), row)).collect();

    let result: Vec<ChatPreviewV2> = chat_ids
        .iter()
        .map(|id| {
            let with_id = WithChatId {
                chat_id: id.clone(),
            };

            match found.get(id.as_str()) {
                None => ChatPreviewV2::DoesNotExist(with_id),
                Some(row) if row.in_others_trash => ChatPreviewV2::InOthersTrash(with_id),
                Some(row) => ChatPreviewV2::Found(ChatPreviewData {
                    chat_id: row.chat_id.clone(),
                    chat_name: row.chat_name.clone(),
                    owner: row.owner.clone(),
                    updated_at: row.updated_at,
                }),
            }
        })
        .collect();

    Ok(result)
}
