use anyhow::Context;
use lambda_runtime::tracing::{self, Level};
use model::{convert::ConvertQueueMessage, document::SaveBomPart};
use s3_key::build_docx_to_pdf_converted_document_key;

use crate::{
    context::{self},
    models::DocumentKeyParts,
    service,
};

const MAX_DOCX_UPLOAD_BYTES: usize = 64 * 1024 * 1024;

/// Processes an event from the Lambda's configured S3 trigger.
pub async fn process(ctx: context::Context, bucket: &str, key: &str) -> anyhow::Result<()> {
    let parts = DocumentKeyParts::from_s3_key(key)?;
    process_document(ctx, bucket, parts, None).await
}

/// Processes a queue event only for the configured upload bucket and within the size limit.
pub(crate) async fn process_local_upload(
    ctx: context::Context,
    upload_bucket: &str,
    bucket: &str,
    key: &str,
) -> anyhow::Result<()> {
    anyhow::ensure!(bucket == upload_bucket, "unexpected DOCX upload bucket");
    let parts = DocumentKeyParts::from_s3_key(key)?;

    // Reject oversized queue uploads before enqueuing work for the converter.
    let data = ctx
        .s3_client
        .get_limited(bucket, &parts.to_key(), MAX_DOCX_UPLOAD_BYTES)
        .await
        .context("could not download DOCX upload")?;

    process_document(ctx, bucket, parts, Some(data)).await
}

async fn process_document(
    ctx: context::Context,
    bucket: &str,
    document_key_parts: DocumentKeyParts,
    local_document_data: Option<Vec<u8>>,
) -> anyhow::Result<()> {
    let span = tracing::span!(Level::TRACE, "process", document_id=%document_key_parts.document_id, document_bom_id=%document_key_parts.document_bom_id);
    let _guard = span.enter();

    tracing::info!("processing record");

    // Get docx upload job for job id using document id
    tracing::trace!("getting docx upload job");
    let job = macro_db_client::docx_unzip::get_job_for_docx_upload(
        &ctx.db,
        &document_key_parts.document_id,
    )
    .await?;

    if job.is_none() {
        tracing::info!("no upload job for document, converting without job updates");
    }

    // send convert message
    tracing::trace!("queueing convert");
    if let Err(e) = ctx
        .sqs_client
        .enqueue_convert_queue_message(convert_message(
            job.map(|(job_id, _)| job_id),
            bucket,
            &document_key_parts,
            &ctx.config.document_storage_bucket,
        ))
        .await
    {
        tracing::error!(error=?e, "unable to send convert message");
        return Err(e);
    }

    let document_data = match local_document_data {
        Some(data) => data,
        None => {
            ctx.s3_client
                .get(bucket, &document_key_parts.to_key())
                .await?
        }
    };

    tracing::trace!("document retrieved");

    if let Err(e) = macro_db_client::docx_unzip::update_uploaded_status(
        &ctx.db,
        &document_key_parts.document_id,
    )
    .await
    {
        tracing::error!(error=?e, "unable to update uploaded status");
        return Err(e);
    }
    tracing::trace!("uploaded status updated");

    let bom_parts = match service::document::unzip(document_data) {
        Ok(parts) => parts,
        Err(e) => {
            tracing::error!(error=?e, "unable to create bom parts");
            return Err(e);
        }
    };

    tracing::trace!("docx unzipped");

    let shas: Vec<String> = bom_parts.iter().map(|bp| bp.sha.clone()).collect();

    let save_bom_parts: Vec<SaveBomPart> = bom_parts
        .iter()
        .map(|bp| SaveBomPart {
            sha: bp.sha.clone(),
            path: bp.path.clone(),
        })
        .collect();

    // Get a list of shas that do not exist in redis yet
    let bom_parts_to_upload: Vec<String> = ctx
        .redis_client
        .find_non_existing_shas_string(shas.clone())
        .await?;

    tracing::trace!("got bom parts to upload");

    if !bom_parts_to_upload.is_empty() {
        tracing::trace!("uploading bom parts");
        service::document::upload_bom_parts(
            ctx.s3_client.clone(),
            ctx.config.document_storage_bucket.as_str(),
            bom_parts,
            bom_parts_to_upload,
        )
        .await?
    }
    tracing::trace!("bom parts uploaded");

    let replaced_shas = macro_db_client::docx_unzip::save_bom_parts_to_db(
        &ctx.db,
        &save_bom_parts,
        document_key_parts.document_bom_id,
    )
    .await
    .context("unable to save bom parts to db")?;

    tracing::trace!("bom parts saved to db");

    // A redelivery replaces the parts an earlier delivery counted. Release
    // before counting again: stopping in between leaves a count too low, which
    // the cleanup worker's recount covers, never one too high, which would keep
    // a deleted document's parts in storage.
    tracing::trace!("updating sha counts");
    ctx.redis_client.release_shas(replaced_shas).await?;
    ctx.redis_client.increment_counts(shas).await?;

    tracing::info!("complete");

    Ok(())
}

/// The message converting an uploaded DOCX to PDF. Only a conversion with an
/// upload job reports its outcome; one without a job gets a fresh id for
/// logs and folder names.
pub(super) fn convert_message(
    upload_job_id: Option<String>,
    bucket: &str,
    document_key_parts: &DocumentKeyParts,
    document_storage_bucket: &str,
) -> ConvertQueueMessage {
    let notify_job = upload_job_id.is_some();
    let job_id = upload_job_id.unwrap_or_else(|| macro_uuid::generate_uuid_v7().to_string());

    ConvertQueueMessage {
        job_id,
        from_bucket: bucket.to_string(),
        from_key: document_key_parts.to_key(),
        // The key for storing a converted version of a file is
        // "{owner}/{document_id}/converted.{file_extension}"
        to_key: build_docx_to_pdf_converted_document_key(
            &document_key_parts.owner,
            &document_key_parts.document_id,
        ),
        to_bucket: document_storage_bucket.to_string(),
        from_file_type: None,
        to_file_type: None,
        notify_job,
    }
}

#[cfg(test)]
mod tests;
