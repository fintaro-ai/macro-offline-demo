//! Existing user API keys and JWT bearer authentication for protected MCP.

#[cfg(test)]
mod test;

use ai_toolset::ToolCaller;
use axum::{
    body::Body,
    http::{
        Request, Response, StatusCode, Uri,
        header::{HeaderValue, WWW_AUTHENTICATE},
    },
};
use bot_id::BotId;
use macro_auth::middleware::decode_jwt::{JwtToken, JwtValidationArgs, handler};
use std::sync::Arc;

use crate::domain::access_token_clients::AccessTokenClients;
use crate::domain::agent_selector::{AgentSelector, OwnAgent};
use crate::domain::ports::OwnAgents;
use macro_user_id::user_id::MacroUserIdStr;

/// Header naming one of the user's agents to act as, for a client whose
/// configured URL cannot carry the `agent` query parameter.
pub const AGENT_HEADER: &str = "x-macro-agent";

/// Query parameter of the MCP URL naming one of the user's agents to act as.
pub const AGENT_QUERY_PARAMETER: &str = "agent";

/// Validated Macro JWT from the `Authorization: Bearer` header.
#[derive(Clone)]
pub struct JwtAccessToken(pub String);

/// The caller the credential itself authenticated, kept when the request
/// selected one of the user's agents and so carries `ToolCaller::Agent`. What a
/// client is offered (ChatGPT's tool restrictions) follows the client, never
/// the agent it writes as.
#[derive(Clone, Debug)]
pub struct SignedInCaller(pub ToolCaller);

/// Managed session provenance from a verified Macro API JWT.
#[derive(Clone, Copy)]
pub struct ManagedAgentSession(pub uuid::Uuid);

/// What the bearer middleware validates a request with.
#[derive(Clone)]
pub struct BearerAuth {
    /// Signature, audience, and issuer checks for both token kinds.
    pub jwt_args: JwtValidationArgs,
    /// Which client each OAuth access token was issued to.
    pub clients: AccessTokenClients,
    /// Optional standard revocable user-key authorizer.
    pub user_api_keys: Option<std::sync::Arc<dyn crate::domain::user_api_keys::McpUserApiKeys>>,
    /// The agents a user owns, for a request that asks to act as one.
    pub agents: Arc<dyn OwnAgents>,
}

/// Opaque ids for the caller of an MCP request, for traces: enough to tie a
/// report to the calls behind it without recording a name or an email.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct McpCallerIds {
    /// The user's root FusionAuth id from the bearer token. `None` for a user
    /// API key, which resolves to the Macro user id (an email) only.
    pub fusionauth_user_id: Option<String>,
    /// The id the broker minted for the OAuth client the access token was
    /// issued to; `None` for every other credential, and for a token issued
    /// before the broker recorded its client.
    pub oauth_client_id: Option<String>,
}

/// Which kind of credential authenticated an MCP request.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum McpAuthMethod {
    /// A FusionAuth access token, as issued by the OAuth broker to clients
    /// such as Claude.ai, ChatGPT, or Cursor.
    OAuth,
    /// A Macro API key the user created and pasted into the client.
    ApiKey,
}

impl McpAuthMethod {
    /// Stable lowercase label for logs and analytics.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::OAuth => "oauth",
            Self::ApiKey => "api_key",
        }
    }
}

fn resource_metadata_path() -> String {
    format!(
        "{}/.well-known/oauth-protected-resource",
        super::GATEWAY_PATH_PREFIX
    )
}

fn absolute_resource_metadata_url(request: &Request<Body>) -> String {
    let scheme = request
        .headers()
        .get("x-forwarded-proto")
        .and_then(|value| value.to_str().ok())
        .unwrap_or("http");
    let authority = request
        .headers()
        .get(axum::http::header::HOST)
        .and_then(|value| value.to_str().ok())
        .or_else(|| {
            request
                .uri()
                .authority()
                .map(|authority| authority.as_str())
        })
        .unwrap_or("localhost");

    let metadata_path = resource_metadata_path();
    let mut uri = Uri::builder()
        .scheme(scheme)
        .authority(authority)
        .path_and_query(metadata_path.as_str())
        .build()
        .expect("valid resource metadata uri")
        .to_string();

    if !uri.starts_with("http://") && !uri.starts_with("https://") {
        uri = format!("{scheme}://{authority}{metadata_path}");
    }

    uri
}

fn unauthorized_response(request: &Request<Body>, error: Option<&str>) -> Response<Body> {
    let resource_metadata = absolute_resource_metadata_url(request);
    let challenge = match error {
        Some(error) => {
            format!(r#"Bearer error="{error}", resource_metadata="{resource_metadata}""#)
        }
        None => format!(r#"Bearer resource_metadata="{resource_metadata}""#),
    };

    let mut response = Response::new(Body::empty());
    *response.status_mut() = StatusCode::UNAUTHORIZED;
    response.headers_mut().insert(
        WWW_AUTHENTICATE,
        HeaderValue::from_str(&challenge).expect("valid WWW-Authenticate header"),
    );
    response
}

/// Validates an existing user API key or `Authorization: Bearer <token>` and stores the authenticated
/// [`MacroUserIdStr`], its [`McpAuthMethod`], its [`ToolCaller`] and its
/// [`McpCallerIds`] in the request extensions. Every authenticated request carries a caller:
/// - a Macro API token signed for an agent (only key holders such as the
///   agent harness's egress sign the claim, so a client cannot name a bot) is
///   [`ToolCaller::Agent`];
/// - an OAuth access token is [`ToolCaller::McpClient`], named after the
///   client the broker issued it to;
/// - an existing user API key or any other Macro API token is a pasted key,
///   [`ToolCaller::ApiKey`].
///
/// A request authenticated as the user by a JWT (OAuth or a pasted key) may
/// name one of the user's own agents (`?agent=` or [`AGENT_HEADER`]); its
/// caller is then [`ToolCaller::Agent`], so it writes as that agent on the
/// user's behalf. A user API key never selects an agent.
#[tracing::instrument(skip_all, fields(caller = tracing::field::Empty))]
pub async fn validate_bearer(
    axum::extract::State(auth): axum::extract::State<BearerAuth>,
    mut request: Request<Body>,
    next: axum::middleware::Next,
) -> axum::response::Response {
    if let Some(keys) = &auth.user_api_keys
        && let Some(key) = request
            .headers()
            .get("x-macro-user-api-key")
            .and_then(|value| value.to_str().ok())
        && let Some(user_id) = keys.user(key).await
    {
        tracing::Span::current().record("caller", tracing::field::debug(&ToolCaller::ApiKey));
        request.extensions_mut().insert(user_id);
        request.extensions_mut().insert(McpAuthMethod::ApiKey);
        request.extensions_mut().insert(ToolCaller::ApiKey);
        request.extensions_mut().insert(McpCallerIds::default());
        return next.run(request).await;
    }
    let token = request
        .headers()
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.strip_prefix("Bearer "))
        .map(str::to_owned);

    let Some(token) = token else {
        tracing::debug!("MCP request missing bearer token");
        return unauthorized_response(&request, None);
    };

    let jwt_token = match handler(&auth.jwt_args, &token) {
        Ok(token) => token,
        Err(error) => {
            tracing::warn!(error=?error, "MCP bearer token validation failed");
            return unauthorized_response(&request, Some("invalid_token"));
        }
    };

    // A code-mode credential signed with its session's scope is checked per
    // request path; MCP calls tools at one path and has no session to scope
    // their own credentials to, so it accepts none of them.
    if let JwtToken::MacroApiToken(api) = &jwt_token
        && api.agent_scope.is_some()
    {
        tracing::warn!(
            agent_correlation_id = ?api.agent_correlation_id,
            agent_session_id = ?api.agent_session_id,
            "refused a scoped code-mode credential at the MCP endpoint"
        );
        let mut response = Response::new(Body::empty());
        *response.status_mut() = StatusCode::FORBIDDEN;
        return response;
    }
    if let JwtToken::MacroApiToken(api) = &jwt_token
        && api.agent_id.is_some()
        && let Some(session) = api.agent_session_id
    {
        request
            .extensions_mut()
            .insert(ManagedAgentSession(session));
    }
    let (user_id, auth_method, caller, ids) = match jwt_token {
        JwtToken::MacroAccessToken(access) => {
            let client = match auth.clients.issued_client(&token).await {
                Ok(client) => client,
                Err(error) => {
                    tracing::error!(error=?error, "could not read the client an access token was issued to");
                    let mut response = Response::new(Body::empty());
                    *response.status_mut() = StatusCode::SERVICE_UNAVAILABLE;
                    return response;
                }
            };
            let (oauth_client_id, name) = match client {
                Some(client) => (Some(client.id), client.name),
                None => (None, None),
            };
            (
                access.macro_user_id,
                McpAuthMethod::OAuth,
                ToolCaller::McpClient { name },
                McpCallerIds {
                    fusionauth_user_id: Some(access.root_macro_id.unwrap_or(access.fusion_user_id)),
                    oauth_client_id,
                },
            )
        }
        JwtToken::MacroApiToken(api) => (
            api.macro_user_id,
            McpAuthMethod::ApiKey,
            match api.agent_id {
                Some(agent) => ToolCaller::Agent(BotId::new_from_uuid(agent)),
                None => ToolCaller::ApiKey,
            },
            McpCallerIds {
                fusionauth_user_id: Some(api.fusion_user_id),
                oauth_client_id: None,
            },
        ),
    };

    let user_id = match MacroUserIdStr::try_from(user_id) {
        Ok(user_id) => user_id,
        Err(error) => {
            tracing::warn!(error=?error, "MCP bearer token contained invalid macro user id");
            return unauthorized_response(&request, Some("invalid_token"));
        }
    };

    let caller = match requested_agent(&request) {
        Ok(None) => caller,
        Ok(Some(selector)) => {
            match act_as_own_agent(&auth, &user_id, caller.clone(), &selector).await {
                Ok(agent) => {
                    if agent != caller {
                        request.extensions_mut().insert(SignedInCaller(caller));
                    }
                    agent
                }
                Err(response) => return response,
            }
        }
        Err(reason) => {
            tracing::warn!(reason, "MCP request named an agent in a malformed way");
            return text_response(StatusCode::BAD_REQUEST, reason);
        }
    };
    tracing::Span::current().record("caller", tracing::field::debug(&caller));

    request.extensions_mut().insert(user_id);
    request.extensions_mut().insert(auth_method);
    request.extensions_mut().insert(caller);
    request.extensions_mut().insert(ids);
    request.extensions_mut().insert(JwtAccessToken(token));

    next.run(request).await
}

/// The agent a request names, from the MCP URL's `agent` query parameter or
/// [`AGENT_HEADER`]. A request may name it in both places, or several times,
/// only if every occurrence names the same agent.
fn requested_agent(request: &Request<Body>) -> Result<Option<AgentSelector>, &'static str> {
    let from_query = request.uri().query().into_iter().flat_map(|query| {
        url::form_urlencoded::parse(query.as_bytes())
            .filter(|(name, _)| name == AGENT_QUERY_PARAMETER)
            .map(|(_, value)| value.into_owned())
    });

    let mut named = from_query.collect::<Vec<_>>();
    for value in request.headers().get_all(AGENT_HEADER) {
        let Ok(value) = value.to_str() else {
            return Err("the x-macro-agent header is not valid text");
        };
        named.push(value.to_owned());
    }

    let mut selected: Option<AgentSelector> = None;
    for raw in named {
        let Ok(selector) = AgentSelector::parse(&raw) else {
            return Err("the requested agent is not a valid agent handle or id");
        };

        match &selected {
            Some(previous) if *previous != selector => {
                return Err("the request names more than one agent");
            }
            _ => selected = Some(selector),
        }
    }

    Ok(selected)
}

/// Turn the user's own caller into the agent `selector` names. Only a
/// credential that acts as the user may pick an agent: one already signed for
/// an agent keeps that agent, and naming another is refused rather than
/// ignored. A selector naming no agent of the user's own is refused too, so a
/// typo never silently writes as the user.
async fn act_as_own_agent(
    auth: &BearerAuth,
    user_id: &MacroUserIdStr<'static>,
    caller: ToolCaller,
    selector: &AgentSelector,
) -> Result<ToolCaller, Response<Body>> {
    if let ToolCaller::Agent(signed) = caller {
        if *selector == AgentSelector::Id(signed.as_uuid()) {
            return Ok(caller);
        }
        tracing::warn!(?signed, "MCP credential signed for an agent named another");
        return Err(text_response(
            StatusCode::FORBIDDEN,
            "this credential already acts as an agent and cannot name another",
        ));
    }

    match auth.agents.find(user_id.as_ref(), selector).await {
        Ok(OwnAgent::Found(agent)) => Ok(ToolCaller::Agent(BotId::new_from_uuid(agent))),
        Ok(OwnAgent::NotFound) => {
            tracing::warn!("MCP request named an agent the user does not own");
            Err(text_response(
                StatusCode::FORBIDDEN,
                "none of your own agents matches the requested agent",
            ))
        }
        Ok(OwnAgent::Ambiguous) => {
            tracing::warn!("MCP request named a handle several of the user's agents share");
            Err(text_response(
                StatusCode::CONFLICT,
                "several of your agents share this handle; name the agent by its id",
            ))
        }
        Err(error) => {
            tracing::error!(error=?error, "could not look up the requested agent");
            Err(text_response(
                StatusCode::SERVICE_UNAVAILABLE,
                "could not look up the requested agent",
            ))
        }
    }
}

fn text_response(status: StatusCode, message: &'static str) -> Response<Body> {
    let mut response = Response::new(Body::from(message));
    *response.status_mut() = status;
    response.headers_mut().insert(
        axum::http::header::CONTENT_TYPE,
        HeaderValue::from_static("text/plain; charset=utf-8"),
    );
    response
}
