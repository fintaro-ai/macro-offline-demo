//! EditDocument tool — permission/token boundary for the domain AI-editing use case.

use crate::domain::ai_editing::{AiEditError, AiEditRequest};
use crate::domain::permission_token::{BotTokenScope, encode_scoped_permission_token};
use crate::domain::ports::{
    DocumentService,
    create::DocumentCreationService,
    editing::{EditMode, EditingWorkerService},
};
use ai_toolset::{AsyncTool, RequestContext, ServiceContext, ToolCallError, ToolResult};
use ai_toolset::{ToolAnnotated, ToolAnnotations};
use async_trait::async_trait;
use document_sub_type::DocumentSubType;
use entity_access::domain::{
    models::{EditAccessLevel, EntityType},
    ports::EntityAccessService,
};
use model::document::{DocumentBasic, FileType};
use models_permissions::share_permission::access_level::AccessLevel;
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use super::DocumentToolContext;
use super::task_standard::{TaskStandardNote, TaskWrite, task_standard_note};

#[cfg(test)]
pub(super) mod test;

#[derive(Debug, Deserialize, JsonSchema)]
#[schemars(
    title = "EditDocument",
    description = "Apply AI-driven edits to a Macro markdown document in place -- rewriting, inserting, formatting, or restructuring. Use EditSpreadsheet for native Macro spreadsheets. Markdown documents only: these are authored in Macro's collaborative editor, and are the only documents whose content this tool can rewrite. Edit uploaded Word (.docx) files with ReadWordDocument and EditWordDocument instead. Other uploaded files -- PDFs, images, source files such as .py or .ts -- are readable but not editable, and are rejected. If the response contains a `clarification` field, get the requested information. If changes were saved before the clarification, read the document again and send only the remaining edits with the new information. To insert @-mention chips, include each referenced item's ids and details in `instructions`: userId/email for people; documentId/documentName/blockName (and blockParams when needed) for documents, channels, chats, projects, tasks, emails, calendar events, skills, calls, and routines; session id (and optional expanded card) for agent sessions; ISO datetime plus displayFormat for time chips; profileId/slug/url for booking links. To insert document-card(s), include each document's documentId and documentName; to embed a database, its databaseId, name, and tableId/viewId. To insert a live database answer or chart, quote the `<m-db-query>` block from SaveDatabaseQuery verbatim in `instructions`."
)]
pub struct EditDocument {
    #[schemars(
        description = "The ID of the markdown document to edit. If you are not certain the document is markdown, call ReadMetadata first and check that `fileType` is `md` -- passing an uploaded file here fails."
    )]
    pub document_id: String,
    #[schemars(
        description = "Natural language instructions. For @-mention chips, include each item's ids and details: userId/email for people; documentId/documentName/blockName for documents and similar items; session id for agent sessions; ISO datetime and displayFormat for time chips; profileId/slug/url for booking links. For document-card(s), include documentId and documentName per document. You may need to look these up."
    )]
    pub instructions: String,
    #[serde(default)]
    #[schemars(
        description = "Set true for one quick, contained edit -- rewrite this paragraph, translate the selected list, fix a heading, bold a phrase. A single model applies it directly in a few seconds. Leave false (the default) for anything with several parts or that restructures the document; the default pipeline plans, dispatches, and reviews its own work, which takes longer but is what multi-step edits need."
    )]
    pub fast: bool,
}

/// The editing worker opens a sync-service session and blocks on the initial
/// Loro snapshot. Only markdown documents ever get a Loro doc, so anything else
/// waits out the worker's handshake timeout and surfaces as an opaque gateway
/// error. Reject those up front instead.
///
/// This gates on the file type rather than the document's current content
/// location on purpose. Markdown uploaded to S3 is initialized into sync-service
/// when its upload finalizes, so its location is legitimately `object_storage`
/// for the width of that window while the Loro doc is still being created. The
/// sync session tolerates that -- the server broadcasts the snapshot to sockets
/// already waiting once `/initialize` lands. Gating on location would reject an
/// edit that window is designed to serve; the file type does not move.
pub(super) fn ensure_markdown(document: &DocumentBasic) -> Result<(), ToolCallError> {
    if document.try_file_type() == Some(FileType::Md) {
        return Ok(());
    }

    let file_type = document.file_type.as_deref().unwrap_or("unknown");
    if document.try_file_type() == Some(FileType::Docx) {
        return Err(ToolCallError {
            description: "this is an uploaded Word (.docx) document, which EditDocument cannot change. Use ReadWordDocument to read it with paragraph ids, then EditWordDocument to edit it.".to_owned(),
            internal_error: anyhow::anyhow!("document file type docx is not markdown"),
        });
    }
    Err(ToolCallError {
        description: format!(
            "this document cannot be edited: it is a `{file_type}` file, not a Macro markdown document. AI editing only works on markdown documents authored in Macro's collaborative editor -- uploaded files (PDFs, DOCX, images, source files, and so on) are readable but not editable. Report this back to the user rather than retrying."
        ),
        internal_error: anyhow::anyhow!("document file type {file_type} is not markdown"),
    })
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct EditDocumentResponse {
    /// A short outcome for the model -- whether the edit was applied or
    /// interrupted -- never the underlying list of edit operations.
    pub summary: String,
    /// Resolve this before continuing. If changes were saved, reread the document
    /// and request only the remaining edits.
    pub clarification: Option<String>,
    /// The team's task standard, when this changed a task and the team has
    /// one: check the task against it and fix the task if it does not comply.
    #[serde(rename = "taskStandard", skip_serializing_if = "Option::is_none")]
    pub task_standard: Option<TaskStandardNote>,
}

impl ToolAnnotated for EditDocument {
    const ANNOTATIONS: ToolAnnotations = ToolAnnotations::destructive("Edit document");
}

impl EditDocument {
    fn mode(&self) -> EditMode {
        if self.fast {
            EditMode::Fast
        } else {
            EditMode::Supervised
        }
    }
}

#[async_trait]
impl<DSvc, ESvc, EDSvc> AsyncTool<DocumentToolContext<DSvc, ESvc, EDSvc>> for EditDocument
where
    DSvc: DocumentService + DocumentCreationService,
    ESvc: EntityAccessService,
    EDSvc: EditingWorkerService,
{
    type Output = EditDocumentResponse;

    #[tracing::instrument(skip_all, fields(document_id = %self.document_id), err)]
    async fn call(
        &self,
        ctx: ServiceContext<DocumentToolContext<DSvc, ESvc, EDSvc>>,
        request_context: RequestContext,
    ) -> ToolResult<Self::Output> {
        let receipt = ctx
            .entity_access_service
            .generate_entity_access_receipt::<EditAccessLevel>(
                &request_context.user_id,
                None,
                &self.document_id,
                EntityType::Document,
            )
            .await
            .map_err(|e| ToolCallError {
                description: "you do not have edit access to this document".to_string(),
                internal_error: e.into(),
            })?;

        let document = ctx
            .service
            .internal_get_basic_document(&self.document_id)
            .await
            .map_err(|e| ToolCallError {
                description: "unable to look up this document".to_string(),
                internal_error: e.into(),
            })?;

        ensure_markdown(&document)?;
        let is_task = document.sub_type == Some(DocumentSubType::Task);

        let document_token = encode_scoped_permission_token(
            Some(request_context.user_id.to_string()),
            self.document_id.clone(),
            AccessLevel::Edit,
            &ctx.document_permission_jwt_secret,
            Some(ctx.actor.into_storage_id().to_string()),
            Some(BotTokenScope::Agent),
        )
        .map_err(|e| ToolCallError {
            description: "failed to mint document token".to_string(),
            internal_error: e.into(),
        })?;

        // The edit is presented as the bot this tool acts as: readers watching
        // the document see its name on the cursor, the same name the activity
        // feed attributes the edit to.
        let editor = ctx.actor_editor_name();

        // Honor user cancellation: if the request is cancelled mid-edit, drop the
        // in-flight worker call (closing the HTTP connection so the worker aborts
        // its own LLM work) and surface a `cancelled` tool error -- matching how
        // the chat stream renders cancellation for tool calls that never returned.
        let editing = ctx.ai_editing();
        let edit = AiEditRequest {
            document_token: &document_token,
            instructions: &self.instructions,
            mode: self.mode(),
            editor,
        };
        let result = tokio::select! {
            biased;
            _ = request_context.cancel.cancelled() => {
                return Err(ToolCallError {
                    description: "cancelled".to_string(),
                    internal_error: anyhow::anyhow!("edit cancelled by user. document might be left in a partially edited state."),
                });
            }
            r = editing.edit(receipt, &request_context.user_id, edit) => r,
        }
        .map_err(|error| {
            let description = match &error {
                AiEditError::Admission(error) => format!("{}: {error}", error.code()),
                AiEditError::Worker(error) => error.to_string(),
            };
            ToolCallError {
                description,
                internal_error: error.into(),
            }
        })?;

        let summary = match (result.edits_applied, &result.clarification) {
            (0, Some(_)) => "Paused for clarification; no edits applied.".to_string(),
            (0, None) => {
                return Err(ToolCallError {
                    description: "No edits were applied to the document.".to_string(),
                    internal_error: anyhow::anyhow!("editing worker applied no edits"),
                });
            }
            (_, Some(_)) => "Saved changes before pausing for clarification.".to_string(),
            (count, None) => format!("Applied {count} edit(s) to the document."),
        };
        let task_standard = if is_task && result.clarification.is_none() {
            task_standard_note(
                ctx.task_standard.as_ref(),
                &request_context.user_id,
                TaskWrite::Changed,
            )
            .await
        } else {
            None
        };

        Ok(EditDocumentResponse {
            summary,
            clarification: result.clarification,
            task_standard,
        })
    }
}
