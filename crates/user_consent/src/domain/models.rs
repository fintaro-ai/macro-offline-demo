//! Domain models for analytics consent.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// What a person consents to.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "inbound", derive(utoipa::ToSchema))]
#[serde(rename_all = "snake_case")]
pub enum ConsentPurpose {
    /// Usage statistics, with the pseudonymous analytics id.
    Statistik,
    /// Click and scroll position heatmaps.
    Heatmaps,
}

impl ConsentPurpose {
    /// The stored spelling.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Statistik => "statistik",
            Self::Heatmaps => "heatmaps",
        }
    }

    /// Parse the stored spelling.
    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "statistik" => Some(Self::Statistik),
            "heatmaps" => Some(Self::Heatmaps),
            _ => None,
        }
    }
}

/// Where the decision was made.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "inbound", derive(utoipa::ToSchema))]
#[serde(rename_all = "snake_case")]
pub enum ConsentSource {
    /// The checkbox on the sign-up form.
    Registrierung,
    /// The dialog after sign-in.
    Dialog,
    /// Settings.
    Einstellungen,
}

impl ConsentSource {
    /// The stored spelling.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Registrierung => "registrierung",
            Self::Dialog => "dialog",
            Self::Einstellungen => "einstellungen",
        }
    }
}

/// One decision to record.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "inbound", derive(utoipa::ToSchema))]
#[serde(rename_all = "camelCase")]
pub struct ConsentDecision {
    /// What the decision is about.
    pub purpose: ConsentPurpose,
    /// Granted, or refused/revoked.
    pub granted: bool,
    /// Version of the text shown with the choice.
    pub text_version: String,
    /// Version of the app that showed it.
    pub app_version: String,
    /// The client (`web`, `desktop`, `ios`, `android`).
    pub client: String,
    /// Where the decision was made.
    pub source: ConsentSource,
}

/// The latest decision for one purpose.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "inbound", derive(utoipa::ToSchema))]
#[serde(rename_all = "camelCase")]
pub struct PurposeState {
    /// Granted, or refused/revoked.
    pub granted: bool,
    /// Version of the text shown with the choice.
    pub text_version: String,
    /// When it was decided.
    pub decided_at: DateTime<Utc>,
}

/// A person's current consent.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[cfg_attr(feature = "inbound", derive(utoipa::ToSchema))]
#[serde(rename_all = "camelCase")]
pub struct ConsentState {
    /// Usage statistics; `None` while never decided.
    pub statistik: Option<PurposeState>,
    /// Heatmaps; `None` while never decided.
    pub heatmaps: Option<PurposeState>,
    /// The pseudonymous analytics id; present only while `statistik` is granted.
    pub analytics_id: Option<String>,
}

/// Errors returned by the consent service.
#[derive(Debug, thiserror::Error)]
pub enum UserConsentError {
    /// The user does not exist.
    #[error("user not found")]
    UserNotFound,
    /// The decision is not valid.
    #[error("invalid consent decision: {0}")]
    Invalid(&'static str),
    /// Any other internal error.
    #[error("internal user consent error: {0:?}")]
    Internal(rootcause::Report),
}

impl From<rootcause::Report> for UserConsentError {
    fn from(report: rootcause::Report) -> Self {
        UserConsentError::Internal(report)
    }
}
