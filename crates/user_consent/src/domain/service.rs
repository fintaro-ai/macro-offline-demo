//! Consent service implementation.

#[cfg(test)]
mod test;

use macro_user_id::user_id::MacroUserIdStr;

use crate::domain::analytics_id::AnalyticsIdKey;
use crate::domain::models::{ConsentDecision, ConsentPurpose, ConsentState, UserConsentError};
use crate::domain::ports::{UserConsentRepo, UserConsentService};

/// Days a person's history is kept after their consent ended.
pub const RETENTION_DAYS_AFTER_END: i32 = 3 * 365;

/// Concrete consent service backed by a [UserConsentRepo].
#[derive(Debug, Clone)]
pub struct UserConsentServiceImpl<R> {
    pub(super) repo: R,
    key: AnalyticsIdKey,
    pub(super) workspace_terms_version: Option<String>,
}

impl<R: UserConsentRepo> UserConsentServiceImpl<R> {
    /// Create a consent service from a repository and the analytics id key.
    pub fn new(repo: R, key: AnalyticsIdKey) -> Self {
        Self {
            repo,
            key,
            workspace_terms_version: None,
        }
    }

    /// Offer this published version for acceptance. With no version, terms
    /// acceptance is disabled and evidence remains available for lookup.
    pub fn with_workspace_terms_version(mut self, version: Option<String>) -> Self {
        self.workspace_terms_version = version;
        self
    }

    async fn read_state(&self, user_id: &str) -> Result<ConsentState, UserConsentError> {
        let statistik = self
            .repo
            .latest(user_id, ConsentPurpose::Statistik)
            .await
            .map_err(|e| rootcause::Report::new(e).into_dynamic())?;
        let heatmaps = self
            .repo
            .latest(user_id, ConsentPurpose::Heatmaps)
            .await
            .map_err(|e| rootcause::Report::new(e).into_dynamic())?;
        // Heatmaps hold only while statistics were granted and not decided
        // again since; ending statistik ends heatmaps without a second entry.
        let heatmaps = heatmaps.map(|mut h| {
            let carried = statistik
                .as_ref()
                .is_some_and(|s| s.granted && h.decided_at >= s.decided_at);
            h.granted = h.granted && carried;
            h
        });
        let server_objection = self.objects(user_id).await?;
        let analytics_id = statistik
            .as_ref()
            .filter(|s| s.granted)
            .map(|_| self.key.analytics_id(user_id));
        Ok(ConsentState {
            statistik,
            heatmaps,
            analytics_id,
            server_objection,
        })
    }

    async fn objects(&self, user_id: &str) -> Result<bool, UserConsentError> {
        let latest = self
            .repo
            .latest(user_id, ConsentPurpose::Widerspruch)
            .await
            .map_err(|e| rootcause::Report::new(e).into_dynamic())?;
        Ok(latest.is_some_and(|s| s.granted))
    }

    async fn append(
        &self,
        user_id: &MacroUserIdStr<'_>,
        decision: &ConsentDecision,
    ) -> Result<(), UserConsentError> {
        self.repo
            .append(user_id, decision)
            .await
            .map_err(|e| rootcause::Report::new(e).into_dynamic())?;
        Ok(())
    }
}

impl<R: UserConsentRepo> UserConsentService for UserConsentServiceImpl<R> {
    #[tracing::instrument(err, skip_all)]
    async fn state(&self, user_id: &MacroUserIdStr<'_>) -> Result<ConsentState, UserConsentError> {
        self.read_state(user_id.as_ref()).await
    }

    #[tracing::instrument(
        err,
        skip_all,
        fields(
            purpose = decision.purpose.as_str(),
            granted = decision.granted,
            source = decision.source.as_str(),
            text_version = %decision.text_version,
        )
    )]
    async fn record(
        &self,
        user_id: &MacroUserIdStr<'_>,
        decision: ConsentDecision,
    ) -> Result<ConsentState, UserConsentError> {
        if decision.text_version.trim().is_empty()
            || decision.app_version.trim().is_empty()
            || decision.client.trim().is_empty()
        {
            return Err(UserConsentError::Invalid(
                "text_version, app_version and client are required",
            ));
        }
        if !self
            .repo
            .user_exists(user_id)
            .await
            .map_err(|e| rootcause::Report::new(e).into_dynamic())?
        {
            return Err(UserConsentError::UserNotFound);
        }

        let current = self.read_state(user_id.as_ref()).await?;
        let statistik_granted = current.statistik.as_ref().is_some_and(|s| s.granted);

        match (decision.purpose, decision.granted) {
            // The objection switch stands alone, apart from the client consent.
            (ConsentPurpose::Widerspruch, _) => {}
            // Heatmaps need the statistics session.
            (ConsentPurpose::Heatmaps, true) if !statistik_granted => {
                return Err(UserConsentError::Invalid(
                    "heatmaps require statistik consent",
                ));
            }
            _ => {}
        }

        self.append(user_id, &decision).await?;
        self.read_state(user_id.as_ref()).await
    }

    #[tracing::instrument(err, skip_all)]
    async fn has_objected(&self, user_id: &str) -> Result<bool, UserConsentError> {
        self.objects(user_id).await
    }

    fn analytics_id(&self, user_id: &str) -> String {
        self.key.analytics_id(user_id)
    }

    #[tracing::instrument(err, skip_all)]
    async fn purge_ended(&self) -> Result<u64, UserConsentError> {
        let deleted = self
            .repo
            .purge_ended(RETENTION_DAYS_AFTER_END)
            .await
            .map_err(|e| rootcause::Report::new(e).into_dynamic())?;
        tracing::info!(deleted, "purged ended consent history");
        Ok(deleted)
    }
}
