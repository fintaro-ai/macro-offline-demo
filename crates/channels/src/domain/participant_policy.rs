use std::collections::HashSet;
use std::fmt::Debug;
use std::future::Future;
use std::pin::Pin;

use macro_user_id::user_id::MacroUserIdStr;
use tracing::Instrument;
use uuid::Uuid;

/// A channel operation that may be constrained by the deployment.
#[derive(Debug)]
pub enum ParticipantChange<'a> {
    /// Admit these user accounts to the channel.
    AddUsers(&'a HashSet<MacroUserIdStr<'static>>),
    /// Admit a user on their own request (join link, direct join or approval).
    JoinUser(&'a MacroUserIdStr<'static>),
    /// Admit a bot principal to one or more channels.
    AddBot,
    /// Remove accounts or bot principals from the channel.
    Remove {
        /// User making the change.
        actor: &'a MacroUserIdStr<'static>,
        /// Participant IDs to remove.
        targets: &'a [String],
    },
    /// Change channel name, type or auto-join, or delete the channel.
    ModifyChannel,
}

/// A policy rejection or a failed authorization lookup.
#[derive(Debug, thiserror::Error)]
pub enum ParticipantPolicyError {
    /// The requested operation is refused by the policy.
    #[error("{0}")]
    Forbidden(&'static str),
    /// The policy could not read current authorization facts.
    #[error(transparent)]
    Lookup(#[from] anyhow::Error),
}

/// Future returned by a policy shared across services.
pub type PolicyFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

/// Keeps admission evidence valid until the related membership write finishes.
#[derive(Default)]
pub struct ParticipantPolicyPermit {
    _guard: Option<Box<dyn Send>>,
}

impl Debug for ParticipantPolicyPermit {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("ParticipantPolicyPermit")
            .finish_non_exhaustive()
    }
}

impl ParticipantPolicyPermit {
    /// Hold any backing locks until the caller finishes writing membership.
    pub fn holding(guard: impl Send + 'static) -> Self {
        Self {
            _guard: Some(Box::new(guard)),
        }
    }

    /// Run an authorized write and hold the backing locks until it finishes.
    /// A dropped request must not unlock admission while its database write is in flight.
    pub async fn persist<T, E>(
        self,
        write: impl Future<Output = Result<T, E>> + Send + 'static,
        join_error: impl FnOnce(tokio::task::JoinError) -> E,
    ) -> Result<T, E>
    where
        T: Send + 'static,
        E: Send + 'static,
    {
        if self._guard.is_none() {
            return write.await;
        }
        tokio::spawn(
            async move {
                let result = write.await;
                drop(self);
                result
            }
            .in_current_span(),
        )
        .await
        .map_err(join_error)?
    }
}

/// Additional policy for channel mutations. The upstream default allows all.
pub trait ParticipantPolicy: Debug + Send + Sync + 'static {
    /// Check the requested change. Keep the permit alive through membership persistence.
    fn check<'a>(
        &'a self,
        channels: &'a [Uuid],
        change: ParticipantChange<'a>,
    ) -> PolicyFuture<'a, Result<ParticipantPolicyPermit, ParticipantPolicyError>>;

    /// Whether this policy replaces the upstream owner and minimum-size membership restrictions.
    fn manages_membership(&self, channel_id: Uuid) -> PolicyFuture<'_, anyhow::Result<bool>>;
}

/// Preserve ordinary channel behavior when no additional policy is wired.
#[derive(Debug)]
pub struct AllowAllParticipantPolicy;

impl ParticipantPolicy for AllowAllParticipantPolicy {
    fn check<'a>(
        &'a self,
        _channels: &'a [Uuid],
        _change: ParticipantChange<'a>,
    ) -> PolicyFuture<'a, Result<ParticipantPolicyPermit, ParticipantPolicyError>> {
        Box::pin(async { Ok(ParticipantPolicyPermit::default()) })
    }

    fn manages_membership(&self, _channel_id: Uuid) -> PolicyFuture<'_, anyhow::Result<bool>> {
        Box::pin(async { Ok(false) })
    }
}
