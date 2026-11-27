use std::collections::HashSet;

use channels::domain::{
    models::{ChannelType, CreateChannelRequest},
    ports::ChannelService,
};
use entity_access::domain::models::EntityType;
use favorites::domain::ports::FavoritesService;
use macro_user_id::{email::ReadEmailParts, user_id::MacroUserIdStr};
use teams::domain::feedback_channel::FeedbackWelcomePoster;
use uuid::Uuid;

/// Members and first message for the private channel created on signup.
pub(crate) struct SignupSupportChannel {
    contacts: Vec<MacroUserIdStr<'static>>,
    welcome: String,
}

impl SignupSupportChannel {
    pub(crate) fn parse(
        enabled: bool,
        contacts: Option<&str>,
        welcome: Option<&str>,
    ) -> anyhow::Result<Option<Self>> {
        if !enabled {
            return Ok(None);
        }

        let contacts = contacts
            .unwrap_or_default()
            .split(',')
            .map(str::trim)
            .filter(|email| !email.is_empty())
            .map(|email| {
                MacroUserIdStr::try_from_email(&email.to_lowercase())
                    .map_err(|_| anyhow::anyhow!("invalid SIGNUP_SUPPORT_CHANNEL_CONTACTS email"))
            })
            .collect::<anyhow::Result<Vec<_>>>()?;
        if contacts.is_empty() {
            return Ok(None);
        }

        Ok(Some(Self {
            contacts,
            welcome: welcome
                .map(str::trim)
                .filter(|text| !text.is_empty())
                .unwrap_or("Welcome! If you have a question or feedback, please share it here.")
                .replace("\\n", "\n"),
        }))
    }

    #[tracing::instrument(skip_all)]
    pub(crate) async fn provision(
        &self,
        channels: &impl ChannelService,
        favorites: &impl FavoritesService,
        welcome: &impl FeedbackWelcomePoster,
        owner: MacroUserIdStr<'static>,
    ) -> anyhow::Result<()> {
        let participants: HashSet<_> = self
            .contacts
            .iter()
            .filter(|contact| **contact != owner)
            .cloned()
            .collect();
        let Some(sender) = self
            .contacts
            .iter()
            .find(|contact| participants.contains(*contact))
        else {
            return Ok(());
        };

        let channel = channels
            .create_system_channel(
                owner.clone(),
                CreateChannelRequest {
                    name: Some(format!(
                        "Macro Support x {}",
                        owner.email_part().local_part()
                    )),
                    channel_type: ChannelType::Private,
                    team_id: None,
                    auto_join_team: false,
                    participants,
                },
            )
            .await
            .map_err(|error| {
                anyhow::anyhow!("failed to create signup support channel: {error:?}")
            })?;

        let entity = EntityType::Channel.with_entity_str(&channel.id);
        if let Err(error) = favorites
            .add_favorite_with_established_access(&owner, &entity)
            .await
        {
            tracing::warn!(?error, "failed to favorite signup support channel");
        }

        welcome
            .post_welcome(
                sender.clone(),
                Uuid::parse_str(&channel.id)?,
                self.welcome.clone(),
            )
            .await
    }
}
