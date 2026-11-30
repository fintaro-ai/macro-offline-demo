use super::*;
use anyhow::Context;
use macro_user_id::{email::EmailStr, user_id::MacroUserIdStr};
use models_email::service::link::{Link, UserProvider};

pub(super) async fn connect<L, T, P, G, I, B, N, O>(
    service: &InboxConnectionService<L, T, P, G, I, B, N, O>,
    request: &ConnectionRequest,
) -> Result<ConnectionOutcome, ConnectionError>
where
    L: ConnectionLinks,
    T: ConnectionTransactions,
    P: ConnectionProvider,
    G: ConnectionGrants,
    B: ConnectionBackfill,
    N: ConnectionIdentity,
{
    let link_id = request.attempt;
    tracing::info!(fusionauth_user_id = %request.actor_fusion_id, ?link_id, "Init called");
    let mut completed_google_grant = None;
    // Whether the link this connect provisions syncs Gmail. False for a Google
    // account connected for its calendar alone: its grant lacks the mailbox
    // scope, or this deployment does not request it (`GMAIL_MAILBOX_ENABLED`).
    // Such a link gets no Gmail watch, history cursor, backfill or contacts.
    let mut syncs_mailbox = true;
    let link = if let Some(link_id) = link_id {
        let attempt = service
            .links
            .attempt(link_id)
            .await
            .map_err(|error| database(error, "Failed to fetch in_progress_user_link"))?;
        if attempt.provider != "GMAIL" {
            return Err(ConnectionError::InvalidAttemptProvider);
        }
        let completed_grant = CompletedGoogleGrant::from_attempt(&attempt);
        completed_google_grant = Some(completed_grant.clone());
        syncs_mailbox = service.gmail_mailbox_enabled && completed_grant.grants_mailbox();
        if attempt.owner.to_string() != request.actor_fusion_id {
            return Err(ConnectionError::AttemptOwnerMismatch);
        }
        let linked_email = attempt
            .email
            .ok_or(ConnectionError::AttemptAuthenticationIncomplete)?;
        let existing_owner = service
            .links
            .account_for_email(&linked_email)
            .await
            .map_err(|error| {
                database(
                    error,
                    "Failed to look up existing macro user by linked_email",
                )
            })?;
        if let Some(child_macro_id) = existing_owner.as_deref()
            && child_macro_id != request.actor_id
        {
            let child = service
                .links
                .link_for_email(&linked_email)
                .await
                .map_err(|error| {
                    database(error, "Failed to look up child link before delegation")
                })?;
            if let Some(child_link) = child {
                refuse_departing(&service.links, child_link.id).await?;
                service
                    .transactions
                    .delegate(
                        &request.actor_id,
                        &linked_email,
                        child_macro_id,
                        child_link.id,
                    )
                    .await?;
                grants::apply_and_consume(
                    &service.grants,
                    child_link.id,
                    link_id,
                    &completed_grant,
                )
                .await?;
                return Ok(ConnectionOutcome {
                    link_id: child_link.id,
                    backfill_job_id: None,
                });
            }
            let child_macro_id_owned = MacroUserIdStr::try_from(child_macro_id.to_string())?;
            let child_fusion_id = service
                .links
                .account_fusion_id(&linked_email)
                .await
                .map_err(|error| {
                    database(
                        error,
                        "Failed to look up child's fusion id for self-link bootstrap",
                    )
                })?
                .context("child macro user disappeared before self-link bootstrap")?
                .to_string();
            let provisional =
                new_gmail_link(child_fusion_id, child_macro_id_owned, linked_email.clone())?;
            let cursor = start_mailbox_sync(service, &provisional, syncs_mailbox).await?;
            service
                .transactions
                .bootstrap(
                    &request.actor_id,
                    &linked_email,
                    child_macro_id,
                    provisional,
                    cursor.as_deref(),
                )
                .await?
        } else {
            let existing_link = service
                .links
                .link_for_grant(&request.actor_fusion_id, &linked_email)
                .await
                .map_err(|error| database(error, "Failed to check existing link by email"))?;
            if let Some(existing_link_id) = existing_link {
                refuse_departing(&service.links, existing_link_id).await?;
            }
            // A calendar-only link whose new grant brings the mailbox continues
            // below, where the mailbox is provisioned on the same row: the link
            // upsert keys on account, address and provider.
            let gains_mailbox = match existing_link {
                Some(link) if syncs_mailbox => !service
                    .links
                    .link_has_mailbox(link)
                    .await
                    .map_err(|error| {
                        database(error, "Failed to check whether the link syncs Gmail")
                    })?,
                _ => false,
            };
            if let Some(existing_link_id) = existing_link.filter(|_| !gains_mailbox) {
                let applied = grants::apply_and_consume(
                    &service.grants,
                    existing_link_id,
                    link_id,
                    &completed_grant,
                )
                .await?;
                tracing::info!(
                    link_id = %existing_link_id,
                    grant_version = applied.grant_version,
                    changed = applied.changed,
                    calendar_jobs = applied.jobs.len(),
                    "Applied Google permission upgrade to existing inbox"
                );
                return Ok(ConnectionOutcome {
                    link_id: existing_link_id,
                    backfill_job_id: None,
                });
            }
            if existing_owner.is_none()
                && let Some(existing_link) = service
                    .links
                    .link_for_email(&linked_email)
                    .await
                    .map_err(|error| {
                        database(
                            error,
                            "Failed to look up existing link for shared-mailbox dedup",
                        )
                    })?
                && existing_link.macro_id.as_ref() != request.actor_id.as_str()
            {
                refuse_departing(&service.links, existing_link.id).await?;
                if !request.force_share {
                    return Err(ConnectionError::SharedInboxConflict {
                        email_address: linked_email.clone(),
                        existing_owner_email: existing_link.macro_id.email_str().to_string(),
                        existing_link_id: existing_link.id,
                    });
                }
                let promoted = service
                    .transactions
                    .promote(&request.actor_id, &linked_email, &existing_link)
                    .await?;
                shared::relocate(
                    &service.links,
                    &service.provider,
                    &linked_email,
                    &existing_link,
                    &promoted,
                )
                .await;
                grants::apply_and_consume(
                    &service.grants,
                    promoted.link_id,
                    link_id,
                    &completed_grant,
                )
                .await?;
                return Ok(ConnectionOutcome {
                    link_id: promoted.link_id,
                    backfill_job_id: None,
                });
            }
            let provisional = new_gmail_link(
                request.actor_fusion_id.clone(),
                request.actor_macro_id.clone(),
                linked_email,
            )?;
            let cursor = start_mailbox_sync(service, &provisional, syncs_mailbox).await?;
            service
                .transactions
                .create(&request.actor_id, provisional, cursor.as_deref())
                .await?
        }
    } else {
        let existing = service
            .links
            .link_for_identity(&request.actor_fusion_id, request.actor_macro_id.clone())
            .await
            .map_err(|error| database(error, "Failed to fetch existing link"))?;
        if existing.is_some() {
            return Err(ConnectionError::AlreadyInitialized);
        }
        // Signing in provisions the account's own address as a Gmail inbox. A
        // deployment without the Gmail mailbox has no grant to provision from.
        if !service.gmail_mailbox_enabled {
            return Err(ConnectionError::NoGmailGrant);
        }
        let email = service.identity.login_email(&request.actor_id)?;
        let provisional = new_gmail_link(
            request.actor_fusion_id.clone(),
            request.actor_macro_id.clone(),
            email,
        )?;
        let cursor = start_mailbox_sync(service, &provisional, true).await?;
        service
            .transactions
            .create(&request.actor_id, provisional, cursor.as_deref())
            .await?
    };
    if let (Some(grant), Some(link_id)) = (completed_google_grant.as_ref(), link_id) {
        grants::apply_and_consume(&service.grants, link.id, link_id, grant).await?;
    } else if completed_google_grant.is_none() {
        grants::discover(&service.grants, &service.provider, &link).await;
    }
    // A calendar-only link is complete once its grant is applied: the calendar
    // service syncs it from there, and there is no mail to backfill.
    if !syncs_mailbox {
        tracing::info!(link_id = %link.id, "Connected a Google account for its calendar alone");
        return Ok(ConnectionOutcome {
            link_id: link.id,
            backfill_job_id: None,
        });
    }
    let job = service.backfill.start(&link).await?;
    Ok(ConnectionOutcome {
        link_id: link.id,
        backfill_job_id: Some(job),
    })
}

/// Starts the Gmail watch for a link that becomes a mailbox and returns the
/// history cursor its sync starts from. A calendar-only link gets none: its
/// grant cannot read mail.
async fn start_mailbox_sync<L, T, P, G, I, B, N, O>(
    service: &InboxConnectionService<L, T, P, G, I, B, N, O>,
    link: &Link,
    syncs_mailbox: bool,
) -> Result<Option<String>, ConnectionError>
where
    P: ConnectionProvider,
{
    if !syncs_mailbox {
        return Ok(None);
    }
    service
        .provider
        .register_watch(link)
        .await
        .map(Some)
        .map_err(classify_provider_init_error)
}

/// A departing link is purged with everything attached to it, so nothing
/// shares, delegates or reconnects it until it is gone. A second link of the
/// same mailbox can't stand in meanwhile: Gmail keeps one watch per mailbox,
/// which the old link's teardown stops, and pushes reach one link per address.
async fn refuse_departing(
    links: &impl ConnectionLinks,
    link: uuid::Uuid,
) -> Result<(), ConnectionError> {
    let departing = links.link_departing(link).await.map_err(|error| {
        database(
            error,
            "Failed to check whether the existing link is departing",
        )
    })?;
    if departing {
        return Err(ConnectionError::MailboxInitialization(
            InitializationError::InboxBeingRemoved,
        ));
    }
    Ok(())
}

fn new_gmail_link(
    fusion_user_id: String,
    macro_id: MacroUserIdStr<'static>,
    email_address: String,
) -> Result<Link, ConnectionError> {
    let email_address = EmailStr::try_from(email_address)?;
    let is_primary = Link::derive_is_primary(&macro_id, &email_address);
    Ok(Link {
        id: macro_uuid::generate_uuid_v7(),
        macro_id,
        fusionauth_user_id: fusion_user_id,
        email_address,
        provider: UserProvider::Gmail,
        is_sync_active: true,
        is_primary,
        needs_reauth: false,
        last_sync_error_at: None,
        created_at: Default::default(),
        updated_at: Default::default(),
    })
}
