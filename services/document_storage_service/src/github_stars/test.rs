use std::sync::atomic::{AtomicUsize, Ordering};

use axum::{body::Body, http::Request};
use http_body_util::BodyExt;
use tower::ServiceExt;

use super::*;

/// A stand-in for GitHub on a local port; counts its requests and answers
/// with `body` until `healthy` is turned off.
struct FakeGithub {
    url: String,
    requests: Arc<AtomicUsize>,
    healthy: Arc<std::sync::atomic::AtomicBool>,
}

async fn fake_github(body: serde_json::Value) -> FakeGithub {
    let requests = Arc::new(AtomicUsize::new(0));
    let healthy = Arc::new(std::sync::atomic::AtomicBool::new(true));
    let app = Router::new().route(
        "/repo",
        get({
            let requests = requests.clone();
            let healthy = healthy.clone();
            move || {
                let requests = requests.clone();
                let healthy = healthy.clone();
                let body = body.clone();
                async move {
                    requests.fetch_add(1, Ordering::SeqCst);
                    if healthy.load(Ordering::SeqCst) {
                        Json(body).into_response()
                    } else {
                        StatusCode::FORBIDDEN.into_response()
                    }
                }
            }
        }),
    );
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}/repo", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
    FakeGithub {
        url,
        requests,
        healthy,
    }
}

#[tokio::test]
async fn serves_the_star_count_and_asks_github_once_per_hour() {
    let github = fake_github(serde_json::json!({ "stargazers_count": 4242 })).await;
    let stars = Arc::new(GithubStars::with_url(&github.url).unwrap());

    for _ in 0..3 {
        let response = router(stars.clone())
            .oneshot(Request::builder().uri(PATH).body(Body::empty()).unwrap())
            .await
            .unwrap();
        assert_eq!(response.status(), 200);
        assert_eq!(response.headers()[CACHE_CONTROL], "public, max-age=3600");
        let body = response.into_body().collect().await.unwrap().to_bytes();
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(json, serde_json::json!({ "stars": 4242 }));
    }
    assert_eq!(github.requests.load(Ordering::SeqCst), 1);
}

#[tokio::test]
async fn answers_502_when_github_fails_and_nothing_is_cached() {
    let github = fake_github(serde_json::json!({ "stargazers_count": 1 })).await;
    github.healthy.store(false, Ordering::SeqCst);
    let stars = Arc::new(GithubStars::with_url(&github.url).unwrap());

    let response = router(stars)
        .oneshot(Request::builder().uri(PATH).body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(response.status(), 502);
}

#[tokio::test]
async fn serves_the_last_count_when_github_fails_later() {
    let github = fake_github(serde_json::json!({ "stargazers_count": 7 })).await;
    let stars = GithubStars::with_url(&github.url).unwrap();
    assert_eq!(stars.stars().await.unwrap(), 7);

    // Age the cached count past its freshness, then break GitHub.
    let mut cached = stars.cached.lock().await;
    *cached = Some((Instant::now() - FRESH_FOR - Duration::from_secs(1), 7));
    drop(cached);
    github.healthy.store(false, Ordering::SeqCst);

    assert_eq!(stars.stars().await.unwrap(), 7);
    assert_eq!(github.requests.load(Ordering::SeqCst), 2);
}

#[tokio::test]
async fn rejects_answers_without_a_valid_star_count() {
    for body in [
        serde_json::json!({}),
        serde_json::json!({ "stargazers_count": -1 }),
        serde_json::json!({ "stargazers_count": "12" }),
        serde_json::json!([1]),
    ] {
        let github = fake_github(body.clone()).await;
        let stars = GithubStars::with_url(&github.url).unwrap();
        assert!(stars.stars().await.is_err(), "must reject {body}");
    }
}
