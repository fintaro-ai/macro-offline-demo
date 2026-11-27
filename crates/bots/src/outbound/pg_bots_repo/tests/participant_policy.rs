use super::*;
use channels::domain::participant_policy::{
    ParticipantChange, ParticipantPolicy, ParticipantPolicyError, ParticipantPolicyPermit,
    PolicyFuture,
};

#[derive(Debug)]
struct ProtectedChannel(Uuid);

impl ParticipantPolicy for ProtectedChannel {
    fn check<'a>(
        &'a self,
        channels: &'a [Uuid],
        change: ParticipantChange<'a>,
    ) -> PolicyFuture<'a, Result<ParticipantPolicyPermit, ParticipantPolicyError>> {
        Box::pin(async move {
            assert!(matches!(change, ParticipantChange::AddBot));
            if channels.contains(&self.0) {
                return Err(ParticipantPolicyError::Forbidden(
                    "Bots cannot join feedback channels",
                ));
            }
            Ok(ParticipantPolicyPermit::default())
        })
    }

    fn manages_membership(&self, channel_id: Uuid) -> PolicyFuture<'_, anyhow::Result<bool>> {
        Box::pin(async move { Ok(channel_id == self.0) })
    }
}

#[sqlx::test(migrator = "MACRO_DB_MIGRATIONS")]
async fn bot_membership_writes_follow_channel_admission_policy(pool: PgPool) -> anyhow::Result<()> {
    let protected = Uuid::new_v4();
    let regular = Uuid::new_v4();
    let actor = user_id(USER_OWNER);
    insert_user(&pool, USER_OWNER).await?;
    for channel in [protected, regular] {
        insert_channel_member(&pool, channel, USER_OWNER).await?;
    }

    let service = service(&pool).with_participant_policy(Arc::new(ProtectedChannel(protected)));
    let bot = service
        .create_bot(actor.clone(), create_req("existing-bot"))
        .await?;
    let agent = service
        .create_agent(
            actor.clone(),
            create_agent_req("existing-agent", AgentChannelScope::All),
        )
        .await?;

    for (channel, allowed) in [(protected, false), (regular, true)] {
        let add = service
            .add_bot_to_channel(channel_member_receipt(USER_OWNER, channel), bot.id)
            .await;
        let webhook = service
            .create_channel_scoped_bot(
                actor.clone(),
                channel,
                create_channel_scoped_req("scoped-hook"),
            )
            .await;
        let mut create = create_agent_req("selected-agent", AgentChannelScope::Selected);
        create.channel_ids = vec![channel];
        let create = service.create_agent(actor.clone(), create).await;
        let mut update = update_agent_req("existing-agent", AgentChannelScope::Selected);
        update.channel_ids = vec![channel];
        let update = service
            .update_agent(actor.clone(), agent.bot.id, update)
            .await;

        if allowed {
            add?;
            let webhook = webhook?;
            let created = create?;
            let updated = update?;
            for admitted in [bot.id, webhook.bot.id, created.bot.id, updated.bot.id] {
                assert_eq!(
                    active_channel_participant_count(&pool, channel, admitted).await?,
                    1
                );
            }
        } else {
            assert!(matches!(add, Err(BotError::Forbidden(_))), "{add:?}");
            assert!(matches!(webhook, Err(BotError::Forbidden(_))));
            assert!(matches!(create, Err(BotError::Forbidden(_))), "{create:?}");
            assert!(matches!(update, Err(BotError::Forbidden(_))), "{update:?}");
            assert_eq!(
                active_channel_participant_count(&pool, channel, bot.id).await?,
                0
            );
            assert_eq!(
                active_channel_participant_count(&pool, channel, agent.bot.id).await?,
                0
            );
        }
    }
    Ok(())
}
