//! Relay document uploads from EventBridge or a local SQS queue.

use anyhow::Context;
use document_storage_service_client::DocumentStorageServiceClient;
use macro_env_var::env_vars;
use macro_service_urls::DocumentStorageServiceUrl;

mod backfill;
mod handler;
mod local_sqs;

pub use backfill::{
    BackfillOptions, BackfillReport, ListedObject, ObjectSource, Page, S3ObjectSource, StopReason,
    run_backfill,
};
pub use handler::handler;
pub use local_sqs::run_local_sqs_worker;

env_vars! {
    struct DocumentStorageServiceAuthKey;
}

/// Construct the document service client using the configured URL and internal key.
pub fn document_client_from_env() -> anyhow::Result<DocumentStorageServiceClient> {
    let dss_url = DocumentStorageServiceUrl::new()?.to_string();
    let dss_auth_key = DocumentStorageServiceAuthKey::new()
        .context("DOCUMENT_STORAGE_SERVICE_AUTH_KEY must be provided")?
        .to_string();

    Ok(DocumentStorageServiceClient::new(dss_auth_key, dss_url))
}
