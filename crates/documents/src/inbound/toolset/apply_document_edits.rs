//! ApplyDocumentEdits tool — precise markdown edits without a second model.

use super::{DocumentToolContext, edit_document::ensure_markdown};
use crate::domain::{
    document_ops::{DocumentOpsRequest, DocumentOpsResult},
    permission_token::{BotTokenScope, encode_scoped_permission_token},
    ports::{DocumentService, create::DocumentCreationService, editing::EditingWorkerService},
};
use ai_toolset::{
    AsyncTool, RequestContext, ServiceContext, ToolAnnotated, ToolAnnotations, ToolCallError,
    ToolResult,
};
use async_trait::async_trait;
use entity_access::domain::{
    models::{EditAccessLevel, EntityType, ViewAccessLevel},
    ports::EntityAccessService,
};
use models_permissions::share_permission::access_level::AccessLevel;
use schemars::JsonSchema;
use serde::Deserialize;

#[derive(Debug, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase")]
#[schemars(
    title = "ApplyDocumentEdits",
    description = "Apply precise, known edits to a Macro markdown document directly, without a second AI model: every op applies in order or none does, as one live collaborative change. Prefer this over EditDocument when you know exactly what to change (fix a sentence, tick a checkbox, add a list item, update a table cell); use EditDocument for rewriting or open-ended work. ReadContent first: node ids are the `nodeId` values it returns (`$.id` in raw content); copy them exactly, since their length varies (nodes this tool inserts get longer ids than the usual 8 characters). Call with `ops: []` to get the current revision, then pass it as expectedRevision. A positive `applied` count confirms a saved batch. Reads and unchanged batches return `applied: 0`. On `ok: false` with reason `conflict` the document changed: ReadContent again and rebuild the ops, never resend the same batch blindly. `invalid_op` names the opIndex that failed; nothing was written. Up to 200 ops. Each op is an object with `kind`: setText|appendText|prependText {node,text}; insertText {node,at,text}; removeText {node,at,len}; replaceText {node,find,to,scope?}; formatText {node,match,format:'bold'|'italic'|'underline'|'strike'|'code',on?,scope?}; clearFormat {node,match?,scope?}; linkText {node,match,url|null,scope?}; formatNode {node,format,on?}; clearNodeFormat {node}; setBlockType {node,block:'paragraph'|'heading'|'quote'|'code',level?,language?}; setListType {nodes,list:'bullet'|'number'|'check'}; setChecked {node,checked}; setIndent {node,indent:0-10|'in'|'out'}; insertNode {ref,spec,at}; moveNode {node,at}; removeNode {node}; mergeBlocks {nodes,separator?}; insertListItemAfter|insertListItemBefore {ref,node,text,list?}; appendListItem|prependListItem {ref,node (the list),text,checked?}; removeListItem {node}; setCell {table,row,col,text}; addRow|addColumn {table,at?}; removeRow {table,row}; removeColumn {table,col}. scope is {kind:'all'} (default) or {kind:'nth',n}. at is {after:id}|{before:id}|{appendToRoot:true}|{prependToRoot:true}. spec is {block:'paragraph'|'quote',text?}|{block:'heading',level:1-6,text?}|{block:'code',language,text?}|{block:'list',list,items:[text]}|{block:'table',rows:[[text]]}|{block:'divider'}. A `ref` is your own label (letters, digits, _ or -) for the inserted node; later ops in the batch may use it as a node id, and the result maps it to the real id. Mentions, images and embeds are not supported here; use EditDocument."
)]
pub struct ApplyDocumentEdits {
    /// The markdown document ID.
    pub document_id: String,
    /// Revision from an earlier ApplyDocumentEdits result. Omit only on the
    /// first, empty read.
    #[serde(default)]
    pub expected_revision: Option<String>,
    /// Ordered ops; empty to read the current revision only.
    pub ops: Vec<serde_json::Value>,
}

impl ToolAnnotated for ApplyDocumentEdits {
    const ANNOTATIONS: ToolAnnotations = ToolAnnotations::destructive("Edit document");
}

fn failure(description: &str, error: impl Into<anyhow::Error>) -> ToolCallError {
    ToolCallError {
        description: description.to_owned(),
        internal_error: error.into(),
    }
}

#[async_trait]
impl<D, A, W> AsyncTool<DocumentToolContext<D, A, W>> for ApplyDocumentEdits
where
    D: DocumentService + DocumentCreationService,
    A: EntityAccessService,
    W: EditingWorkerService,
{
    type Output = DocumentOpsResult;

    #[tracing::instrument(skip_all, fields(document_id = %self.document_id, op_count = self.ops.len()), err)]
    async fn call(
        &self,
        ctx: ServiceContext<DocumentToolContext<D, A, W>>,
        req: RequestContext,
    ) -> ToolResult<Self::Output> {
        // Reading the revision needs view access; any write needs edit access.
        let access = if self.ops.is_empty() {
            ctx.entity_access_service
                .generate_entity_access_receipt::<ViewAccessLevel>(
                    &req.user_id,
                    None,
                    &self.document_id,
                    EntityType::Document,
                )
                .await
                .map(|_| AccessLevel::View)
        } else {
            ctx.entity_access_service
                .generate_entity_access_receipt::<EditAccessLevel>(
                    &req.user_id,
                    None,
                    &self.document_id,
                    EntityType::Document,
                )
                .await
                .map(|_| AccessLevel::Edit)
        }
        .map_err(|e| {
            failure(
                "you do not have the access to this document these ops need",
                e,
            )
        })?;

        let document = ctx
            .service
            .internal_get_basic_document(&self.document_id)
            .await
            .map_err(|e| failure("unable to look up this document", e))?;
        ensure_markdown(&document)?;

        let token = encode_scoped_permission_token(
            Some(req.user_id.to_string()),
            self.document_id.clone(),
            access,
            &ctx.document_permission_jwt_secret,
            Some(ctx.actor.into_storage_id().to_string()),
            Some(BotTokenScope::Agent),
        )
        .map_err(|e| failure("failed to mint document token", e))?;

        let request = DocumentOpsRequest {
            expected_revision: self.expected_revision.clone(),
            ops: self.ops.clone(),
        };
        tokio::select! {
            biased;
            _ = req.cancel.cancelled() => Err(failure(
                "Document edit cancelled; it may or may not have applied. ReadContent before retrying.",
                anyhow::anyhow!("document ops cancelled"),
            )),
            result = ctx.editing.document_ops(&self.document_id, &token, &request) => {
                result.map_err(|e| ToolCallError { description: e.to_string(), internal_error: e })
            }
        }
    }
}
