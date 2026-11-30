//! `POST /internal/documents/{document_id}/session_access`: what the holders
//! of sync-service tokens may do in a session now.
//!
//! Collab surfaces share the document namespace of sync-service, so the id
//! names either a document or a surface. Each answer follows the rules the
//! session's token was minted by, including the scope of a bot.

use anyhow::Context;
use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use bot_id::{BotId, BotIdStr};
use bots::{
    domain::{models::BotOwner, ports::BotRepo},
    outbound::pg_bots_repo::PgBotsRepo,
};
use collab_surface::{
    domain::{
        models::CollabSurfaceError, ports::CollabSurfaceService, token::surface_access_level,
    },
    outbound::pg_collab_surface_repo::CollabSurfaceRepoErr,
};
use documents_hex::domain::permission_token::BotTokenScope;
use entity_access::{
    domain::{
        models::{AccessError, AnyEntityPermission, BotAccessScope, EntityPermission},
        ports::EntityAccessService,
        service::EntityAccessServiceImpl,
    },
    outbound::PgAccessRepository,
};
use futures::StreamExt;
use macro_authorization::{
    BotActingUserClaims, BotAuthorizationRepo, InternalOnly, MacroAuthorizationExtractor,
    PgBotAuthorizationRepo,
};
use macro_user_id::user_id::MacroUserIdStr;
use model_entity::{Entity, EntityType};
use model_owner::Owner;
use models_permissions::share_permission::access_level::AccessLevel;
use serde::{Deserialize, Serialize, Serializer};
use sqlx::PgPool;
use std::time::Duration;
use tokio::time::{Instant, timeout_at};
use uuid::Uuid;

use crate::api::context::{ApiContext, AuthorizationService, CollabSurfaceServiceType};

#[cfg(test)]
mod test;

/// The most principals answered in one request.
const MAX_PRINCIPALS: usize = 50;
/// Lookups that run at once for one request.
const CONCURRENT_LOOKUPS: usize = 8;
/// One principal's lookups. The database pool alone would wait far longer.
const LOOKUP_TIMEOUT: Duration = Duration::from_millis(1_000);
/// The whole answer. sync-service waits two seconds for it.
const ANSWER_TIMEOUT: Duration = Duration::from_millis(1_500);
/// PostgreSQL reports statement timeouts as query cancellation.
const QUERY_CANCELED: &str = "57014";

#[derive(Deserialize)]
pub struct Params {
    document_id: String,
}

/// The identity claims of a sync-service token.
#[derive(Debug, Deserialize)]
pub struct Principal {
    user_id: Option<String>,
    actor: Option<String>,
    /// A string, so that one unknown scope cannot fail the whole request.
    bot_scope: Option<String>,
}

#[derive(Deserialize)]
pub struct SessionAccessRequest {
    principals: Vec<Principal>,
}

#[derive(Serialize)]
pub struct SessionAccessResponse {
    /// One entry for each principal, in order.
    access_levels: Vec<Answer>,
}

/// One principal's answer: a level, `null` for no access, or `"unavailable"`
/// if its lookup failed.
#[derive(Clone, Debug)]
enum Answer {
    Known(Option<AccessLevel>),
    Unavailable,
}

impl Serialize for Answer {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        match self {
            Self::Known(level) => level.serialize(serializer),
            Self::Unavailable => serializer.serialize_str("unavailable"),
        }
    }
}

/// Answers the current level of each principal. Failures are never answered as
/// a loss of access.
#[tracing::instrument(skip_all, fields(document_id))]
pub async fn handler(
    State(ctx): State<ApiContext>,
    _internal: MacroAuthorizationExtractor<AuthorizationService, InternalOnly>,
    Path(Params { document_id }): Path<Params>,
    Json(request): Json<SessionAccessRequest>,
) -> Result<Json<SessionAccessResponse>, StatusCode> {
    tracing::Span::current().record("document_id", document_id.as_str());
    if request.principals.is_empty() || request.principals.len() > MAX_PRINCIPALS {
        return Err(StatusCode::BAD_REQUEST);
    }
    let source = DssAccessSource {
        db: &ctx.session_access_db,
        surfaces: &ctx.session_access_surfaces,
        access: EntityAccessServiceImpl::new(PgAccessRepository::uncached(
            ctx.session_access_db.clone(),
        )),
    };
    let access_levels = session_access(&source, &document_id, &request.principals)
        .await
        .map_err(|error| {
            let status = session_lookup_status(&error);
            if status == StatusCode::SERVICE_UNAVAILABLE {
                tracing::warn!(?error, "session access check temporarily unavailable");
            } else {
                tracing::error!(?error, "failed to resolve session access");
            }
            status
        })?;
    Ok(Json(SessionAccessResponse { access_levels }))
}

fn session_lookup_status(error: &anyhow::Error) -> StatusCode {
    let database_timeout = error
        .downcast_ref::<sqlx::Error>()
        .is_some_and(database_lookup_timed_out);
    let surface_timeout = match error.downcast_ref::<CollabSurfaceError>() {
        Some(CollabSurfaceError::Internal(report)) => report.iter_reports().any(|frame| {
            matches!(
                frame.downcast_current_context::<CollabSurfaceRepoErr>(),
                Some(CollabSurfaceRepoErr::Db(error)) if database_lookup_timed_out(error)
            ) || frame
                .downcast_current_context::<sqlx::Error>()
                .is_some_and(database_lookup_timed_out)
                || std::iter::successors(frame.current_context_error_source(), |error| {
                    error.source()
                })
                .filter_map(|error| error.downcast_ref::<sqlx::Error>())
                .any(database_lookup_timed_out)
        }),
        _ => false,
    };
    if database_timeout || surface_timeout || error.is::<tokio::time::error::Elapsed>() {
        StatusCode::SERVICE_UNAVAILABLE
    } else {
        StatusCode::INTERNAL_SERVER_ERROR
    }
}

fn database_lookup_timed_out(error: &sqlx::Error) -> bool {
    match error {
        sqlx::Error::PoolTimedOut => true,
        sqlx::Error::Io(error) => error.kind() == std::io::ErrorKind::TimedOut,
        sqlx::Error::Database(error) => error.code().as_deref() == Some(QUERY_CANCELED),
        _ => false,
    }
}

/// An undeleted bot, by who owns it.
#[derive(Clone)]
enum ActiveBot {
    System,
    User(String),
    Team(Uuid),
}

/// A document row, as far as access depends on it.
#[derive(Clone)]
struct DocumentRow {
    owner: Owner,
    deleted: bool,
}

/// The lookups the decision needs. `None` is an answer, an error is not.
trait AccessSource: Sync {
    fn document(
        &self,
        id: &str,
    ) -> impl Future<Output = anyhow::Result<Option<DocumentRow>>> + Send;

    /// The live surface's parent.
    fn surface_parent(
        &self,
        id: &str,
    ) -> impl Future<Output = anyhow::Result<Option<Entity<'static>>>> + Send;

    /// The document level of a user, or of the public without one.
    fn document_level(
        &self,
        id: &str,
        user: Option<&MacroUserIdStr<'static>>,
    ) -> impl Future<Output = anyhow::Result<Option<AccessLevel>>> + Send;

    fn active_bot(
        &self,
        bot: BotId,
    ) -> impl Future<Output = anyhow::Result<Option<ActiveBot>>> + Send;

    fn team_member(
        &self,
        user: &MacroUserIdStr<'static>,
        team: Uuid,
    ) -> impl Future<Output = anyhow::Result<bool>> + Send;

    fn team_bot_level(
        &self,
        id: &str,
        bot: BotId,
        team: Uuid,
    ) -> impl Future<Output = anyhow::Result<Option<AccessLevel>>> + Send;

    fn parent_permission(
        &self,
        parent: &Entity<'static>,
        user: &MacroUserIdStr<'static>,
    ) -> impl Future<Output = anyhow::Result<Option<EntityPermission>>> + Send;
}

enum Session {
    Document(DocumentRow),
    Surface(Entity<'static>),
}

enum Holder {
    User(MacroUserIdStr<'static>),
    /// An agent doing a user's work.
    Agent {
        bot: BotId,
        user: MacroUserIdStr<'static>,
    },
    /// A bot credential in user scope.
    UserBot {
        bot: BotId,
        user: MacroUserIdStr<'static>,
    },
    /// A bot in its team's scope, possibly acting for a user.
    TeamBot {
        bot: BotId,
        acting_for: Option<MacroUserIdStr<'static>>,
    },
    /// A bot and a user from a token that names no scope. It gets no more than
    /// each scope it could have been minted in.
    Unscoped {
        bot: BotId,
        user: MacroUserIdStr<'static>,
    },
    /// An anonymous link session, or a surface's service token.
    Nobody,
}

impl Holder {
    /// `None` is a principal that can hold nothing.
    fn parse(principal: &Principal) -> Option<Self> {
        let user = match &principal.user_id {
            Some(user) => Some(MacroUserIdStr::try_from(user.clone()).ok()?),
            None => None,
        };
        let Some(actor) = &principal.actor else {
            return Some(user.map_or(Self::Nobody, Self::User));
        };
        let bot = BotIdStr::parse_from_str(actor).ok()?.bot_id();
        let scope = match &principal.bot_scope {
            Some(scope) => {
                Some(serde_json::from_value::<BotTokenScope>(scope.as_str().into()).ok()?)
            }
            None => None,
        };
        match (scope, user) {
            (Some(BotTokenScope::Team), acting_for) => Some(Self::TeamBot { bot, acting_for }),
            (None, None) => Some(Self::TeamBot {
                bot,
                acting_for: None,
            }),
            (Some(BotTokenScope::User), Some(user)) => Some(Self::UserBot { bot, user }),
            (Some(BotTokenScope::Agent), Some(user)) => Some(Self::Agent { bot, user }),
            (None, Some(user)) => Some(Self::Unscoped { bot, user }),
            (Some(BotTokenScope::User | BotTokenScope::Agent), None) => None,
        }
    }
}

/// An error fails the request. A failed lookup of one principal is that
/// principal's answer only.
async fn session_access(
    source: &impl AccessSource,
    id: &str,
    principals: &[Principal],
) -> anyhow::Result<Vec<Answer>> {
    let deadline = Instant::now() + ANSWER_TIMEOUT;
    let session = timeout_at(deadline, find_session(source, id))
        .await
        .context("session lookup timed out")??;
    let Some(session) = session else {
        return Ok(vec![Answer::Known(None); principals.len()]);
    };

    let session = &session;
    let mut lookups = Vec::with_capacity(principals.len());
    for (index, principal) in principals.iter().enumerate() {
        lookups.push(async move {
            let until = deadline.min(Instant::now() + LOOKUP_TIMEOUT);
            let lookup = timeout_at(until, holder_level(source, id, session, principal));
            let answer = match lookup.await {
                Ok(Ok(level)) => Answer::Known(level),
                Ok(Err(error)) => {
                    tracing::warn!(?error, "failed to resolve a principal's session access");
                    Answer::Unavailable
                }
                Err(_) => {
                    tracing::warn!("timed out resolving a principal's session access");
                    Answer::Unavailable
                }
            };
            (index, answer)
        });
    }
    let mut answers = vec![Answer::Unavailable; principals.len()];
    let mut finished = futures::stream::iter(lookups).buffer_unordered(CONCURRENT_LOOKUPS);
    while let Some((index, answer)) = finished.next().await {
        answers[index] = answer;
    }
    Ok(answers)
}

async fn find_session(source: &impl AccessSource, id: &str) -> anyhow::Result<Option<Session>> {
    Ok(match source.document(id).await? {
        Some(document) => Some(Session::Document(document)),
        None => source.surface_parent(id).await?.map(Session::Surface),
    })
}

async fn holder_level(
    source: &impl AccessSource,
    id: &str,
    session: &Session,
    principal: &Principal,
) -> anyhow::Result<Option<AccessLevel>> {
    let Some(holder) = Holder::parse(principal) else {
        return Ok(None);
    };
    match session {
        Session::Document(document) => document_holder_level(source, id, document, holder).await,
        Session::Surface(parent) => surface_holder_level(source, parent, holder).await,
    }
}

/// As `DocumentAccessExtractor` and the bot authorizer decide when the token
/// is minted.
async fn document_holder_level(
    source: &impl AccessSource,
    id: &str,
    document: &DocumentRow,
    holder: Holder,
) -> anyhow::Result<Option<AccessLevel>> {
    match holder {
        Holder::User(user) => user_level(source, id, document, &user).await,
        Holder::Nobody if document.deleted => Ok(None),
        Holder::Nobody => source.document_level(id, None).await,
        Holder::Agent { bot, user } => match source.active_bot(bot).await? {
            Some(_) => user_level(source, id, document, &user).await,
            None => Ok(None),
        },
        Holder::UserBot { bot, user } => {
            let Some(active) = source.active_bot(bot).await? else {
                return Ok(None);
            };
            if !may_act_for(source, &active, &user).await? {
                return Ok(None);
            }
            user_level(source, id, document, &user).await
        }
        Holder::TeamBot { bot, acting_for } => {
            let Some(ActiveBot::Team(team)) = source.active_bot(bot).await? else {
                return Ok(None);
            };
            if let Some(user) = &acting_for
                && !source.team_member(user, team).await?
            {
                return Ok(None);
            }
            team_level(source, id, document, bot, team).await
        }
        Holder::Unscoped { bot, user } => {
            let Some(active) = source.active_bot(bot).await? else {
                return Ok(None);
            };
            // A system bot cannot act for a user, so it can only be an agent.
            if !matches!(active, ActiveBot::System) && !may_act_for(source, &active, &user).await? {
                return Ok(None);
            }
            let as_user = user_level(source, id, document, &user).await?;
            let ActiveBot::Team(team) = active else {
                return Ok(as_user);
            };
            Ok(as_user.min(team_level(source, id, document, bot, team).await?))
        }
    }
}

async fn may_act_for(
    source: &impl AccessSource,
    bot: &ActiveBot,
    user: &MacroUserIdStr<'static>,
) -> anyhow::Result<bool> {
    match bot {
        ActiveBot::System => Ok(false),
        ActiveBot::User(owner) => Ok(owner == user.as_ref()),
        ActiveBot::Team(team) => source.team_member(user, *team).await,
    }
}

async fn user_level(
    source: &impl AccessSource,
    id: &str,
    document: &DocumentRow,
    user: &MacroUserIdStr<'static>,
) -> anyhow::Result<Option<AccessLevel>> {
    if document.owner.is_user(user) {
        Ok(Some(AccessLevel::Owner))
    } else if document.deleted {
        Ok(None)
    } else {
        source.document_level(id, Some(user)).await
    }
}

async fn team_level(
    source: &impl AccessSource,
    id: &str,
    document: &DocumentRow,
    bot: BotId,
    team: Uuid,
) -> anyhow::Result<Option<AccessLevel>> {
    Ok(source
        .team_bot_level(id, bot, team)
        .await?
        .filter(|level| !document.deleted || *level == AccessLevel::Owner))
}

/// As `mint_token` decides for a surface.
async fn surface_holder_level(
    source: &impl AccessSource,
    parent: &Entity<'static>,
    holder: Holder,
) -> anyhow::Result<Option<AccessLevel>> {
    match holder {
        Holder::User(user) | Holder::Agent { user, .. } => Ok(source
            .parent_permission(parent, &user)
            .await?
            .and_then(|permission| surface_access_level(parent.entity_type, &permission).ok())),
        // Surface tokens are minted for no bot.
        Holder::UserBot { .. } | Holder::TeamBot { .. } | Holder::Unscoped { .. } => Ok(None),
        // Only a surface's own short-lived service token names nobody. Its
        // signed level is the limit.
        Holder::Nobody => Ok(Some(AccessLevel::Owner)),
    }
}

/// Separates "no access" from a failed check.
fn granted<T>(result: Result<T, AccessError>) -> anyhow::Result<Option<T>> {
    match result {
        Ok(value) => Ok(Some(value)),
        Err(
            AccessError::Unauthorized
            | AccessError::UnauthorizedWithMessage(_)
            | AccessError::NotFound(_)
            | AccessError::BadRequest(_),
        ) => Ok(None),
        Err(error) => Err(anyhow::anyhow!("access lookup failed: {error}")),
    }
}

struct DssAccessSource<'a> {
    db: &'a PgPool,
    surfaces: &'a CollabSurfaceServiceType,
    /// Decides on what the database says now.
    access: EntityAccessServiceImpl<PgAccessRepository>,
}

impl AccessSource for DssAccessSource<'_> {
    async fn document(&self, id: &str) -> anyhow::Result<Option<DocumentRow>> {
        match macro_db_client::document::get_basic_document(self.db, id).await {
            Ok(document) => Ok(Some(DocumentRow {
                owner: document.owner,
                deleted: document.deleted_at.is_some(),
            })),
            Err(sqlx::Error::RowNotFound) => Ok(None),
            Err(error) => Err(error).context("read document"),
        }
    }

    async fn surface_parent(&self, id: &str) -> anyhow::Result<Option<Entity<'static>>> {
        let Ok(id) = id.parse::<Uuid>() else {
            return Ok(None);
        };
        match self.surfaces.get_parent(id).await {
            Ok(parent) => Ok(Some(parent)),
            Err(
                CollabSurfaceError::NotFound
                | CollabSurfaceError::ParentNotFound
                | CollabSurfaceError::Gone,
            ) => Ok(None),
            Err(error) => Err(error).context("read surface"),
        }
    }

    async fn document_level(
        &self,
        id: &str,
        user: Option<&MacroUserIdStr<'static>>,
    ) -> anyhow::Result<Option<AccessLevel>> {
        let level = self
            .access
            .get_access_level(user.map(|user| &**user), id, EntityType::Document)
            .await;
        Ok(granted(level)?.flatten())
    }

    async fn active_bot(&self, bot: BotId) -> anyhow::Result<Option<ActiveBot>> {
        let row = PgBotsRepo::new(self.db.clone())
            .get_bot(bot)
            .await
            .map_err(|error| anyhow::anyhow!("read bot: {error:?}"))?;
        Ok(row.map(|row| match row.owner {
            Some(BotOwner::User { user_id }) => ActiveBot::User(user_id),
            Some(BotOwner::Team { team_id }) => ActiveBot::Team(team_id),
            None => ActiveBot::System,
        }))
    }

    async fn team_member(
        &self,
        user: &MacroUserIdStr<'static>,
        team: Uuid,
    ) -> anyhow::Result<bool> {
        let repo = PgBotAuthorizationRepo::new(self.db.clone());
        let claims = BotActingUserClaims {
            user_id: Some(user.as_ref().to_owned()),
            fusion_user_id: None,
            organization_id: None,
        };
        let Some(user) = repo
            .find_acting_user(&claims)
            .await
            .context("read acting user")?
        else {
            return Ok(false);
        };
        repo.user_has_team(&user.fusion_user_id, team)
            .await
            .context("read team membership")
    }

    async fn team_bot_level(
        &self,
        id: &str,
        bot: BotId,
        team_id: Uuid,
    ) -> anyhow::Result<Option<AccessLevel>> {
        let receipt = self
            .access
            .generate_bot_entity_access_receipt::<AnyEntityPermission>(
                bot,
                BotAccessScope::Team { team_id },
                id,
                EntityType::Document,
            )
            .await;
        Ok(
            granted(receipt)?.and_then(|receipt| match receipt.entity_permission() {
                EntityPermission::AccessLevel { access_level } => Some(*access_level),
                _ => None,
            }),
        )
    }

    async fn parent_permission(
        &self,
        parent: &Entity<'static>,
        user: &MacroUserIdStr<'static>,
    ) -> anyhow::Result<Option<EntityPermission>> {
        // Organization channels grant by organization, as when the token is minted.
        let organization = if parent.entity_type == EntityType::Channel {
            match macro_db_client::user::get::get_user_organization::get_user_organization(
                self.db,
                user.as_ref(),
            )
            .await
            {
                Ok(organization) => organization.map(i64::from),
                Err(sqlx::Error::RowNotFound) => return Ok(None),
                Err(error) => return Err(error).context("read organization"),
            }
        } else {
            None
        };
        let receipt = self
            .access
            .generate_entity_access_receipt::<AnyEntityPermission>(
                user,
                organization,
                parent.entity_id.as_ref(),
                parent.entity_type,
            )
            .await;
        Ok(granted(receipt)?.map(|receipt| *receipt.entity_permission()))
    }
}
