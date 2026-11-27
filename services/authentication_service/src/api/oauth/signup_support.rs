use macro_user_id::user_id::MacroUserIdStr;
use tracing::Instrument;

use crate::{
    api::context::ApiContext, outbound::team_feedback_welcome::MessageCommandsWelcomePoster,
};

/// Run after the new account has proved its email. Both callback paths
/// consume the same pending marker before writing any channel state.
pub(super) fn spawn(ctx: &ApiContext, user_id: MacroUserIdStr<'static>) {
    let Some(settings) = ctx.signup_support_channel.clone() else {
        return;
    };
    let pool = ctx.db.clone();
    let cache = ctx.macro_cache_client.clone();
    let channels = ctx.channel_service.clone();
    let favorites = ctx.favorites_service.clone();
    let welcome = MessageCommandsWelcomePoster::new(
        ctx.channel_messages.clone(),
        ctx.entity_access_service.clone(),
    );

    tokio::spawn(
        async move {
            match cache.take_signup_support_pending(user_id.as_ref()).await {
                Ok(true) => {}
                Ok(false) => return,
                Err(error) => {
                    tracing::warn!(?error, "failed to claim signup support");
                    return;
                }
            }
            match macro_db_client::user::get::get_legacy_user_info(&pool, &user_id).await {
                Ok(account) if account.is_agent => {}
                Ok(_) => {
                    let _ = settings
                        .provision(&*channels, &*favorites, &welcome, user_id)
                        .await
                        .inspect_err(|error| {
                            tracing::warn!(?error, "signup support provisioning failed")
                        });
                }
                Err(error) => tracing::warn!(?error, "failed to verify signup support recipient"),
            }
        }
        .in_current_span(),
    );
}
