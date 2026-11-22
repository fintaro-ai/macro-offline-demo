use sqlx::PgPool;

use super::get_document_shas;

async fn shas(pool: &PgPool, document_id: &str, version_id: i64) -> Vec<String> {
    let mut shas = get_document_shas(pool, document_id, version_id)
        .await
        .unwrap();
    shas.sort();
    shas
}

#[sqlx::test(fixtures(path = "../../../fixtures", scripts("docx_example")))]
async fn a_document_lists_the_parts_of_each_of_its_versions(pool: PgPool) {
    assert_eq!(
        shas(&pool, "document-one", 1).await,
        ["sha-1", "sha-2", "sha-3"]
    );
    assert_eq!(
        shas(&pool, "document-one", 2).await,
        ["sha-1", "sha-2", "sha-4"]
    );
}

#[sqlx::test(fixtures(path = "../../../fixtures", scripts("docx_example")))]
async fn a_version_lists_parts_only_for_its_document(pool: PgPool) {
    sqlx::query(
        r#"INSERT INTO "Document" (id, name, "fileType", owner)
           VALUES ('document-two', 'second', 'docx', 'macro|user@user.com')"#,
    )
    .execute(&pool)
    .await
    .unwrap();

    assert!(shas(&pool, "document-two", 1).await.is_empty());
    assert!(shas(&pool, "document-two", 99).await.is_empty());
}
