use crate::config::Config;
use crate::outbound::{RecoveryQueue, RecoveryRepository};
use anyhow::Context as _;
use email::domain::scheduled_delivery::recovery::ScheduledRecovery;
use sqlx::postgres::PgPoolOptions;
use std::sync::Arc;

#[derive(Clone)]
pub struct Context {
    pub recovery: ScheduledRecovery<RecoveryRepository, RecoveryQueue>,
    sqs: aws_sdk_sqs::Client,
    queue_url: String,
}

impl Context {
    /// Builds the recovery scanner from the environment (Postgres and the scheduled email queue).
    /// The SQS endpoint follows `LOCAL_AWS_URL` for local queues, see `macro_aws_config`.
    pub async fn from_env() -> anyhow::Result<Self> {
        let config = Config::from_env().context("all necessary env vars should be available")?;

        // should only need a single connection to fetch the list of emails
        let db = PgPoolOptions::new()
            .min_connections(1)
            .max_connections(1)
            .connect(&config.database_url)
            .await
            .context("could not connect to db")?;

        let email_scheduled_queue = macro_queues::EmailScheduledQueue::new();
        let sqs = aws_sdk_sqs::Client::new(&macro_aws_config::get_macro_aws_config().await);
        let sqs_client =
            sqs_client::SQS::new(sqs.clone()).email_scheduled_queue(&email_scheduled_queue);

        Ok(Self {
            recovery: ScheduledRecovery::new(
                RecoveryRepository(db),
                RecoveryQueue(Arc::new(sqs_client)),
            ),
            sqs,
            queue_url: email_scheduled_queue.to_string(),
        })
    }

    /// Checks the destination even when there are no due emails to enqueue.
    #[tracing::instrument(skip(self), err)]
    pub(crate) async fn check_queue(&self) -> anyhow::Result<()> {
        use std::time::Duration;

        tokio::time::timeout(
            Duration::from_secs(5),
            self.sqs
                .get_queue_attributes()
                .queue_url(&self.queue_url)
                .attribute_names(aws_sdk_sqs::types::QueueAttributeName::QueueArn)
                .send(),
        )
        .await
        .context("scheduled email queue check timed out")?
        .context("scheduled email queue is unavailable")?;
        Ok(())
    }
}
