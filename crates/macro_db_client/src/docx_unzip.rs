use model::document::SaveBomPart;

/// Replaces the bom parts saved under the document's bom id, so a redelivered
/// upload event is safe to repeat. Returns the shas of the parts it replaced,
/// whose references the caller releases.
#[tracing::instrument(skip(db, bom_parts))]
#[allow(clippy::disallowed_methods, reason = "legacy code. fix later")]
pub async fn save_bom_parts_to_db(
    db: &sqlx::Pool<sqlx::Postgres>,
    bom_parts: &[SaveBomPart],
    document_bom_id: i64,
) -> anyhow::Result<Vec<String>> {
    let mut query = r#"INSERT INTO "BomPart" ("documentBomId", "sha", "path") VALUES"#.to_string();
    let mut set_parts: Vec<String> = Vec::new();
    let mut parameters: Vec<String> = Vec::new();

    for bom_part in bom_parts {
        let param_number = parameters.len() + 2;
        set_parts.push(format!("($1, ${}, ${})", param_number, param_number + 1));

        parameters.push(bom_part.sha.clone());
        parameters.push(bom_part.path.clone());
    }

    query += &set_parts.join(", ");
    let mut query = sqlx::query(&query);
    query = query.bind(document_bom_id);

    for param in parameters {
        query = query.bind(param);
    }

    let mut transaction = db.begin().await?;

    sqlx::query!("SET LOCAL statement_timeout = '30s'")
        .execute(&mut *transaction)
        .await?;

    // The same upload can be delivered twice at once. Holding the version's row
    // makes the second delivery wait, then replace what the first one saved.
    // Readers see either complete set, never a mix or a gap.
    sqlx::query!(
        r#"SELECT id FROM "DocumentBom" WHERE id = $1 FOR NO KEY UPDATE"#,
        document_bom_id
    )
    .fetch_one(&mut *transaction)
    .await?;

    let replaced_shas = sqlx::query_scalar!(
        r#"DELETE FROM "BomPart" WHERE "documentBomId" = $1 RETURNING sha"#,
        document_bom_id
    )
    .fetch_all(&mut *transaction)
    .await?;

    query.execute(&mut *transaction).await?;
    transaction.commit().await?;

    Ok(replaced_shas)
}

/// Updates the `uploaded` status of the document to be true.
#[tracing::instrument(skip(db))]
#[allow(clippy::disallowed_methods, reason = "legacy code. fix later")]
pub async fn update_uploaded_status(
    db: &sqlx::Pool<sqlx::Postgres>,
    document_id: &str,
) -> anyhow::Result<()> {
    sqlx::query(
        r#"
        UPDATE "Document"
        SET "uploaded" = true,
            "contentState" = CASE
                WHEN "contentState" = 'ready' AND "contentLocation" = 'converted_pdf'
                    THEN 'ready'
                ELSE 'pending'
            END,
            "contentLocation" = 'converted_pdf'
        WHERE id = $1
        "#,
    )
    .bind(document_id)
    .execute(db)
    .await?;

    Ok(())
}

/// Saves the job id to the db under the documents id
#[tracing::instrument(skip(db))]
pub async fn get_job_for_docx_upload(
    db: &sqlx::Pool<sqlx::Postgres>,
    document_id: &str,
) -> anyhow::Result<Option<(String, String)>> {
    let result: Option<(String, String)> = match sqlx::query!(
        r#"
        SELECT "jobId" as job_id, "jobType" as job_type FROM "UploadJob" WHERE "documentId" = $1
        "#,
        document_id
    )
    .fetch_one(db)
    .await
    {
        Ok(result) => Some((result.job_id, result.job_type)),
        Err(err) => match err {
            sqlx::Error::RowNotFound => None,
            _ => return Err(err.into()),
        },
    };
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use model::document::BomPart;
    use sqlx::{Pool, Postgres};

    #[sqlx::test(fixtures(path = "../fixtures", scripts("basic_user_with_document.sql")))]
    async fn test_save_bom_parts_to_db(pool: Pool<Postgres>) {
        let result = save_bom_parts_to_db(
            &pool,
            &[
                SaveBomPart {
                    sha: "sha_2".to_string(),
                    path: "path_2".to_string(),
                },
                SaveBomPart {
                    sha: "sha_3".to_string(),
                    path: "path_3".to_string(),
                },
                SaveBomPart {
                    sha: "sha_4".to_string(),
                    path: "path_4".to_string(),
                },
            ],
            1,
        )
        .await;

        assert!(result.is_ok());
        assert!(result.unwrap().is_empty());

        let result = match sqlx::query_as!(
            BomPart,
            r#"
                SELECT id, "sha", "path" FROM "BomPart"
                WHERE "documentBomId" = $1;
                 "#,
            1
        )
        .fetch_all(&pool)
        .await
        {
            Ok(result) => result,
            Err(e) => {
                panic!("{e}");
            }
        };

        assert_eq!(result.len(), 3);
    }

    #[sqlx::test(fixtures(path = "../fixtures", scripts("basic_user_with_document.sql")))]
    async fn test_update_uploaded_status(pool: Pool<Postgres>) -> anyhow::Result<()> {
        update_uploaded_status(&pool, "document-one").await?;

        let uploaded = sqlx::query!(
            r#"
            SELECT uploaded, "contentState", "contentLocation"
            FROM "Document"
            WHERE id = $1
            "#,
            "document-one"
        )
        .fetch_one(&pool)
        .await?;

        assert!(uploaded.uploaded);
        assert_eq!(uploaded.contentState, "pending");
        assert_eq!(uploaded.contentLocation.as_deref(), Some("converted_pdf"));

        Ok(())
    }

    #[sqlx::test(fixtures(path = "../fixtures", scripts("basic_user_with_document.sql")))]
    async fn test_get_job_id_for_docx_upload(pool: Pool<Postgres>) {
        let result = get_job_for_docx_upload(&pool, "document-one").await;

        assert!(result.is_ok());
        assert_eq!(
            result.unwrap(),
            Some(("job-id".to_string(), "job-type".to_string()))
        );

        let result = get_job_for_docx_upload(&pool, "document-none").await;

        assert!(result.is_ok());
        assert_eq!(result.unwrap(), None);
    }

    fn two_parts() -> [SaveBomPart; 2] {
        [
            SaveBomPart {
                sha: "sha_document".to_string(),
                path: "word/document.xml".to_string(),
            },
            SaveBomPart {
                sha: "sha_styles".to_string(),
                path: "word/styles.xml".to_string(),
            },
        ]
    }

    async fn saved_paths(pool: &Pool<Postgres>) -> anyhow::Result<Vec<String>> {
        Ok(sqlx::query_scalar!(
            r#"SELECT "path" FROM "BomPart" WHERE "documentBomId" = $1 ORDER BY "path""#,
            1
        )
        .fetch_all(pool)
        .await?)
    }

    #[sqlx::test(fixtures(path = "../fixtures", scripts("basic_user_with_document.sql")))]
    async fn a_redelivered_upload_keeps_one_row_per_part(
        pool: Pool<Postgres>,
    ) -> anyhow::Result<()> {
        save_bom_parts_to_db(&pool, &two_parts(), 1).await?;
        let mut replaced = save_bom_parts_to_db(&pool, &two_parts(), 1).await?;
        replaced.sort();

        assert_eq!(replaced, ["sha_document", "sha_styles"]);
        assert_eq!(
            saved_paths(&pool).await?,
            ["word/document.xml", "word/styles.xml"]
        );

        Ok(())
    }

    #[sqlx::test(fixtures(path = "../fixtures", scripts("basic_user_with_document.sql")))]
    async fn simultaneous_deliveries_keep_one_row_per_part(
        pool: Pool<Postgres>,
    ) -> anyhow::Result<()> {
        let parts = two_parts();

        let (first, second) = futures::join!(
            save_bom_parts_to_db(&pool, &parts, 1),
            save_bom_parts_to_db(&pool, &parts, 1),
        );
        first?;
        second?;

        assert_eq!(
            saved_paths(&pool).await?,
            ["word/document.xml", "word/styles.xml"]
        );

        Ok(())
    }
}
