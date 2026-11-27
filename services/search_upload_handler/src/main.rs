use aws_lambda_events::eventbridge::EventBridgeEvent;
use lambda_runtime::{Error, LambdaEvent, run, service_fn, tracing};
use macro_entrypoint::MacroEntrypoint;
use search_upload_handler::{document_client_from_env, handler};

#[tokio::main]
async fn main() -> Result<(), Error> {
    MacroEntrypoint::default().init();

    tracing::trace!("initiating lambda");

    let dss_client = document_client_from_env()?;

    let func = service_fn(move |event: LambdaEvent<EventBridgeEvent>| {
        let dss_client = dss_client.clone();
        async move { handler(&dss_client, event).await }
    });

    run(func).await
}
