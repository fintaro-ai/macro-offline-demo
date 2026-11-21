use authentication_service_next::{
    config::{Config, ISSUER},
    http,
    lifecycle::Lifecycle,
    oidc::Oidc,
    store::PgStore,
};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter("authentication_service_next=info")
        .init();
    let config = Config::from_env()?;
    let lifecycle = Lifecycle::from_env(&config)?;
    let store = PgStore::connect(&config.database_url)
        .await?
        .with_trusted_issuer(ISSUER)?;
    let cleanup_store = store.clone();
    let oidc = Oidc::discover(config.clone()).await?;
    let listener = tokio::net::TcpListener::bind(&config.bind_address).await?;
    let server = axum::serve(
        listener,
        http::router_with_lifecycle(config, store, oidc, lifecycle),
    )
    .with_graceful_shutdown(async {
        let _ = tokio::signal::ctrl_c().await;
    });
    // The cleanup future is owned by this select and is dropped when the server
    // finishes shutdown; no detached task may retain expired login credentials.
    tokio::select! {
        result = async { server.await } => result?,
        _ = async {
            let mut interval = tokio::time::interval(std::time::Duration::from_secs(60));
            interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
            loop {
                interval.tick().await;
                if cleanup_store.cleanup_expired(1000).await.is_err() {
                    tracing::warn!("authentication state cleanup failed");
                }
            }
        } => {},
    }
    Ok(())
}
