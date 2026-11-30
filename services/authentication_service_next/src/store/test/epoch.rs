use super::*;

pub(super) async fn contract(
    store: &PgStore,
    profile: &Profile,
    other: &Profile,
    deadline: DateTime<Utc>,
    pool: &PgPool,
) -> Result<()> {
    let first = store
        .create_session(profile, &hash("epoch-first"), deadline)
        .await?;
    let second = store
        .create_session(profile, &hash("epoch-second"), deadline)
        .await?;
    store
        .create_session(other, &hash("epoch-control"), deadline)
        .await?;
    let identity = SessionSubject {
        issuer: "https://identity.example.test".into(),
        subject: "opaque:subject:not-a-uuid".into(),
    };
    store.revoke_identity_sessions(&identity).await?;
    // Revocation must change one identity, without updating historical families.
    let untouched: i64 = sqlx::query_scalar(
        "SELECT count(*) FROM auth_session_families WHERE id=ANY($1) AND revoked_at IS NULL",
    )
    .bind(vec![first.id, second.id])
    .fetch_one(pool)
    .await?;
    assert_eq!(untouched, 2);
    assert!(store.lookup_session(&hash("epoch-first")).await?.is_none());
    assert!(store.inspect_refresh(&hash("epoch-first")).await?.is_none());
    assert!(
        store
            .rotate_session(&hash("epoch-second"), &hash("epoch-stale-next"))
            .await?
            .is_none()
    );
    assert!(
        store
            .inspect_refresh(&hash("epoch-control"))
            .await?
            .is_some()
    );

    let fresh = store
        .create_session(profile, &hash("epoch-fresh"), deadline)
        .await?;
    assert!(store.lookup_session(&hash("epoch-fresh")).await?.is_some());
    assert!(store.inspect_refresh(&hash("epoch-fresh")).await?.is_some());
    assert!(store.inspect_refresh(&hash("epoch-first")).await?.is_none());
    let (family_epoch, identity_epoch): (i64, i64) = sqlx::query_as("SELECT f.identity_epoch,i.session_epoch FROM auth_session_families f JOIN auth_external_identities i ON i.issuer=f.issuer AND i.subject=f.subject WHERE f.id=$1")
        .bind(fresh.id).fetch_one(pool).await?;
    assert_eq!(family_epoch, identity_epoch);
    assert_eq!(identity_epoch, 1);

    // A previous binary's INSERT must fail closed after a fence even though it
    // omits the new epoch column. No partially created family may survive.
    let mut old_writer = pool.begin().await?;
    let old_id = Uuid::now_v7();
    sqlx::query("INSERT INTO auth_session_families (id,user_id,profile_id,issuer,subject,expires_at) VALUES ($1,$2,$3,$4,$5,$6)")
        .bind(old_id).bind(profile.fusion_user_id).bind(&profile.macro_user_id)
        .bind(&identity.issuer).bind(&identity.subject).bind(deadline)
        .execute(&mut *old_writer).await?;
    let error = sqlx::query(
        "INSERT INTO auth_refresh_tokens (refresh_hash,family_id,generation) VALUES ($1,$2,0)",
    )
    .bind(hash("epoch-old-writer"))
    .bind(old_id)
    .execute(&mut *old_writer)
    .await
    .expect_err("legacy writer must not revive a fenced identity");
    assert!(
        matches!(error, sqlx::Error::Database(ref cause) if cause.code().as_deref() == Some("23514"))
    );
    old_writer.rollback().await?;
    let retained: bool =
        sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM auth_session_families WHERE id=$1)")
            .bind(old_id)
            .fetch_one(pool)
            .await?;
    assert!(!retained);
    let error = sqlx::query(
        "INSERT INTO auth_refresh_tokens (refresh_hash,family_id,generation) VALUES ($1,$2,1)",
    )
    .bind(hash("epoch-old-rotation"))
    .bind(second.id)
    .execute(pool)
    .await
    .expect_err("legacy rotation must not revive an old family");
    assert!(
        matches!(error, sqlx::Error::Database(ref cause) if cause.code().as_deref() == Some("23514"))
    );

    // Concurrent creation may linearize before or after the fence; only the
    // family carrying the resulting epoch can remain usable afterwards.
    for n in 0..8 {
        let token = hash(&format!("epoch-create-race-{n}"));
        let (created, revoked) = tokio::join!(
            store.create_session(profile, &token, deadline),
            store.revoke_identity_sessions(&identity),
        );
        let created = created?;
        revoked?;
        let current: bool = sqlx::query_scalar("SELECT f.identity_epoch=i.session_epoch FROM auth_session_families f JOIN auth_external_identities i ON i.issuer=f.issuer AND i.subject=f.subject WHERE f.id=$1")
            .bind(created.id).fetch_one(pool).await?;
        assert_eq!(store.lookup_session(&token).await?.is_some(), current);
    }
    let token = hash("epoch-rotation-race");
    store.create_session(profile, &token, deadline).await?;
    let next = hash("epoch-rotation-race-next");
    let (rotated, revoked) = tokio::join!(
        store.rotate_session(&token, &next),
        store.revoke_identity_sessions(&identity),
    );
    rotated?;
    revoked?;
    assert!(store.lookup_session(&next).await?.is_none());
    assert!(store.lookup_session(&token).await?.is_none());
    // Import exclusion must use the same bounded fence, without the old
    // identity-then-family write that inverted the refresh lock order.
    let excluded = store
        .resolve_identity(super::identity(
            "epoch-import-exclusion",
            "epoch-import@example.test",
        ))
        .await?;
    let family = store
        .create_session(&excluded, &hash("epoch-import-family"), deadline)
        .await?;
    let changed = PreparedIdentity {
        issuer: "https://identity.example.test".into(),
        subject: "epoch-import-exclusion".into(),
        user_id: excluded.fusion_user_id,
        profile_id: excluded.macro_user_id.clone(),
        mapping_version: 99,
    };
    assert_eq!(
        store.import_prepared(&changed, false).await?,
        ImportOutcome::Excluded
    );
    let untouched: bool =
        sqlx::query_scalar("SELECT revoked_at IS NULL FROM auth_session_families WHERE id=$1")
            .bind(family.id)
            .fetch_one(pool)
            .await?;
    assert!(untouched);
    assert!(
        store
            .lookup_session(&hash("epoch-import-family"))
            .await?
            .is_none()
    );
    assert!(
        store
            .inspect_refresh(&hash("epoch-import-family"))
            .await?
            .is_none()
    );
    Ok(())
}
