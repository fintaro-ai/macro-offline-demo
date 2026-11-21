//! Browser HTTP boundary. Authentication secrets are never recorded in spans.
use crate::{
    config::Config,
    lifecycle::Lifecycle,
    login_budget::{AdmissionError, LoginBudget},
    model::{LoginTransactionError, RefreshUnavailable, UserTokensResponse},
    oidc::Oidc,
    service::{ACCESS_SECONDS, AuthService, SESSION_DAYS},
    store::PgStore,
};
use anyhow::{Result, ensure};
use axum::{
    Json, Router,
    extract::{Query, State},
    http::{HeaderMap, HeaderValue, StatusCode, header},
    response::{IntoResponse, Redirect, Response},
    routing::{get, post},
};
use chrono::Utc;
use cookie::{Cookie, SameSite};
use openidconnect::CsrfToken;
use serde::Deserialize;
use std::sync::Arc;

const TRANSACTION_COOKIE: &str = "__Host-macro_oidc_txn";
const ACCESS_COOKIE: &str = "local-macro-access-token";
const REFRESH_COOKIE: &str = "local-macro-refresh-token";

type App = AuthService<PgStore, Oidc, Lifecycle>;

struct WebState {
    auth: App,
    logins: LoginBudget,
}

pub fn router(config: Config, store: PgStore, oidc: Oidc) -> Router {
    router_with_lifecycle(config, store, oidc, Lifecycle::Disabled)
}

pub fn router_with_lifecycle(
    config: Config,
    store: PgStore,
    oidc: Oidc,
    lifecycle: Lifecycle,
) -> Router {
    Router::new()
        .route("/health", get(|| async { StatusCode::OK }))
        .route("/login/sso", get(login))
        .route("/oauth/redirect", get(callback))
        .route("/jwt/refresh", post(refresh))
        .route("/logout", get(logout).post(logout))
        .with_state(Arc::new(WebState {
            auth: AuthService::new(config, store, oidc).with_lifecycle(lifecycle),
            logins: LoginBudget::new(),
        }))
}

#[derive(Deserialize)]
struct LoginQuery {
    original_url: Option<String>,
    #[serde(default)]
    is_mobile: bool,
}

async fn login(State(app): State<Arc<WebState>>, Query(query): Query<LoginQuery>) -> Response {
    // This single-replica test budget is global. Forwarded IP headers are not
    // trusted as client identity and cannot allocate independent buckets.
    let _permit = match app.logins.try_start() {
        Ok(permit) => permit,
        Err(error) => return admission_failure(error),
    };
    match app
        .auth
        .begin_login(query.original_url.as_deref(), query.is_mobile)
        .await
    {
        Ok(start) => {
            let mut response = Redirect::to(start.url.as_str()).into_response();
            if append_cookie(
                &mut response,
                secure_cookie(TRANSACTION_COOKIE, start.browser_binding, 300, true),
            )
            .is_err()
            {
                return failure(StatusCode::INTERNAL_SERVER_ERROR);
            }
            no_store(response)
        }
        Err(error) => login_failure(error),
    }
}

#[derive(Deserialize)]
struct CallbackQuery {
    state: String,
    code: Option<String>,
    error: Option<String>,
}

async fn callback(
    State(app): State<Arc<WebState>>,
    headers: HeaderMap,
    Query(query): Query<CallbackQuery>,
) -> Response {
    let browser = read_cookie(&headers, TRANSACTION_COOKIE).unwrap_or_default();
    let result = app
        .auth
        .finish_login(&query.state, &browser, query.code, query.error.is_some())
        .await;
    let mut response = match result {
        Ok(complete) => {
            let mut response = Redirect::to(complete.target.as_str()).into_response();
            if auth_cookies(&mut response, &complete.tokens, complete.expires_at)
                .and_then(|()| begin_browser_session(&mut response))
                .is_err()
            {
                return failure(StatusCode::INTERNAL_SERVER_ERROR);
            }
            response
        }
        Err(_) => failure(StatusCode::UNAUTHORIZED),
    };
    if append_cookie(
        &mut response,
        secure_cookie(TRANSACTION_COOKIE, String::new(), 0, true),
    )
    .is_err()
    {
        return failure(StatusCode::INTERNAL_SERVER_ERROR);
    }
    no_store(response)
}

async fn refresh(State(app): State<Arc<WebState>>, headers: HeaderMap) -> Response {
    if check_origin(&app.auth.config, &headers).is_err() {
        return failure(StatusCode::FORBIDDEN);
    }
    let Some(old) = read_cookie(&headers, REFRESH_COOKIE) else {
        return clear_auth(failure(StatusCode::UNAUTHORIZED));
    };
    match app.auth.refresh(&old).await {
        Ok((tokens, expires_at)) => {
            // Browser JavaScript receives only the short-lived access token. Keep
            // the legacy response shape without exposing the opaque cookie credential.
            let mut response = Json(UserTokensResponse {
                access_token: tokens.access_token.clone(),
                refresh_token: String::new(),
            })
            .into_response();
            if auth_cookies(&mut response, &tokens, expires_at).is_err() {
                return failure(StatusCode::INTERNAL_SERVER_ERROR);
            }
            no_store(response)
        }
        Err(error) => refresh_failure(error),
    }
}

async fn logout(State(app): State<Arc<WebState>>, headers: HeaderMap) -> Response {
    if check_origin(&app.auth.config, &headers).is_err() {
        return failure(StatusCode::FORBIDDEN);
    }
    let refresh = read_cookie(&headers, REFRESH_COOKIE);
    match app.auth.logout(refresh.as_deref()).await {
        Ok(url) => clear_auth(Redirect::to(url.as_str()).into_response()),
        Err(_) => clear_auth(failure(StatusCode::SERVICE_UNAVAILABLE)),
    }
}

fn check_origin(config: &Config, headers: &HeaderMap) -> Result<()> {
    if let Some(origin) = headers.get(header::ORIGIN) {
        ensure!(
            origin.to_str()? == config.frontend_url.origin().ascii_serialization(),
            "origin mismatch"
        );
    } else {
        // Same-origin navigations omit Origin. Reject cross-site requests using Fetch Metadata.
        ensure!(
            headers
                .get("sec-fetch-site")
                .and_then(|v| v.to_str().ok())
                .is_some_and(|v| v == "same-origin"),
            "same-origin request required"
        );
    }
    Ok(())
}

fn auth_cookies(
    response: &mut Response,
    tokens: &UserTokensResponse,
    expires_at: chrono::DateTime<Utc>,
) -> Result<()> {
    append_cookie(
        response,
        secure_cookie(
            ACCESS_COOKIE,
            tokens.access_token.clone(),
            ACCESS_SECONDS,
            true,
        ),
    )?;
    append_cookie(
        response,
        secure_cookie(
            REFRESH_COOKIE,
            tokens.refresh_token.clone(),
            (expires_at - Utc::now()).num_seconds().max(0),
            true,
        ),
    )?;
    append_cookie(
        response,
        secure_cookie("login", "true".into(), SESSION_DAYS * 86400, false),
    )?;
    Ok(())
}

// These readable cookies coordinate browser work; neither is an authorization credential.
// A new epoch belongs to the callback only. Rotating it on refresh would reject
// the same response and invalidate the other tabs' pending work.
fn begin_browser_session(response: &mut Response) -> Result<()> {
    append_cookie(
        response,
        secure_cookie(
            "__Host-macro_session_epoch",
            CsrfToken::new_random_len(24).secret().clone(),
            SESSION_DAYS * 86400,
            false,
        ),
    )?;
    for name in ["__Host-macro_session_ending", "macro_abgemeldet"] {
        append_cookie(response, secure_cookie(name, String::new(), 0, false))?;
    }
    Ok(())
}

fn clear_auth(mut response: Response) -> Response {
    for name in [ACCESS_COOKIE, REFRESH_COOKIE, TRANSACTION_COOKIE, "login"] {
        if append_cookie(
            &mut response,
            secure_cookie(name, String::new(), 0, name != "login"),
        )
        .is_err()
        {
            return failure(StatusCode::INTERNAL_SERVER_ERROR);
        }
    }
    for name in ["__Host-macro_session_ending", "macro_abgemeldet"] {
        if append_cookie(
            &mut response,
            secure_cookie(name, "1".into(), SESSION_DAYS * 86400, false),
        )
        .is_err()
        {
            return failure(StatusCode::INTERNAL_SERVER_ERROR);
        }
    }
    no_store(response)
}

fn secure_cookie(
    name: &'static str,
    value: String,
    seconds: i64,
    http_only: bool,
) -> Cookie<'static> {
    Cookie::build((name, value))
        .path("/")
        .secure(true)
        .http_only(http_only)
        .same_site(SameSite::Lax)
        .max_age(cookie::time::Duration::seconds(seconds))
        .build()
}

fn append_cookie(response: &mut Response, cookie: Cookie<'static>) -> Result<()> {
    response.headers_mut().append(
        header::SET_COOKIE,
        HeaderValue::from_str(&cookie.to_string())?,
    );
    Ok(())
}

fn read_cookie(headers: &HeaderMap, name: &str) -> Option<String> {
    let values = headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(Cookie::split_parse)
        .filter_map(std::result::Result::ok)
        .filter(|cookie| cookie.name() == name)
        .map(|cookie| cookie.value().to_owned())
        .collect::<Vec<_>>();
    if values.len() == 1 {
        values.into_iter().next()
    } else {
        None
    }
}

fn login_failure(error: anyhow::Error) -> Response {
    match error.downcast_ref::<LoginTransactionError>() {
        Some(LoginTransactionError::Capacity {
            retry_after_seconds,
        }) => admission_failure(AdmissionError::Limited {
            retry_after_seconds: *retry_after_seconds,
        }),
        Some(LoginTransactionError::Unavailable) => failure(StatusCode::INTERNAL_SERVER_ERROR),
        None => failure(StatusCode::BAD_REQUEST),
    }
}

fn admission_failure(error: AdmissionError) -> Response {
    match error {
        AdmissionError::Limited {
            retry_after_seconds,
        } => {
            let mut response = failure(StatusCode::TOO_MANY_REQUESTS);
            let Ok(value) = HeaderValue::from_str(&retry_after_seconds.to_string()) else {
                return failure(StatusCode::INTERNAL_SERVER_ERROR);
            };
            response.headers_mut().insert(header::RETRY_AFTER, value);
            response
        }
        AdmissionError::Busy => {
            let mut response = failure(StatusCode::SERVICE_UNAVAILABLE);
            response
                .headers_mut()
                .insert(header::RETRY_AFTER, HeaderValue::from_static("1"));
            response
        }
        AdmissionError::Unavailable => failure(StatusCode::SERVICE_UNAVAILABLE),
    }
}

fn failure(status: StatusCode) -> Response {
    no_store(
        (
            status,
            Json(serde_json::json!({"error": "authentication failed"})),
        )
            .into_response(),
    )
}

fn no_store(mut response: Response) -> Response {
    response
        .headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    response.headers_mut().insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("no-referrer"),
    );
    response
}

#[cfg(test)]
mod test;

fn refresh_failure(error: anyhow::Error) -> Response {
    if error.is::<RefreshUnavailable>() {
        failure(StatusCode::SERVICE_UNAVAILABLE)
    } else {
        clear_auth(failure(StatusCode::UNAUTHORIZED))
    }
}
