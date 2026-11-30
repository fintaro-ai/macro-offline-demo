//! Usage events for Umami: what happened, never who or what it was about.
//!
//! A [`UsageEvent`] can only carry values the code itself names: the event
//! name is a `&'static str`, every detail is a closed enum (key and value), and the person and team reach Umami only as pseudonyms made
//! by [`crate::AnalyticsIdKeys`].

#[cfg(test)]
mod test;

use macro_env::Environment;
use serde_json::{Map, Value};

use crate::identity::AnalyticsIdKeys;

/// Event names Umami may receive. Anything else is dropped before it leaves.
pub(crate) const ALLOWED_EVENTS: &[&str] = &[
    "api",
    "aktiv",
    "sign_up",
    "login",
    "logout",
    "team_create",
    "team_invite",
    "team_join",
    "team_leave",
    "document_created",
    "task_created",
    "channel_created",
    "channel_message_sent",
    "project_created",
    "db_row_created",
    "email_sent",
    "call_started",
    "file_uploaded",
    "search_executed",
    "ai_message_sent",
    "ai_run_started",
    "ai_run_finished",
    "agent_run_started",
    "agent_run_finished",
    "integration_connected",
    "integration_disconnected",
    "sync_finished",
    "subscription_created",
    "subscription_canceled",
    "subscription_step",
    "mcp_initialize",
    "mcp_tool_call",
    "routine_run_finished",
];

/// Whether `name` is on the fixed event list.
pub(crate) fn is_allowed_event(name: &str) -> bool {
    ALLOWED_EVENTS.contains(&name)
}

/// The kind of app that caused an event.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UsageClient {
    /// The web app.
    Web,
    /// The macOS desktop app.
    DesktopMacos,
    /// The Windows desktop app.
    DesktopWindows,
    /// The Linux desktop app.
    DesktopLinux,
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
            Self::DesktopMacos => "desktop-macos",
            Self::DesktopWindows => "desktop-windows",
            Self::DesktopLinux => "desktop-linux",
            Self::Mobile => "mobile",
            Self::Mcp => "mcp",
            Self::Api => "api",
        }
    }
}

macro_rules! closed_enum {
    ($(#[$meta:meta])* $name:ident, $key:literal, { $($(#[$vmeta:meta])* $variant:ident => $value:literal),+ $(,)? }) => {
        $(#[$meta])*
        #[derive(Debug, Clone, Copy, PartialEq, Eq)]
        pub enum $name {
            $($(#[$vmeta])* $variant),+
        }

        impl $name {
            fn pair(self) -> (&'static str, &'static str) {
                match self {
                    $(Self::$variant => ($key, $value)),+
                }
            }
        }
    };
}

closed_enum!(
    /// Subscription plan: a closed list, never free text.
    UsagePlan, "plan", {
    /// A personal subscription.
    Personal => "personal",
    /// A team subscription.
    Team => "team",
});

closed_enum!(
    /// Kind of content: a closed list, never free text.
    UsageContentType, "typ", {
    /// A document.
    Document => "document",
    /// A task.
    Task => "task",
});

closed_enum!(
    /// HTTP method of an API call.
    UsageMethod, "methode", {
    /// GET.
    Get => "GET",
    /// POST.
    Post => "POST",
    /// PUT.
    Put => "PUT",
    /// PATCH.
    Patch => "PATCH",
    /// DELETE.
    Delete => "DELETE",
});

closed_enum!(
    /// Class of the response status.
    UsageStatusClass, "status", {
    /// 2xx.
    Success => "2xx",
    /// 4xx.
    ClientError => "4xx",
    /// 5xx.
    ServerError => "5xx",
});

closed_enum!(
    /// Why a call failed: a fixed list, never an error message.
    UsageErrorCode, "fehler", {
    /// 400.
    BadRequest => "bad_request",
    /// 401.
    Unauthorized => "unauthorized",
    /// 403.
    Forbidden => "forbidden",
    /// 404.
    NotFound => "not_found",
    /// 409.
    Conflict => "conflict",
    /// 429.
    RateLimited => "rate_limited",
    /// 5xx other than timeout.
    Internal => "internal",
    /// 504 or a timeout.
    Timeout => "timeout",
    /// Any other failure.
    Other => "other",
});

closed_enum!(
    /// Why an AI run or a sync ended badly: a fixed list, never an error
    /// message.
    UsageErrorClass, "fehlerklasse", {
    /// It took too long or went quiet.
    Timeout => "timeout",
    /// The model or its provider failed.
    ModelError => "model_error",
    /// The user or the system stopped it.
    Cancelled => "cancelled",
    /// A tool failed.
    ToolError => "tool_error",
    /// The account or its connection was not allowed in.
    Auth => "auth",
    /// The provider asked us to slow down.
    RateLimited => "rate_limited",
    /// The provider was not reachable or answered with a server error.
    ProviderUnavailable => "provider_unavailable",
    /// Any other failure.
    Other => "other",
});

impl UsageErrorClass {
    /// Class of an ACP stop reason. `None` for the reasons that are not a
    /// failure (`end_turn`, `max_tokens`, `max_turn_requests`).
    pub fn from_stop_reason(reason: &str) -> Option<Self> {
        match reason {
            "end_turn" | "max_tokens" | "max_turn_requests" => None,
            "cancelled" => Some(Self::Cancelled),
            "refusal" | "error" => Some(Self::ModelError),
            _ => Some(Self::Other),
        }
    }

    /// Class of an HTTP status a provider answered with.
    pub fn from_http_status(status: u16) -> Self {
        match status {
            401 | 403 => Self::Auth,
            408 | 504 => Self::Timeout,
            429 => Self::RateLimited,
            500..=599 => Self::ProviderUnavailable,
            _ => Self::Other,
        }
    }
}

closed_enum!(
    /// How long a call took.
    UsageDuration, "dauer", {
    /// Under 100 ms.
    Under100Ms => "<100ms",
    /// Under 500 ms.
    Under500Ms => "<500ms",
    /// Under 2 s.
    Under2S => "<2s",
    /// 2 s or more.
    Over2S => ">=2s",
});

impl UsageDuration {
    /// Buckets a duration in milliseconds.
    pub fn from_millis(ms: u128) -> Self {
        match ms {
            0..=99 => Self::Under100Ms,
            100..=499 => Self::Under500Ms,
            500..=1999 => Self::Under2S,
            _ => Self::Over2S,
        }
    }
}

closed_enum!(
    /// Group of a route: where in the product a call lands.
    UsageRouteGroup, "gruppe", {
    /// Documents and files.
    Documents => "documents",
    /// Tasks and projects.
    Tasks => "tasks",
    /// Channels and messages.
    Messages => "messages",
    /// Email and calendar.
    Email => "email",
    /// Search.
    Search => "search",
    /// AI chat and agents.
    Ai => "ai",
    /// Accounts, login and teams.
    Account => "account",
    /// Billing.
    Billing => "billing",
    /// Integrations.
    Integrations => "integrations",
    /// Everything else.
    Other => "other",
});

impl UsageMethod {
    /// Maps an HTTP method; `None` for methods we do not count.
    pub fn from_http(method: &str) -> Option<Self> {
        match method {
            "GET" => Some(Self::Get),
            "POST" => Some(Self::Post),
            "PUT" => Some(Self::Put),
            "PATCH" => Some(Self::Patch),
            "DELETE" => Some(Self::Delete),
            _ => None,
        }
    }
}

impl UsageStatusClass {
    /// Buckets a status code; `None` for 1xx and 3xx, which are not counted.
    pub fn from_status(status: u16) -> Option<Self> {
        match status {
            200..=299 => Some(Self::Success),
            400..=499 => Some(Self::ClientError),
            500..=599 => Some(Self::ServerError),
            _ => None,
        }
    }
}

impl UsageErrorCode {
    /// The code for a failed status; `None` for a success.
    pub fn from_status(status: u16) -> Option<Self> {
        match status {
            400 => Some(Self::BadRequest),
            401 => Some(Self::Unauthorized),
            403 => Some(Self::Forbidden),
            404 => Some(Self::NotFound),
            409 => Some(Self::Conflict),
            429 => Some(Self::RateLimited),
            408 | 504 => Some(Self::Timeout),
            402 | 405..=407 | 410..=428 | 430..=499 => Some(Self::Other),
            500..=599 => Some(Self::Internal),
            _ => None,
        }
    }
}

impl UsageRouteGroup {
    /// The group of a route template, from its first segment. A gateway
    /// prefix (`/auth`, `/dss`) is skipped. Unknown segments are `other`.
    pub fn from_template(route: &RouteTemplate) -> Self {
        let mut segments = route.as_str().split('/').filter(|s| !s.is_empty());
        let mut first = segments.next().unwrap_or_default();
        if matches!(first, "auth" | "dss") {
            first = segments.next().unwrap_or_default();
        }
        match first {
            "documents" | "document" | "items" | "files" | "upload" | "recents" | "pins"
            | "history" | "annotations" | "threads" => Self::Documents,
            "tasks" | "task" | "projects" | "project" | "databases" | "database" => Self::Tasks,
            "channels" | "channel" | "messages" | "message" | "chat" | "chats" | "calls"
            | "call" => Self::Messages,
            "email" | "emails" | "mail" | "calendar" | "contacts" => Self::Email,
            "search" => Self::Search,
            "agent" | "agents" | "ai" | "mcp" | "cognition" => Self::Ai,
            "login" | "logout" | "session" | "oauth" | "oauth2" | "user" | "users" | "team"
            | "teams" | "organization" | "organizations" | "link" | "signup" => Self::Account,
            "billing" | "stripe" | "subscription" | "subscriptions" | "checkout" => Self::Billing,
            "integrations" | "integration" | "connections" | "connection" => Self::Integrations,
            _ => Self::Other,
        }
    }
}

closed_enum!(
    /// File type group, never the file name or extension.
    UsageFileGroup, "dateityp_gruppe", {
    /// Text and office documents.
    Document => "document",
    /// Images.
    Image => "image",
    /// Audio.
    Audio => "audio",
    /// Video.
    Video => "video",
    /// Spreadsheets.
    Spreadsheet => "spreadsheet",
    /// Presentations.
    Presentation => "presentation",
    /// Archives.
    Archive => "archive",
    /// Everything else.
    Other => "other",
});

impl UsageFileGroup {
    /// Groups the original upload's MIME type, dropping any parameters.
    pub fn from_mime(mime: Option<&str>) -> Self {
        let mime = mime
            .unwrap_or_default()
            .split(';')
            .next()
            .unwrap_or_default()
            .trim()
            .to_ascii_lowercase();
        match mime.as_str() {
            "text/csv"
            | "text/tab-separated-values"
            | "application/vnd.ms-excel"
            | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            | "application/vnd.oasis.opendocument.spreadsheet" => Self::Spreadsheet,
            "application/vnd.ms-powerpoint"
            | "application/vnd.openxmlformats-officedocument.presentationml.presentation"
            | "application/vnd.oasis.opendocument.presentation" => Self::Presentation,
            "application/pdf"
            | "application/rtf"
            | "application/msword"
            | "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            | "application/vnd.oasis.opendocument.text" => Self::Document,
            "application/zip"
            | "application/gzip"
            | "application/x-gzip"
            | "application/x-tar"
            | "application/vnd.rar"
            | "application/x-rar-compressed"
            | "application/x-7z-compressed"
            | "application/x-bzip2"
            | "application/x-xz" => Self::Archive,
            _ => match mime.split_once('/') {
                Some(("image", subtype)) if !subtype.is_empty() => Self::Image,
                Some(("audio", subtype)) if !subtype.is_empty() => Self::Audio,
                Some(("video", subtype)) if !subtype.is_empty() => Self::Video,
                Some(("text", subtype)) if !subtype.is_empty() => Self::Document,
                _ => Self::Other,
            },
        }
    }
}

closed_enum!(
    /// File size bucket.
    UsageSize, "groesse", {
    /// Under 100 KB.
    Small => "<100kb",
    /// Under 5 MB.
    Medium => "<5mb",
    /// Under 50 MB.
    Large => "<50mb",
    /// 50 MB or more.
    Huge => ">=50mb",
    /// The original size was unavailable.
    Unknown => "unbekannt",
});

impl UsageSize {
    /// Buckets the original upload's byte length using decimal KB and MB.
    pub fn from_bytes(bytes: u64) -> Self {
        match bytes {
            0..=99_999 => Self::Small,
            100_000..=4_999_999 => Self::Medium,
            5_000_000..=49_999_999 => Self::Large,
            _ => Self::Huge,
        }
    }
}

closed_enum!(
    /// Result count bucket of a search.
    UsageHits, "treffer", {
    /// No hit.
    None => "0",
    /// One to nine hits.
    Few => "1-9",
    /// Ten or more hits.
    Many => ">=10",
});

closed_enum!(
    /// Model family, never the model id.
    UsageModelFamily, "modellklasse", {
    /// Small, fast models.
    Fast => "fast",
    /// Standard models.
    Standard => "standard",
    /// Large reasoning models.
    Reasoning => "reasoning",
    /// The model is not known, e.g. a session opened before the service restarted.
    Unknown => "unknown",
});

closed_enum!(
    /// Integration or tool provider.
    UsageProvider, "anbieter", {
    /// Gmail.
    Gmail => "gmail",
    /// Google Calendar.
    GoogleCalendar => "google_calendar",
    /// Outlook.
    Outlook => "outlook",
    /// Slack.
    Slack => "slack",
    /// GitHub.
    Github => "github",
    /// Another provider.
    Other => "other",
});

closed_enum!(
    /// Result of a unit of work.
    UsageOutcome, "ergebnis", {
    /// It worked.
    Success => "success",
    /// It failed.
    Failure => "failure",
});

closed_enum!(
    /// Step of a subscription or payment flow. No amount.
    UsageSubscriptionStep, "schritt", {
    /// Checkout started.
    CheckoutStarted => "checkout_started",
    /// Subscription created.
    Created => "created",
    /// Payment failed.
    PaymentFailed => "payment_failed",
    /// Subscription canceled.
    Canceled => "canceled",
});

closed_enum!(
    /// How an app is connected.
    UsageConnectionType, "verbindung", {
    /// Through Pipedream Connect.
    Pipedream => "pipedream",
    /// A native MCP server.
    McpServer => "mcp_server",
});

closed_enum!(
    /// What a sync handled.
    UsageSyncKind, "sync", {
    /// An email sync.
    Email => "email",
    /// A calendar sync.
    Calendar => "calendar",
});

closed_enum!(
    /// A public MCP tool, from a fixed list. Any other name is `other`.
    UsageTool, "werkzeug", {
    /// `ContentSearch`.
    ContentSearch => "ContentSearch",
    /// `NameSearch`.
    NameSearch => "NameSearch",
    /// `ReadContent`.
    ReadContent => "ReadContent",
    /// `ReadMetadata`.
    ReadMetadata => "ReadMetadata",
    /// `ReadAgentSession`.
    ReadAgentSession => "ReadAgentSession",
    /// `ReadChannelMessages`.
    ReadChannelMessages => "ReadChannelMessages",
    /// `ReadChannelThread`.
    ReadChannelThread => "ReadChannelThread",
    /// `ReadChannelMessageContext`.
    ReadChannelMessageContext => "ReadChannelMessageContext",
    /// `CreateDocument`.
    CreateDocument => "CreateDocument",
    /// `EditDocument`.
    EditDocument => "EditDocument",
    /// `ListEntities`.
    ListEntities => "ListEntities",
    /// `ListSkills`.
    ListSkills => "ListSkills",
    /// `ReadSkill`.
    ReadSkill => "ReadSkill",
    /// `RenderCanvas`.
    RenderCanvas => "RenderCanvas",
    /// `ExecuteCode`.
    ExecuteCode => "ExecuteCode",
    /// `DescribeCodeTools`.
    DescribeCodeTools => "DescribeCodeTools",
    /// `ReadCodeDocs`.
    ReadCodeDocs => "ReadCodeDocs",
    /// Any tool not on this list.
    Other => "other",
});

impl UsageTool {
    /// Maps a tool name to the fixed list; unknown names become `Other`, so
    /// a client-chosen string never reaches Umami.
    pub fn from_name(name: &str) -> Self {
        [
            Self::ContentSearch,
            Self::NameSearch,
            Self::ReadContent,
            Self::ReadMetadata,
            Self::ReadAgentSession,
            Self::ReadChannelMessages,
            Self::ReadChannelThread,
            Self::ReadChannelMessageContext,
            Self::CreateDocument,
            Self::EditDocument,
            Self::ListEntities,
            Self::ListSkills,
            Self::ReadSkill,
            Self::RenderCanvas,
            Self::ExecuteCode,
            Self::DescribeCodeTools,
            Self::ReadCodeDocs,
        ]
        .into_iter()
        .find(|tool| tool.pair().1 == name)
        .unwrap_or(Self::Other)
    }
}

impl UsageModelFamily {
    /// The family of a model id. The id itself is never sent; an unknown id
    /// is `Standard`.
    pub fn from_model_id(model: &str) -> Self {
        let model = model.to_ascii_lowercase();
        let has = |parts: &[&str]| parts.iter().any(|part| model.contains(part));
        if has(&["haiku", "flash", "mini", "nano", "lite"]) {
            Self::Fast
        } else if has(&["opus", "thinking", "reason", "-o1", "-o3", "-o4"]) {
            Self::Reasoning
        } else {
            Self::Standard
        }
    }
}

impl UsageProvider {
    /// Maps an app slug or MCP host to the fixed list; anything else is
    /// `Other`.
    pub fn from_slug(slug: &str) -> Self {
        let slug = slug.to_ascii_lowercase();
        match slug.as_str() {
            "gmail" | "google_gmail" => Self::Gmail,
            "google_calendar" | "googlecalendar" => Self::GoogleCalendar,
            "outlook" | "microsoft_outlook" => Self::Outlook,
            "slack" => Self::Slack,
            "github" | "api.githubcopilot.com" => Self::Github,
            _ => Self::Other,
        }
    }
}

/// A route template such as `/documents/:id`. Built only from a template
/// without ids, so a concrete URL cannot get in.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RouteTemplate(String);

impl RouteTemplate {
    const MAX_LEN: usize = 100;

    /// Accepts a template of at most 100 characters made of letters, digits, `_`,
    /// `-`, `/`, and `:param`/`{param}` placeholders. A segment that looks
    /// like an id (digits, a UUID, a long hex run) is refused.
    pub fn new(template: &str) -> Option<Self> {
        if template.is_empty() || template.len() > Self::MAX_LEN || !template.starts_with('/') {
            return None;
        }
        let ok_chars = template.chars().all(|c| {
            c.is_ascii_alphanumeric() || matches!(c, '/' | '_' | '-' | ':' | '{' | '}' | '*')
        });
        if !ok_chars {
            return None;
        }
        if template
            .split('/')
            .any(|segment| segment.len() > 32 || looks_like_id(segment))
        {
            return None;
        }
        Some(Self(template.to_owned()))
    }

    fn as_str(&self) -> &str {
        &self.0
    }
}

/// A fixed segment that is only digits, or a hex/UUID run of 8+ characters
/// with a digit in it, is an id and not part of a template. Placeholders
/// (`:id`, `{id}`, `*rest`) and names such as `checkoutv2` are fine.
fn looks_like_id(segment: &str) -> bool {
    if segment.starts_with([':', '{', '*']) || segment.is_empty() {
        return false;
    }
    let all_digits = segment.chars().all(|c| c.is_ascii_digit());
    let hex_run = segment.len() >= 8
        && segment.chars().all(|c| c.is_ascii_hexdigit() || c == '-')
        && segment.chars().any(|c| c.is_ascii_digit());
    all_digits || hex_run
}

/// An app version: digits and dots only.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AppVersion(String);

impl AppVersion {
    /// Accepts up to 20 characters of digits and dots.
    pub fn new(version: &str) -> Option<Self> {
        let ok = !version.is_empty()
            && version.len() <= 20
            && version.chars().all(|c| c.is_ascii_digit() || c == '.')
            && !version.starts_with('.')
            && !version.ends_with('.');
        ok.then(|| Self(version.to_owned()))
    }
}

/// A detail an event may carry. Key and value are both fixed by the code
/// or validated (route template, app version): there is no way to put a
/// caller-supplied free string into the payload.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum UsageDetail {
    /// Subscription plan.
    Plan(UsagePlan),
    /// Kind of content.
    Type(UsageContentType),
    /// HTTP method.
    Method(UsageMethod),
    /// Status class.
    Status(UsageStatusClass),
    /// Error code.
    Error(UsageErrorCode),
    /// Error class of an AI run, agent run or sync.
    ErrorClass(UsageErrorClass),
    /// Duration bucket.
    Duration(UsageDuration),
    /// Route group.
    RouteGroup(UsageRouteGroup),
    /// Route template.
    Route(RouteTemplate),
    /// App version.
    Version(AppVersion),
    /// File type group.
    FileGroup(UsageFileGroup),
    /// File size bucket.
    Size(UsageSize),
    /// Search hit bucket.
    Hits(UsageHits),
    /// Model family.
    Model(UsageModelFamily),
    /// Provider.
    Provider(UsageProvider),
    /// Outcome.
    Outcome(UsageOutcome),
    /// Subscription step.
    Step(UsageSubscriptionStep),
    /// Connection type.
    Connection(UsageConnectionType),
    /// Sync kind.
    Sync(UsageSyncKind),
    /// MCP tool.
    Tool(UsageTool),
}

impl UsageDetail {
    fn pair(&self) -> (&'static str, &str) {
        match self {
            Self::Plan(v) => v.pair(),
            Self::Type(v) => v.pair(),
            Self::Method(v) => v.pair(),
            Self::Status(v) => v.pair(),
            Self::Error(v) => v.pair(),
            Self::ErrorClass(v) => v.pair(),
            Self::Duration(v) => v.pair(),
            Self::RouteGroup(v) => v.pair(),
            Self::Route(v) => ("route", v.as_str()),
            Self::Version(v) => ("version", v.0.as_str()),
            Self::FileGroup(v) => v.pair(),
            Self::Size(v) => v.pair(),
            Self::Hits(v) => v.pair(),
            Self::Model(v) => v.pair(),
            Self::Provider(v) => v.pair(),
            Self::Outcome(v) => v.pair(),
            Self::Step(v) => v.pair(),
            Self::Connection(v) => v.pair(),
            Self::Sync(v) => v.pair(),
            Self::Tool(v) => v.pair(),
        }
    }
}

/// Window over which an event name is kept to one send per key.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum ThrottleWindow {
    /// One per key and minute.
    Minute,
    /// One per key and day.
    Day,
}

/// Remembers which `(event, user, route)` keys were already sent in the
/// current window. In memory only; cleared when the window turns over.
///
/// Known limit (accepted, decision of 25.11.): the table is per process.
/// With several replicas, `api` and `aktiv` can arrive once per replica
/// instead of once per user, route and minute (or day). `aktiv` is sent
/// by document_storage only; a user who calls only authentication is not
/// an active user in the sense of the measurement. Evaluation counts
/// distinct `id`, which stays correct; only event sums are inflated and
/// are not used as a metric. No shared store (Redis) by design.
#[derive(Debug, Default)]
pub(crate) struct Throttle {
    state: std::sync::Mutex<ThrottleState>,
}

#[derive(Debug, Default)]
struct ThrottleState {
    minute: i64,
    minute_keys: std::collections::HashSet<String>,
    day: i64,
    day_keys: std::collections::HashSet<String>,
}

/// Upper bound of remembered keys per window; beyond it new keys are
/// dropped, so a flood can neither grow memory nor exceed the send limit.
const THROTTLE_MAX_KEYS: usize = 100_000;

impl Throttle {
    /// `true` when the event may be sent. `now` is Unix seconds.
    pub(crate) fn allow(&self, event: &UsageEvent<'_>, now: i64) -> bool {
        let window = match event.name {
            "api" => ThrottleWindow::Minute,
            "aktiv" => ThrottleWindow::Day,
            _ => return true,
        };
        let Some(user) = event.user_id else {
            return true;
        };
        let route = event
            .details
            .iter()
            .find_map(|d| match d {
                UsageDetail::Route(r) => Some(r.as_str()),
                _ => None,
            })
            .unwrap_or_default();
        let key = format!("{}|{user}|{route}", event.name);
        let Ok(mut state) = self.state.lock() else {
            return true;
        };
        let (current, slot) = match window {
            ThrottleWindow::Minute => (now.div_euclid(60), &mut state.minute),
            ThrottleWindow::Day => (now.div_euclid(86_400), &mut state.day),
        };
        let turned = *slot != current;
        *slot = current;
        let keys = match window {
            ThrottleWindow::Minute => &mut state.minute_keys,
            ThrottleWindow::Day => &mut state.day_keys,
        };
        if turned {
            keys.clear();
        }
        if keys.len() >= THROTTLE_MAX_KEYS && !keys.contains(&key) {
            return false;
        }
        keys.insert(key)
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
    pub details: Vec<UsageDetail>,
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

    /// Records that a search returned a page of results.
    pub fn search_executed(user_id: Option<&'a str>, count: usize) -> Self {
        let hits = match count {
            0 => UsageHits::None,
            1..=9 => UsageHits::Few,
            _ => UsageHits::Many,
        };
        Self::new("search_executed", user_id).detail(UsageDetail::Hits(hits))
    }

    /// Records a confirmed upload using only its MIME type and byte size.
    pub fn file_uploaded(user_id: Option<&'a str>, mime: Option<&str>, bytes: Option<u64>) -> Self {
        Self::new("file_uploaded", user_id)
            .detail(UsageDetail::FileGroup(UsageFileGroup::from_mime(mime)))
            .detail(UsageDetail::Size(
                bytes.map_or(UsageSize::Unknown, UsageSize::from_bytes),
            ))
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
    pub fn detail(mut self, detail: UsageDetail) -> Self {
        self.details.push(detail);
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
    for detail in &event.details {
        let (key, value) = detail.pair();
        data.insert(key.to_owned(), value.into());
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
