//! The MCP servers the broker issues tokens for, named by the RFC 8707
//! `resource` a client asks for.

#[cfg(test)]
mod test;

/// An MCP server the broker issues tokens for. Each gets the token it can use.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum McpResource {
    /// The harness's public MCP. Gets the upstream FusionAuth access token;
    /// the harness labels what the client writes from the access token's
    /// recorded client.
    Harness,
    /// The ChatGPT MCP server. It passes its token straight to Macro's APIs,
    /// which cannot look up the client, so it gets a Macro API token that
    /// signs the attribution in.
    Chatgpt,
}

/// The `resource` URLs the broker knows, and which server each names.
#[derive(Clone, Debug)]
pub struct McpResources {
    harness: String,
    chatgpt: String,
    harness_aliases: Vec<String>,
}

impl McpResources {
    /// Public bases for the harness and ChatGPT MCP servers. A base may
    /// already end in `/mcp`; append the transport path only when missing.
    /// The harness's protected-resource metadata advertises its transport URL.
    pub fn new(harness: String, chatgpt: String) -> Self {
        Self {
            harness: mcp_resource_url(&harness),
            chatgpt: mcp_resource_url(&chatgpt),
            harness_aliases: Vec::new(),
        }
    }

    /// Adds explicitly configured transport bases without changing the broker's
    /// OAuth identity. A nonempty set also enables exact resource validation.
    pub fn with_harness_aliases(mut self, aliases: impl IntoIterator<Item = String>) -> Self {
        self.harness_aliases = aliases
            .into_iter()
            .map(|base| mcp_resource_url(&base))
            .collect();
        self
    }

    /// Whether an explicit resource names a configured server. Without aliases,
    /// retain the legacy permissive contract; an omitted resource stays valid.
    pub fn accepts(&self, resource: Option<&str>) -> bool {
        let Some(resource) = resource else {
            return true;
        };
        self.harness_aliases.is_empty()
            || std::iter::once(&self.harness)
                .chain(std::iter::once(&self.chatgpt))
                .chain(self.harness_aliases.iter())
                .any(|known| known.trim_end_matches('/') == resource.trim_end_matches('/'))
    }

    /// Selects a fixed, configured transport resource for discovery. Unrecognized
    /// authorities never become reflected URLs or change the authorization server.
    pub fn harness_for_authority(&self, authority: Option<&str>) -> &str {
        let Some(authority) = authority else {
            return self.harness();
        };
        if authority.trim() != authority
            || authority.chars().any(|character| {
                character.is_control() || matches!(character, '@' | '/' | '\\' | '?' | '#')
            })
        {
            return self.harness();
        }
        let Ok(origin) = url::Url::parse(&format!("https://{authority}")) else {
            return self.harness();
        };
        self.harness_aliases
            .iter()
            .find(|resource| {
                url::Url::parse(resource).is_ok_and(|known| known.origin() == origin.origin())
            })
            .map_or(self.harness(), String::as_str)
    }

    /// The `resource` the harness's protected-resource metadata advertises.
    pub fn harness(&self) -> &str {
        &self.harness
    }

    /// The server a request's `resource` names: the ChatGPT server for its
    /// exact URL (a trailing slash aside), the harness for anything else.
    /// Deployed clients send whatever resource they derive from the URL their
    /// user configured, or none, and all of them are harness clients, so an
    /// unrecognized resource keeps the token they have always received.
    /// Call [`Self::accepts`] first when handling a request: resolution selects
    /// token kind and does not replace the configured target validation.
    pub fn resolve(&self, resource: Option<&str>) -> McpResource {
        let names_chatgpt = resource.is_some_and(|resource| {
            resource.trim_end_matches('/') == self.chatgpt.trim_end_matches('/')
        });

        if names_chatgpt {
            McpResource::Chatgpt
        } else {
            McpResource::Harness
        }
    }
}

fn mcp_resource_url(public_url: &str) -> String {
    let base = public_url.trim_end_matches('/');
    if base.ends_with("/mcp") {
        base.to_owned()
    } else {
        format!("{base}/mcp")
    }
}
