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
    /// Objection to the pseudonymous id on server-side usage counts.
    /// `granted = true` means the person objects.
    Widerspruch,
}

impl ConsentPurpose {
    /// The stored spelling.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Statistik => "statistik",
            Self::Heatmaps => "heatmaps",
            Self::Widerspruch => "widerspruch",
        }
    }

    /// Parse the stored spelling.
    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "statistik" => Some(Self::Statistik),
            "heatmaps" => Some(Self::Heatmaps),
            "widerspruch" => Some(Self::Widerspruch),
            _ => None,
        }
    }
}

/// Where the decision was made.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "inbound", derive(utoipa::ToSchema))]
#[serde(rename_all = "snake_case")]
pub enum ConsentSource {
    /// The bar at the bottom of the app, shown after the first sign-in.
    Leiste,
    /// Settings.
    Einstellungen,
    /// An objection received by email and entered by an operator.
    Email,
}

impl ConsentSource {
    /// The stored spelling.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Leiste => "leiste",
            Self::Einstellungen => "einstellungen",
            Self::Email => "email",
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
    /// Whether the person objects to the pseudonymous id on server-side usage
    /// counts: the Settings switch, or an objection received by email.
    pub server_objection: bool,
}

/// Errors returned by the consent service.
#[derive(Debug, thiserror::Error)]
pub enum UserConsentError {
    /// Workspace terms require a personal sign-in session.
    #[error("a personal sign-in session is required")]
    PersonalSessionRequired,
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
