use self::transaction::{
    SSO_TTL_SECONDS, SsoTransaction, cache_key, random_token, rate_limit_key, sso_cookie,
};
use crate::api::context::ApiContext;
use crate::service::user::signup_meta::SignupClickIds;
use axum::{
    Json,
    extract::{OriginalUri, Query, State},
    http::{HeaderMap, StatusCode, header, header::USER_AGENT},
    response::{IntoResponse, Redirect, Response},
};
use macro_middleware::tracking::ClientIp;
use model::response::ErrorResponse;
use serde_utils::urlencode::UrlEncoded;
use tower_cookies::Cookies;
use url::Url;
use utoipa::ToSchema;

pub(in crate::api) mod transaction;

#[cfg(test)]
mod tests;

#[derive(Clone, serde::Serialize, serde::Deserialize, ToSchema, Debug, Default)]
pub struct SsoState {
    #[schema(value_type = Option<String>)]
    pub original_url: Option<Url>,
    pub is_mobile: bool,
    pub referral_code: Option<String>,
    /// Whether this sign-in started on the agent signup page.
    #[serde(default)]
    pub is_agent: bool,
}

#[derive(Debug, serde::Deserialize)]
pub(crate) struct LoginQueryParams {
    idp_name: Option<String>,
    idp_id: Option<String>,
    login_hint: Option<String>,
    /// Once the frontend is update to NOT 2x urlencode this then this should be changed to
    /// `Option<Url>`
    original_url: Option<UrlEncoded<Url>>,
    #[serde(default)]
    is_mobile: bool,
    /// Optional referral code
    referral_code: Option<String>,
    /// Whether this sign-in started on the agent signup page.
    #[serde(default)]
    is_agent: bool,
    /// Meta browser id (`_fbp`) from the page that started sign-in.
    #[serde(default)]
    fbp: Option<String>,
    /// Meta click id (`_fbc`) from the page that started sign-in.
    #[serde(default)]
    fbc: Option<String>,
}

/// Strips the userinfo, query, and fragment from an `original_url` so it is
/// safe to log — all are client-controlled and may carry credentials, tokens,
/// or PII. The path is kept because it distinguishes e.g. macro://login from
/// macro:///login.
pub(crate) fn redact_original_url_for_logging(url: &Url) -> Url {
    let mut redacted_url = url.clone();
    redacted_url.set_query(None);
    redacted_url.set_fragment(None);
    // These only fail for cannot-be-a-base URLs, which carry no userinfo.
    let _ = redacted_url.set_username("");
    let _ = redacted_url.set_password(None);
    redacted_url
}

/// FusionAuth's Sign in with Microsoft identity provider.
const MICROSOFT_IDP_NAME: &str = "microsoft";

/// The OpenID Connect `prompt` to pass to the identity provider named
/// `idp_name`. Microsoft otherwise signs in whichever account the browser
/// already has, so it is asked for its account picker; work and personal
/// accounts often share a browser. Its IdP discovers its endpoints from the
/// issuer, so the prompt can't live on its authorize URL in FusionAuth.
fn sign_in_prompt(idp_name: &str) -> Option<&'static str> {
    (idp_name == MICROSOFT_IDP_NAME).then_some("select_account")
}

/// Initiates an SSO login
#[utoipa::path(
        get,
        path = "/login/sso",
        operation_id = "sso_login",
        params(
            ("idp_name" = String, Query, description = "The name of the identity provider to use for login. e.g Google"),
            ("idp_id" = String, Query, description = "**OPTIONAL**. The idp id of the identity provider to use for login."),
            ("login_hint" = String, Query, description = "**OPTIONAL**. The user's email."),
            ("original_url" = String, Query, description = "**OPTIONAL**. The original url you came from."),
            ("is_mobile" = String, Query, description = "**OPTIONAL**. If the authentication request is from a mobile device."),
            ("referral_code" = String, Query, description = "**OPTIONAL**. If the user opened a link with a referral code."),
            ("is_agent" = bool, Query, description = "**OPTIONAL**. If the sign-in started on the agent signup page. A new account becomes an agent."),
        ),
        responses(
            (status = 200),
            (status = 400, body=ErrorResponse),
            (status = 500, body=ErrorResponse),
        )
    )]
#[tracing::instrument(skip_all)]
pub async fn handler(
    State(ctx): State<ApiContext>,
    OriginalUri(uri): OriginalUri,
) -> Result<Response, StatusCode> {
    redirect_to_callback_origin(ctx.auth_client.oauth_redirect_uri(), uri.query())
}

fn redirect_to_callback_origin(
    callback: &str,
    query: Option<&str>,
) -> Result<Response, StatusCode> {
    let mut start = Url::parse(callback).map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let prefix = start
        .path()
        .strip_suffix("/oauth/redirect")
        .ok_or(StatusCode::INTERNAL_SERVER_ERROR)?;
    let path = format!("{prefix}/login/sso/start");
    start.set_path(&path);
    start.set_query(query);
    start.set_fragment(None);
    Ok((
        [(header::CACHE_CONTROL, "no-store")],
        Redirect::temporary(start.as_str()),
    )
        .into_response())
}

#[tracing::instrument(skip_all, fields(is_mobile = query.is_mobile, is_agent = query.is_agent))]
pub async fn start(
    State(ctx): State<ApiContext>,
    headers: HeaderMap,
    query: Query<LoginQueryParams>,
    cookies: Cookies,
    client_ip: ClientIp,
) -> Result<Response, Response> {
    let Query(LoginQueryParams {
        idp_name,
        idp_id,
        login_hint,
        original_url,
        is_mobile,
        referral_code,
        is_agent,
        fbp,
        fbc,
    }) = query;

    let original_url = original_url.map(|url| url.0);
    if let Some(url) = original_url
        .as_ref()
        .filter(|url| !ctx.original_url_policy.is_allowed(url))
    {
        let redacted_url = redact_original_url_for_logging(url);
        tracing::error!(
            auth_handoff_failure = "original_url_rejected",
            original_url = %redacted_url,
            "original_url is not allowed"
        );
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                message: "provided original_url is not allowed".into(),
            }),
        )
            .into_response());
    }

    if idp_name.is_none() && idp_id.is_none() {
        tracing::error!("idp_name and idp_id are both missing");
        return Err((
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse {
                message: "idp_name or idp_id need to be provided".into(),
            }),
        )
            .into_response());
    }

    let (idp_id, prompt) = if let Some(idp_id) = idp_id {
        if idp_id.is_empty() {
            tracing::error!("idp_id is empty");
            return Err((
                StatusCode::BAD_REQUEST,
                Json(ErrorResponse {
                    message: "provided idp_id is empty".into(),
                }),
            )
                .into_response());
        }

        (idp_id.clone(), None)
    } else {
        let idp_name = idp_name.unwrap_or_default();

        if idp_name.is_empty() {
            tracing::error!("idp_name is empty");
            return Err((
                StatusCode::BAD_REQUEST,
                Json(ErrorResponse {
                    message: "provided idp_name is empty".into(),
                }),
            )
                .into_response());
        }

        let sso_idp_id = ctx
            .auth_client
            .get_identity_provider_id_by_name(&idp_name)
            .await
            .map_err(|e| {
                tracing::error!(error=?e, "unable to find idp id");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(ErrorResponse {
                        message: "unable to find idp from idp_name".into(),
                    }),
                )
                    .into_response()
            })?;

        tracing::trace!(sso_idp_id, "idp found from name");

        (sso_idp_id, sign_in_prompt(&idp_name))
    };

    let state = SsoState {
        is_mobile,
        original_url,
        referral_code,
        is_agent,
    };

    let state_token = random_token();
    let browser_token = random_token();
    let transaction = SsoTransaction::new(state);
    let key = cache_key(&state_token, &browser_token)
        .ok_or_else(|| StatusCode::INTERNAL_SERVER_ERROR.into_response())?;
    let payload = serde_json::to_string(&transaction)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())?;
    let stored = ctx
        .macro_cache_client
        .store_sso_transaction(
            &key,
            &payload,
            SSO_TTL_SECONDS,
            &rate_limit_key(&client_ip.origin_ip().to_string()),
        )
        .await
        .map_err(|_| {
            tracing::error!(
                auth_handoff_failure = "transaction_store_unavailable",
                "unable to store SSO transaction"
            );
            StatusCode::SERVICE_UNAVAILABLE.into_response()
        })?;
    if !stored {
        return Err(StatusCode::TOO_MANY_REQUESTS.into_response());
    }

    // The create-user webhook does not see this browser. Stash click ids for
    // this address and user agent. A different browser at the same address
    // cannot read or delete the slot.
    let click_ids = SignupClickIds::from_parts(
        fbp.as_deref(),
        fbc.as_deref(),
        headers
            .get(USER_AGENT)
            .and_then(|value| value.to_str().ok()),
    );
    if let Some(user_agent) = click_ids.client_user_agent.as_deref()
        && click_ids.has_click_id()
    {
        let ip = client_ip.origin_ip().to_string();
        if let Err(error) = ctx
            .macro_cache_client
            .stash_signup_meta(&ip, user_agent, &click_ids.to_json())
            .await
        {
            tracing::warn!(error = ?error, "failed to stash signup meta attribution");
        }
    }

    let sso_url = match prompt {
        Some(prompt) => ctx.auth_client.construct_oauth2_authorize_url_with_prompt(
            &idp_id,
            login_hint.as_deref(),
            prompt,
            None::<SsoState>,
        ),
        None => ctx.auth_client.construct_oauth2_authorize_url(
            &idp_id,
            login_hint.as_deref(),
            None::<SsoState>,
        ),
    }
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())?;
    let mut sso_url =
        Url::parse(&sso_url).map_err(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())?;
    sso_url
        .query_pairs_mut()
        .append_pair("state", &state_token)
        .append_pair("nonce", &transaction.nonce)
        .append_pair("code_challenge", &transaction.challenge())
        .append_pair("code_challenge_method", "S256");
    cookies.add(sso_cookie(browser_token));
    tracing::info!(
        auth_handoff_outcome = "started",
        "browser-bound SSO started"
    );

    Ok((
        [(header::CACHE_CONTROL, "no-store")],
        Redirect::temporary(sso_url.as_str()),
    )
        .into_response())
}
