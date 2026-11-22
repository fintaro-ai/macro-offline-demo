#[cfg(test)]
mod test;

use std::str::FromStr;

use crate::api::{
    MACRO_INTERNAL_USER_ID,
    context::{AuthorizationService, EntityAccessService},
};

use axum::{
    Extension,
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
};
use entity_access::inbound::axum_extractors::{DocumentAccessExtractor, ExtractorError};
use macro_authorization::{MacroAuthorizationExtractor, UserOrInternal, UserOrInternalCaller};
use macro_db_client::document::build_pdf_modification_data::{
    get_complete_pdf_modification_data, get_pdf_modification_data_for_document,
};
use model::{
    document::{DocumentBasic, FileType},
    response::{GenericErrorResponse, GenericResponse},
};
use models_permissions::share_permission::access_level::ViewAccessLevel;
use serde::Deserialize;
use sqlx::PgPool;

#[derive(Deserialize)]
pub struct Params {
    pub document_id: String,
}

/// Builds the full PDF modification data for a document, for those who can view
/// it and for internal services that name no user.
#[utoipa::path(
        tag = "document",
        get,
        path = "/documents/{document_id}/full_pdf_modification_data",
        operation_id = "get_full_pdf_modification_data",
        params(
            ("document_id" = String, Path, description = "Document ID")
        ),
        responses(
            (status = 200, body=Option<Value>),
            (status = 401, body=GenericErrorResponse),
            (status = 404, body=GenericErrorResponse),
            (status = 500, body=GenericErrorResponse),
        )
    )]
#[tracing::instrument(skip(access, db, user, document_context), fields(user_id=?user.authorization.user.macro_user_id, file_type=?document_context.file_type))]
pub async fn handler(
    access: Result<
        DocumentAccessExtractor<ViewAccessLevel, EntityAccessService, AuthorizationService>,
        ExtractorError,
    >,
    State(db): State<PgPool>,
    user: MacroAuthorizationExtractor<AuthorizationService, UserOrInternal>,
    document_context: Extension<DocumentBasic>,
    Path(Params { document_id }): Path<Params>,
) -> Response {
    // An internal service that names no user acts here as the internal account,
    // which nothing is shared with, so access is not checked as that account.
    let is_service_itself = matches!(user.authorization.caller, UserOrInternalCaller::Internal)
        && user.authorization.user.user_context.user_id == MACRO_INTERNAL_USER_ID;
    if !is_service_itself && let Err(rejection) = access {
        return rejection.into_response();
    }

    // Get the file type, needed to short circuit if the file type is docx
    let file_type: FileType = if let Some(file_type) = document_context.file_type.as_ref() {
        if let Ok(file_type) = FileType::from_str(file_type.as_str()) {
            file_type
        } else {
            tracing::error!("unable to parse file type");
            return GenericResponse::builder()
                .message("unable to get file type")
                .is_error(true)
                .send(StatusCode::INTERNAL_SERVER_ERROR);
        }
    } else {
        return GenericResponse::builder()
            .message("unable to get file type")
            .is_error(true)
            .send(StatusCode::INTERNAL_SERVER_ERROR);
    };

    match file_type {
        FileType::Pdf | FileType::Docx => {}
        _ => {
            return GenericResponse::builder()
                .message("invalid file type for pdf modification data")
                .is_error(true)
                .send(StatusCode::INTERNAL_SERVER_ERROR);
        }
    }

    let initial_modification_data = match file_type {
        FileType::Docx | FileType::Pdf => {
            get_pdf_modification_data_for_document(&db, &document_id).await
        }
        _ => unreachable!(),
    };

    let initial_modification_data = match initial_modification_data {
        Ok(initial_modification_data) => initial_modification_data,
        Err(e) => {
            tracing::error!(error=?e, "unable to get modification data");
            return GenericResponse::builder()
                .message("unable to get modification data")
                .is_error(true)
                .send(StatusCode::INTERNAL_SERVER_ERROR);
        }
    };

    let full_modification_data =
        get_complete_pdf_modification_data(&db, &document_id, Some(initial_modification_data))
            .await;

    if full_modification_data.is_err() {
        return GenericResponse::builder()
            .message("unable to build modification data")
            .is_error(true)
            .send(StatusCode::INTERNAL_SERVER_ERROR);
    }

    let response_data = full_modification_data.unwrap();

    GenericResponse::builder()
        .data(&response_data)
        .send(StatusCode::OK)
}
