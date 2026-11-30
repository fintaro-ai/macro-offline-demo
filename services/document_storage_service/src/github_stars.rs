//! The public GitHub star count shown in onboarding.
//!
//! The browser asks this service instead of `api.github.com`, so the web app's
//! `connect-src` does not have to allow GitHub's API. The answer is cached in
//! memory; GitHub's unauthenticated limit (60 requests an hour per address)
//! is then hit by neither many users nor restarts of a page.

use std::{
    sync::Arc,
    time::{Duration, Instant},
};

use anyhow::{Context, bail};
use axum::{
    Json, Router,
    extract::State,
    http::{HeaderValue, StatusCode, header::CACHE_CONTROL},
    response::{IntoResponse, Response},
    routing::get,
};
use serde::Serialize;
use tokio::sync::Mutex;
use utoipa::ToSchema;

#[cfg(test)]
mod test;

/// Route of the public star count endpoint (also served under `/dss`).
pub(crate) const PATH: &str = "/github/stars";

/// The repository whose stars are shown.
const REPOSITORY_URL: &str = "https://api.github.com/repos/macro-inc/macro";

/// How long a fetched count is served without asking GitHub again.
const FRESH_FOR: Duration = Duration::from_secs(60 * 60);

/// Longest wait for GitHub; the onboarding view does not wait for the count.
const FETCH_TIMEOUT: Duration = Duration::from_secs(5);

const CACHE_CONTROL_VALUE: &str = "public, max-age=3600";

/// The star count of the repository.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, ToSchema)]
pub struct GithubStarsResponse {
    pub stars: u64,
}

/// Fetches and caches the count. One request to GitHub at a time; when GitHub
/// cannot be reached the last known count is served, however old.
pub(crate) struct GithubStars {
    client: reqwest::Client,
    url: String,
    cached: Mutex<Option<(Instant, u64)>>,
}

impl GithubStars {
    pub(crate) fn new() -> anyhow::Result<Self> {
        Self::with_url(REPOSITORY_URL)
    }

    fn with_url(url: &str) -> anyhow::Result<Self> {
        let client = reqwest::Client::builder()
            .timeout(FETCH_TIMEOUT)
            .user_agent("macro-document-storage-service")
            .build()
            .context("expected to build the GitHub client")?;
        Ok(Self {
            client,
            url: url.to_owned(),
            cached: Mutex::new(None),
        })
    }

    pub(crate) async fn stars(&self) -> anyhow::Result<u64> {
        // Held across the fetch so concurrent callers share one request.
        let mut cached = self.cached.lock().await;
        if let Some((fetched_at, stars)) = *cached
            && fetched_at.elapsed() < FRESH_FOR
        {
            return Ok(stars);
        }
        match self.fetch().await {
            Ok(stars) => {
                *cached = Some((Instant::now(), stars));
                Ok(stars)
            }
            Err(error) => match *cached {
                Some((_, stars)) => {
                    tracing::warn!(error = %error, "GitHub star count unavailable, serving the last one");
                    Ok(stars)
                }
                None => Err(error),
            },
        }
    }

    async fn fetch(&self) -> anyhow::Result<u64> {
        let response = self
            .client
            .get(&self.url)
            .header("accept", "application/vnd.github+json")
            .send()
            .await
            .context("GitHub request failed")?;
        if !response.status().is_success() {
            bail!("GitHub answered {}", response.status());
        }
        let body: serde_json::Value = response.json().await.context("GitHub answer is not JSON")?;
        body.get("stargazers_count")
            .and_then(serde_json::Value::as_u64)
            .context("GitHub answer has no star count")
    }
}

/// The public star count of the Macro repository, cached for an hour.
#[utoipa::path(
    get,
    path = "/github/stars",
    tag = "macro cloud storage service",
    responses(
        (status = 200, description = "Star count; public and cacheable for an hour", body = GithubStarsResponse),
        (status = 502, description = "GitHub could not be reached and no earlier count is known"),
    )
)]
pub(crate) async fn get_github_stars(State(stars): State<Arc<GithubStars>>) -> Response {
    match stars.stars().await {
        Ok(stars) => (
            [(CACHE_CONTROL, HeaderValue::from_static(CACHE_CONTROL_VALUE))],
            Json(GithubStarsResponse { stars }),
        )
            .into_response(),
        Err(error) => {
            tracing::warn!(error = %error, "GitHub star count unavailable");
            StatusCode::BAD_GATEWAY.into_response()
        }
    }
}

/// Public, read-only router; it carries no authentication and no user data.
pub(crate) fn router(stars: Arc<GithubStars>) -> Router {
    Router::new()
        .route(PATH, get(get_github_stars))
        .with_state(stars)
}
