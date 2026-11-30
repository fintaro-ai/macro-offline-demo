//! Posts the configured first message of a team's feedback channel, as the
//! first operator contact, through the shared message commands.

use std::sync::Arc;

use entity_access::domain::{models::EntityType, ports::EntityAccessService};
use macro_user_id::user_id::MacroUserIdStr;
use messages::domain::{
    api::MessageCommands,
    models::{MessageAttribution, PostMessage, PostMessageNotificationPolicy},
    service::MessageWrite,
};
use teams::domain::feedback_channel::FeedbackWelcomePoster;
use uuid::Uuid;

#[cfg(test)]
mod test;

/// Posts through [`MessageCommands`] with the sender's current channel
/// membership, so the message gets the persistence and delivery of every other
/// channel message and a sender who is not in the channel is refused.
pub struct MessageCommandsWelcomePoster<A> {
    messages: Arc<dyn MessageCommands>,
    access: Arc<A>,
}

impl<A> MessageCommandsWelcomePoster<A> {
    /// Composes the message writer with the access service that verifies membership.
    pub fn new(messages: Arc<dyn MessageCommands>, access: Arc<A>) -> Self {
        Self { messages, access }
    }
}

/// The message a welcome posts: no mentions and no notifications, since the
/// people in the channel were all just told about it.
fn welcome_message(markdown: String) -> PostMessage {
    PostMessage {
        id: None,
        attribution: MessageAttribution::Unprompted,
        notification_policy: PostMessageNotificationPolicy::MentionsOnly,
        content: markdown,
        thread_id: None,
        anchor: None,
        mentions: Vec::new(),
        attachments: Vec::new(),
        nonce: None,
    }
}

impl<A: EntityAccessService> FeedbackWelcomePoster for MessageCommandsWelcomePoster<A> {
    async fn post_welcome(
        &self,
        sender: MacroUserIdStr<'static>,
        channel_id: Uuid,
        markdown: String,
    ) -> Result<(), anyhow::Error> {
        let access = self
            .access
            .generate_entity_access_receipt::<MessageWrite>(
                &sender,
                None,
                &channel_id.to_string(),
                EntityType::Channel,
            )
            .await
            .map_err(|error| {
                anyhow::anyhow!("feedback sender must be a channel member: {error:?}")
            })?;
        self.messages
            .post(access, welcome_message(markdown))
            .await
            .map_err(|error| {
                anyhow::anyhow!("failed to post the feedback welcome message: {error:?}")
            })?;
        Ok(())
    }
}
