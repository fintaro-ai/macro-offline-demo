use std::{collections::HashSet, sync::Arc};

use futures::{StreamExt, TryStreamExt};
use lambda_runtime::tracing::{self};

use crate::models::DocumentBomPart;

const MAX_CONCURRENT_UPLOADS: usize = 16;

/// Takes the bom parts that need to be uploaded to s3 and uploads them
#[tracing::instrument(skip(s3_client, document_storage_bucket, bom_parts, bom_parts_to_upload))]
pub async fn upload_bom_parts(
    s3_client: Arc<s3_client::S3>,
    document_storage_bucket: &str,
    bom_parts: Vec<DocumentBomPart>,
    bom_parts_to_upload: Vec<String>,
) -> anyhow::Result<()> {
    let to_upload: HashSet<String> = bom_parts_to_upload.into_iter().collect();
    let uploads: Vec<_> = bom_parts
        .into_iter()
        .filter(|part| to_upload.contains(&part.sha))
        .map(|part| {
            let s3_client = s3_client.clone();
            let bucket = document_storage_bucket.to_string();
            async move { s3_client.put(&bucket, &part.sha, &part.content).await }
        })
        .collect();

    // Each put holds a copy of its part, and a document can have thousands.
    futures::stream::iter(uploads)
        .buffer_unordered(MAX_CONCURRENT_UPLOADS)
        .try_collect()
        .await
}
