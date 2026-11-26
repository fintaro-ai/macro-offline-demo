#![deny(missing_docs)]
//! Analytics client for tracking events to GA, Meta, PostHog, and Umami.

mod background;
mod identity;
mod product_event;
mod providers;
mod usage;

pub use background::BackgroundSender;
pub use identity::AnalyticsIdKeys;
pub use product_event::ProductEventProperties;
pub use providers::{MetaActionSource, MetaUserData};
pub use usage::{
    AppVersion, RouteTemplate, UsageClient, UsageConnectionType, UsageContentType, UsageDetail,
    UsageDuration, UsageErrorClass, UsageErrorCode, UsageEvent, UsageFileGroup, UsageHits,
    UsageMethod, UsageModelFamily, UsageOutcome, UsagePlan, UsageProvider, UsageRouteGroup,
    UsageSize, UsageStatusClass, UsageSubscriptionStep, UsageSyncKind, UsageTool,
};

use macro_env::Environment;
use providers::{GoogleAnalyticsProvider, MetaProvider, PostHogProvider, UmamiProvider};
use serde::Serialize;
use std::{future::Future, pin::Pin, sync::Arc};

/// Configuration for Google Analytics.
#[derive(Clone)]
pub struct GoogleAnalyticsConfig {
    /// GA4 Measurement ID (e.g., "G-XXXXXXXXXX")
    pub measurement_id: String,
    /// Measurement Protocol API secret
    pub api_secret: String,
}

/// Configuration for Meta Conversions API.
#[derive(Clone)]
pub struct MetaConfig {
    /// Meta Pixel ID
    pub pixel_id: String,
    /// Conversions API access token
    pub access_token: String,
    /// Test event code for testing (optional)
    pub test_event_code: Option<String>,
}

impl MetaConfig {
    /// Builds the Meta configuration from raw settings, or `None` when Meta
    /// must stay off.
    ///
    /// Meta receives hashed visitor data, so it is opt-in: both settings must
    /// hold real values. A missing, blank or placeholder value turns it off.
    /// A real pixel ID is all ASCII digits; a token starting with `local-` is
    /// a local-stack placeholder.
    pub fn from_optional(
        pixel_id: Option<&str>,
        access_token: Option<&str>,
        test_event_code: Option<&str>,
    ) -> Option<Self> {
        let pixel_id = pixel_id?.trim();
        let access_token = access_token?.trim();

        let pixel_id_is_real = !pixel_id.is_empty() && pixel_id.bytes().all(|b| b.is_ascii_digit());
        let access_token_is_real = !access_token.is_empty() && !access_token.starts_with("local-");
        if !pixel_id_is_real || !access_token_is_real {
            return None;
        }

        Some(Self {
            pixel_id: pixel_id.to_string(),
            access_token: access_token.to_string(),
            test_event_code: test_event_code
                .map(str::trim)
                .filter(|code| !code.is_empty())
                .map(str::to_string),
        })
    }
}

/// Configuration for PostHog.
#[derive(Clone)]
pub struct PostHogConfig {
    /// PostHog project API key
    pub api_key: String,
    /// PostHog host
    pub host: String,
}

/// Answers whether a user objected to being measured (Art. 21 GDPR).
///
/// Implementations must cache: the answer is asked once per event. They must
/// fail closed: when the answer cannot be read, return `true` so the event
/// goes out without `id` and `team`.
pub trait ConsentLookup: Send + Sync {
    /// `true` only when the user set the objection switch in settings or an
    /// objection was recorded by email. Declining the client consent banner is
    /// not an objection to server-side counting.
    fn objected<'a>(&'a self, user_id: &'a str) -> Pin<Box<dyn Future<Output = bool> + Send + 'a>>;
}

/// Configuration for Umami.
#[derive(Clone)]
pub struct UmamiConfig {
    /// Umami host, e.g. `https://t.example.org`.
    pub host: String,
    /// Id of the "Macro · Server" website.
    pub website_id: String,
    /// The environment the service runs in, sent as `env`.
    pub environment: Environment,
    /// `UMAMI_SERVER_IDS=an`: send pseudonymous `id` and `team`. Off sends
    /// neither.
    pub server_ids: bool,
    /// Keys for the pseudonyms. Needed only when `server_ids` is on.
    pub id_keys: Option<AnalyticsIdKeys>,
    /// Answers whether a user objected.
    pub consent: Arc<dyn ConsentLookup>,
    /// Email domains of our own accounts (`intern`). Lowercase, no `@`.
    pub internal_domains: Vec<String>,
}

impl UmamiConfig {
    /// Builds the Umami configuration from raw settings, or `None` when Umami
    /// must stay off: host and website id must both be set. Ids stay off
    /// unless `server_ids` is `an` and both secrets are set. `consent` is
    /// required: there is no default that ignores objections.
    #[expect(
        clippy::too_many_arguments,
        reason = "the raw settings of one service plus the required consent lookup"
    )]
    pub fn from_optional(
        host: Option<&str>,
        website_id: Option<&str>,
        server_ids: Option<&str>,
        user_secret: Option<&str>,
        team_secret: Option<&str>,
        internal_domains: Option<&str>,
        environment: Environment,
        consent: Arc<dyn ConsentLookup>,
    ) -> Option<Self> {
        fn nonblank(v: Option<&str>) -> Option<&str> {
            v.map(str::trim).filter(|v| !v.is_empty())
        }
        let host = nonblank(host)?;
        let website_id = nonblank(website_id)?;
        let id_keys = nonblank(user_secret)
            .zip(nonblank(team_secret))
            .map(|(user, team)| AnalyticsIdKeys::new(user, team));
        let server_ids =
            nonblank(server_ids).is_some_and(|v| v.eq_ignore_ascii_case("an")) && id_keys.is_some();
        Some(Self {
            host: host.to_string(),
            website_id: website_id.to_string(),
            environment,
            server_ids,
            id_keys,
            consent,
            internal_domains: nonblank(internal_domains)
                .map(|list| {
                    list.split(',')
                        .map(|d| d.trim().trim_start_matches('@').to_lowercase())
                        .filter(|d| !d.is_empty())
                        .collect()
                })
                .unwrap_or_default(),
        })
    }
}

/// Configuration for the analytics client.
#[derive(Clone, Default)]
pub struct AnalyticsClientConfig {
    /// Google Analytics configuration (optional)
    pub google_analytics: Option<GoogleAnalyticsConfig>,
    /// Meta Conversions API configuration (optional)
    pub meta: Option<MetaConfig>,
    /// PostHog configuration (optional)
    pub posthog: Option<PostHogConfig>,
    /// Umami configuration (optional)
    pub umami: Option<UmamiConfig>,
}

/// Analytics client for tracking events to GA, Meta, and PostHog.
#[derive(Clone)]
pub struct AnalyticsClient {
    google: Option<Arc<GoogleAnalyticsProvider>>,
    meta: Option<Arc<MetaProvider>>,
    posthog: Option<Arc<PostHogProvider>>,
    umami: Option<Arc<Umami>>,
}

struct Umami {
    provider: UmamiProvider,
    environment: Environment,
    server_ids: bool,
    id_keys: Option<AnalyticsIdKeys>,
    consent: Arc<dyn ConsentLookup>,
    internal_domains: Vec<String>,
    throttle: usage::Throttle,
}

impl AnalyticsClient {
    /// Creates a new analytics client with the given configuration.
    pub fn new(config: AnalyticsClientConfig) -> Self {
        let google = config
            .google_analytics
            .map(|c| Arc::new(GoogleAnalyticsProvider::new(c.measurement_id, c.api_secret)));

        let meta = config.meta.map(|c| {
            Arc::new(MetaProvider::new(
                c.pixel_id,
                c.access_token,
                c.test_event_code,
            ))
        });

        let posthog = config
            .posthog
            .map(|c| Arc::new(PostHogProvider::new(c.api_key, c.host)));

        let umami = config.umami.map(|c| {
            Arc::new(Umami {
                provider: UmamiProvider::new(c.host, c.website_id),
                environment: c.environment,
                server_ids: c.server_ids,
                id_keys: c.id_keys,
                consent: c.consent,
                internal_domains: c.internal_domains,
                throttle: usage::Throttle::default(),
            })
        });

        Self {
            google,
            meta,
            posthog,
            umami,
        }
    }

    /// Whether Umami is configured. Callers on hot paths check this first so
    /// they do no work for events that would be dropped.
    pub fn umami_enabled(&self) -> bool {
        self.umami.is_some()
    }

    /// Creates a no-op analytics client (no providers configured).
    pub fn noop() -> Self {
        Self {
            google: None,
            meta: None,
            posthog: None,
            umami: None,
        }
    }

    /// Tracks an event to Google Analytics.
    ///
    /// Returns `Ok(())` if GA is not configured (no-op).
    #[tracing::instrument(skip(self, params), err)]
    pub async fn track_ga(
        &self,
        client_id: &str,
        event_name: &str,
        params: impl Serialize,
    ) -> Result<(), reqwest::Error> {
        if let Some(ref provider) = self.google {
            provider.track(client_id, event_name, params).await?;
        } else {
            tracing::warn!("ga not configured")
        }

        Ok(())
    }

    /// Tracks an event to Meta Conversions API.
    ///
    /// Returns `Ok(())` if Meta is not configured (no-op).
    ///
    /// - `event_name`: Standard event name (e.g., "Purchase", "Lead") or custom event
    /// - `user_data`: User identification data for matching
    /// - `action_source`: Where the conversion originated
    /// - `event_id`: Optional deduplication ID (recommended for server events)
    /// - `custom_data`: Additional event data
    #[tracing::instrument(skip(self, user_data, custom_data), err)]
    pub async fn track_meta(
        &self,
        event_name: &str,
        user_data: &MetaUserData,
        action_source: MetaActionSource,
        event_id: Option<&str>,
        custom_data: impl Serialize,
    ) -> Result<(), reqwest::Error> {
        if let Some(ref provider) = self.meta {
            provider
                .track(event_name, user_data, action_source, event_id, custom_data)
                .await?;
        } else {
            tracing::warn!("meta not configured")
        }

        Ok(())
    }

    /// Tracks an event to PostHog.
    ///
    /// Returns `Ok(())` if PostHog is not configured (no-op).
    ///
    /// - `distinct_id`: Unique identifier for the user (e.g., email or user ID)
    /// - `event_name`: Name of the event (e.g., "subscription_created")
    /// - `properties`: Additional event properties
    #[tracing::instrument(skip(self, distinct_id, properties), err)]
    pub async fn track_posthog(
        &self,
        distinct_id: &str,
        event_name: &str,
        properties: impl Serialize,
    ) -> Result<(), reqwest::Error> {
        if let Some(ref provider) = self.posthog {
            provider
                .capture(distinct_id, event_name, properties)
                .await?;
        } else {
            tracing::debug!("posthog not configured")
        }

        Ok(())
    }
}

impl AnalyticsClient {
    /// Tracks a usage event to Umami. Does nothing when Umami is not
    /// configured, without a log line per event.
    ///
    /// The event carries `id` and `team` only when `UMAMI_SERVER_IDS` is on
    /// and the user has not objected.
    #[tracing::instrument(skip_all, fields(event = event.name), err)]
    pub async fn track_umami(&self, event: &UsageEvent<'_>) -> Result<(), reqwest::Error> {
        let Some(umami) = &self.umami else {
            return Ok(());
        };
        if !usage::is_allowed_event(event.name) || !umami.throttle.allow(event, now_unix()) {
            return Ok(());
        }
        let objected = match (umami.server_ids, event.user_id) {
            (true, Some(user)) => umami.consent.objected(user).await,
            _ => false,
        };
        let pseudonyms = match &umami.id_keys {
            Some(keys) => usage::pseudonyms(event, keys, umami.server_ids, objected),
            None => usage::Pseudonyms {
                id: None,
                team: None,
            },
        };
        let data = usage::data(
            event,
            umami.environment,
            &pseudonyms,
            usage::is_internal(event.user_id, &umami.internal_domains),
        );
        umami
            .provider
            .send(event.name, pseudonyms.id.as_deref(), data)
            .await
    }

    /// Tracks one event to every configured provider that takes it: Umami
    /// with `usage`, and PostHog with `posthog` when given. A provider that
    /// fails does not stop the other; the first error is returned.
    pub async fn track(
        &self,
        usage: &UsageEvent<'_>,
        posthog: Option<(&str, impl Serialize)>,
    ) -> Result<(), reqwest::Error> {
        let posthog = match posthog {
            Some((distinct_id, properties)) => {
                self.track_posthog(distinct_id, usage.name, properties)
                    .await
            }
            None => Ok(()),
        };
        let umami = self.track_umami(usage).await;
        posthog.and(umami)
    }
}

fn now_unix() -> i64 {
    chrono::Utc::now().timestamp()
}

#[cfg(test)]
mod test;
