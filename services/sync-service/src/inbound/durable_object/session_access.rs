//! Looks up current document access for requests and for open sessions.

use std::collections::{BTreeMap, BTreeSet};

use worker::{Request, Result, WebSocket};

use super::{SyncSession, get_ws_id, surface_api::now_seconds};
use crate::{
    auth::{AccessLevel, WebsocketQueryParams, decode_document_token},
    constants::header_names::AUTHORIZATION,
    domain::session_access::{
        Answer, CHECK_TIMEOUT_MS, CurrentAccess, MAX_PRINCIPALS_PER_CHECK, Principal,
        refreshed_expiry,
    },
    dss_internal::DssInternalClient,
    timeout::{TimeoutResult, timeout},
};

/// The open sessions one refresh covers.
pub(super) struct DueCheck {
    document_id: String,
    sessions: Vec<(WebSocket, String, Principal)>,
}

impl SyncSession {
    /// The current access of the token presented by a document request, or
    /// `None` when there is none to look up, as for a token of another
    /// document. The authorization extractors refuse token requests that
    /// arrive without it.
    ///
    /// Runs before the mutation barrier, so a slow backend delays only the
    /// request that waits for it.
    pub(super) async fn current_access(&self, req: &Request) -> Option<CurrentAccess> {
        let url = req.url().ok()?;
        let segments: Vec<_> = url.path().split('/').collect();
        let ["", "document", id, operation, ..] = segments.as_slice() else {
            return None;
        };
        let token = if *operation == "connect" {
            let params: WebsocketQueryParams = req.query().ok()?;
            params.token
        } else {
            req.headers()
                .get(AUTHORIZATION)
                .ok()??
                .strip_prefix("Bearer ")?
                .to_owned()
        };
        let claims =
            decode_document_token(&token, &self.secrets().document_permissions_secret).ok()?;
        if claims.access_level == AccessLevel::Admin || claims.document_id != *id {
            return None;
        }
        let checked_at = now_seconds();
        let principals = [Principal::of(&claims)];
        let answers = self.current_answers(&claims.document_id, &principals).await;
        let [principal] = principals;
        Some(match answers.into_iter().next() {
            Some(Answer::Known(level)) => CurrentAccess::Known {
                document_id: claims.document_id,
                principal,
                level,
                checked_at,
            },
            Some(Answer::Unavailable) | None => CurrentAccess::Unavailable,
        })
    }

    /// Call under the mutation barrier, after the sockets were validated.
    pub(super) async fn due_check(&self) -> Result<Option<DueCheck>> {
        let document_id = self.document_id().await?.to_string();
        if super::surface_api::session_kind_from_storage_key(&document_id)
            != macro_sync_service_jwt::session::SessionKind::Document
            || !self
                .access_checks
                .lock("access check due")
                .refresh_due(now_seconds())
        {
            return Ok(None);
        }
        let sockets = self.active_websockets();
        let metas = self.ws_meta_map.lock("access check sessions");
        let sessions: Vec<_> = sockets
            .into_iter()
            .filter_map(|socket| {
                let id = get_ws_id(&self.state, &socket).ok()?;
                let meta = metas.get(&id)?;
                if meta.access_level == AccessLevel::Admin {
                    return None;
                }
                let principal = Principal {
                    user_id: meta.user_id.clone(),
                    actor: meta.actor.clone(),
                    bot_scope: meta.bot_scope.clone(),
                };
                Some((socket, id, principal))
            })
            .collect();
        Ok((!sessions.is_empty()).then_some(DueCheck {
            document_id,
            sessions,
        }))
    }

    /// Call without the mutation barrier: it is taken only to apply the answer.
    pub(super) async fn refresh_sessions(&self, due: DueCheck) {
        let checked_at = now_seconds();
        let principals: Vec<_> = due
            .sessions
            .iter()
            .map(|(_, _, principal)| principal.clone())
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect();
        let answers = self.current_answers(&due.document_id, &principals).await;
        let complete = !answers.contains(&Answer::Unavailable);
        let known: BTreeMap<_, _> = principals
            .into_iter()
            .zip(answers)
            .filter_map(|(principal, answer)| match answer {
                Answer::Known(level) => Some((principal, level)),
                Answer::Unavailable => None,
            })
            .collect();
        if known.is_empty() {
            return;
        }

        let _barrier = self.mutation_barrier.lock().await;
        if complete {
            self.access_checks
                .lock("access check finished")
                .refreshed(checked_at);
        }
        for (socket, id, principal) in due.sessions {
            // An unresolved session keeps the expiry of its last answer.
            let Some(current) = known.get(&principal) else {
                continue;
            };
            let updated = {
                let mut metas = self.ws_meta_map.lock("apply access check");
                // A session that closed or expired during the check stays that way:
                // it may have missed broadcasts.
                let Some(meta) = metas
                    .get_mut(&id)
                    .filter(|meta| meta.grant_active(meta.session_kind, now_seconds()))
                else {
                    continue;
                };
                let expiry = refreshed_expiry(&meta.access_level, current.as_ref(), checked_at);
                meta.expires_at = match expiry {
                    // A connect may have checked later than this refresh started.
                    Some(expiry) => meta.expires_at.max(Some(expiry)),
                    None => Some(0),
                };
                (meta.clone(), expiry.is_none())
            };
            let (meta, ended) = updated;
            if let Err(error) = self.state.storage().put(&id, &meta).await {
                tracing::warn!(error = ?error, "failed to persist session grant");
            }
            if ended && let Err(error) = socket.close(Some(1008), Some("session access changed")) {
                tracing::warn!(error = ?error, "failed to close session");
            }
        }
    }

    /// One answer for each principal. What was not answered is unavailable,
    /// never a loss of access, and a failed chunk does not affect the others.
    #[tracing::instrument(
        name = "sync.session_access",
        skip_all,
        fields(document.id = %document_id, principal.count = principals.len()),
    )]
    async fn current_answers(&self, document_id: &str, principals: &[Principal]) -> Vec<Answer> {
        let client = DssInternalClient::new(self.env());
        let client = &client;
        let chunks = principals
            .chunks(MAX_PRINCIPALS_PER_CHECK)
            .map(|chunk| async move {
                let request = client.session_access(document_id, chunk);
                let result: Result<Vec<Answer>> = match timeout(request, CHECK_TIMEOUT_MS).await {
                    TimeoutResult::Ok(result) => result,
                    TimeoutResult::Timeout(error) => Err(error.into()),
                };
                result.unwrap_or_else(|error| {
                    tracing::warn!(error = ?error, "session access check failed");
                    vec![Answer::Unavailable; chunk.len()]
                })
            });
        futures::future::join_all(chunks).await.concat()
    }
}
