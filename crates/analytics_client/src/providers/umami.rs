//! Umami analytics provider.

#[cfg(test)]
mod test;

use std::time::Duration;

use serde_json::{Map, Value, json};

/// Longest a send may take. Analytics run beside product requests, so a dead
/// or slow Umami must not hold sockets or tasks open.
const SEND_TIMEOUT: Duration = Duration::from_secs(3);

/// A fixed, browser-shaped User-Agent. Umami drops requests whose User-Agent
/// looks like a bot or an HTTP library, so the default one of `reqwest` would
/// lose every event.
pub(crate) const USER_AGENT: &str = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

/// Umami provider for server-side event tracking.
#[derive(Clone)]
pub struct UmamiProvider {
    client: reqwest::Client,
    host: String,
    website_id: String,
}

impl UmamiProvider {
    /// Creates a provider for `website_id` on the Umami at `host`.
    pub fn new(host: String, website_id: String) -> Self {
        let client = reqwest::Client::builder()
            .user_agent(USER_AGENT)
            .timeout(SEND_TIMEOUT)
            .build()
            .unwrap_or_default();
        Self {
            client,
            host,
            website_id,
        }
    }

    /// Sends one event. `id` is the pseudonymous distinct id, when allowed.
    #[tracing::instrument(skip(self, id, data), fields(event = name), err)]
    pub async fn send(
        &self,
        name: &str,
        id: Option<&str>,
        data: Map<String, Value>,
    ) -> Result<(), reqwest::Error> {
        let url = format!("{}/api/send", self.host.trim_end_matches('/'));
        self.client
            .post(&url)
            .header(reqwest::header::USER_AGENT, USER_AGENT)
            .json(&send_payload(&self.website_id, &self.host, name, id, data))
            .send()
            .await?
            .error_for_status()?;
        Ok(())
    }
}

/// The `/api/send` request body. No IP is sent, and the page is a virtual
/// `/server/<event>` URL.
pub(crate) fn send_payload(
    website_id: &str,
    host: &str,
    name: &str,
    id: Option<&str>,
    data: Map<String, Value>,
) -> Value {
    let hostname = host
        .trim_end_matches('/')
        .split("://")
        .last()
        .unwrap_or_default()
        .split('/')
        .next()
        .unwrap_or_default();
    let mut payload = json!({
        "website": website_id,
        "hostname": hostname,
        "url": format!("/server/{name}"),
        "name": name,
        "data": data,
    });
    if let (Some(id), Some(object)) = (id, payload.as_object_mut()) {
        object.insert("id".to_owned(), id.into());
    }
    json!({ "type": "event", "payload": payload })
}
