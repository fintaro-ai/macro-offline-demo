use std::time::Duration;

use macro_entrypoint::{SQS_POLL_TIMEOUT, WorkerReadiness};

use anyhow::Context;
use aws_lambda_events::event::s3::S3Event;
use aws_sdk_sqs::types::Message;
use document_storage_service_client::DocumentStorageServiceClient;
use macro_env_var::env_vars;
use sqs_worker::{SQSWorker, receive_count};

use crate::handler::relay_content_upload;

const POLL_WAIT_SECONDS: i32 = 20;
const POLL_RETRY_DELAY: Duration = Duration::from_secs(5);
// The queue must provide at least 120 seconds of visibility.
const MESSAGE_DEADLINE: Duration = Duration::from_secs(100);

env_vars! {
    struct LocalAwsUrl;
    struct SearchUploadQueueUrl;
}

/// Consume S3 notifications from the configured local SQS endpoint.
pub fn run_local_sqs_worker(
    client: DocumentStorageServiceClient,
    readiness: WorkerReadiness,
) -> impl Future<Output = anyhow::Result<()>> {
    poll_forever(client, readiness)
}

async fn poll_forever(
    client: DocumentStorageServiceClient,
    mut readiness: WorkerReadiness,
) -> anyhow::Result<()> {
    let endpoint = LocalAwsUrl::new()?;
    let queue_url = SearchUploadQueueUrl::new()?.to_string();
    let sqs =
        aws_sdk_sqs::Client::new(&macro_aws_config::local_aws_config(endpoint.as_ref()).await);
    // Claim one message at a time so it can start as soon as it becomes invisible.
    let queue = SQSWorker::new(sqs, queue_url, 1, POLL_WAIT_SECONDS);

    loop {
        let poll = tokio::time::timeout(SQS_POLL_TIMEOUT, queue.receive_messages())
            .await
            .context("search upload queue poll timed out")
            .flatten();
        readiness.record(poll.is_ok())?;
        let messages = match poll {
            Ok(messages) => messages,
            Err(error) => {
                tracing::warn!(?error, "failed to poll search upload queue");
                tokio::time::sleep(POLL_RETRY_DELAY).await;
                continue;
            }
        };

        for message in messages {
            let _ = process_message(&client, &queue, &message).await;
        }
    }
}

#[tracing::instrument(
    name = "search_upload.process_message",
    skip_all,
    fields(message_id = message.message_id(), receive_count = receive_count(message).map(i64::from)),
    err
)]
async fn process_message(
    client: &DocumentStorageServiceClient,
    queue: &SQSWorker,
    message: &Message,
) -> anyhow::Result<()> {
    tokio::time::timeout(MESSAGE_DEADLINE, async {
        let body = message.body().context("SQS message has no body")?;
        handle_body(client, body).await?;
        queue
            .cleanup_message(message)
            .await
            .context("failed to delete processed search upload message")
    })
    .await
    .context("search upload message timed out")?
}

async fn handle_body(client: &DocumentStorageServiceClient, body: &str) -> anyhow::Result<()> {
    let event: S3Event = serde_json::from_str(body).context("invalid S3 notification")?;
    let mut result = Ok(());

    for record in event.records {
        let Some(event_name) = record.event_name else {
            result = Err(anyhow::anyhow!("S3 record has no event name"));
            continue;
        };
        let event_name = event_name.strip_prefix("s3:").unwrap_or(&event_name);
        if !event_name.starts_with("ObjectCreated:") {
            continue;
        }

        // Continue with the other records, but retain the message if any record fails.
        if let Err(error) = async {
            let key = record.s3.object.key.context("S3 record has no key")?;
            let encoded_key = key.replace('+', " ");
            let key =
                urlencoding::decode(&encoded_key).context("invalid S3 object key encoding")?;
            let is_copy = event_name == "ObjectCreated:Copy";
            let object_size = record
                .s3
                .object
                .size
                .and_then(|size| u64::try_from(size).ok());
            relay_content_upload(client, &key, is_copy, object_size).await
        }
        .await
        {
            result = Err(error);
        }
    }

    result
}

#[cfg(test)]
mod test;
