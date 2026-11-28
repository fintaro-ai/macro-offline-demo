//! Shared composition for the hosted and self-hosted notification cleanup.

use std::{str::FromStr, time::Duration};

use macro_env_var::env_vars;
use notification::{
    domain::retention::NotificationRetentionService,
    outbound::retention::PgNotificationRetentionRepository,
};
use rootcause::Report;
use sqlx::postgres::{PgConnectOptions, PgPoolOptions};

env_vars! {
    struct DatabaseUrl;
}

/// Connect the retention service with a dedicated, bounded maintenance pool.
pub async fn connect(
    application_name: &str,
) -> Result<NotificationRetentionService<PgNotificationRetentionRepository>, Report> {
    let database_url = DatabaseUrl::new()?;
    let options = PgConnectOptions::from_str(database_url.as_ref())?
        .application_name(application_name)
        .options([
            ("statement_timeout", "5000"),
            ("lock_timeout", "1000"),
            ("idle_in_transaction_session_timeout", "10000"),
        ]);
    let pool = PgPoolOptions::new()
        .max_connections(1)
        .acquire_timeout(Duration::from_secs(5))
        .connect_with(options)
        .await?;

    Ok(NotificationRetentionService::new(
        PgNotificationRetentionRepository::new(pool),
    ))
}
