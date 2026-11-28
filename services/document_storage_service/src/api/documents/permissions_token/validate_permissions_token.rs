use std::sync::Arc;

use axum::{
    Json,
    extract::{self, State},
    http::StatusCode,
    response::{IntoResponse, Response},
};
use jsonwebtoken::{Algorithm, DecodingKey, Validation};
use macro_authorization::{
    OptionalMacroAuthorizationExtractor, UserOrInternalService, UserOrInternalServiceAuthorization,
};
use macro_sync_service_jwt::ISSUER;
use model::{document::DocumentPermissionsToken, response::ErrorResponse};
use utoipa::ToSchema;

use crate::api::context::AuthorizationService;
use crate::config::Config;

#[derive(Debug, serde::Serialize, serde::Deserialize, ToSchema)]
pub struct DocumentPermissionsTokenRequest {
    /// The encoded document permissions token
    pub token: String,
}

/// Verifies and decodes a document permissions token. The handler and its
/// tests share this, so a test exercises the rules production applies.
pub(crate) fn decode_permissions_token(
    token: &str,
    secret: &[u8],
) -> Result<DocumentPermissionsToken, jsonwebtoken::errors::Error> {
    let mut validation = Validation::new(Algorithm::HS256);
    validation.set_issuer(&[ISSUER]);
    jsonwebtoken::decode::<DocumentPermissionsToken>(
        token,
        &DecodingKey::from_secret(secret),
        &validation,
    )
    .map(|decoded| decoded.claims)
}

/// Validates the provided document permissions token
#[utoipa::path(
        tag = "document",
        post,
        path = "/documents/permissions_token/validate",
        operation_id = "validate_document_permissions_token",
        responses(
            (status = 200, body=DocumentPermissionsToken),
            (status = 401, body=ErrorResponse),
            (status = 404, body=ErrorResponse),
            (status = 500, body=ErrorResponse),
        )
    )]
#[tracing::instrument(
    skip(config_context, user),
    fields(actor = tracing::field::Empty)
)]
pub async fn handler(
    State(config_context): State<Arc<Config>>,
    user: OptionalMacroAuthorizationExtractor<AuthorizationService, UserOrInternalService>,
    extract::Json(DocumentPermissionsTokenRequest { token }): extract::Json<
        DocumentPermissionsTokenRequest,
    >,
) -> Result<Response, Response> {
    if let Some(actor) = user.acting_entity() {
        tracing::Span::current().record("actor", tracing::field::display(actor));
    }
    let user_id = user
        .authorization
        .as_ref()
        .and_then(UserOrInternalServiceAuthorization::acting_user)
        .map(|user| user.macro_user_id.to_string());

    // Attempt to decode the token.
    let decoded_jwt: DocumentPermissionsToken = match decode_permissions_token(
        &token,
        config_context.document_permission_jwt.as_ref().as_bytes(),
    ) {
        Ok(claims) => claims,
        Err(e) => match e.kind() {
            jsonwebtoken::errors::ErrorKind::ExpiredSignature => {
                return Err((
                    StatusCode::UNAUTHORIZED,
                    Json(ErrorResponse {
                        message: "jwt is expired".into(),
                    }),
                )
                    .into_response());
            }
            _ => {
                return Err((
                    StatusCode::UNAUTHORIZED,
                    Json(ErrorResponse {
                        message: "unable to decode jwt".into(),
                    }),
                )
                    .into_response());
            }
        },
    };

    if decoded_jwt.user_id.as_ref().map(|id| id.to_string()) != user_id {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(ErrorResponse {
                message: "jwt user id does not match user id".into(),
            }),
        )
            .into_response());
    }

    Ok((StatusCode::OK, Json(decoded_jwt)).into_response())
}

#[cfg(test)]
mod test {
    use super::decode_permissions_token;
    use crate::outbound::artifacts::ArtifactContentViewTokens;
    use artifacts::domain::ports::ViewTokens as _;

    /// The decoder `/documents/permissions_token/validate` applies must
    /// reject an artifact view token, which a page can read from its URL.
    #[test]
    fn a_view_token_fails_the_permissions_token_validation() {
        let tokens = ArtifactContentViewTokens::new("artifact-test-secret");
        let minted = tokens.mint("0193f3a4-7d1e-7c2a-9f00-5a1b2c3d4e5f").unwrap();

        assert!(decode_permissions_token(&minted.token, b"artifact-test-secret").is_err());
    }
}
