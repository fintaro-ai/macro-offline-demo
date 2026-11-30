use super::*;
use std::{
    collections::HashMap,
    sync::{
        Arc, Mutex,
        atomic::{AtomicUsize, Ordering},
    },
};
use uuid::Uuid;

#[derive(Clone, Default)]
struct MemoryStore {
    transactions: Arc<Mutex<HashMap<String, LoginTransaction>>>,
    provisions: Arc<AtomicUsize>,
    refresh: Arc<Mutex<Option<String>>>,
    rotations: Arc<AtomicUsize>,
    revocations: Arc<AtomicUsize>,
}

fn profile() -> Profile {
    let id = Uuid::parse_str("0192bd00-0000-7000-8000-000000000001").expect("test ID");
    Profile {
        fusion_user_id: id,
        macro_user_id: "macro|test@example.invalid".into(),
        root_macro_id: Some(id),
        organization_id: Some(3),
        email: "test@example.invalid".into(),
    }
}

impl AuthStore for MemoryStore {
    async fn put_transaction(&self, transaction: LoginTransaction) -> Result<()> {
        self.transactions
            .lock()
            .expect("test lock")
            .insert(transaction.state_hash.clone(), transaction);
        Ok(())
    }
    async fn consume_transaction(
        &self,
        state: &str,
        browser: &str,
    ) -> Result<Option<LoginTransaction>> {
        Ok(self
            .transactions
            .lock()
            .expect("test lock")
            .remove(state)
            .filter(|txn| txn.browser_hash == browser && txn.expires_at > Utc::now()))
    }
    async fn resolve_identity(&self, _identity: VerifiedIdentity) -> Result<Profile> {
        self.provisions.fetch_add(1, Ordering::SeqCst);
        Ok(profile())
    }
    async fn create_session(
        &self,
        profile: &Profile,
        refresh: &str,
        expires_at: DateTime<Utc>,
    ) -> Result<Session> {
        *self.refresh.lock().expect("test lock") = Some(refresh.into());
        Ok(Session {
            id: Uuid::now_v7(),
            profile: profile.clone(),
            expires_at,
            generation: 0,
        })
    }
    async fn inspect_refresh(&self, old: &str) -> Result<Option<SessionSubject>> {
        if self.refresh.lock().expect("test lock").as_deref() != Some(old) {
            return Ok(None);
        }
        Ok(Some(SessionSubject {
            issuer: "https://auth.fintaro.ai".into(),
            subject: "test-subject".into(),
        }))
    }
    async fn revoke_identity_sessions(&self, identity: &SessionSubject) -> Result<()> {
        assert_eq!(identity.issuer, "https://auth.fintaro.ai");
        assert_eq!(identity.subject, "test-subject");
        self.revocations.fetch_add(1, Ordering::SeqCst);
        *self.refresh.lock().expect("test lock") = None;
        Ok(())
    }
    async fn rotate_session(&self, old: &str, new: &str) -> Result<Option<Session>> {
        let mut current = self.refresh.lock().expect("test lock");
        if current.as_deref() != Some(old) {
            return Ok(None);
        }
        *current = Some(new.into());
        self.rotations.fetch_add(1, Ordering::SeqCst);
        Ok(Some(Session {
            id: Uuid::now_v7(),
            profile: profile(),
            expires_at: Utc::now() + Duration::hours(1),
            generation: 1,
        }))
    }
    async fn revoke_session(&self, _refresh: &str) -> Result<()> {
        Ok(())
    }
}

#[derive(Clone)]
struct Provider;
impl IdentityProvider for Provider {
    fn authorize(&self) -> Authorization {
        Authorization {
            url: "https://provider.invalid/authorize?state=test-state"
                .parse()
                .expect("URL"),
            state: "test-state".into(),
            nonce: "test-nonce".into(),
            verifier: "test-pkce".into(),
        }
    }
    async fn exchange(
        &self,
        code: String,
        verifier: String,
        nonce: String,
    ) -> Result<VerifiedIdentity> {
        ensure!(
            code == "test-code" && verifier == "test-pkce" && nonce == "test-nonce",
            "incorrect code exchange input"
        );
        Ok(VerifiedIdentity {
            issuer: "https://auth.fintaro.ai".into(),
            subject: "test-subject".into(),
            email: "test@example.invalid".into(),
            email_verified: true,
            project_id: "test-project".into(),
            organization_id: "test-org".into(),
        })
    }
    fn logout_url(&self) -> Url {
        "https://provider.invalid/logout".parse().expect("URL")
    }
}

fn service(store: MemoryStore) -> AuthService<MemoryStore, Provider> {
    AuthService::new(
        Config {
            client_id: "test-client".into(),
            client_secret: None,
            project_audiences: vec![
                "test-client".into(),
                "test-project".into(),
                "test-broker-client".into(),
                "test-mcp-client".into(),
            ],
            project_id: "test-project".into(),
            organization_id: "test-org".into(),
            callback_url: "https://macro-test.servas.ai/auth/oauth/redirect"
                .parse()
                .expect("URL"),
            frontend_url: "https://macro-test.servas.ai".parse().expect("URL"),
            post_logout_url: "https://macro-test.servas.ai/app/login"
                .parse()
                .expect("URL"),
            signing_key: "test-key-at-least-thirty-two-bytes-long".into(),
            tenant_id: "11111111-1111-4111-8111-111111111111".into(),
            database_url: "postgres://unused".into(),
            bind_address: "127.0.0.1:0".into(),
        },
        store,
        Provider,
    )
}

#[tokio::test]
async fn consumes_denial_wrong_browser_expired_and_replayed_callbacks_before_provisioning() {
    for scenario in [
        "denial",
        "wrong-browser",
        "expired",
        "missing-code",
        "wrong-code",
    ] {
        let store = MemoryStore::default();
        let service = service(store.clone());
        let start = service.begin_login(None, false).await.expect("login start");
        if scenario == "expired" {
            store
                .transactions
                .lock()
                .expect("lock")
                .get_mut(&hash("test-state"))
                .expect("transaction")
                .expires_at = Utc::now() - Duration::seconds(1);
        }
        let browser = if scenario == "wrong-browser" {
            "another-browser"
        } else {
            &start.browser_binding
        };
        let code = match scenario {
            "missing-code" => None,
            "wrong-code" => Some("wrong-code".into()),
            _ => Some("test-code".into()),
        };
        assert!(
            service
                .finish_login("test-state", browser, code, scenario == "denial")
                .await
                .is_err(),
            "must reject {scenario}"
        );
        assert!(
            service
                .finish_login(
                    "test-state",
                    &start.browser_binding,
                    Some("test-code".into()),
                    false
                )
                .await
                .is_err(),
            "state was consumed for {scenario}"
        );
        assert_eq!(store.provisions.load(Ordering::SeqCst), 0);
    }
}

#[tokio::test]
async fn valid_callback_mints_existing_macro_claim_contract_and_preserves_browser_destination() {
    let store = MemoryStore::default();
    let service = service(store.clone());
    let start = service
        .begin_login(
            Some("https%3A%2F%2Fmacro-test.servas.ai%2Fapp%2Fdocument%2Ftest"),
            false,
        )
        .await
        .expect("start");
    let complete = service
        .finish_login(
            "test-state",
            &start.browser_binding,
            Some("test-code".into()),
            false,
        )
        .await
        .expect("callback");
    assert_eq!(
        complete.target.as_str(),
        "https://macro-test.servas.ai/app/document/test"
    );
    let mut validation = jsonwebtoken::Validation::new(jsonwebtoken::Algorithm::HS256);
    validation.set_audience(&["22222222-2222-4222-8222-222222222222"]);
    validation.set_issuer(&["macro-test.servas.ai"]);
    let header =
        jsonwebtoken::decode_header(&complete.tokens.access_token).expect("legacy consumer header");
    assert_eq!(header.alg, jsonwebtoken::Algorithm::HS256);
    assert!(
        header
            .kid
            .as_deref()
            .is_some_and(|kid| !kid.is_empty() && kid != "macro")
    );
    let token = jsonwebtoken::decode::<serde_json::Value>(
        &complete.tokens.access_token,
        &jsonwebtoken::DecodingKey::from_secret(service.config.signing_key.expose().as_bytes()),
        &validation,
    )
    .expect("Macro token accepted");
    assert_eq!(token.claims["tid"], "11111111-1111-4111-8111-111111111111");
    assert_eq!(token.claims["macro_user_id"], "macro|test@example.invalid");
    assert_eq!(token.claims["macro_organization_id"], 3);
    assert_eq!(
        token.claims["fusion_user_id"],
        profile().fusion_user_id.to_string()
    );
    assert_eq!(
        token.claims["root_macro_id"],
        profile().fusion_user_id.to_string()
    );
    assert_eq!(
        token.claims["exp"].as_i64().expect("exp") - token.claims["iat"].as_i64().expect("iat"),
        900
    );
    assert!(complete.tokens.refresh_token.len() >= 32);
    assert_eq!(store.provisions.load(Ordering::SeqCst), 1);
    assert!(
        service
            .finish_login(
                "test-state",
                &start.browser_binding,
                Some("test-code".into()),
                false
            )
            .await
            .is_err()
    );
}

#[tokio::test]
async fn rejects_mobile_and_bad_return_before_transaction_creation() {
    let store = MemoryStore::default();
    let service = service(store.clone());
    assert!(service.begin_login(None, true).await.is_err());
    assert!(
        service
            .begin_login(Some("https%3A%2F%2Fevil.invalid%2Fapp"), false)
            .await
            .is_err()
    );
    assert!(store.transactions.lock().expect("lock").is_empty());
}

#[derive(Clone)]
struct LifecycleProbe {
    result: Arc<AtomicUsize>,
    calls: Arc<AtomicUsize>,
}
impl LifecycleGate for LifecycleProbe {
    async fn check(&self, identity: &SessionSubject) -> Result<LifecycleStatus> {
        assert_eq!(identity.issuer, "https://auth.fintaro.ai");
        assert_eq!(identity.subject, "test-subject");
        self.calls.fetch_add(1, Ordering::SeqCst);
        match self.result.load(Ordering::SeqCst) {
            0 => Ok(LifecycleStatus::Active),
            1 => Ok(LifecycleStatus::Denied),
            _ => anyhow::bail!("provider unavailable"),
        }
    }
}

#[tokio::test]
async fn transient_lifecycle_failure_preserves_refresh_for_retry_but_denial_revokes_identity() {
    let store = MemoryStore::default();
    *store.refresh.lock().expect("lock") = Some(hash("original"));
    let result = Arc::new(AtomicUsize::new(2));
    let calls = Arc::new(AtomicUsize::new(0));
    let service = service(store.clone()).with_lifecycle(LifecycleProbe {
        result: result.clone(),
        calls: calls.clone(),
    });
    let error = service
        .refresh("original")
        .await
        .err()
        .expect("transient failure");
    assert!(error.is::<RefreshUnavailable>());
    assert_eq!(store.rotations.load(Ordering::SeqCst), 0);
    assert_eq!(store.revocations.load(Ordering::SeqCst), 0);
    assert_eq!(
        store.refresh.lock().expect("lock").as_deref(),
        Some(hash("original").as_str())
    );
    result.store(0, Ordering::SeqCst);
    let (tokens, _) = service
        .refresh("original")
        .await
        .expect("same token retry succeeds");
    assert_eq!(store.rotations.load(Ordering::SeqCst), 1);
    result.store(1, Ordering::SeqCst);
    let error = service
        .refresh(&tokens.refresh_token)
        .await
        .err()
        .expect("denial");
    assert!(!error.is::<RefreshUnavailable>());
    assert_eq!(store.rotations.load(Ordering::SeqCst), 1);
    assert_eq!(store.revocations.load(Ordering::SeqCst), 1);
    assert!(store.refresh.lock().expect("lock").is_none());
    let before = calls.load(Ordering::SeqCst);
    assert!(service.refresh(&tokens.refresh_token).await.is_err());
    assert_eq!(
        calls.load(Ordering::SeqCst),
        before,
        "invalid local token never calls provider"
    );
}

#[derive(Clone)]
struct ConcurrentRevoke {
    store: MemoryStore,
}
impl LifecycleGate for ConcurrentRevoke {
    async fn check(&self, identity: &SessionSubject) -> Result<LifecycleStatus> {
        self.store.revoke_identity_sessions(identity).await?;
        Ok(LifecycleStatus::Active)
    }
}
#[tokio::test]
async fn rotation_rechecks_local_revocation_after_provider_success() {
    let store = MemoryStore::default();
    *store.refresh.lock().expect("lock") = Some(hash("original"));
    let service = service(store.clone()).with_lifecycle(ConcurrentRevoke {
        store: store.clone(),
    });
    assert!(service.refresh("original").await.is_err());
    assert_eq!(store.rotations.load(Ordering::SeqCst), 0);
}
