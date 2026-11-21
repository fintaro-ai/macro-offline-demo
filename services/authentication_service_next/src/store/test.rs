mod epoch;
use super::*;
use std::{future::IntoFuture, path::PathBuf, sync::Arc};
use tokio::sync::Barrier;

fn identity(subject: &str, email: &str) -> VerifiedIdentity {
    VerifiedIdentity {
        issuer: "https://identity.example.test".into(),
        subject: subject.into(),
        email: email.into(),
        email_verified: true,
        project_id: "test-project".into(),
        organization_id: "test-organization".into(),
    }
}

fn hash(label: &str) -> String {
    use sha2::{Digest, Sha256};
    hex::encode(Sha256::digest(label.as_bytes()))
}

fn login(state: &str, browser: &str) -> LoginTransaction {
    LoginTransaction {
        state_hash: hash(state),
        browser_hash: hash(browser),
        nonce: "test-nonce".into(),
        pkce_verifier: "test-pkce-verifier".into(),
        return_url: "/app".into(),
        expires_at: Utc::now() + chrono::Duration::minutes(5),
    }
}

/// This creates only UUID-named databases on the explicitly dedicated container.
/// The fixture applies the repository's actual baseline and new migration.
#[tokio::test]
#[ignore = "requires dedicated PostgreSQL container and AUTH_STORE_SCHEMA_ROOT"]
async fn postgres_identity_and_session_contract() -> Result<()> {
    let admin_url = std::env::var("AUTH_STORE_TEST_DATABASE_URL")?;
    let mut url = url::Url::parse(&admin_url)?;
    ensure!(
        url.host_str() == Some("127.0.0.1")
            && url.port() == Some(55446)
            && url.path() == "/identity_store",
        "test requires its dedicated disposable server"
    );
    let admin = PgPool::connect(&admin_url).await?;
    let database_name = format!("auth_store_{}", Uuid::now_v7().simple());
    sqlx::query(&format!("CREATE DATABASE {database_name}"))
        .execute(&admin)
        .await?;
    url.set_path(&database_name);
    let pool = PgPoolOptions::new()
        .max_connections(8)
        .connect(url.as_str())
        .await?;
    let root = PathBuf::from(std::env::var("AUTH_STORE_SCHEMA_ROOT")?);
    let baseline =
        std::fs::read_to_string(root.join("crates/macro_db_client/migrations/0001_baseline.sql"))?;
    let migration = std::fs::read_to_string(root.join(
        "crates/macro_db_client/migrations/20261119090003_direct_oidc_identity_sessions.sql",
    ))?;
    sqlx::raw_sql(&baseline).execute(&pool).await?;
    let mut tx = pool.begin().await?;
    sqlx::raw_sql(&migration).execute(&mut *tx).await?;
    tx.commit().await?;
    let epochs =
        std::fs::read_to_string(root.join(
            "crates/macro_db_client/migrations/20261121141206_auth_identity_session_epoch.sql",
        ))?;
    let mut tx = pool.begin().await?;
    sqlx::raw_sql(&epochs).execute(&mut *tx).await?;
    tx.commit().await?;
    let store = PgStore::new(pool.clone()).with_trusted_issuer("https://identity.example.test")?;

    // Missing base-role configuration must not leave a partial new account.
    assert!(
        store
            .resolve_identity(identity("missing-base-role", "missing-role@example.test"))
            .await
            .is_err()
    );
    let orphan_count: i64 = sqlx::query_scalar("SELECT count(*) FROM macro_user")
        .fetch_one(&pool)
        .await?;
    assert_eq!(orphan_count, 0);
    sqlx::query(
        "INSERT INTO \"Role\" (id,description) VALUES ('self_serve','Self-host base role')",
    )
    .execute(&pool)
    .await?;

    let profile = store
        .resolve_identity(identity("opaque:subject:not-a-uuid", "first@example.test"))
        .await?;
    assert_eq!(profile.macro_user_id, "macro|first@example.test");
    assert_eq!(profile.root_macro_id, Some(profile.fusion_user_id));
    let verified: bool = sqlx::query_scalar(
        "SELECT is_verified FROM macro_user_email_verification WHERE macro_user_id=$1 AND email=$2",
    )
    .bind(profile.fusion_user_id)
    .bind("first@example.test")
    .fetch_one(&pool)
    .await?;
    assert!(verified);
    let base_roles: Vec<String> =
        sqlx::query_scalar("SELECT \"roleId\" FROM \"RolesOnUsers\" WHERE \"userId\"=$1")
            .bind(&profile.macro_user_id)
            .fetch_all(&pool)
            .await?;
    assert_eq!(base_roles, vec!["self_serve".to_owned()]);
    assert_eq!(profile.organization_id, None);
    let billing_absent: bool =
        sqlx::query_scalar("SELECT \"stripeCustomerId\" IS NULL FROM \"User\" WHERE id=$1")
            .bind(&profile.macro_user_id)
            .fetch_one(&pool)
            .await?;
    assert!(billing_absent);

    let retry = store
        .resolve_identity(identity(
            "opaque:subject:not-a-uuid",
            "changed@example.test",
        ))
        .await?;
    assert_eq!(retry.fusion_user_id, profile.fusion_user_id);
    assert_eq!(retry.email, "first@example.test");
    assert!(
        store
            .resolve_identity(identity("different-subject", "first@example.test"))
            .await
            .is_err()
    );
    let excluded: String = sqlx::query_scalar(
        "SELECT status FROM auth_external_identities WHERE subject='different-subject'",
    )
    .fetch_one(&pool)
    .await?;
    assert_eq!(excluded, "excluded");
    // Linking can reserve an email before any profile exists. A new subject
    // must neither adopt that reservation nor commit a partially verified user.
    sqlx::query("INSERT INTO macro_user_email_verification (macro_user_id,email,is_verified) VALUES ($1,'pending-link@example.test',false)")
        .bind(profile.fusion_user_id)
        .execute(&pool)
        .await?;
    assert!(
        store
            .resolve_identity(identity(
                "pending-link-subject",
                "pending-link@example.test"
            ))
            .await
            .is_err()
    );
    let pending_owner: (Uuid, bool) = sqlx::query_as("SELECT macro_user_id,is_verified FROM macro_user_email_verification WHERE email='pending-link@example.test'")
        .fetch_one(&pool)
        .await?;
    assert_eq!(pending_owner, (profile.fusion_user_id, false));
    let unowned_profile: i64 = sqlx::query_scalar(
        "SELECT count(*) FROM \"User\" WHERE id='macro|pending-link@example.test'",
    )
    .fetch_one(&pool)
    .await?;
    assert_eq!(unowned_profile, 0);
    let account_count: i64 = sqlx::query_scalar("SELECT count(*) FROM macro_user")
        .fetch_one(&pool)
        .await?;
    assert_eq!(account_count, 1);
    let (new_a, new_b) = tokio::join!(
        store.resolve_identity(identity(
            "concurrent-new-subject",
            "concurrent-new@example.test"
        )),
        store.resolve_identity(identity(
            "concurrent-new-subject",
            "concurrent-new@example.test"
        )),
    );
    assert_eq!(new_a?.fusion_user_id, new_b?.fusion_user_id);
    let mut unverified = identity("unverified", "unverified@example.test");
    unverified.email_verified = false;
    assert!(store.resolve_identity(unverified).await.is_err());

    // Explicit existing UUIDs survive import and callback; no profile/email lookup
    // is used to infer the link.
    let existing_id = Uuid::now_v7();
    sqlx::query("INSERT INTO macro_user(id,username,email,stripe_customer_id) VALUES ($1,'imported@example.test','imported@example.test','local-test-imported')")
        .bind(existing_id).execute(&pool).await?;
    sqlx::query("INSERT INTO \"User\"(id,email,macro_user_id) VALUES ('macro|imported@example.test','imported@example.test',$1)")
        .bind(existing_id).execute(&pool).await?;
    let prepared = PreparedIdentity {
        issuer: "https://identity.example.test".into(),
        subject: "imported-subject".into(),
        user_id: existing_id,
        profile_id: "macro|imported@example.test".into(),
        mapping_version: 1,
    };
    assert_eq!(
        store.import_prepared(&prepared, true).await?,
        ImportOutcome::Prepared
    );
    let imported: i64 = sqlx::query_scalar(
        "SELECT count(*) FROM auth_external_identities WHERE subject='imported-subject'",
    )
    .fetch_one(&pool)
    .await?;
    assert_eq!(imported, 0);
    assert_eq!(
        store.import_prepared(&prepared, false).await?,
        ImportOutcome::Prepared
    );
    assert_eq!(
        store.import_prepared(&prepared, false).await?,
        ImportOutcome::Unchanged
    );
    let mapped = store
        .resolve_identity(identity(
            "imported-subject",
            "different-address@example.test",
        ))
        .await?;
    assert_eq!(mapped.fusion_user_id, existing_id);
    assert_eq!(mapped.macro_user_id, "macro|imported@example.test");
    let existing_defaults: (i64, i64) = sqlx::query_as("SELECT (SELECT count(*) FROM macro_user_email_verification WHERE macro_user_id=$1), (SELECT count(*) FROM \"RolesOnUsers\" WHERE \"userId\"=$2)")
        .bind(existing_id)
        .bind(&mapped.macro_user_id)
        .fetch_one(&pool)
        .await?;
    assert_eq!(existing_defaults, (0, 0));

    let collision = PreparedIdentity {
        subject: "ambiguous-link".into(),
        ..prepared.clone()
    };
    assert_eq!(
        store.import_prepared(&collision, false).await?,
        ImportOutcome::Excluded
    );
    sqlx::query("INSERT INTO \"User\"(id,email,macro_user_id) VALUES ('macro|second@example.test','second@example.test',$1)")
        .bind(existing_id).execute(&pool).await?;
    let second_profile = PreparedIdentity {
        subject: "second-profile-subject".into(),
        profile_id: "macro|second@example.test".into(),
        ..prepared.clone()
    };
    assert_eq!(
        store.import_prepared(&second_profile, false).await?,
        ImportOutcome::Prepared
    );
    let second_mapped = store
        .resolve_identity(identity("second-profile-subject", "second@example.test"))
        .await?;
    assert_eq!(second_mapped.fusion_user_id, existing_id);
    assert_eq!(second_mapped.macro_user_id, "macro|second@example.test");
    let mut untrusted = identity("bad-issuer", "bad@example.test");
    untrusted.issuer = "https://untrusted.example.test".into();
    assert!(store.resolve_identity(untrusted).await.is_err());
    let untrusted_import = PreparedIdentity {
        issuer: "https://untrusted.example.test".into(),
        ..prepared.clone()
    };
    assert!(
        store
            .import_prepared(&untrusted_import, false)
            .await
            .is_err()
    );

    let deadline = Utc::now() + chrono::Duration::hours(1);
    epoch::contract(&store, &profile, &second_mapped, deadline, &pool).await?;
    // Exercise the actual browser HTTP adapter and PostgreSQL rotation together.
    // Only booleans are reported: synthetic credentials never enter test output.
    let http_family = store
        .create_session(&profile, &hash("http-current"), deadline)
        .await?;
    let (_provider, oidc) = crate::oidc::test::provider().await;
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await?;
    let address = listener.local_addr()?;
    let (stop, stopped) = tokio::sync::oneshot::channel::<()>();
    let server = axum::serve(
        listener,
        crate::http::router(crate::oidc::test::configuration(), store.clone(), oidc),
    )
    .with_graceful_shutdown(async {
        let _ = stopped.await;
    });
    let browser = async {
        let result: Result<()> = async {
            let client = openidconnect::reqwest::Client::new();
            let mut refresh = "http-current".to_owned();
            for generation in 1..=2 {
                let response = client.post(format!("http://{address}/jwt/refresh"))
                    .header("Origin", "https://macro-test.servas.ai")
                    .header("Cookie", format!("local-macro-refresh-token={refresh}; __Host-macro_session_epoch=synthetic-epoch"))
                    .send().await?;
                assert_eq!(response.status(), axum::http::StatusCode::OK);
                assert_eq!(response.headers()["Cache-Control"], "no-store");
                assert_eq!(response.headers()["Referrer-Policy"], "no-referrer");
                let cookies = response.headers().get_all("Set-Cookie").iter()
                    .map(|header| Ok(cookie::Cookie::parse(header.to_str()?.to_owned())?))
                    .collect::<Result<Vec<_>>>()?;
                let next = cookies.iter().find(|c| c.name() == "local-macro-refresh-token")
                    .context("refresh cookie required")?;
                assert!(!next.value().is_empty() && next.value() != refresh);
                assert_eq!(next.secure(), Some(true));
                assert_eq!(next.http_only(), Some(true));
                assert_eq!(next.same_site(), Some(cookie::SameSite::Lax));
                assert_eq!(next.path(), Some("/"));
                assert_eq!(next.domain(), None);
                assert!(next.max_age().is_some_and(|age| age.whole_seconds() > 0 && age.whole_seconds() <= 3600));
                assert!(!cookies.iter().any(|c| c.name().starts_with("__Host-macro_session_")));
                let bytes = response.bytes().await?;
                let body: serde_json::Value = serde_json::from_slice(&bytes)?;
                let json_refresh = body.get("refresh_token").and_then(serde_json::Value::as_str);
                eprintln!("refresh_http_contract generation={generation} json_refresh_nonempty={} cookie_refresh_nonempty={} cookie_matches_json={}",
                    json_refresh.is_some_and(|value| !value.is_empty()), !next.value().is_empty(), json_refresh == Some(next.value()));
                assert!(json_refresh.is_some_and(str::is_empty), "browser JSON must contain no refresh credential");
                assert!(!bytes.windows(next.value().len()).any(|window| window == next.value().as_bytes()),
                    "refresh credential must not occur anywhere in the response body");
                let json_access = body.get("access_token").and_then(serde_json::Value::as_str).context("access token required")?;
                assert!(!json_access.is_empty());
                assert!(cookies.iter().any(|c| c.name() == "local-macro-access-token" && c.value() == json_access));
                refresh = next.value().to_owned();
                let actual: i64 = sqlx::query_scalar("SELECT generation FROM auth_session_families WHERE id=$1")
                    .bind(http_family.id).fetch_one(&pool).await?;
                assert_eq!(actual, generation);
                assert!(store.inspect_refresh(&hash(&refresh)).await?.is_some(), "new HttpOnly credential remains usable");
            }
            let replay = client.post(format!("http://{address}/jwt/refresh"))
                .header("Origin", "https://macro-test.servas.ai")
                .header("Cookie", "local-macro-refresh-token=http-current")
                .send().await?;
            assert_eq!(replay.status(), axum::http::StatusCode::UNAUTHORIZED);
            assert!(store.inspect_refresh(&hash(&refresh)).await?.is_none(), "HTTP replay still commits family revocation");
            Ok(())
        }.await;
        let _ = stop.send(());
        result
    };
    let (served, checked) = tokio::join!(server.into_future(), browser);
    served?;
    checked?;
    let family = store
        .create_session(&profile, &hash("r0"), deadline)
        .await?;
    let inspected = store
        .inspect_refresh(&hash("r0"))
        .await?
        .context("current identity")?;
    assert_eq!(inspected.issuer, "https://identity.example.test");
    assert_eq!(inspected.subject, "opaque:subject:not-a-uuid");
    let generation: i64 =
        sqlx::query_scalar("SELECT generation FROM auth_session_families WHERE id=$1")
            .bind(family.id)
            .fetch_one(&pool)
            .await?;
    assert_eq!(generation, 0, "inspection never consumes the token");
    let rotated = store
        .rotate_session(&hash("r0"), &hash("r1"))
        .await?
        .context("rotation failed")?;
    assert_eq!(rotated.id, family.id);
    assert_eq!(rotated.generation, 1);
    assert_eq!(rotated.expires_at, family.expires_at);
    assert!(store.inspect_refresh(&hash("r0")).await?.is_none());
    assert!(
        store
            .rotate_session(&hash("r1"), &hash("after-replay"))
            .await?
            .is_none()
    );
    let revoked: bool =
        sqlx::query_scalar("SELECT revoked_at IS NOT NULL FROM auth_session_families WHERE id=$1")
            .bind(family.id)
            .fetch_one(&pool)
            .await?;
    assert!(revoked);

    // Concurrent tabs start together. Exactly one succeeds; replay commits a
    // family revocation that invalidates even the successful tab's new token.
    let concurrent = store
        .create_session(&profile, &hash("race0"), deadline)
        .await?;
    let barrier = Arc::new(Barrier::new(2));
    let first_store = store.clone();
    let first_barrier = barrier.clone();
    let a = tokio::spawn(async move {
        first_barrier.wait().await;
        first_store
            .rotate_session(&hash("race0"), &hash("race-a"))
            .await
    });
    let second_store = store.clone();
    let b = tokio::spawn(async move {
        barrier.wait().await;
        second_store
            .rotate_session(&hash("race0"), &hash("race-b"))
            .await
    });
    let a = a.await??;
    let b = b.await??;
    assert_eq!(usize::from(a.is_some()) + usize::from(b.is_some()), 1);
    assert!(
        store
            .rotate_session(&hash("race-a"), &hash("race-after-a"))
            .await?
            .is_none()
    );
    assert!(
        store
            .rotate_session(&hash("race-b"), &hash("race-after-b"))
            .await?
            .is_none()
    );
    let revoked: bool =
        sqlx::query_scalar("SELECT revoked_at IS NOT NULL FROM auth_session_families WHERE id=$1")
            .bind(concurrent.id)
            .fetch_one(&pool)
            .await?;
    assert!(revoked);

    let expiry = store
        .create_session(&profile, &hash("expired"), deadline)
        .await?;
    sqlx::query(
        "UPDATE auth_session_families SET expires_at=now()-interval '1 second' WHERE id=$1",
    )
    .bind(expiry.id)
    .execute(&pool)
    .await?;
    assert!(
        store
            .rotate_session(&hash("expired"), &hash("expired-next"))
            .await?
            .is_none()
    );
    store
        .create_session(&profile, &hash("logout"), deadline)
        .await?;
    store.revoke_session(&hash("logout")).await?;
    assert!(
        store
            .rotate_session(&hash("logout"), &hash("logout-next"))
            .await?
            .is_none()
    );
    store
        .create_session(&profile, &hash("account-a"), deadline)
        .await?;
    store
        .create_session(&profile, &hash("account-b"), deadline)
        .await?;
    store.revoke_all_sessions(profile.fusion_user_id).await?;
    assert!(
        store
            .rotate_session(&hash("account-a"), &hash("account-a-next"))
            .await?
            .is_none()
    );
    assert!(
        store
            .rotate_session(&hash("account-b"), &hash("account-b-next"))
            .await?
            .is_none()
    );
    let exact_a = store
        .create_session(&profile, &hash("exact-a"), deadline)
        .await?;
    let exact_b = store
        .create_session(&second_mapped, &hash("exact-b"), deadline)
        .await?;
    store
        .revoke_identity_sessions(&SessionSubject {
            issuer: "https://identity.example.test".into(),
            subject: "opaque:subject:not-a-uuid".into(),
        })
        .await?;
    assert!(store.inspect_refresh(&hash("exact-a")).await?.is_none());
    assert!(store.inspect_refresh(&hash("exact-b")).await?.is_some());
    let statuses: Vec<(Uuid, bool)> = sqlx::query_as(
        "SELECT id,revoked_at IS NOT NULL FROM auth_session_families WHERE id=ANY($1)",
    )
    .bind(vec![exact_a.id, exact_b.id])
    .fetch_all(&pool)
    .await?;
    assert!(statuses.contains(&(exact_a.id, true)) && statuses.contains(&(exact_b.id, false)));
    // The same opaque subject at another issuer is untouched.
    let other_issuer = "https://other-identity.example.test";
    sqlx::query("INSERT INTO auth_external_identities (issuer,subject,user_id,profile_id,status) VALUES ($1,$2,$3,$4,'active')")
        .bind(other_issuer).bind("opaque:subject:not-a-uuid").bind(profile.fusion_user_id).bind(&profile.macro_user_id)
        .execute(&pool).await?;
    let other_store = store.clone().with_trusted_issuer(other_issuer)?;
    let other_family = other_store
        .create_session(&profile, &hash("other-issuer"), deadline)
        .await?;
    store
        .revoke_identity_sessions(&SessionSubject {
            issuer: "https://identity.example.test".into(),
            subject: "opaque:subject:not-a-uuid".into(),
        })
        .await?;
    assert!(
        other_store
            .inspect_refresh(&hash("other-issuer"))
            .await?
            .is_some(),
        "same subject at a different issuer must not be revoked"
    );
    // Successful preflight releases its family row lock.
    let mut lock_check = pool.begin().await?;
    sqlx::query("SELECT id FROM auth_session_families WHERE id=$1 FOR UPDATE NOWAIT")
        .bind(other_family.id)
        .fetch_one(&mut *lock_check)
        .await?;
    lock_check.rollback().await?;
    // Revocation does not exclude the mapping, so a later provider reactivation can log in.
    store
        .resolve_identity(identity("opaque:subject:not-a-uuid", "first@example.test"))
        .await?;

    store
        .create_session(&mapped, &hash("deactivate"), deadline)
        .await?;
    store
        .exclude_identity("https://identity.example.test", "imported-subject")
        .await?;
    assert!(
        store
            .rotate_session(&hash("deactivate"), &hash("deactivate-next"))
            .await?
            .is_none()
    );
    assert!(
        store
            .resolve_identity(identity("imported-subject", "imported@example.test"))
            .await
            .is_err()
    );

    store
        .put_transaction(login("wrong-browser", "browser"))
        .await?;
    assert!(
        store
            .consume_transaction(&hash("wrong-browser"), &hash("other-browser"))
            .await?
            .is_none()
    );
    assert!(
        store
            .consume_transaction(&hash("wrong-browser"), &hash("browser"))
            .await?
            .is_none()
    );
    store
        .put_transaction(login("expired-state", "browser"))
        .await?;
    sqlx::query("UPDATE auth_oidc_transactions SET expires_at=now()-interval '1 second' WHERE state_hash=$1")
        .bind(hash("expired-state")).execute(&pool).await?;
    assert!(
        store
            .consume_transaction(&hash("expired-state"), &hash("browser"))
            .await?
            .is_none()
    );
    store
        .put_transaction(login("state-race", "browser"))
        .await?;
    let state_hash = hash("state-race");
    let browser_hash = hash("browser");
    let (first, second) = tokio::join!(
        store.consume_transaction(&state_hash, &browser_hash),
        store.consume_transaction(&state_hash, &browser_hash),
    );
    assert_eq!(
        usize::from(first?.is_some()) + usize::from(second?.is_some()),
        1
    );

    store
        .put_transaction(login("missing-browser", "browser"))
        .await?;
    assert!(
        store
            .consume_transaction(&hash("missing-browser"), "")
            .await?
            .is_none()
    );
    assert!(
        store
            .consume_transaction(&hash("missing-browser"), &hash("browser"))
            .await?
            .is_none()
    );
    store
        .put_transaction(login("cleanup-state", "browser"))
        .await?;
    sqlx::query("UPDATE auth_oidc_transactions SET expires_at=now()-interval '1 second' WHERE state_hash=$1")
        .bind(hash("cleanup-state")).execute(&pool).await?;
    assert!(store.cleanup_expired(100).await? >= 2);
    assert!(
        store
            .consume_transaction(&hash("cleanup-state"), &hash("browser"))
            .await?
            .is_none()
    );

    // Cleanup bounds token work even when one expired family has many generations.
    let heavy = store
        .create_session(&profile, &hash("heavy0"), deadline)
        .await?;
    let history: Vec<String> = (1..=25).map(|n| hash(&format!("heavy{n}"))).collect();
    sqlx::query("INSERT INTO auth_refresh_tokens(refresh_hash,family_id,generation) SELECT h,$2,g FROM unnest($1::text[]) WITH ORDINALITY AS history(h,g)")
        .bind(history).bind(heavy.id).execute(&pool).await?;
    sqlx::query(
        "UPDATE auth_session_families SET expires_at=now()-interval '1 second' WHERE id=$1",
    )
    .bind(heavy.id)
    .execute(&pool)
    .await?;
    let before: i64 = sqlx::query_scalar("SELECT count(*) FROM auth_refresh_tokens")
        .fetch_one(&pool)
        .await?;
    store.cleanup_expired(2).await?;
    let after: i64 = sqlx::query_scalar("SELECT count(*) FROM auth_refresh_tokens")
        .fetch_one(&pool)
        .await?;
    assert_eq!(before - after, 2);
    let retained: bool =
        sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM auth_session_families WHERE id=$1)")
            .bind(heavy.id)
            .fetch_one(&pool)
            .await?;
    assert!(retained);

    // Independent adapters/pools must serialize admission at the final slot.
    sqlx::query("INSERT INTO auth_oidc_transactions(state_hash,browser_hash,nonce,pkce_verifier,return_url,expires_at) SELECT md5(g::text)||md5(g::text),repeat('b',64),'nonce','verifier','/app',clock_timestamp()+interval '5 minutes' FROM generate_series(1,999) g")
        .execute(&pool).await?;
    let second_pool = PgPoolOptions::new()
        .max_connections(8)
        .after_connect(|connection, _| {
            Box::pin(async move {
                sqlx::query("SET default_transaction_isolation='repeatable read'")
                    .execute(connection)
                    .await?;
                Ok(())
            })
        })
        .connect(url.as_str())
        .await?;
    let second_store = PgStore::new(second_pool.clone());
    let barrier = Arc::new(Barrier::new(17));
    let mut attempts = Vec::new();
    for n in 0..16 {
        let store = if n % 2 == 0 {
            store.clone()
        } else {
            second_store.clone()
        };
        let barrier = Arc::clone(&barrier);
        attempts.push(tokio::spawn(async move {
            barrier.wait().await;
            store
                .put_transaction(login(&format!("capacity-{n}"), "browser"))
                .await
        }));
    }
    barrier.wait().await;
    let mut admitted = 0;
    let mut denied = 0;
    for attempt in attempts {
        match attempt.await? {
            Ok(()) => admitted += 1,
            Err(error) => match error.downcast_ref::<LoginTransactionError>() {
                Some(LoginTransactionError::Capacity {
                    retry_after_seconds,
                }) => {
                    assert!((1..=300).contains(retry_after_seconds));
                    denied += 1;
                }
                _ => return Err(error),
            },
        }
    }
    assert_eq!((admitted, denied), (1, 15));
    let occupied: i64 = sqlx::query_scalar("SELECT count(*) FROM auth_oidc_transactions")
        .fetch_one(&pool)
        .await?;
    assert_eq!(occupied, 1000);

    // Admission itself reclaims expired credentials without waiting for the timer.
    sqlx::query(
        "UPDATE auth_oidc_transactions SET expires_at=clock_timestamp()-interval '1 second'",
    )
    .execute(&pool)
    .await?;
    store
        .put_transaction(login("after-expiry", "browser"))
        .await?;
    let occupied: i64 = sqlx::query_scalar("SELECT count(*) FROM auth_oidc_transactions")
        .fetch_one(&pool)
        .await?;
    assert_eq!(occupied, 1);

    // A legacy oversized table gets bounded cleanup even on rejection; no
    // callback state is evicted while it is still valid.
    sqlx::query("INSERT INTO auth_oidc_transactions(state_hash,browser_hash,nonce,pkce_verifier,return_url,expires_at) SELECT md5(g::text)||md5(g::text),repeat('b',64),'nonce','verifier','/app',clock_timestamp()-interval '1 second' FROM generate_series(1,2001) g")
        .execute(&pool).await?;
    let error = second_store
        .put_transaction(login("overflow-denied", "browser"))
        .await
        .expect_err("legacy overflow denied");
    assert!(matches!(
        error.downcast_ref::<LoginTransactionError>(),
        Some(LoginTransactionError::Capacity {
            retry_after_seconds: 1
        })
    ));
    let occupied: i64 = sqlx::query_scalar("SELECT count(*) FROM auth_oidc_transactions")
        .fetch_one(&pool)
        .await?;
    assert_eq!(occupied, 1002);
    store
        .put_transaction(login("overflow-recovered", "browser"))
        .await?;
    let occupied: i64 = sqlx::query_scalar("SELECT count(*) FROM auth_oidc_transactions")
        .fetch_one(&pool)
        .await?;
    assert_eq!(occupied, 3);
    assert!(
        store
            .consume_transaction(&hash("after-expiry"), &hash("browser"))
            .await?
            .is_some()
    );
    assert!(
        store
            .consume_transaction(&hash("overflow-denied"), &hash("browser"))
            .await?
            .is_none()
    );
    // A contended global lock times out through the normal storage error and
    // releases its failed transaction; a later request can still acquire it.
    let mut lock_holder = pool.begin().await?;
    sqlx::query("SELECT pg_advisory_xact_lock(1296122706,1)")
        .execute(&mut *lock_holder)
        .await?;
    let error = second_store
        .put_transaction(login("lock-timeout", "browser"))
        .await
        .expect_err("statement timeout bounds lock contention");
    assert!(matches!(
        error.downcast_ref::<LoginTransactionError>(),
        Some(LoginTransactionError::Unavailable)
    ));
    lock_holder.rollback().await?;
    second_store
        .put_transaction(login("after-lock-timeout", "browser"))
        .await?;
    assert!(
        store
            .consume_transaction(&hash("lock-timeout"), &hash("browser"))
            .await?
            .is_none()
    );
    second_pool.close().await;

    // Alias canonicalization is opt-in, exact, and cannot normalize other issuers.
    assert_eq!(
        store.canonical_issuer("https://auth.servas.ai"),
        "https://auth.servas.ai"
    );
    let alias = store.clone().with_validated_issuer_alias(true);
    assert_eq!(
        alias.canonical_issuer("https://auth.servas.ai"),
        "https://auth.fintaro.ai"
    );
    assert_eq!(
        alias.canonical_issuer("https://unrelated.example.test/"),
        "https://unrelated.example.test/"
    );

    pool.close().await;
    sqlx::query(&format!("DROP DATABASE {database_name} WITH (FORCE)"))
        .execute(&admin)
        .await?;
    admin.close().await;
    Ok(())
}
