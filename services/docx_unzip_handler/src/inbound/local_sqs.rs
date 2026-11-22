//! SQS polling adapter for DOCX upload events.

use std::time::Duration;

use anyhow::Context as _;
use aws_lambda_events::event::s3::S3Event;
use aws_sdk_sqs::types::Message;
use lambda_runtime::tracing;
use macro_env_var::maybe_env_vars;

use crate::{context::Context, service};

const LOCALSTACK_ACCOUNT_ID: &str = "000000000000";
const QUEUE_NAME: &str = "docx-unzip-queue";
const DEFAULT_LOCAL_AWS_URL: &str = "http://localstack:4566";
const POLL_WAIT_SECONDS: i32 = 20;
const POLL_RETRY_DELAY: Duration = Duration::from_secs(5);
/// Less than the queue's 120 second visibility timeout, so a message is never
/// processed again while its first attempt still runs.
const MESSAGE_DEADLINE: Duration = Duration::from_secs(100);

maybe_env_vars! {
    struct DocxUnzipQueueUrl;
    struct LocalAwsUrl;
}

/// What to do with a queue message after handling it.
#[derive(Debug, PartialEq, Eq)]
enum Settlement {
    Delete,
    Retry,
}

/// Run the SQS polling adapter.
pub fn run_local_sqs_worker(context: Context) -> impl Future<Output = anyhow::Result<()>> {
    poll_forever(context)
}

fn default_queue_url() -> String {
    let local_aws_url = LocalAwsUrl::new()
        .map(|local_aws_url| local_aws_url.to_string())
        .unwrap_or_else(|| DEFAULT_LOCAL_AWS_URL.to_string());

    format!(
        "{}/{LOCALSTACK_ACCOUNT_ID}/{QUEUE_NAME}",
        local_aws_url.trim_end_matches('/')
    )
}

async fn poll_forever(context: Context) -> anyhow::Result<()> {
    let queue_url = DocxUnzipQueueUrl::new()
        .map(|queue_url| queue_url.to_string())
        .unwrap_or_else(default_queue_url);
    let sqs_client = aws_sdk_sqs::Client::new(&macro_aws_config::get_macro_aws_config().await);

    loop {
        // One message at a time, so none waits out its visibility timeout
        // behind a large document.
        let response = match sqs_client
            .receive_message()
            .queue_url(&queue_url)
            .wait_time_seconds(POLL_WAIT_SECONDS)
            .max_number_of_messages(1)
            .send()
            .await
        {
            Ok(response) => response,
            Err(error) => {
                tracing::warn!(error=?error, %queue_url, "failed to poll docx unzip queue");
                tokio::time::sleep(POLL_RETRY_DELAY).await;
                continue;
            }
        };

        for message in response.messages.unwrap_or_default() {
            let settlement = handle_body(
                message.body.as_deref().unwrap_or_default(),
                async |bucket, key| {
                    service::document::process(context.clone(), &bucket, &key).await
                },
            )
            .await;

            if settlement == Settlement::Delete {
                delete_message(&sqs_client, &queue_url, &message)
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
