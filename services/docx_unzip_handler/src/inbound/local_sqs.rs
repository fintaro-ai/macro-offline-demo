//! SQS polling adapter for DOCX upload events.

use std::time::Duration;

use macro_entrypoint::{SQS_POLL_TIMEOUT, WorkerReadiness};

use anyhow::Context as _;
use aws_lambda_events::event::s3::S3Event;
use aws_sdk_sqs::types::Message;
use lambda_runtime::tracing;
use macro_env_var::env_vars;

use crate::{context::Context, service};

const POLL_WAIT_SECONDS: i32 = 20;
const POLL_RETRY_DELAY: Duration = Duration::from_secs(5);
/// Less than the queue's 120 second visibility timeout, so a message is never
/// processed again while its first attempt still runs.
const MESSAGE_DEADLINE: Duration = Duration::from_secs(100);

env_vars! {
    pub struct DocxUnzipQueueUrl;
    pub struct DocxDocumentUploadBucket;
}

/// What to do with a queue message after handling it.
#[derive(Debug, PartialEq, Eq)]
enum Settlement {
    Delete,
    Retry,
}

/// Run the SQS polling adapter.
pub fn run_local_sqs_worker(
    context: Context,
    queue_url: DocxUnzipQueueUrl,
    upload_bucket: DocxDocumentUploadBucket,
    readiness: WorkerReadiness,
) -> impl Future<Output = anyhow::Result<()>> {
    poll_forever(context, queue_url, upload_bucket, readiness)
}

async fn poll_forever(
    context: Context,
    queue_url: DocxUnzipQueueUrl,
    upload_bucket: DocxDocumentUploadBucket,
    mut readiness: WorkerReadiness,
) -> anyhow::Result<()> {
    let sqs_client = aws_sdk_sqs::Client::new(&macro_aws_config::get_macro_aws_config().await);

    loop {
        // One message at a time, so none waits out its visibility timeout
        // behind a large document.
        let poll = sqs_client
            .receive_message()
            .queue_url(queue_url.as_ref())
            .wait_time_seconds(POLL_WAIT_SECONDS)
            .max_number_of_messages(1)
            .send();
        let poll = tokio::time::timeout(SQS_POLL_TIMEOUT, poll).await;
        readiness.record(matches!(&poll, Ok(Ok(_))))?;
        let response = match poll {
            Ok(Ok(response)) => response,
            failure => {
                tracing::warn!(error=?failure, "failed to poll docx unzip queue");
                tokio::time::sleep(POLL_RETRY_DELAY).await;
                continue;
            }
        };

        for message in response.messages.unwrap_or_default() {
            let settlement = handle_body(
                message.body.as_deref().unwrap_or_default(),
                async |bucket, key| {
                    service::document::process_local_upload(
                        context.clone(),
                        upload_bucket.as_ref(),
                        &bucket,
                        &key,
                    )
                    .await
                },
            )
            .await;

            if settlement == Settlement::Delete {
                delete_message(&sqs_client, queue_url.as_ref(), &message)
                    .await
                    .inspect_err(|error| {
                        tracing::error!(error=?error, "failed to delete docx unzip message");
                    })
                    .ok();
            }
        }
    }
}

async fn delete_message(
    sqs_client: &aws_sdk_sqs::Client,
    queue_url: &str,
    message: &Message,
) -> anyhow::Result<()> {
    let receipt_handle = message
        .receipt_handle
        .as_deref()
        .context("SQS message has no receipt handle")?;

    sqs_client
        .delete_message()
        .queue_url(queue_url)
        .receipt_handle(receipt_handle)
        .send()
        .await?;

    Ok(())
}

/// Processes every created object in a message. The keys stay form-encoded,
/// as the Lambda receives them. A failure leaves the whole message on the
/// queue: repeating the records that succeeded is safe, and the queue's
/// redrive policy ends the retries.
async fn handle_body<F>(body: &str, mut process: F) -> Settlement
where
    F: AsyncFnMut(String, String) -> anyhow::Result<()>,
{
    let event = match serde_json::from_str::<S3Event>(body) {
        Ok(event) => event,
        Err(error) => {
            tracing::warn!(error=?error, "discarding unreadable docx unzip message");
            return Settlement::Delete;
        }
    };

    let deadline = tokio::time::Instant::now() + MESSAGE_DEADLINE;
    let mut settlement = Settlement::Delete;

    for record in event.records {
        let is_created = record.event_name.as_deref().is_some_and(|event_name| {
            event_name
                .trim_start_matches("s3:")
                .starts_with("ObjectCreated:")
        });

        if !is_created {
            continue;
        }

        let (Some(bucket), Some(key)) = (record.s3.bucket.name, record.s3.object.key) else {
            tracing::warn!("skipping docx upload record without bucket or key");
            continue;
        };

        let outcome = tokio::time::timeout_at(deadline, process(bucket, key))
            .await
            .context("docx upload ran past the message deadline")
            .flatten();

        if let Err(error) = outcome {
            tracing::error!(error=?error, "failed to process docx upload; leaving it on the queue");
            settlement = Settlement::Retry;
        }
    }

    settlement
}

#[cfg(test)]
mod test;
