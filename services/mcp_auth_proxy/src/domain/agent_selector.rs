//! Which of the user's own agents an MCP client asks to act as.
//!
//! A user connects a client (Claude Code, Codex, ...) with their own OAuth
//! sign-in and names one of their agents in the MCP URL (`?agent=watson`) or
//! the `x-macro-agent` header. The client then writes as that agent on the
//! user's behalf - the same attribution an agent session gets - instead of as
//! the Macro bot labelled with the client's name. The selector only picks an
//! identity among the agents the user owns; it grants nothing the user's own
//! credential does not already have.

#[cfg(test)]
mod test;

use uuid::Uuid;

/// The longest selector accepted; handles are far shorter.
const MAX_SELECTOR_CHARS: usize = 64;

/// Length of a hyphenated UUID, the only form a selector names an id in.
const HYPHENATED_UUID_LEN: usize = 36;

/// An agent named by its id or by its handle.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum AgentSelector {
    /// The agent's bot id.
    Id(Uuid),
    /// The agent's handle, without a leading `@`, compared case-insensitively.
    Handle(String),
}

/// Why a selector was refused before any lookup.
#[derive(Debug, Eq, PartialEq, thiserror::Error)]
pub enum InvalidAgentSelector {
    /// Nothing but whitespace or an `@`.
    #[error("the agent selector is empty")]
    Empty,
    /// Longer than any handle.
    #[error("the agent selector is longer than {MAX_SELECTOR_CHARS} characters")]
    TooLong,
    /// Contains whitespace or control characters, which no handle has.
    #[error("the agent selector contains whitespace or control characters")]
    InvalidCharacters,
}

impl AgentSelector {
    /// Parse what a client sent: a bot id, or a handle with or without `@`.
    pub fn parse(raw: &str) -> Result<Self, InvalidAgentSelector> {
        let trimmed = raw.trim();
        let handle = trimmed.strip_prefix('@').unwrap_or(trimmed);

        if handle.is_empty() {
            return Err(InvalidAgentSelector::Empty);
        }

        if handle.chars().count() > MAX_SELECTOR_CHARS {
            return Err(InvalidAgentSelector::TooLong);
        }

        if handle
            .chars()
            .any(|character| character.is_whitespace() || character.is_control())
        {
            return Err(InvalidAgentSelector::InvalidCharacters);
        }

        // Only the hyphenated form is an id: `Uuid::parse_str` also reads 32
        // bare hex digits, which a handle may legitimately be.
        let id = (handle.len() == HYPHENATED_UUID_LEN)
            .then(|| Uuid::parse_str(handle).ok())
            .flatten();

        Ok(match id {
            Some(id) => Self::Id(id),
            None => Self::Handle(handle.to_owned()),
        })
    }

    /// Whether this selector names an agent with `id` and `handle`.
    pub fn names(&self, id: Uuid, handle: &str) -> bool {
        match self {
            Self::Id(selected) => *selected == id,
            Self::Handle(selected) => selected.eq_ignore_ascii_case(handle),
        }
    }
}

/// The answer to looking a selector up among the user's own agents.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum OwnAgent {
    /// Exactly one agent the user owns matches; its bot id.
    Found(Uuid),
    /// No agent the user owns matches.
    NotFound,
    /// Several of the user's agents share the handle; only the id is unique.
    Ambiguous,
}

impl OwnAgent {
    /// Pick the answer from the ids of the user's own agents that matched.
    pub fn from_matches(matches: &[Uuid]) -> Self {
        match matches {
            [] => Self::NotFound,
            [id] => Self::Found(*id),
            _ => Self::Ambiguous,
        }
    }
}
