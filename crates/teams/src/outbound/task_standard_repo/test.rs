use macro_db_migrator::MACRO_DB_MIGRATIONS;

use super::*;

const USER: &str = "macro|task-standard@example.com";

async fn seed_team(pool: &PgPool) -> anyhow::Result<Uuid> {
    let macro_user = Uuid::now_v7();
    let team = Uuid::now_v7();
    sqlx::query!(
        "INSERT INTO macro_user (id, username, email, stripe_customer_id) VALUES ($1, $2, $2, $2)",
        macro_user,
        USER
    )
    .execute(pool)
    .await?;
    sqlx::query!(
        r#"INSERT INTO "User" (id, email, macro_user_id) VALUES ($1, $1, $2)"#,
        USER,
        macro_user
    )
    .execute(pool)
    .await?;
    sqlx::query!(
        "INSERT INTO team (id, name, owner_id) VALUES ($1, 'Task standard fixture', $2)",
        team,
        USER
    )
    .execute(pool)
    .await?;
    Ok(team)
}

async fn seed_document(
    pool: &PgPool,
    name: &str,
    file_type: &str,
    skill: bool,
) -> anyhow::Result<Uuid> {
    let id = Uuid::now_v7();
    sqlx::query!(
        r#"INSERT INTO "Document" (id, name, owner, "fileType") VALUES ($1, $2, $3, $4)"#,
        id.to_string(),
        name,
        USER,
        file_type
    )
    .execute(pool)
    .await?;
    if skill {
        sqlx::query!(
            "INSERT INTO document_sub_type (document_id, sub_type) VALUES ($1, 'skill')",
            id.to_string()
        )
        .execute(pool)
        .await?;
    }
    Ok(id)
}

#[sqlx::test(migrator = "MACRO_DB_MIGRATIONS")]
async fn stores_reads_and_clears_the_task_skill(pool: PgPool) -> anyhow::Result<()> {
    let team = seed_team(&pool).await?;
    let skill = seed_document(&pool, "Task standard", "md", true).await?;
    let repo = TaskStandardRepositoryImpl::new(pool.clone());

    assert_eq!(repo.task_skill(&team).await.unwrap(), None);

    repo.set_task_skill(&team, Some(&skill)).await.unwrap();
    let expected = TaskStandardSkill {
        document_id: skill,
        name: "Task standard".to_string(),
    };
    assert_eq!(repo.task_skill(&team).await.unwrap(), Some(expected));

    repo.set_task_skill(&team, None).await.unwrap();
    assert_eq!(repo.task_skill(&team).await.unwrap(), None);
    Ok(())
}

#[sqlx::test(migrator = "MACRO_DB_MIGRATIONS")]
async fn only_active_markdown_skills_are_candidates(pool: PgPool) -> anyhow::Result<()> {
    let skill = seed_document(&pool, "Skill", "md", true).await?;
    let plain = seed_document(&pool, "Plain", "md", false).await?;
    let pdf_skill = seed_document(&pool, "Pdf", "pdf", true).await?;
    let deleted = seed_document(&pool, "Deleted", "md", true).await?;
    sqlx::query!(
        r#"UPDATE "Document" SET "deletedAt" = now() WHERE id = $1"#,
        deleted.to_string()
    )
    .execute(&pool)
    .await?;
    let repo = TaskStandardRepositoryImpl::new(pool.clone());

    assert!(repo.skill_document(&skill).await.unwrap().is_some());
    for document in [plain, pdf_skill, deleted, Uuid::now_v7()] {
        assert_eq!(repo.skill_document(&document).await.unwrap(), None);
    }
    Ok(())
}

#[sqlx::test(migrator = "MACRO_DB_MIGRATIONS")]
async fn a_deleted_skill_reads_as_no_task_standard(pool: PgPool) -> anyhow::Result<()> {
    let team = seed_team(&pool).await?;
    let skill = seed_document(&pool, "Task standard", "md", true).await?;
    let repo = TaskStandardRepositoryImpl::new(pool.clone());
    repo.set_task_skill(&team, Some(&skill)).await.unwrap();

    sqlx::query!(
        r#"UPDATE "Document" SET "deletedAt" = now() WHERE id = $1"#,
        skill.to_string()
    )
    .execute(&pool)
    .await?;
    assert_eq!(repo.task_skill(&team).await.unwrap(), None);

    // A purged document clears the setting through the foreign key.
    sqlx::query!(r#"DELETE FROM "Document" WHERE id = $1"#, skill.to_string())
        .execute(&pool)
        .await?;
    let stored = sqlx::query_scalar!(
        "SELECT task_skill_document_id FROM team_task_settings WHERE team_id = $1",
        team
    )
    .fetch_one(&pool)
    .await?;
    assert_eq!(stored, None);
    Ok(())
}
