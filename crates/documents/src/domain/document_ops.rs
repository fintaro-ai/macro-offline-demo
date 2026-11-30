//! Deterministic markdown edits: structured ops the editing worker applies
//! with no model in the loop.

use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// One batch of ops for `POST /document-ops`. An empty `ops` list only reads
/// the current revision.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentOpsRequest {
    /// Revision the caller read; a mismatch refuses the whole batch.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub expected_revision: Option<String>,
    /// Ops in the worker's `DocumentOp` shape, validated by the worker.
    pub ops: Vec<serde_json::Value>,
}

/// What became of a batch. Refusals (stale revision, an op that does not
/// apply) come back as `ok: false` so the caller can reread and decide.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase")]
pub struct DocumentOpsResult {
    /// True for a revision read, an unchanged batch, or an acknowledged write.
    pub ok: bool,
    /// Revision after the batch, or the current one when refused. Pass it as
    /// `expectedRevision` on the next call.
    pub revision: String,
    /// Ops in the acknowledged batch; 0 if the document was not changed.
    #[serde(default)]
    pub applied: usize,
    /// Caller `ref` label to the id of the node that op inserted.
    #[serde(default)]
    pub refs: BTreeMap<String, String>,
    /// `conflict` (document changed since `expectedRevision`) or `invalid_op`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    /// Why the batch was refused.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
    /// Index of the op that did not apply; nothing in the batch was written.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub op_index: Option<usize>,
}
