use anyhow::Context;
use aws_lambda_events::event::eventbridge::EventBridgeEvent;
use document_storage_service_client::DocumentStorageServiceClient;
use lambda_runtime::{Error, LambdaEvent};
use model::{
    document::{DocumentBasic, FileType},
    document_storage_service_internal::ContentUploadedRequest,
};
use s3_key::DocumentKey;

#[cfg(test)]
mod test;

const COPY_OBJECT: &str = "CopyObject";

/// Handles the EventBridge event.
#[tracing::instrument(skip(dss_client, event), err)]
pub async fn handler(
    dss_client: &DocumentStorageServiceClient,
    event: LambdaEvent<EventBridgeEvent>,
) -> Result<(), Error> {
    tracing::trace!("processing event");

    let event_detail = &event.payload.detail;

    let key = event_detail
        .get("object")
        .and_then(|object| object.get("key"))
        .and_then(|key| key.as_str())
        .unwrap_or("");
    let is_copy = event_detail
        .get("reason")
        .and_then(|reason| reason.as_str())
        == Some(COPY_OBJECT);
    let object_size = event_detail
        .get("object")
        .and_then(|object| object.get("size"))
        .and_then(|size| size.as_u64());

    relay_content_upload(dss_client, key, is_copy, object_size).await?;

    Ok(())
}

#[tracing::instrument(name = "search_upload.relay", skip_all, fields(document_id = tracing::field::Empty), err)]
pub(crate) async fn relay_content_upload(
    dss_client: &DocumentStorageServiceClient,
    key: &str,
    is_copy: bool,
    object_size: Option<u64>,
) -> anyhow::Result<()> {
    match relay_document(
        dss_client,
        key,
        is_copy,
        object_size,
        RelayMode::Publish,
        |_, _| true,
    )
    .await?
    {
        RelayOutcome::NotFound => Err(anyhow::anyhow!("document not found")),
        _ => Ok(()),
    }
}

/// Whether [`relay_document`] sends the event or only looks the document up.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum RelayMode {
    Publish,
    DryRun,
}

/// What [`relay_document`] did with a key.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum RelayOutcome {
    Published,
    /// A dry run found a document it would publish.
    WouldPublish,
    /// The key is not a document content key, or the document has no file type
    /// or one `accept` refused.
    Skipped,
    NotFound,
}

/// Looks the document of an object key up and, in [`RelayMode::Publish`],
/// relays its content upload. `accept` filters by document and file type
/// before anything is sent.
pub(crate) async fn relay_document(
    dss_client: &DocumentStorageServiceClient,
    key: &str,
    is_copy: bool,
    object_size: Option<u64>,
    mode: RelayMode,
    accept: impl Fn(&DocumentBasic, FileType) -> bool,
) -> anyhow::Result<RelayOutcome> {
    let document_key = match DocumentKey::from_s3_key(key) {
        Ok(key) => key,
        Err(_) => {
            // Parse errors can contain the owner segment of the object key.
            tracing::warn!("unable to parse document key");
            return Ok(RelayOutcome::Skipped);
        }
    };

    // An upgraded legacy Office file is an intermediate: its copy into a
    // versioned key relays the content upload.
    if document_key.is_temp()
        || document_key.is_bom_part()
        || document_key.is_sync_service_snapshot()
        || document_key.is_upgraded_office()
    {
        tracing::trace!("skipping non-document key");
        return Ok(RelayOutcome::Skipped);
    }

    let document_id = document_key
        .document_id()
        .context("document key has no id")?;
    tracing::Span::current().record("document_id", document_id);

    let Some(response) = dss_client
        .get_document_basic_with_version(document_id, document_key.is_versioned() && !is_copy)
        .await
        .context("Failed to fetch document basic info")?
    else {
        return Ok(RelayOutcome::NotFound);
    };

    let file_type = match response.document.try_file_type() {
        Some(file_type) => file_type,
        None => {
            tracing::trace!(document_id=?document_id, "no file type found");
            return Ok(RelayOutcome::Skipped);
        }
    };
    if !accept(&response.document, file_type) {
        return Ok(RelayOutcome::Skipped);
    }
    if mode == RelayMode::DryRun {
        return Ok(RelayOutcome::WouldPublish);
    }

    let request = content_uploaded_request(
        &document_key,
        file_type,
        response.initial_version_id,
        is_copy,
        object_size,
    );
    dss_client
        .publish_document_content_uploaded(document_id, &request)
        .await?;

    tracing::info!(document_id, "relayed document content upload");

    Ok(RelayOutcome::Published)
}

fn content_uploaded_request(
    key: &DocumentKey,
    file_type: FileType,
    initial_version_id: Option<i64>,
    is_copy: bool,
    object_size: Option<u64>,
) -> ContentUploadedRequest {
    // Copies include document duplication and legacy Office promotions. For
    // ordinary uploads, only the first DB version represents the original.
    let (original_mime_type, original_size_bytes) = match key {
        DocumentKey::Versioned { version_id, .. }
            if !is_copy
                && initial_version_id == Some(*version_id)
                && file_type != FileType::Docx =>
        {
            (Some(file_type.mime_type().to_owned()), object_size)
        }
        DocumentKey::ConvertedPdf { .. } if !is_copy && file_type == FileType::Docx => {
            (Some(file_type.mime_type().to_owned()), None)
        }
        _ => (None, None),
    };
    ContentUploadedRequest {
        file_type,
        document_version_id: key.version_id_string(),
        original_mime_type,
        original_size_bytes,
    }
}
