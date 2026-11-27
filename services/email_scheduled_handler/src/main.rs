#![recursion_limit = "256"]

use aws_lambda_events::event::eventbridge::EventBridgeEvent;
use email_scheduled_handler::{context::Context, handler::handler};
use lambda_runtime::{Error, LambdaEvent, run, service_fn};
use macro_entrypoint::MacroEntrypoint;

#[tokio::main]
async fn main() -> Result<(), Error> {
    MacroEntrypoint::default().init();

    let ctx = Context::from_env().await?;

    let func = service_fn(move |event: LambdaEvent<EventBridgeEvent>| {
        let ctx = ctx.clone();

        async move { handler(ctx, event).await }
    });

    run(func).await
}
