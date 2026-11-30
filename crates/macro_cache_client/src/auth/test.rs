//! Run against the CI Redis, or set `REDIS_URL` to a private one.
use super::*;

macro_env_var::maybe_env_var! {
    struct RedisUrl;
}

fn cache() -> MacroCache {
    let redis_url = RedisUrl::new();
    let url = redis_url
        .as_ref()
        .and_then(RedisUrl::value)
        .unwrap_or("redis://127.0.0.1:6379");
    MacroCache::new(url)
}

fn fresh_code(label: &str) -> String {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    format!("test-{label}-{nanos}")
}

#[tokio::test]
async fn a_session_code_redeems_once() {
    let cache = cache();
    let code = fresh_code("once");
    cache
        .set_mobile_login_session(&code, "fake-refresh-token")
        .await
        .unwrap();

    let first = cache.take_mobile_login_session(&code).await.unwrap();
    assert_eq!(
        first.as_ref().map(MobileLoginSession::refresh_token),
        Some("fake-refresh-token")
    );

    let second = cache.take_mobile_login_session(&code).await.unwrap();
    assert!(second.is_none(), "a redeemed code must not redeem again");
}

#[tokio::test]
async fn concurrent_redemptions_yield_exactly_one_success() {
    const CONTENDERS: usize = 32;
    let cache = cache();
    let code = fresh_code("race");
    cache
        .set_mobile_login_session(&code, "fake-refresh-token")
        .await
        .unwrap();

    let barrier = std::sync::Arc::new(tokio::sync::Barrier::new(CONTENDERS));
    let tasks: Vec<_> = (0..CONTENDERS)
        .map(|_| {
            let cache = cache.clone();
            let code = code.clone();
            let barrier = barrier.clone();
            tokio::spawn(async move {
                barrier.wait().await;
                cache.take_mobile_login_session(&code).await.unwrap()
            })
        })
        .collect();

    let mut successes = 0;
    for task in tasks {
        if task.await.unwrap().is_some() {
            successes += 1;
        }
    }
    assert_eq!(
        successes, 1,
        "exactly one concurrent redemption may succeed"
    );
}

#[tokio::test]
async fn a_restored_session_redeems_once_more_within_its_lifetime() {
    let cache = cache();
    let code = fresh_code("restore");
    cache
        .set_mobile_login_session(&code, "fake-refresh-token")
        .await
        .unwrap();

    let mut taken = cache
        .take_mobile_login_session(&code)
        .await
        .unwrap()
        .unwrap();
    let lifetime = std::time::Duration::from_secs(MACRO_MOBILE_LOGIN_SESSION_EXPIRY_SECONDS);
    assert!(!taken.remaining().is_zero() && taken.remaining() <= lifetime);
    // Most of the code's lifetime went by while the refresh failed.
    let left = std::time::Duration::from_secs(2);
    taken.expires_at = std::time::Instant::now() + left;
    assert!(
        cache
            .restore_mobile_login_session(&code, &taken)
            .await
            .unwrap()
    );

    let again = cache
        .take_mobile_login_session(&code)
        .await
        .unwrap()
        .unwrap();
    assert_eq!(again.refresh_token(), "fake-refresh-token");
    // The restore keeps the original deadline instead of starting a new one.
    // Redis keeps whole milliseconds, so allow one.
    assert!(!again.remaining().is_zero());
    assert!(again.remaining() <= left + std::time::Duration::from_millis(1));
    assert!(
        cache
            .take_mobile_login_session(&code)
            .await
            .unwrap()
            .is_none()
    );
}

#[tokio::test]
async fn a_restore_never_overwrites_a_live_code() {
    let cache = cache();
    let code = fresh_code("no-overwrite");
    cache
        .set_mobile_login_session(&code, "fake-first-token")
        .await
        .unwrap();
    let taken = cache
        .take_mobile_login_session(&code)
        .await
        .unwrap()
        .unwrap();
    cache
        .set_mobile_login_session(&code, "fake-second-token")
        .await
        .unwrap();

    assert!(
        !cache
            .restore_mobile_login_session(&code, &taken)
            .await
            .unwrap()
    );
    let live = cache
        .take_mobile_login_session(&code)
        .await
        .unwrap()
        .unwrap();
    assert_eq!(live.refresh_token(), "fake-second-token");
}

#[tokio::test]
async fn errors_and_debug_output_never_contain_the_code_or_token() {
    let cache = MacroCache::new("redis://127.0.0.1:1");
    let code = fresh_code("unreachable");

    let set = cache
        .set_mobile_login_session(&code, "fake-refresh-token")
        .await
        .unwrap_err();
    let take = cache.take_mobile_login_session(&code).await.unwrap_err();
    for error in [set, take] {
        let text = format!("{error:?}");
        assert!(!text.contains(&code), "{text}");
        assert!(!text.contains("fake-refresh-token"), "{text}");
    }

    let session = MobileLoginSession {
        refresh_token: "fake-refresh-token".into(),
        expires_at: std::time::Instant::now(),
    };
    assert!(!format!("{session:?}").contains("fake-refresh-token"));
}

#[tokio::test]
async fn a_session_past_its_original_deadline_is_not_restored() {
    let cache = cache();
    let code = fresh_code("expired");
    cache
        .set_mobile_login_session(&code, "fake-refresh-token")
        .await
        .unwrap();
    let mut taken = cache
        .take_mobile_login_session(&code)
        .await
        .unwrap()
        .unwrap();
    // The refresh outlasted the code's original five minutes.
    taken.expires_at = std::time::Instant::now() - std::time::Duration::from_millis(1);

    assert!(
        !cache
            .restore_mobile_login_session(&code, &taken)
            .await
            .unwrap()
    );
    assert!(
        cache
            .take_mobile_login_session(&code)
            .await
            .unwrap()
            .is_none()
    );
}

#[tokio::test]
async fn support_callbacks_share_one_claim_independent_of_signup_attribution() {
    let cache = cache();
    let key = fresh_code("signup-support");
    cache.mark_user_just_signed_up(&key).await.unwrap();
    cache.mark_signup_support_pending(&key).await.unwrap();

    let (email_code, provider) = tokio::join!(
        cache.take_signup_support_pending(&key),
        cache.take_signup_support_pending(&key),
    );

    assert_ne!(email_code.unwrap(), provider.unwrap());
    assert!(cache.take_user_just_signed_up(&key).await.unwrap());
    assert!(!cache.take_signup_support_pending(&key).await.unwrap());
}

#[tokio::test]
async fn sso_transaction_redeems_once_under_concurrency() {
    let cache = cache();
    let key = fresh_code("sso-race");
    cache
        .store_sso_transaction(&key, "fixture-transaction", 600, &fresh_code("sso-rate"))
        .await
        .unwrap();
    let (first, second) = tokio::join!(
        cache.take_sso_transaction(&key),
        cache.take_sso_transaction(&key)
    );
    assert_eq!(
        usize::from(first.unwrap().is_some()) + usize::from(second.unwrap().is_some()),
        1
    );
    assert!(cache.take_sso_transaction(&key).await.unwrap().is_none());
}

#[tokio::test]
async fn sso_transaction_expires_and_missing_binding_does_not_consume_it() {
    let cache = cache();
    let key = fresh_code("sso-expiry");
    cache
        .store_sso_transaction(&key, "fixture-transaction", 600, &fresh_code("sso-rate"))
        .await
        .unwrap();
    assert!(
        cache
            .take_sso_transaction(&fresh_code("wrong-browser"))
            .await
            .unwrap()
            .is_none()
    );
    let mut connection = cache
        .inner
        .get_multiplexed_async_connection()
        .await
        .unwrap();
    let ttl: i64 = redis::cmd("TTL")
        .arg(&key)
        .query_async(&mut connection)
        .await
        .unwrap();
    assert!((1..=600).contains(&ttl));
    let _: i64 = redis::cmd("EXPIRE")
        .arg(&key)
        .arg(0)
        .query_async(&mut connection)
        .await
        .unwrap();
    assert!(cache.take_sso_transaction(&key).await.unwrap().is_none());
}

#[tokio::test]
async fn sso_start_limit_rejects_without_persisting_another_transaction() {
    let cache = cache();
    let rate_key = fresh_code("sso-limit");
    for _ in 0..30 {
        let key = fresh_code("sso-accepted");
        assert!(
            cache
                .store_sso_transaction(&key, "fixture", 600, &rate_key)
                .await
                .unwrap()
        );
        assert!(cache.take_sso_transaction(&key).await.unwrap().is_some());
    }
    let rejected = fresh_code("sso-rejected");
    assert!(
        !cache
            .store_sso_transaction(&rejected, "fixture", 600, &rate_key)
            .await
            .unwrap()
    );
    assert!(
        cache
            .take_sso_transaction(&rejected)
            .await
            .unwrap()
            .is_none()
    );
    let mut connection = cache
        .inner
        .get_multiplexed_async_connection()
        .await
        .unwrap();
    let ttl: i64 = redis::cmd("TTL")
        .arg(&rate_key)
        .query_async(&mut connection)
        .await
        .unwrap();
    assert!((1..=60).contains(&ttl));
}
