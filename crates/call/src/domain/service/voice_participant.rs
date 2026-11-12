//! One explicitly invited speaking participant, fenced before every external side effect.

use super::*;
use crate::domain::voice_participant::*;

impl<R, C, Cn, E, N, S, Sm, V, Vr, B> CallServiceImpl<R, C, Cn, E, N, S, Sm, V, Vr, B>
where
    R: CallRepository + Clone,
    C: CallRtcClient,
    Cn: ConnectionService,
    E: EntityAccessService,
    N: NotificationIngress,
    S: RecordingStorage,
    Sm: CallSummarizer + Clone,
    V: VoipPushSender,
    Vr: VoiceRepository + Clone,
    B: MacroEventBroker + Clone,
{
    /// Compose durable speaking controls; provider readiness restricts new admission.
    pub fn with_speaking_participant(
        mut self,
        repo: impl VoiceParticipantRepository,
        gate: impl VoiceParticipantGate,
        agent_name: String,
        worker_secret: String,
        provider_available: bool,
        max_sessions: i64,
    ) -> Self {
        self.speaking_participant = Some(Arc::new(SpeakingParticipant {
            repo: Arc::new(repo),
            gate: Arc::new(gate),
            agent_name,
            worker_secret,
            provider_available,
            max_sessions,
        }));
        self
    }

    fn voice_dependencies(&self) -> Result<&SpeakingParticipant, CallError> {
        self.speaking_participant
            .as_deref()
            .ok_or_else(|| CallError::NotFound("voice participant".to_string()))
    }

    async fn voice_humans(&self, call: &Call) -> Result<Vec<String>, CallError> {
        let identities = self
            .rtc_client
            .voice_human_identities(&call.room_name)
            .await
            .map_err(CallError::Internal)?;
        if identities.len() > 128 {
            return Err(CallError::Conflict(
                "voice room capacity exceeded".to_string(),
            ));
        }
        self.repo
            .authorized_voice_humans(call.id, &identities)
            .await
            .map_err(|e| CallError::Internal(e.into()))
    }

    async fn authorize_voice(
        &self,
        call_id: Uuid,
        actor: MacroUserIdStr<'_>,
        session_human: bool,
    ) -> Result<Call, CallError> {
        if !session_human {
            return Err(CallError::Forbidden(
                "voice controls require a personal session".to_string(),
            ));
        }
        self.voice_dependencies()?;
        if !self
            .repo
            .can_join_call(&call_id, actor.as_ref())
            .await
            .map_err(|e| CallError::Internal(e.into()))?
            || self
                .repo
                .is_agent_account(actor.as_ref())
                .await
                .map_err(|e| CallError::Internal(e.into()))?
        {
            return Err(CallError::Forbidden(
                "voice controls require call participation".to_string(),
            ));
        }
        let call = self
            .repo
            .get_call_by_id(&call_id)
            .await
            .map_err(|e| CallError::Internal(e.into()))?
            .ok_or_else(|| CallError::NotFound("call".to_string()))?;
        let humans = self.voice_humans(&call).await?;
        if !humans.iter().any(|identity| identity == actor.as_ref()) {
            return Err(CallError::Forbidden(
                "voice controls require current human RTC presence".to_string(),
            ));
        }
        Ok(call)
    }

    async fn voice_changed(&self, call: &Call) {
        self.send_call_event(
            &call.channel_id,
            "call_voice_changed",
            &serde_json::json!({"call_id":call.id}),
            None,
        )
        .await;
    }

    pub(super) async fn remove_voice_media(
        &self,
        call: &Call,
        row: &VoiceParticipantSession,
    ) -> Result<(), CallError> {
        let dependencies = self.voice_dependencies()?;
        // Cleanup operations are independent: a failed listing/deletion must not skip bot removal.
        let mut pending = false;
        let mut ids = std::collections::BTreeSet::new();
        if let Some(id) = &row.dispatch_id {
            ids.insert(id.clone());
        }
        match tokio::time::timeout(
            std::time::Duration::from_secs(3),
            self.rtc_client
                .voice_dispatches(&call.room_name, &dependencies.agent_name),
        )
        .await
        {
            Ok(Ok(dispatches)) => {
                ids.extend(
                    dispatches
                        .into_iter()
                        .filter(|dispatch| {
                            dispatch.call_id == call.id && dispatch.generation == row.generation
                        })
                        .map(|dispatch| dispatch.id),
                );
            }
            _ => pending = true,
        }
        for id in ids {
            if !matches!(
                tokio::time::timeout(
                    std::time::Duration::from_secs(3),
                    self.rtc_client.delete_voice_dispatch(&call.room_name, &id),
                )
                .await,
                Ok(Ok(()))
            ) {
                pending = true;
            }
        }
        if !matches!(
            tokio::time::timeout(
                std::time::Duration::from_secs(3),
                self.rtc_client
                    .remove_bot(&call.room_name, bot_id::BotId::new_from_uuid(row.bot_id)),
            )
            .await,
            Ok(Ok(()))
        ) {
            pending = true;
        }
        if pending {
            return Err(CallError::Conflict(
                "voice participant cleanup pending".to_string(),
            ));
        }
        Ok(())
    }

    pub(super) async fn voice_get(
        &self,
        call_id: Uuid,
        actor: MacroUserIdStr<'_>,
        session_human: bool,
    ) -> Result<VoiceParticipantStatus, CallError> {
        let call = self.authorize_voice(call_id, actor, session_human).await?;
        let dependencies = self.voice_dependencies()?;
        match dependencies.repo.get(call_id).await? {
            Some(row) => {
                let now = row.as_of;
                let failure = if row.expires_at <= now {
                    Some(VoiceFailure::Expired)
                } else if row.worker_id.is_some()
                    && row.lease_until.is_none_or(|until| until <= now)
                {
                    Some(VoiceFailure::WorkerLost)
                } else if row.worker_id.is_none()
                    && row.started_at + chrono::Duration::seconds(STARTUP_SECONDS) <= now
                {
                    Some(VoiceFailure::StartupTimeout)
                } else {
                    None
                };
                let row = if row.desired_status != VoiceDesiredStatus::Removed && failure.is_some()
                {
                    let stopped = dependencies
                        .repo
                        .remove(call_id, row.generation, failure)
                        .await?;
                    self.remove_voice_media(&call, &stopped).await?;
                    stopped
                } else {
                    row
                };
                Ok(row.status(dependencies.provider_available))
            }
            None => Ok(VoiceParticipantStatus {
                generation: None,
                control_version: 0,
                status: if dependencies.provider_available {
                    VoiceParticipantPhase::Absent
                } else {
                    VoiceParticipantPhase::Unavailable
                },
                paused: false,
                muted: false,
                bot_identity: None,
                expires_at: None,
                failure: None,
                provider_available: dependencies.provider_available,
            }),
        }
    }

    pub(super) async fn voice_add(
        &self,
        call_id: Uuid,
        actor: MacroUserIdStr<'_>,
        session_human: bool,
        request: VoiceParticipantAddRequest,
    ) -> Result<VoiceParticipantStatus, CallError> {
        let dependencies = self.voice_dependencies()?;
        if !session_human {
            return Err(CallError::Forbidden(
                "voice controls require a personal session".to_string(),
            ));
        }
        // Rollout gates prevent new admission, while existing humans retain stop controls.
        if !self.programmatic_calls_enabled(actor.copied()).await
            || !dependencies.gate.enabled_for(actor.copied()).await
        {
            return Err(CallError::NotFound("voice participant".to_string()));
        }
        let call = self
            .authorize_voice(call_id, actor.copied(), session_human)
            .await?;
        if !dependencies.provider_available {
            return Err(CallError::InvalidRequest(
                "voice provider unavailable: gateway admission is not configured".to_string(),
            ));
        }
        if let Some(limiter) = &self.start_limiter {
            limiter.check(actor.as_ref()).await?;
        }
        let previous = dependencies.repo.get(call_id).await?;
        let (row, created) = dependencies
            .repo
            .ensure(call_id, request.generation, dependencies.max_sessions)
            .await?;
        if created {
            if let Some(previous) =
                previous.filter(|previous| previous.generation != row.generation)
                && let Err(error) = self.remove_voice_media(&call, &previous).await
            {
                dependencies
                    .repo
                    .remove(call_id, row.generation, Some(VoiceFailure::DispatchError))
                    .await?;
                return Err(error);
            }
            let dispatch = self
                .rtc_client
                .create_voice_dispatch(
                    &call.room_name,
                    &dependencies.agent_name,
                    call_id,
                    row.generation,
                )
                .await;
            let id = match dispatch {
                Ok(id) => Some(id),
                Err(_) => {
                    // Never issue a second CreateDispatch for an uncertain result.
                    self.rtc_client
                        .voice_dispatches(&call.room_name, &dependencies.agent_name)
                        .await
                        .ok()
                        .and_then(|dispatches| {
                            dispatches
                                .into_iter()
                                .find(|dispatch| {
                                    dispatch.call_id == call_id
                                        && dispatch.generation == row.generation
                                })
                                .map(|dispatch| dispatch.id)
                        })
                }
            };
            if let Some(id) = id {
                if !dependencies
                    .repo
                    .set_dispatch(call_id, row.generation, &id)
                    .await?
                {
                    self.rtc_client
                        .delete_voice_dispatch(&call.room_name, &id)
                        .await
                        .map_err(CallError::Internal)?;
                }
            } else {
                let stopped = dependencies
                    .repo
                    .remove(call_id, row.generation, Some(VoiceFailure::DispatchError))
                    .await?;
                // Even if late dispatch is absent now, admission rejects its invalidated generation.
                self.remove_voice_media(&call, &stopped).await?;
            }
            self.voice_changed(&call).await;
        }
        let row = dependencies
            .repo
            .get(call_id)
            .await?
            .ok_or_else(|| CallError::Conflict("voice session changed".to_string()))?;
        Ok(row.status(dependencies.provider_available))
    }

    pub(super) async fn voice_update(
        &self,
        call_id: Uuid,
        actor: MacroUserIdStr<'_>,
        session_human: bool,
        request: VoiceParticipantUpdateRequest,
    ) -> Result<VoiceParticipantStatus, CallError> {
        let call = self.authorize_voice(call_id, actor, session_human).await?;
        let dependencies = self.voice_dependencies()?;
        let row = dependencies.repo.update(call_id, request).await?;
        self.voice_changed(&call).await;
        Ok(row.status(dependencies.provider_available))
    }

    pub(super) async fn voice_remove(
        &self,
        call_id: Uuid,
        actor: MacroUserIdStr<'_>,
        session_human: bool,
        request: VoiceParticipantRemoveRequest,
    ) -> Result<VoiceParticipantStatus, CallError> {
        let call = self.authorize_voice(call_id, actor, session_human).await?;
        let dependencies = self.voice_dependencies()?;
        let row = dependencies
            .repo
            .remove(call_id, request.generation, None)
            .await?;
        self.voice_changed(&call).await;
        self.remove_voice_media(&call, &row).await?;
        Ok(row.status(dependencies.provider_available))
    }

    pub(super) async fn voice_worker(
        &self,
        call_id: Uuid,
        request: VoiceWorkerRequest,
        operation: VoiceWorkerOperation,
    ) -> Result<VoiceWorkerControl, CallError> {
        let dependencies = self.voice_dependencies()?;
        if matches!(operation, VoiceWorkerOperation::Release) {
            let row = dependencies
                .repo
                .worker(call_id, &request, operation)
                .await?;
            // Release must survive archival or provider shutdown; notification is best effort.
            if let Ok(Some(call)) = self.repo.get_call_by_id(&call_id).await {
                self.voice_changed(&call).await;
            }
            return Ok(VoiceWorkerControl {
                generation: row.generation,
                control_version: row.control_version,
                desired_status: row.desired_status,
                muted: row.muted,
                bot_identity: format!("bot|{}", row.bot_id),
                room_name: String::new(),
                expires_at: row.expires_at,
                lease_seconds: 0.0,
                expires_in_seconds: 0.0,
                human_identities: Vec::new(),
            });
        }
        if !dependencies.provider_available {
            return Err(CallError::Forbidden(
                "voice provider unavailable".to_string(),
            ));
        }
        let call = self
            .repo
            .get_call_by_id(&call_id)
            .await
            .map_err(|e| CallError::Internal(e.into()))?
            .ok_or(CallError::Ended)?;
        if matches!(operation, VoiceWorkerOperation::Claim) {
            let dispatches = self
                .rtc_client
                .voice_dispatches(&call.room_name, &dependencies.agent_name)
                .await
                .map_err(CallError::Internal)?;
            if !dispatches.iter().any(|dispatch| {
                dispatch.id == request.dispatch_id
                    && dispatch.call_id == call_id
                    && dispatch.generation == request.generation
            }) {
                return Err(CallError::Forbidden(
                    "voice dispatch is not current".to_string(),
                ));
            }
        }
        let humans = self.voice_humans(&call).await?;
        if humans.is_empty() {
            dependencies
                .repo
                .remove(call_id, request.generation, Some(VoiceFailure::NoHumans))
                .await?;
        }
        let row = dependencies
            .repo
            .worker(call_id, &request, operation)
            .await?;
        Ok(VoiceWorkerControl {
            generation: row.generation,
            control_version: row.control_version,
            desired_status: row.desired_status,
            muted: row.muted,
            bot_identity: format!("bot|{}", row.bot_id),
            room_name: call.room_name,
            expires_at: row.expires_at,
            lease_seconds: row
                .lease_until
                .map(|until| (until - row.as_of).num_milliseconds() as f64 / 1000.0)
                .unwrap_or(0.0)
                .clamp(0.0, LEASE_SECONDS as f64),
            expires_in_seconds: ((row.expires_at - row.as_of).num_milliseconds() as f64 / 1000.0)
                .clamp(0.0, MAX_SESSION_SECONDS as f64),
            human_identities: humans,
        })
    }
}
