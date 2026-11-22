//! Helpers for issuing document permission tokens (signed JWTs) used by the
//! sync service to authorize document access.

#[cfg(test)]
mod test;

use crate::domain::models::DocumentError;
use entity_access::domain::models::{
    BotReceiptScope, EntityAccessAuth, EntityAccessReceipt, RequiredPermission,
};
use macro_sync_service_jwt::{DocumentPermissionToken, ISSUER, TOKEN_TTL_SECS};
use macro_user_id::user_id::MacroUserIdStr;
use model_owner::CreationPrincipal;
use models_permissions::share_permission::access_level::AccessLevel;
use std::time::{SystemTime, UNIX_EPOCH};

/// Whose access a document token with an actor carries. The session check
/// resolves the token again by the same rule.
#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BotTokenScope {
    /// A bot credential in team scope: the bot's access in its team, also
    /// while it acts for a user.
    Team,
    /// A bot credential in user scope: the access of the user it acts for,
    /// for as long as it may act for them.
    User,
    /// An agent doing a user's work: the user's access. The actor is who did it.
    Agent,
}

impl BotTokenScope {
    /// The scope an access receipt was resolved in, if a bot holds it. A
    /// channel receipt has none a document token could name.
    fn of_receipt(auth: &EntityAccessAuth) -> Option<Self> {
        match auth {
            EntityAccessAuth::Bot(bot) => match bot.scope() {
                BotReceiptScope::User { .. } => Some(Self::User),
                BotReceiptScope::Team { .. } => Some(Self::Team),
                BotReceiptScope::Channel { .. } => None,
            },
            EntityAccessAuth::Authenticated(_)
            | EntityAccessAuth::Unauthenticated
            | EntityAccessAuth::Internal => None,
        }
    }

    /// The scope of an actor named beside an access receipt. A bot's receipt
    /// names that bot's scope. Beside a receipt of the user's own access the
    /// actor is an agent doing that user's work.
    #[cfg(feature = "ai_tools")]
    pub(crate) fn of_actor(auth: &EntityAccessAuth) -> Option<Self> {
        match auth {
            EntityAccessAuth::Authenticated(_) => Some(Self::Agent),
            EntityAccessAuth::Bot(_)
            | EntityAccessAuth::Unauthenticated
            | EntityAccessAuth::Internal => Self::of_receipt(auth),
        }
    }
}

/// Claims minted for the sync service. `actor` is not on the public
/// document-permissions token type so the OpenAPI validate API stays unchanged.
#[derive(serde::Serialize, serde::Deserialize)]
pub(crate) struct PermissionTokenClaims {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) agent_correlation_id: Option<uuid::Uuid>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) user_id: Option<MacroUserIdStr<'static>>,
    document_id: String,
    pub(crate) access_level: AccessLevel,
    exp: usize,
    iss: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) actor: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) bot_scope: Option<BotTokenScope>,
}

/// Sign a document permission token that states whose access it carries.
///
/// The caller names the scope of an actor from how that actor was
/// authenticated. A token without one gets no more than each scope allows.
pub fn encode_scoped_permission_token(
    user_id: Option<String>,
    document_id: String,
    access_level: AccessLevel,
    jwt_secret: &str,
    actor: Option<String>,
    bot_scope: Option<BotTokenScope>,
) -> Result<DocumentPermissionToken, DocumentError> {
    let user_id = user_id
        .map(MacroUserIdStr::try_from)
        .transpose()
        .map_err(|e| DocumentError::Internal(anyhow::anyhow!("invalid user id: {e}")))?;

    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_secs() as usize;

    Ok(macro_sync_service_jwt::encode(
        &PermissionTokenClaims {
            agent_correlation_id: agent_correlation::context::current(),
            user_id,
            document_id,
            access_level,
            exp: now + TOKEN_TTL_SECS,
            iss: ISSUER.to_string(),
            actor,
            bot_scope,
        },
        jwt_secret,
    )?)
}

/// Sign a document permission token for the holder of an access receipt: its
/// acting user, with its bot, if any, as the actor.
pub fn encode_receipt_permission_token<Permission: RequiredPermission>(
    access: &EntityAccessReceipt<Permission>,
    access_level: AccessLevel,
    jwt_secret: &str,
) -> Result<DocumentPermissionToken, DocumentError> {
    let bot = match access.auth() {
        EntityAccessAuth::Bot(bot) => Some(bot.bot_id()),
        EntityAccessAuth::Authenticated(_)
        | EntityAccessAuth::Unauthenticated
        | EntityAccessAuth::Internal => None,
    };
    let user = access.acting_user_id();
    if user.is_none() && bot.is_none() {
        return Err(DocumentError::Unauthorized);
    }

    encode_scoped_permission_token(
        user.map(ToString::to_string),
        access.entity().entity_id.clone(),
        access_level,
        jwt_secret,
        bot.map(|bot| bot.into_storage_id().to_string()),
        BotTokenScope::of_receipt(access.auth()),
    )
}

/// Sign a document permission token for `principal`.
///
/// A bot principal is the token's actor. A team bot acts for no user, so its
/// token carries no user id. The principal does not say how its bot was
/// authenticated, so the caller passes that as `bot_scope`.
pub fn encode_principal_permission_token(
    principal: &CreationPrincipal,
    bot_scope: Option<BotTokenScope>,
    document_id: String,
    access_level: AccessLevel,
    jwt_secret: &str,
) -> Result<DocumentPermissionToken, DocumentError> {
    encode_scoped_permission_token(
        principal.user().map(|user| user.as_ref().to_string()),
        document_id,
        access_level,
        jwt_secret,
        principal.bot().map(|bot| bot.into_storage_id().to_string()),
        bot_scope,
    )
}

/// Read claims from a token minted by [`encode_scoped_permission_token`].
#[cfg(test)]
pub(crate) fn decode_permission_token(
    token: &DocumentPermissionToken,
    jwt_secret: &str,
) -> Result<PermissionTokenClaims, DocumentError> {
    Ok(macro_sync_service_jwt::decode(token.as_str(), jwt_secret)?)
}
