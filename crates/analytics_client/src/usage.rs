//! Usage events for Umami: what happened, never who or what it was about.
//!
//! A [`UsageEvent`] can only carry values the code itself names: the event
//! name and every detail value are `&'static str`, the detail keys are a
//! closed enum, and the person and team reach Umami only as pseudonyms made
//! by [`crate::AnalyticsIdKeys`].

#[cfg(test)]
mod test;

use macro_env::Environment;
use serde_json::{Map, Value};

use crate::identity::AnalyticsIdKeys;

/// The kind of app that caused an event.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UsageClient {
    /// The web app.
    Web,
    /// The desktop app.
    Desktop,
    /// The mobile app.
    Mobile,
    /// An MCP connection.
    Mcp,
    /// A direct API call.
    Api,
}

impl UsageClient {
    fn as_str(self) -> &'static str {
        match self {
            Self::Web => "web",
            Self::Desktop => "desktop",
            Self::Mobile => "mobile",
            Self::Mcp => "mcp",
            Self::Api => "api",
        }
    }
}

/// The detail keys an event may carry. Anything else is dropped by
/// construction.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UsageKey {
    /// Subscription plan.
    Plan,
    /// Sign-in method.
    Method,
    /// Integration provider.
    Provider,
    /// MCP tool.
    Tool,
    /// Kind of content (document, task).
    Type,
    /// Class of AI model.
    ModelClass,
    /// File type group.
    FileTypeGroup,
}

impl UsageKey {
    fn as_str(self) -> &'static str {
        match self {
            Self::Plan => "plan",
            Self::Method => "methode",
            Self::Provider => "anbieter",
            Self::Tool => "werkzeug",
            Self::Type => "typ",
            Self::ModelClass => "modellklasse",
            Self::FileTypeGroup => "dateityp_gruppe",
        }
    }
}

/// One event for the "Macro · Server" Umami website.
#[derive(Debug, Clone)]
pub struct UsageEvent<'a> {
    /// Event name, e.g. `sign_up`. A code literal.
    pub name: &'static str,
    /// The acting user's id. Hashed before it leaves; never sent as is.
    pub user_id: Option<&'a str>,
    /// The user's team id. Hashed before it leaves; never sent as is.
    pub team_id: Option<&'a str>,
    /// The kind of app that caused the event.
    pub client: UsageClient,
    /// Allowlisted details with fixed values.
    pub details: Vec<(UsageKey, &'static str)>,
}

impl<'a> UsageEvent<'a> {
    /// An event from `user_id`, from the API, with no details.
    pub fn new(name: &'static str, user_id: Option<&'a str>) -> Self {
        Self {
            name,
            user_id,
            team_id: None,
            client: UsageClient::Api,
            details: Vec::new(),
        }
    }

    /// Attributes the event to a team.
    pub fn team(mut self, team_id: Option<&'a str>) -> Self {
        self.team_id = team_id;
        self
    }

    /// Sets the kind of app.
    pub fn client(mut self, client: UsageClient) -> Self {
        self.client = client;
        self
    }

    /// Adds a detail.
    pub fn detail(mut self, key: UsageKey, value: &'static str) -> Self {
        self.details.push((key, value));
        self
    }
}

/// What identifies an event once the privacy rules ran.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Pseudonyms {
    pub id: Option<String>,
    pub team: Option<String>,
}

/// Decides the pseudonyms: none unless ids are on and the user has not
/// objected.
pub(crate) fn pseudonyms(
    event: &UsageEvent<'_>,
    keys: &AnalyticsIdKeys,
    server_ids: bool,
    objected: bool,
) -> Pseudonyms {
    if !server_ids || objected {
        return Pseudonyms {
            id: None,
            team: None,
        };
    }
    Pseudonyms {
        id: event.user_id.map(|user| keys.user_id(user)),
        team: event.team_id.map(|team| keys.team_hash(team)),
    }
}

/// The `data` object of the Umami payload.
pub(crate) fn data(
    event: &UsageEvent<'_>,
    environment: Environment,
    pseudonyms: &Pseudonyms,
    internal: bool,
) -> Map<String, Value> {
    let mut data = Map::new();
    for (key, value) in &event.details {
        data.insert(key.as_str().to_owned(), (*value).into());
    }
    data.insert("env".to_owned(), env_name(environment).into());
    data.insert("client".to_owned(), event.client.as_str().into());
    data.insert("intern".to_owned(), internal.into());
    if let Some(team) = &pseudonyms.team {
        data.insert("team".to_owned(), team.clone().into());
    }
    data
}

/// Whether `user_id` (`macro|<email>`, or a bare email) belongs to one of the
/// `domains` (lowercase, no `@`). Decided before hashing; the address itself
/// is never sent.
pub(crate) fn is_internal(user_id: Option<&str>, domains: &[String]) -> bool {
    let Some(email) = user_id.map(|id| id.rsplit('|').next().unwrap_or(id)) else {
        return false;
    };
    let Some((_, domain)) = email.rsplit_once('@') else {
        return false;
    };
    domains.iter().any(|d| d.eq_ignore_ascii_case(domain))
}

fn env_name(environment: Environment) -> &'static str {
    match environment {
        Environment::Production => "prod",
        Environment::Develop => "dev",
        Environment::Local => "local",
    }
}
