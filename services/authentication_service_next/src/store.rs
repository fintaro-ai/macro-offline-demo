//! PostgreSQL identity mappings, one-use login transactions and rotating sessions.
//!
//! Callers validate the OIDC signature, issuer, audience, nonce, verified email and
//! required project role before resolving an identity. Provider subjects are opaque.

#![expect(
    clippy::disallowed_methods,
    reason = "Runtime SQLx queries were explicitly requested for this isolated authentication store"
)]

use anyhow::{Context, Result, bail, ensure};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{PgPool, Postgres, Row, Transaction, postgres::PgPoolOptions};
use uuid::Uuid;

use crate::model::{
    LoginTransaction, LoginTransactionError, Profile, Session, SessionSubject, VerifiedIdentity,
};

const MAX_LOGIN_TRANSACTIONS: i64 = 1000;

/// Persistent authentication state. No raw refresh token is accepted by this API.
#[derive(Clone)]
pub struct PgStore {
    pool: PgPool,
    validated_issuer_alias: bool,
    trusted_issuer: Option<String>,
}

/// A minimal, credential-free mapping exported from the trusted migration source.
#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct PreparedIdentity {
    pub issuer: String,
    pub subject: String,
    pub user_id: Uuid,
    pub profile_id: String,
    pub mapping_version: i64,
}

/// Import results distinguish safe retries from excluded collisions.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ImportOutcome {
    Prepared,
    Unchanged,
    Excluded,
}

/// Credential-free, inspectable result for migration tooling.
#[derive(Serialize)]
pub struct ImportReport {
    pub mapping: PreparedIdentity,
    pub outcome: ImportOutcome,
    pub dry_run: bool,
}

/// A current session with its explicit external identity, without credential material.
#[derive(Clone)]
pub struct SessionIdentity {
    pub session: Session,
    pub issuer: String,
    pub subject: String,
    pub mapping_version: i64,
}

impl PgStore {
    pub fn new(pool: PgPool) -> Self {
        Self {
            pool,
            validated_issuer_alias: false,
            trusted_issuer: None,
        }
    }

    pub async fn connect(database_url: &str) -> Result<Self> {
        let pool = PgPoolOptions::new()
            .max_connections(16)
            .connect(database_url)
            .await?;
        Ok(Self::new(pool))
    }

    async fn transaction(&self) -> Result<Transaction<'_, Postgres>> {
        let mut tx = self.pool.begin().await?;
        sqlx::query("SET LOCAL statement_timeout='5s'")
            .execute(&mut *tx)
            .await?;
        Ok(tx)
    }

    /// Trust one exact issuer from validated deployment configuration. URL spellings
    /// stay exact; only the separately validated historical alias may canonicalize.
    pub fn with_trusted_issuer(mut self, issuer: &str) -> Result<Self> {
        let url = url::Url::parse(issuer)?;
        let loopback = matches!(url.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"));
        ensure!(
            url.scheme() == "https" || (url.scheme() == "http" && loopback),
            "HTTPS issuer required"
        );
        ensure!(
            url.username().is_empty()
                && url.password().is_none()
                && url.query().is_none()
                && url.fragment().is_none(),
            "invalid issuer URL"
        );
        self.trusted_issuer = Some(issuer.to_owned());
        Ok(self)
    }

    fn trusted_issuer(&self) -> Result<&str> {
        self.trusted_issuer
            .as_deref()
            .map(|issuer| self.canonical_issuer(issuer))
            .context("trusted issuer not configured")
    }

    fn check_issuer<'a>(&self, issuer: &'a str) -> Result<&'a str> {
        let issuer = self.canonical_issuer(issuer);
        ensure!(issuer == self.trusted_issuer()?, "issuer not trusted");
        Ok(issuer)
    }

    /// Enable only after validating that these exact issuers identify one instance.
    pub fn with_validated_issuer_alias(mut self, enabled: bool) -> Self {
        self.validated_issuer_alias = enabled;
        self
    }

    fn canonical_issuer<'a>(&self, issuer: &'a str) -> &'a str {
        if self.validated_issuer_alias && issuer == "https://auth.servas.ai" {
            "https://auth.fintaro.ai"
        } else {
            issuer
        }
    }

    /// Enforce a shared row bound across every cooperating service instance.
    pub async fn put_transaction(&self, value: LoginTransaction) -> Result<()> {
        match self.try_put_transaction(value).await {
            Err(error) if error.is::<LoginTransactionError>() => Err(error),
            Err(error) => Err(error.context(LoginTransactionError::Unavailable)),
            result => result,
        }
    }

    async fn try_put_transaction(&self, value: LoginTransaction) -> Result<()> {
        validate_hash(&value.state_hash)?;
        validate_hash(&value.browser_hash)?;
        ensure!(value.expires_at > Utc::now(), "login transaction expired");
        ensure!(
            value.expires_at <= Utc::now() + chrono::Duration::minutes(15),
            "login transaction lifetime exceeds limit"
        );
        let mut tx = self.transaction().await?;
        sqlx::query("SET TRANSACTION ISOLATION LEVEL READ COMMITTED")
            .execute(&mut *tx)
            .await?;
        // The two-int advisory namespace is distinct from the one-bigint
        // identity locks. All login writers take it before cleanup/count/insert.
        // READ COMMITTED gives the following query a fresh view after waiting.
        sqlx::query("SELECT pg_advisory_xact_lock(1296122706,1)")
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM auth_oidc_transactions WHERE state_hash = ANY(ARRAY(SELECT state_hash FROM auth_oidc_transactions WHERE expires_at<=statement_timestamp() ORDER BY expires_at LIMIT $1 FOR UPDATE SKIP LOCKED))")
            .bind(MAX_LOGIN_TRANSACTIONS).execute(&mut *tx).await?;
        // Stop after the fixed cap through the existing expiry index, even if
        // old/noncooperating writers already left a much larger table.
        let capacity = sqlx::query("SELECT count(*) AS occupied, GREATEST(1,CEIL(EXTRACT(EPOCH FROM MIN(expires_at)-clock_timestamp())))::bigint AS retry_after_seconds FROM (SELECT expires_at FROM auth_oidc_transactions ORDER BY expires_at LIMIT $1) bounded")
            .bind(MAX_LOGIN_TRANSACTIONS).fetch_one(&mut *tx).await?;
        if capacity.try_get::<i64, _>("occupied")? >= MAX_LOGIN_TRANSACTIONS {
            let retry_after_seconds =
                u64::try_from(capacity.try_get::<i64, _>("retry_after_seconds")?)
                    .context("invalid capacity retry delay")?;
            // Retain bounded expired-state cleanup even when admission fails.
            tx.commit().await?;
            return Err(LoginTransactionError::Capacity {
                retry_after_seconds,
            }
            .into());
        }
        // Lock contention must not permit inserting a transaction already expired.
        ensure!(value.expires_at > Utc::now(), "login transaction expired");
        sqlx::query("INSERT INTO auth_oidc_transactions (state_hash,browser_hash,nonce,pkce_verifier,return_url,expires_at) VALUES ($1,$2,$3,$4,$5,$6)")
            .bind(value.state_hash).bind(value.browser_hash).bind(value.nonce)
            .bind(value.pkce_verifier).bind(value.return_url).bind(value.expires_at)
            .execute(&mut *tx).await?;
        tx.commit().await?;
        Ok(())
    }

    /// Every callback consumes state, including an expired or wrong-browser callback.
    pub async fn consume_transaction(
        &self,
        state_hash: &str,
        browser_hash: &str,
    ) -> Result<Option<LoginTransaction>> {
        validate_hash(state_hash)?;
        let row = sqlx::query("DELETE FROM auth_oidc_transactions WHERE state_hash=$1 RETURNING state_hash,browser_hash,nonce,pkce_verifier,return_url,expires_at,expires_at > clock_timestamp() AS valid")
            .bind(state_hash).fetch_optional(&self.pool).await?;
        let Some(row) = row else { return Ok(None) };
        if row.try_get::<String, _>("browser_hash")? != browser_hash
            || !row.try_get::<bool, _>("valid")?
        {
            return Ok(None);
        }
        Ok(Some(LoginTransaction {
            state_hash: row.try_get("state_hash")?,
            browser_hash: row.try_get("browser_hash")?,
            nonce: row.try_get("nonce")?,
            pkce_verifier: row.try_get("pkce_verifier")?,
            return_url: row.try_get("return_url")?,
            expires_at: row.try_get("expires_at")?,
        }))
    }

    /// Import by explicit internal UUID and profile key; never infer links from email.
    /// Dry-run executes the same locks/checks/writes and rolls the transaction back.
    pub async fn import_prepared(
        &self,
        value: &PreparedIdentity,
        dry_run: bool,
    ) -> Result<ImportOutcome> {
        Ok(self.import_prepared_report(value, dry_run).await?.outcome)
    }

    /// Return the exact requested mapping alongside its dry-run or applied outcome.
    pub async fn import_prepared_report(
        &self,
        value: &PreparedIdentity,
        dry_run: bool,
    ) -> Result<ImportReport> {
        ensure!(
            !value.subject.is_empty() && value.mapping_version > 0,
            "invalid identity mapping"
        );
        let issuer = self.check_issuer(&value.issuer)?;
        let mut tx = self.transaction().await?;
        lock_identity(&mut tx, issuer, &value.subject).await?;
        sqlx::query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))")
            .bind(format!("macro-account:{}", value.user_id))
            .execute(&mut *tx)
            .await?;
        let existing = sqlx::query("SELECT user_id,profile_id,mapping_version,status FROM auth_external_identities WHERE issuer=$1 AND subject=$2 FOR UPDATE")
            .bind(issuer).bind(&value.subject).fetch_optional(&mut *tx).await?;
        let valid_profile: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM \"User\" WHERE id=$1 AND macro_user_id=$2)",
        )
        .bind(&value.profile_id)
        .bind(value.user_id)
        .fetch_one(&mut *tx)
        .await?;
        let collision: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM auth_external_identities WHERE issuer=$1 AND profile_id=$2 AND subject<>$3)")
            .bind(issuer).bind(&value.profile_id).bind(&value.subject).fetch_one(&mut *tx).await?;
        let outcome = if let Some(ref row) = existing {
            if row.try_get::<Option<Uuid>, _>("user_id")? == Some(value.user_id)
                && row.try_get::<Option<String>, _>("profile_id")?.as_deref()
                    == Some(value.profile_id.as_str())
                && row.try_get::<i64, _>("mapping_version")? == value.mapping_version
                && row.try_get::<String, _>("status")? != "excluded"
                && valid_profile
                && !collision
            {
                ImportOutcome::Unchanged
            } else {
                ImportOutcome::Excluded
            }
        } else if valid_profile && !collision {
            ImportOutcome::Prepared
        } else {
            ImportOutcome::Excluded
        };
        match outcome {
            ImportOutcome::Prepared => {
                sqlx::query("INSERT INTO auth_external_identities (issuer,subject,user_id,profile_id,status,mapping_version) VALUES ($1,$2,$3,$4,'prepared',$5) ON CONFLICT DO NOTHING")
                    .bind(issuer).bind(&value.subject).bind(value.user_id).bind(&value.profile_id)
                    .bind(value.mapping_version).execute(&mut *tx).await?;
            }
            ImportOutcome::Excluded => {
                sqlx::query("INSERT INTO auth_external_identities (issuer,subject,status,mapping_version) VALUES ($1,$2,'excluded',$3) ON CONFLICT (issuer,subject) DO UPDATE SET status='excluded',session_epoch=auth_external_identities.session_epoch+1,updated_at=now()")
                    .bind(issuer).bind(&value.subject).bind(value.mapping_version).execute(&mut *tx).await?;
            }
            ImportOutcome::Unchanged => {}
        }
        if dry_run {
            tx.rollback().await?
        } else {
            tx.commit().await?
        }
        Ok(ImportReport {
            mapping: value.clone(),
            outcome,
            dry_run,
        })
    }

    /// The caller must validate the project's user role before calling this method.
    pub async fn resolve_identity(&self, identity: VerifiedIdentity) -> Result<Profile> {
        ensure!(
            identity.email_verified && !identity.email.is_empty() && !identity.subject.is_empty(),
            "verified identity required"
        );
        let issuer = self.check_issuer(&identity.issuer)?;
        let mut tx = self.transaction().await?;
        lock_identity(&mut tx, issuer, &identity.subject).await?;
        let row = sqlx::query("SELECT user_id,profile_id,status FROM auth_external_identities WHERE issuer=$1 AND subject=$2 FOR UPDATE")
            .bind(issuer).bind(&identity.subject).fetch_optional(&mut *tx).await?;
        if let Some(row) = row {
            ensure!(
                row.try_get::<String, _>("status")? != "excluded",
                "identity excluded"
            );
            let user_id: Uuid = row.try_get("user_id")?;
            let profile_id: String = row.try_get("profile_id")?;
            let profile = load_profile(&mut tx, user_id, &profile_id)
                .await?
                .context("mapped account unavailable")?;
            sqlx::query("UPDATE auth_external_identities SET status='active',verified_at=COALESCE(verified_at,now()),last_authenticated_at=now(),updated_at=now() WHERE issuer=$1 AND subject=$2")
                .bind(issuer).bind(&identity.subject).execute(&mut *tx).await?;
            tx.commit().await?;
            return Ok(profile);
        }

        let user_id = Uuid::now_v7();
        let email = identity.email.trim().to_lowercase();
        let profile_id = format!("macro|{email}");
        // A profile collision is excluded, never adopted even for a verified email.
        // The profile PK also enforces this against concurrent new-subject logins.
        sqlx::query("SAVEPOINT provision_identity")
            .execute(&mut *tx)
            .await?;
        let provisioned = provision_profile(&mut tx, user_id, &profile_id, &email).await?;
        if !provisioned {
            sqlx::query("ROLLBACK TO SAVEPOINT provision_identity")
                .execute(&mut *tx)
                .await?;
            sqlx::query("INSERT INTO auth_external_identities (issuer,subject,status) VALUES ($1,$2,'excluded') ON CONFLICT DO NOTHING")
                .bind(issuer).bind(&identity.subject).execute(&mut *tx).await?;
            tx.commit().await?;
            bail!("identity profile collision excluded");
        }
        sqlx::query("INSERT INTO auth_external_identities (issuer,subject,user_id,profile_id,status,verified_at,last_authenticated_at) VALUES ($1,$2,$3,$4,'active',now(),now())")
            .bind(issuer).bind(&identity.subject).bind(user_id).bind(&profile_id).execute(&mut *tx).await?;
        let profile = load_profile(&mut tx, user_id, &profile_id)
            .await?
            .context("new account unavailable")?;
        tx.commit().await?;
        Ok(profile)
    }

    pub async fn create_session(
        &self,
        profile: &Profile,
        refresh_hash: &str,
        expires_at: DateTime<Utc>,
    ) -> Result<Session> {
        validate_hash(refresh_hash)?;
        ensure!(expires_at > Utc::now(), "session expired");
        let mut tx = self.transaction().await?;
        let identity = sqlx::query("SELECT issuer,subject,session_epoch FROM auth_external_identities WHERE user_id=$1 AND profile_id=$2 AND issuer=$3 AND status='active' FOR SHARE")
            .bind(profile.fusion_user_id).bind(&profile.macro_user_id).bind(self.trusted_issuer()?).fetch_optional(&mut *tx).await?.context("active identity required")?;
        let id = Uuid::now_v7();
        let stored_deadline: DateTime<Utc> = sqlx::query_scalar("INSERT INTO auth_session_families (id,user_id,profile_id,issuer,subject,expires_at,identity_epoch) SELECT $1,$2,$3,$4,$5,$6,$7 WHERE $6>clock_timestamp() RETURNING expires_at")
            .bind(id).bind(profile.fusion_user_id).bind(&profile.macro_user_id)
            .bind(identity.try_get::<String,_>("issuer")?).bind(identity.try_get::<String,_>("subject")?)
            .bind(expires_at).bind(identity.try_get::<i64,_>("session_epoch")?).fetch_optional(&mut *tx).await?.context("session deadline expired")?;
        sqlx::query(
            "INSERT INTO auth_refresh_tokens (refresh_hash,family_id,generation) VALUES ($1,$2,0)",
        )
        .bind(refresh_hash)
        .bind(id)
        .execute(&mut *tx)
        .await?;
        tx.commit().await?;
        Ok(Session {
            id,
            profile: profile.clone(),
            expires_at: stored_deadline,
            generation: 0,
        })
    }

    /// Check a refresh before external I/O. The transaction ends before the caller
    /// asks the provider; rotation rechecks every local condition under its own lock.
    pub async fn inspect_refresh(&self, refresh_hash: &str) -> Result<Option<SessionSubject>> {
        validate_hash(refresh_hash)?;
        let mut tx = self.transaction().await?;
        let row = sqlx::query("SELECT f.id,f.user_id,f.profile_id,f.issuer,f.subject,f.generation,f.expires_at,f.revoked_at,f.identity_epoch,t.generation AS token_generation,f.expires_at > clock_timestamp() AS valid FROM auth_refresh_tokens t JOIN auth_session_families f ON f.id=t.family_id WHERE t.refresh_hash=$1 AND f.issuer=$2 FOR UPDATE OF f")
            .bind(refresh_hash).bind(self.trusted_issuer()?).fetch_optional(&mut *tx).await?;
        let Some(row) = row else { return Ok(None) };
        let id: Uuid = row.try_get("id")?;
        let generation: i64 = row.try_get("generation")?;
        let active: bool = sqlx::query_scalar("SELECT true FROM auth_external_identities WHERE issuer=$1 AND subject=$2 AND user_id=$3 AND profile_id=$4 AND status='active' AND session_epoch=$5 FOR SHARE")
            .bind(row.try_get::<String,_>("issuer")?).bind(row.try_get::<String,_>("subject")?)
            .bind(row.try_get::<Uuid,_>("user_id")?).bind(row.try_get::<String,_>("profile_id")?)
            .bind(row.try_get::<i64,_>("identity_epoch")?)
            .fetch_optional(&mut *tx).await?.unwrap_or(false);
        let profile = load_profile(
            &mut tx,
            row.try_get("user_id")?,
            &row.try_get::<String, _>("profile_id")?,
        )
        .await?;
        if row
            .try_get::<Option<DateTime<Utc>>, _>("revoked_at")?
            .is_some()
            || !row.try_get::<bool, _>("valid")?
            || !active
            || profile.is_none()
            || row.try_get::<i64, _>("token_generation")? != generation
        {
            sqlx::query("UPDATE auth_session_families SET revoked_at=COALESCE(revoked_at,now()) WHERE id=$1")
                .bind(id).execute(&mut *tx).await?;
            // Returning an error before this commit would roll back replay revocation.
            tx.commit().await?;
            return Ok(None);
        }
        let identity = SessionSubject {
            issuer: row.try_get("issuer")?,
            subject: row.try_get("subject")?,
        };
        tx.commit().await?;
        Ok(Some(identity))
    }

    /// Invalidate every prior family by changing one identity row, independent of fanout.
    /// New logins use the new epoch; old families remain invalid after reactivation.
    pub async fn revoke_identity_sessions(&self, identity: &SessionSubject) -> Result<()> {
        let issuer = self.check_issuer(&identity.issuer)?;
        ensure!(!identity.subject.is_empty(), "subject required");
        let mut tx = self.transaction().await?;
        sqlx::query("UPDATE auth_external_identities SET session_epoch=session_epoch+1 WHERE issuer=$1 AND subject=$2")
            .bind(issuer).bind(&identity.subject).execute(&mut *tx).await?;
        tx.commit().await?;
        Ok(())
    }

    /// Strict rotation: two tabs using one token cause one success, then family revocation.
    /// Used hashes remain until family cleanup, so every old generation detects reuse.
    pub async fn rotate_session(
        &self,
        refresh_hash: &str,
        new_refresh_hash: &str,
    ) -> Result<Option<Session>> {
        validate_hash(refresh_hash)?;
        validate_hash(new_refresh_hash)?;
        ensure!(
            refresh_hash != new_refresh_hash,
            "refresh rotation requires a new token"
        );
        let mut tx = self.transaction().await?;
        let row = sqlx::query("SELECT f.id,f.user_id,f.profile_id,f.issuer,f.subject,f.generation,f.expires_at,f.revoked_at,f.identity_epoch,t.generation AS token_generation,f.expires_at > clock_timestamp() AS valid FROM auth_refresh_tokens t JOIN auth_session_families f ON f.id=t.family_id WHERE t.refresh_hash=$1 AND f.issuer=$2 FOR UPDATE OF f")
            .bind(refresh_hash).bind(self.trusted_issuer()?).fetch_optional(&mut *tx).await?;
        let Some(row) = row else { return Ok(None) };
        let id: Uuid = row.try_get("id")?;
        let generation: i64 = row.try_get("generation")?;
        let active: bool = sqlx::query_scalar("SELECT true FROM auth_external_identities WHERE issuer=$1 AND subject=$2 AND user_id=$3 AND profile_id=$4 AND status='active' AND session_epoch=$5 FOR SHARE")
            .bind(row.try_get::<String,_>("issuer")?).bind(row.try_get::<String,_>("subject")?)
            .bind(row.try_get::<Uuid,_>("user_id")?).bind(row.try_get::<String,_>("profile_id")?)
            .bind(row.try_get::<i64,_>("identity_epoch")?)
            .fetch_optional(&mut *tx).await?.unwrap_or(false);
        let profile = load_profile(
            &mut tx,
            row.try_get("user_id")?,
            &row.try_get::<String, _>("profile_id")?,
        )
        .await?;
        if row
            .try_get::<Option<DateTime<Utc>>, _>("revoked_at")?
            .is_some()
            || !row.try_get::<bool, _>("valid")?
            || !active
            || profile.is_none()
            || row.try_get::<i64, _>("token_generation")? != generation
        {
            sqlx::query("UPDATE auth_session_families SET revoked_at=COALESCE(revoked_at,now()) WHERE id=$1")
                .bind(id).execute(&mut *tx).await?;
            // Returning an error before this commit would roll back replay revocation.
            tx.commit().await?;
            return Ok(None);
        }
        sqlx::query(
            "INSERT INTO auth_refresh_tokens (refresh_hash,family_id,generation) VALUES ($1,$2,$3)",
        )
        .bind(new_refresh_hash)
        .bind(id)
        .bind(generation + 1)
        .execute(&mut *tx)
        .await?;
        sqlx::query("UPDATE auth_session_families SET generation=generation+1 WHERE id=$1")
            .bind(id)
            .execute(&mut *tx)
            .await?;
        let session = Session {
            id,
            profile: profile.context("active profile required")?,
            expires_at: row.try_get("expires_at")?,
            generation: generation + 1,
        };
        tx.commit().await?;
        Ok(Some(session))
    }

    /// Read the current generation only, checking mapping, account and profile existence.
    pub async fn lookup_session(&self, refresh_hash: &str) -> Result<Option<SessionIdentity>> {
        validate_hash(refresh_hash)?;
        let mut tx = self.transaction().await?;
        // Fence the exact issuer/subject lookup before account/profile filters.
        // A stale generic plan must not scan every profile of the same root.
        let row = sqlx::query("SELECT f.id,f.user_id,f.profile_id,f.issuer,f.subject,f.generation,f.expires_at,i.mapping_version FROM auth_refresh_tokens t JOIN auth_session_families f ON f.id=t.family_id JOIN LATERAL (SELECT user_id,profile_id,mapping_version,status,session_epoch FROM auth_external_identities WHERE issuer=f.issuer AND subject=f.subject OFFSET 0) i ON i.user_id=f.user_id AND i.profile_id=f.profile_id WHERE t.refresh_hash=$1 AND f.issuer=$2 AND t.generation=f.generation AND f.revoked_at IS NULL AND f.expires_at>clock_timestamp() AND i.status='active' AND i.session_epoch=f.identity_epoch")
            .bind(refresh_hash).bind(self.trusted_issuer()?).fetch_optional(&mut *tx).await?;
        let Some(row) = row else { return Ok(None) };
        let profile = load_profile(
            &mut tx,
            row.try_get("user_id")?,
            &row.try_get::<String, _>("profile_id")?,
        )
        .await?;
        let Some(profile) = profile else {
            return Ok(None);
        };
        Ok(Some(SessionIdentity {
            session: Session {
                id: row.try_get("id")?,
                profile,
                expires_at: row.try_get("expires_at")?,
                generation: row.try_get("generation")?,
            },
            issuer: row.try_get("issuer")?,
            subject: row.try_get("subject")?,
            mapping_version: row.try_get("mapping_version")?,
        }))
    }

    /// Delete expired transient state in bounded batches; consumed refresh hashes
    /// remain until the family's absolute deadline, including revoked families.
    pub async fn cleanup_expired(&self, limit: i64) -> Result<u64> {
        ensure!((1..=5000).contains(&limit), "cleanup batch outside limit");
        let mut tx = self.transaction().await?;
        // A family can hold many rotated generations. Bound token deletion itself
        // before removing empty expired families, rather than cascading all hashes.
        let tokens = sqlx::query("WITH expired AS MATERIALIZED (SELECT id FROM auth_session_families WHERE expires_at<=now() ORDER BY expires_at LIMIT $1 FOR UPDATE SKIP LOCKED), hashes AS (SELECT t.refresh_hash FROM expired f CROSS JOIN LATERAL (SELECT refresh_hash FROM auth_refresh_tokens WHERE family_id=f.id ORDER BY generation LIMIT $1) t LIMIT $1) DELETE FROM auth_refresh_tokens WHERE refresh_hash IN (SELECT refresh_hash FROM hashes)")
            .bind(limit).execute(&mut *tx).await?.rows_affected();
        let sessions = sqlx::query("WITH expired AS MATERIALIZED (SELECT id FROM auth_session_families WHERE expires_at<=now() ORDER BY expires_at LIMIT $1 FOR UPDATE SKIP LOCKED) DELETE FROM auth_session_families f USING expired e WHERE f.id=e.id AND NOT EXISTS (SELECT 1 FROM auth_refresh_tokens t WHERE t.family_id=e.id)")
            .bind(limit).execute(&mut *tx).await?.rows_affected();
        let states = sqlx::query("DELETE FROM auth_oidc_transactions WHERE state_hash IN (SELECT state_hash FROM auth_oidc_transactions WHERE expires_at<=now() ORDER BY expires_at LIMIT $1 FOR UPDATE SKIP LOCKED)")
            .bind(limit).execute(&mut *tx).await?.rows_affected();
        tx.commit().await?;
        Ok(tokens + sessions + states)
    }

    pub async fn revoke_session(&self, refresh_hash: &str) -> Result<()> {
        validate_hash(refresh_hash)?;
        sqlx::query("UPDATE auth_session_families SET revoked_at=COALESCE(revoked_at,now()) WHERE id=(SELECT family_id FROM auth_refresh_tokens WHERE refresh_hash=$1)")
            .bind(refresh_hash).execute(&self.pool).await?;
        Ok(())
    }

    pub async fn revoke_all_sessions(&self, user_id: Uuid) -> Result<()> {
        let mut tx = self.transaction().await?;
        sqlx::query("UPDATE auth_session_families SET revoked_at=COALESCE(revoked_at,now()) WHERE user_id=$1 AND revoked_at IS NULL")
            .bind(user_id).execute(&mut *tx).await?;
        tx.commit().await?;
        Ok(())
    }

    /// A trusted lifecycle consumer can deactivate the mapping and sessions atomically.
    pub async fn exclude_identity(&self, issuer: &str, subject: &str) -> Result<()> {
        let issuer = self.check_issuer(issuer)?;
        let mut tx = self.transaction().await?;
        lock_identity(&mut tx, issuer, subject).await?;
        sqlx::query("UPDATE auth_external_identities SET status='excluded',session_epoch=session_epoch+1,updated_at=now() WHERE issuer=$1 AND subject=$2")
            .bind(issuer).bind(subject).execute(&mut *tx).await?;
        tx.commit().await?;
        Ok(())
    }
}

fn validate_hash(value: &str) -> Result<()> {
    ensure!(
        value.len() == 64
            && value
                .bytes()
                .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)),
        "SHA-256 lowercase hex required"
    );
    Ok(())
}

async fn lock_identity(
    tx: &mut Transaction<'_, Postgres>,
    issuer: &str,
    subject: &str,
) -> Result<()> {
    sqlx::query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))")
        .bind(format!("{issuer}\n{subject}"))
        .execute(&mut **tx)
        .await?;
    Ok(())
}

async fn load_profile(
    tx: &mut Transaction<'_, Postgres>,
    user_id: Uuid,
    profile_id: &str,
) -> Result<Option<Profile>> {
    // Existing JWTs use the internal UUID as root ID and the profile string as user ID.
    let row = sqlx::query("SELECT m.id,u.id AS profile_id,u.email,u.\"organizationId\" AS organization_id FROM macro_user m JOIN \"User\" u ON u.macro_user_id=m.id WHERE m.id=$1 AND u.id=$2")
        .bind(user_id).bind(profile_id).fetch_optional(&mut **tx).await?;
    row.map(|r| {
        Ok(Profile {
            fusion_user_id: r.try_get("id")?,
            macro_user_id: r.try_get("profile_id")?,
            email: r.try_get("email")?,
            organization_id: r.try_get("organization_id")?,
            root_macro_id: Some(user_id),
        })
    })
    .transpose()
}

#[tracing::instrument(skip_all, err)]
async fn provision_profile(
    tx: &mut Transaction<'_, Postgres>,
    user_id: Uuid,
    profile_id: &str,
    email: &str,
) -> Result<bool> {
    // Self-hosted local billing uses an inert unique marker, as the existing
    // authentication service does. User.stripeCustomerId stays NULL.
    let account = sqlx::query("INSERT INTO macro_user (id,username,email,stripe_customer_id) VALUES ($1,$2,$2,$3) ON CONFLICT DO NOTHING")
        .bind(user_id).bind(email).bind(format!("local-stripe-customer-{user_id}")).execute(&mut **tx).await?;
    if account.rows_affected() != 1 {
        return Ok(false);
    }
    let inserted = sqlx::query(
        "INSERT INTO \"User\" (id,email,macro_user_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING",
    )
    .bind(profile_id)
    .bind(email)
    .bind(user_id)
    .execute(&mut **tx)
    .await?;
    if inserted.rows_affected() != 1 {
        return Ok(false);
    }
    // These are local app defaults, not provider or organization grants. Keep
    // them in the same transaction so a missing base role leaves no account.
    let verification = sqlx::query("INSERT INTO macro_user_email_verification (macro_user_id,email,is_verified) VALUES ($1,$2,true) ON CONFLICT DO NOTHING")
        .bind(user_id).bind(email).execute(&mut **tx).await?;
    ensure!(
        verification.rows_affected() == 1,
        "verified email unavailable"
    );
    let role = sqlx::query("INSERT INTO \"RolesOnUsers\" (\"userId\",\"roleId\") SELECT $1,id FROM \"Role\" WHERE id='self_serve' ON CONFLICT DO NOTHING")
        .bind(profile_id).execute(&mut **tx).await?;
    ensure!(
        role.rows_affected() == 1,
        "required self-host base role unavailable"
    );
    Ok(true)
}

#[cfg(test)]
mod test;
