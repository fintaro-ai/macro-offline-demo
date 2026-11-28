use crate::api::context::{AuthorizationService, EntityAccessService};
#[cfg(test)]
mod test;

use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
};
use documents_hex::domain::{
    models::DocumentError,
    permission_token::{BotTokenScope, encode_scoped_permission_token},
};
use entity_access::domain::models::EntityPermission;
use entity_access::inbound::axum_extractors::DocumentAccessExtractor;
use macro_authorization::{
    AnyPrincipal, BotScope, MacroAuthorization, OptionalMacroAuthorizationExtractor,
};
use macro_sync_service_jwt::DocumentPermissionToken;
use model::response::ErrorResponse;
use models_permissions::share_permission::access_level::{AccessLevel, ViewAccessLevel};
use serde::Deserialize;
use utoipa::ToSchema;

use crate::api::context::ApiContext;

#[derive(Deserialize)]
pub struct Params {
    pub document_id: String,
}

#[derive(Debug, serde::Serialize, serde::Deserialize, ToSchema)]
pub struct DocumentPermissionsTokenResponse {
    /// The encoded document permissions token
    pub token: String,
}

fn token_identity(
    authorization: Option<&MacroAuthorization>,
) -> Result<(Option<String>, Option<String>), ()> {
    match authorization {
        None => Ok((None, None)),
        Some(MacroAuthorization::User(user)) => Ok((Some(user.macro_user_id.to_string()), None)),
        Some(MacroAuthorization::Bot(bot)) => Ok((
            bot.acting_user
                .as_ref()
                .map(|user| user.macro_user_id.to_string()),
            Some(bot.bot_id.into_storage_id().to_string()),
        )),
        Some(MacroAuthorization::Internal(user)) => Ok((
            user.as_ref().map(|user| user.macro_user_id.to_string()),
            None,
        )),
        Some(MacroAuthorization::Harness(_)) => Err(()),
    }
}

#[derive(Debug)]
enum TokenError {
    Forbidden,
    Encode(DocumentError),
}

fn document_token(
    authorization: Option<&MacroAuthorization>,
    document_id: String,
    access_level: AccessLevel,
    secret: &str,
) -> Result<DocumentPermissionToken, TokenError> {
    let (user_id, actor) = token_identity(authorization).map_err(|()| TokenError::Forbidden)?;
    // The scope the caller's access was resolved in.
    let bot_scope = match authorization {
        Some(MacroAuthorization::Bot(bot)) => Some(match bot.bot_scope {
            BotScope::Team => BotTokenScope::Team,
            BotScope::User => BotTokenScope::User,
        }),
        _ => None,
    };
    encode_scoped_permission_token(user_id, document_id, access_level, secret, actor, bot_scope)
        .map_err(TokenError::Encode)
}

/// Generates a document permissions token for a provided document id
#[utoipa::path(
        tag = "document",
        post,
        path = "/documents/permissions_token/{document_id}",
        operation_id = "get_document_permissions_token",
        params(
            ("document_id" = String, Path, description = "Document ID")
        ),
        responses(
            (status = 200, body=DocumentPermissionsTokenResponse),
            (status = 401, body=ErrorResponse),
            (status = 404, body=ErrorResponse),
            (status = 500, body=ErrorResponse),
        )
    )]
#[tracing::instrument(
    skip(state, user, users_access_level),
    fields(actor = tracing::field::Empty)
)]
pub async fn handler(
    State(state): State<ApiContext>,
    user: OptionalMacroAuthorizationExtractor<AuthorizationService, AnyPrincipal>,
    users_access_level: DocumentAccessExtractor<
        ViewAccessLevel,
        EntityAccessService,
        AuthorizationService,
    >,
    Path(Params { document_id }): Path<Params>,
) -> Result<Response, Response> {
    if let Some(actor) = user.acting_entity() {
        tracing::Span::current().record("actor", tracing::field::display(actor));
    }
    let access_level = match users_access_level.entity_access_receipt.entity_permission() {
        EntityPermission::AccessLevel { access_level } => *access_level,
        _ => AccessLevel::View,
    };

    let token = document_token(
        user.authorization.as_ref(),
        document_id,
        access_level,
        state.config.document_permission_jwt.as_ref(),
    )
    .map_err(|error| {
        let (status, message) = match error {
            TokenError::Forbidden => (StatusCode::FORBIDDEN, "forbidden"),
            TokenError::Encode(error) => {
                tracing::error!(?error, "unable to encode jwt");
                (StatusCode::INTERNAL_SERVER_ERROR, "unable to encode jwt")
            }
        };
        (
            status,
            Json(ErrorResponse {
                message: message.into(),
            }),
        )
            .into_response()
    })?
    .into_inner();

    Ok((
        StatusCode::OK,
        Json(DocumentPermissionsTokenResponse { token }),
    )
        .into_response())
}
