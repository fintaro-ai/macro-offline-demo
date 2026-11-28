//! Versioned acceptance of the workspace terms.

#[cfg(feature = "ports")]
use macro_user_id::user_id::MacroUserIdStr;
use serde::{Deserialize, Serialize};

#[cfg(feature = "ports")]
use super::{models::UserConsentError, ports::UserConsentRepo, service::UserConsentServiceImpl};

/// Where the user explicitly accepted the terms.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "inbound", derive(utoipa::ToSchema))]
#[serde(rename_all = "snake_case")]
pub enum TermsSource {
    /// The workspace dialog shown after authentication.
    Dialog,
    /// The explicit confirmation in the in-app registration flow.
    Registrierung,
}

impl TermsSource {
    /// The spelling used in the event store.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Dialog => "dialog",
            Self::Registrierung => "registrierung",
        }
    }
}

/// App platform that showed the terms.
#[derive(Debug, Clone, Copy, Deserialize)]
#[cfg_attr(feature = "inbound", derive(utoipa::ToSchema))]
#[serde(rename_all = "snake_case")]
pub enum TermsClient {
    /// Web browser.
    Web,
    /// Desktop app.
    Desktop,
    /// iOS app.
    Ios,
    /// Android app.
    Android,
}

impl TermsClient {
    /// The spelling used in the event store.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Web => "web",
            Self::Desktop => "desktop",
            Self::Ios => "ios",
            Self::Android => "android",
        }
    }
}

/// The information supplied by the client on explicit acceptance.
#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "inbound", derive(utoipa::ToSchema))]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AcceptWorkspaceTerms {
    /// The account that was shown the terms. The authenticated identity owns the write.
    pub expected_user_id: String,
    /// Version shown to the user.
    pub text_version: String,
    /// App version that showed the terms.
    pub app_version: String,
    /// Client that showed the terms.
    pub client: TermsClient,
    /// Screen on which the user accepted.
    pub source: TermsSource,
}

/// Whether the caller must still accept the current terms.
#[derive(Debug, Serialize)]
#[cfg_attr(feature = "inbound", derive(utoipa::ToSchema))]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceTermsStatus {
    /// Signed-in account for which this status was read.
    pub user_id: String,
    /// Current version of the terms, or empty when acceptance is disabled.
    pub text_version: String,
    /// Whether the caller accepted that version or no acceptance is required.
    pub accepted: bool,
}

/// Internal evidence of a user's acceptance of a particular version.
#[derive(Debug, PartialEq, Eq)]
pub struct TermsAcceptance {
    /// When acceptance was recorded.
    pub accepted_at: chrono::DateTime<chrono::Utc>,
    /// The client that recorded the first acceptance.
    pub client: String,
}

#[cfg(feature = "ports")]
/// Outbound port for versioned terms events in the consent store.
pub trait WorkspaceTermsRepo: UserConsentRepo {
    /// Find the first acceptance of a specific terms version for this user.
    fn terms_acceptance(
        &self,
        user_id: &MacroUserIdStr<'_>,
        text_version: &str,
    ) -> impl Future<Output = Result<Option<TermsAcceptance>, Self::Err>> + Send;

    /// Record the acceptance once per user and version.
    fn append_terms_acceptance(
        &self,
        user_id: &MacroUserIdStr<'_>,
        acceptance: &AcceptWorkspaceTerms,
    ) -> impl Future<Output = Result<(), Self::Err>> + Send;
}

#[cfg(feature = "ports")]
/// Inbound port for the terms UI and internal evidence consumers.
pub trait WorkspaceTermsService: Send + Sync + 'static {
    /// Read acceptance evidence for a specific user and version.
    fn terms_acceptance(
        &self,
        user_id: &MacroUserIdStr<'_>,
        text_version: &str,
    ) -> impl Future<Output = Result<Option<TermsAcceptance>, UserConsentError>> + Send;

    /// Read the caller's acceptance status for the current version.
    fn workspace_terms_status(
        &self,
        user_id: &MacroUserIdStr<'_>,
    ) -> impl Future<Output = Result<WorkspaceTermsStatus, UserConsentError>> + Send;

    /// Accept the version the user saw, provided it is still current.
    fn accept_workspace_terms(
        &self,
        user_id: &MacroUserIdStr<'_>,
        acceptance: AcceptWorkspaceTerms,
    ) -> impl Future<Output = Result<WorkspaceTermsStatus, UserConsentError>> + Send;
}

#[cfg(feature = "ports")]
impl<R: WorkspaceTermsRepo> WorkspaceTermsService for UserConsentServiceImpl<R> {
    #[tracing::instrument(err, skip_all)]
    async fn terms_acceptance(
        &self,
        user_id: &MacroUserIdStr<'_>,
        text_version: &str,
    ) -> Result<Option<TermsAcceptance>, UserConsentError> {
        self.repo
            .terms_acceptance(user_id, text_version)
            .await
            .map_err(|e| rootcause::Report::new(e).into_dynamic().into())
    }

    #[tracing::instrument(err, skip_all)]
    async fn workspace_terms_status(
        &self,
        user_id: &MacroUserIdStr<'_>,
    ) -> Result<WorkspaceTermsStatus, UserConsentError> {
        let Some(version) = self.workspace_terms_version.as_deref() else {
            // Existing clients release the gate when accepted is true.
            return Ok(WorkspaceTermsStatus {
                user_id: user_id.as_ref().into(),
                text_version: String::new(),
                accepted: true,
            });
        };

        let accepted = self.terms_acceptance(user_id, version).await?.is_some();
        Ok(WorkspaceTermsStatus {
            user_id: user_id.as_ref().into(),
            text_version: version.into(),
            accepted,
        })
    }

    #[tracing::instrument(err, skip_all, fields(source = acceptance.source.as_str()))]
    async fn accept_workspace_terms(
        &self,
        user_id: &MacroUserIdStr<'_>,
        acceptance: AcceptWorkspaceTerms,
    ) -> Result<WorkspaceTermsStatus, UserConsentError> {
        if acceptance.expected_user_id != user_id.as_ref() {
            return Err(UserConsentError::Invalid(
                "terms acceptance account changed",
            ));
        }
        let Some(version) = self.workspace_terms_version.as_deref() else {
            return Err(UserConsentError::Invalid("workspace terms are disabled"));
        };
        if acceptance.text_version != version {
            return Err(UserConsentError::Invalid(
                "terms version is no longer current",
            ));
        }
        if acceptance.app_version.trim().is_empty() || acceptance.app_version.len() > 128 {
            return Err(UserConsentError::Invalid("invalid app version"));
        }
        if !self
            .repo
            .user_exists(user_id)
            .await
            .map_err(|e| rootcause::Report::new(e).into_dynamic())?
        {
            return Err(UserConsentError::UserNotFound);
        }

        self.repo
            .append_terms_acceptance(user_id, &acceptance)
            .await
            .map_err(|e| rootcause::Report::new(e).into_dynamic())?;
        Ok(WorkspaceTermsStatus {
            user_id: user_id.as_ref().into(),
            text_version: version.into(),
            accepted: true,
        })
    }
}
