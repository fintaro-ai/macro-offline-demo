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
            bridge: None,
        }));
        self
    }

    /// Bind all generations to the approved regular vcd owner and target.
    pub fn with_voice_bridge(mut self, bridge: super::super::voice_bridge::VoiceBridge) -> Self {
        if let Some(dependencies) = self.speaking_participant.as_mut()
            && let Some(dependencies) = Arc::get_mut(dependencies)
        {
            dependencies.bridge = Some(Arc::new(bridge));
        }
        self
    }

    fn voice_identity(&self, row: &VoiceParticipantSession) -> String {
        self.speaking_participant
            .as_ref()
            .filter(|_| row.bot_id.get_version_num() == 4)
            .and_then(|d| d.bridge.as_ref())
            .map(|bridge| bridge.identity(row.bot_id))
            .unwrap_or_else(|| format!("bot|{}", row.bot_id))
    }

    fn voice_status(
        &self,
        row: &VoiceParticipantSession,
        available: bool,
    ) -> VoiceParticipantStatus {
        let mut status = row.status(available);
        status.bot_identity = Some(self.voice_identity(row));
        status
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
            _ => {
                tracing::warn!(call_id = %call.id, generation = %row.generation,
                    operation = "list_dispatches", "voice cleanup failed or timed out");
                pending = true;
            }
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
                tracing::warn!(call_id = %call.id, generation = %row.generation,
                    operation = "delete_dispatch", "voice cleanup failed or timed out");
                pending = true;
            }
        }
        if !matches!(
            tokio::time::timeout(
                std::time::Duration::from_secs(3),
                self.rtc_client
                    .remove_voice_identity(&call.room_name, &self.voice_identity(row)),
            )
            .await,
            Ok(Ok(()))
        ) {
            tracing::warn!(call_id = %call.id, generation = %row.generation,
                operation = "remove_identity", "voice cleanup failed or timed out");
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
                Ok(self.voice_status(&row, dependencies.provider_available))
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
        Ok(self.voice_status(&row, dependencies.provider_available))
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
        Ok(self.voice_status(&row, dependencies.provider_available))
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
        let removal_started = tokio::time::Instant::now();
        let row = dependencies
            .repo
            .remove(call_id, request.generation, None)
            .await?;
        self.voice_changed(&call).await;
        // The durable fence stops new grants immediately. Keep the dispatch and
        // its SFU participant alive briefly so control polling can close the
        // provider/vcd transport and acknowledge release before hard eviction.
        let row = self
            .wait_for_voice_release(dependencies.repo.as_ref(), row, removal_started)
            .await;
        self.remove_voice_media(&call, &row).await?;
        Ok(self.voice_status(&row, dependencies.provider_available))
    }

    async fn wait_for_voice_release(
        &self,
        repo: &dyn VoiceParticipantRepository,
        mut row: VoiceParticipantSession,
        removal_started: tokio::time::Instant,
    ) -> VoiceParticipantSession {
        let remaining = row
            .lease_until
            .map(|until| (until - row.as_of).to_std().unwrap_or_default())
            .unwrap_or_default();
        // Anchor at the removal request start, before DB/notification latency,
        // so a stale relative lease budget can never add more grace.
        let deadline = removal_started + remaining.min(std::time::Duration::from_secs(3));
        while row.worker_id.is_some()
            && row.lease_until.is_some_and(|until| until > row.as_of)
            && tokio::time::Instant::now() < deadline
        {
            let refresh = async {
                tokio::time::sleep(std::time::Duration::from_millis(100)).await;
                repo.get(row.call_id).await
            };
            match tokio::time::timeout_at(deadline, refresh).await {
                Ok(Ok(Some(current))) if current.generation == row.generation => row = current,
                Ok(Err(_)) => {
                    tracing::warn!(call_id = %row.call_id, generation = %row.generation,
                        operation = "observe_release", "voice release observation failed");
                    break;
                }
                _ => break,
            }
        }
        tracing::info!(call_id = %row.call_id, generation = %row.generation,
            released = row.lease_until.is_none_or(|until| until <= row.as_of),
            elapsed_ms = removal_started.elapsed().as_secs_f64() * 1000.0,
            "voice removal grace finished");
        row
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
                bot_identity: self.voice_identity(&row),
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
            bot_identity: self.voice_identity(&row),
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
    pub(super) async fn voice_grant(
        &self,
        call_id: Uuid,
        request: VoiceWorkerRequest,
        owner_token: &str,
    ) -> Result<super::super::voice_bridge::VoiceRoomGrant, CallError> {
        let dependencies = self.voice_dependencies()?;
        let bridge = dependencies
            .bridge
            .as_ref()
            .ok_or_else(|| CallError::Forbidden("vcd owner binding unavailable".into()))?;
        // Dedicated worker authentication alone never authorizes a vcd owner.
        let owner_until = bridge.verifier.verify(owner_token).await?;
        // Grant renewal must not overwrite listening/speaking or acknowledge
        // controls; old workers sent a synthetic `connecting` here every second.
        let mut renewal = request.clone();
        renewal.observed_status = None;
        let control = self
            .voice_worker(call_id, renewal, VoiceWorkerOperation::Heartbeat)
            .await?;
        let row = dependencies
            .repo
            .get(call_id)
            .await?
            .ok_or_else(|| CallError::Conflict("voice generation changed".into()))?;
        if request.control_version != Some(control.control_version)
            || row.control_version != control.control_version
            || row.generation != request.generation
            || row.worker_id != Some(request.worker_id)
            || row.desired_status != VoiceDesiredStatus::Running
            || row.muted
            || control.desired_status != VoiceDesiredStatus::Running
            || control.muted
            || control.human_identities.is_empty()
            || row.bot_id.get_version_num() != 4
            || row.lease_until.is_none_or(|until| until <= row.as_of)
            || row.expires_at <= row.as_of
        {
            return Err(CallError::Conflict("voice grant fenced".into()));
        }
        let segment = |s: &str| {
            !s.is_empty()
                && s.len() <= 128
                && s.as_bytes()[0].is_ascii_alphanumeric()
                && s.bytes()
                    .all(|c| c.is_ascii_alphanumeric() || b"_.-".contains(&c))
        };
        if !segment(&bridge.target) || !segment(&control.room_name) {
            return Err(CallError::Forbidden("voice target unavailable".into()));
        }
        let ttl = control
            .lease_seconds
            .min(control.expires_in_seconds)
            .floor() as u64;
        let ttl = ttl.min((owner_until - chrono::Utc::now()).num_seconds().max(0) as u64);
        if ttl == 0 {
            return Err(CallError::Conflict("voice grant expired".into()));
        }
        let metadata = serde_json::json!({"macroVoice": {
            "version": 1, "callId": call_id, "generation": request.generation,
            "workerId": request.worker_id, "controlVersion": control.control_version,
            "humanIdentities": control.human_identities, "leaseUntil": row.lease_until,
        }})
        .to_string();
        let token = self
            .rtc_client
            .generate_voice_room_token(
                &control.room_name,
                &control.bot_identity,
                ttl,
                &metadata,
                request.generation,
            )
            .await
            .map_err(|_| CallError::Internal(anyhow::anyhow!("voice grant unavailable")))?;
        Ok(super::super::voice_bridge::VoiceRoomGrant {
            address: format!("livekit/{}/{}", bridge.target, control.room_name),
            control,
            token,
            policy_version: 1,
        })
    }
}
