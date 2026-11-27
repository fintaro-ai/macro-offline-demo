//! Browser push endpoint checks.
//!
//! The sender later calls whatever URL the browser registered. Only the
//! public push services on port 443 are accepted, so a subscription cannot
//! point the server at an internal host.

use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use rootcause::Report;
use url::Url;
use web_push_native::p256::PublicKey;

/// Hosts a browser may register. `notify.windows.com` also allows one
/// subdomain label. Every other host must match exactly.
const EXACT_HOSTS: &[&str] = &[
    "fcm.googleapis.com",
    "updates.push.services.mozilla.com",
    "web.push.apple.com",
    "notify.windows.com",
];

/// Returns the lowercase host when `endpoint` is an allowlisted `https` URL
/// on port 443 with no userinfo.
///
pub(crate) fn web_push_endpoint_host(endpoint: &str) -> Result<String, ()> {
    // Keep a registered URI below the btree key size.
    if endpoint.len() > 2048 {
        return Err(());
    }
    let url = Url::parse(endpoint).map_err(|_| ())?;
    if url.scheme() != "https"
        || !url.username().is_empty()
        || url.password().is_some()
        || url.fragment().is_some()
        || url.port_or_known_default() != Some(443)
    {
        return Err(());
    }

    let host = url.host_str().filter(|host| host_allowed(host)).ok_or(())?;
    Ok(host.to_owned())
}

/// Decode the browser's uncompressed P-256 public key and auth secret.
pub(crate) fn browser_keys(p256dh: &str, auth: &str) -> Result<(PublicKey, [u8; 16]), ()> {
    if p256dh.len() != 87 || auth.len() != 22 {
        return Err(());
    }
    let point = URL_SAFE_NO_PAD.decode(p256dh).map_err(|_| ())?;
    if point.first() != Some(&4) {
        return Err(());
    }
    let public = PublicKey::from_sec1_bytes(&point).map_err(|_| ())?;
    let secret = URL_SAFE_NO_PAD.decode(auth).map_err(|_| ())?;
    let secret = <[u8; 16]>::try_from(secret).map_err(|_| ())?;
    Ok((public, secret))
}

fn host_allowed(host: &str) -> bool {
    if EXACT_HOSTS.contains(&host) {
        return true;
    }
    let Some(label) = host.strip_suffix(".notify.windows.com") else {
        return false;
    };
    !label.is_empty() && !label.contains('.')
}

/// Encrypted body limit. The queue payload is an id and a type name.
pub(crate) const MAX_PAYLOAD_BYTES: usize = 128;

/// How a delivery updates the subscription row.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WebPushRowWrite {
    /// HTTP 201 or 204.
    Success,
    /// HTTP 404 or 410.
    Delete,
    /// HTTP 429. The caller also retries.
    RateLimit,
    /// Retry without changing `failure_count`.
    Retry,
    /// Keep the row and do not retry.
    None,
}

/// The row write for this delivery. Callers apply it and then decide the queue.
pub fn web_push_row_write(delivery: WebPushDelivery) -> WebPushRowWrite {
    match delivery {
        WebPushDelivery::Delivered => WebPushRowWrite::Success,
        WebPushDelivery::Gone => WebPushRowWrite::Delete,
        WebPushDelivery::Retry { status: 429 } => WebPushRowWrite::RateLimit,
        WebPushDelivery::Retry { .. } => WebPushRowWrite::Retry,
        WebPushDelivery::Failed { .. } => WebPushRowWrite::None,
    }
}

/// Encrypted body. Exactly `notificationId` and `type`. No message text.
pub fn web_push_payload(
    notification_id: uuid::Uuid,
    notification_type: &str,
) -> Result<Vec<u8>, Report> {
    let bytes = serde_json::to_vec(&serde_json::json!({
        "notificationId": notification_id,
        "type": notification_type,
    }))
    .map_err(|_| rootcause::report!("web push payload"))?;
    if bytes.len() > MAX_PAYLOAD_BYTES {
        return Err(rootcause::report!("web push payload exceeds 128 bytes"));
    }
    Ok(bytes)
}

/// What one attempt did to the subscription row.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WebPushDelivery {
    /// HTTP 201 or 204. `last_success_at` is set and `failure_count` is 0.
    Delivered,
    /// HTTP 404 or 410. The row was deleted.
    Gone,
    /// The row stays and the queue must not retry.
    ///
    /// `status` is 0 when nothing was sent.
    Failed {
        /// HTTP status, or 0 when the attempt stopped before the request.
        status: u16,
    },
    /// The row stays and the queue should retry.
    ///
    /// `status` is 0 when the push service could not be reached. Only HTTP 429
    /// increments `failure_count`.
    Retry {
        /// HTTP status, or 0 for a transport failure.
        status: u16,
    },
}

#[cfg(test)]
mod tests {
    use super::web_push_endpoint_host;

    #[test]
    fn web_push_http_allowlist_accepts_known_hosts_and_one_edge_label() {
        for endpoint in [
            "https://fcm.googleapis.com/fcm/send/token",
            "https://FCM.googleapis.com/fcm/send/token",
            "https://fcm.googleapis.com:443/fcm/send/token",
            "https://updates.push.services.mozilla.com/wpush/v2/token",
            "https://web.push.apple.com/Q",
            "https://notify.windows.com/w/?token=1",
            "https://wns2-pn1p.notify.windows.com/w/?token=1",
        ] {
            assert!(
                web_push_endpoint_host(endpoint).is_ok(),
                "{endpoint} should be allowed"
            );
        }
    }

    #[test]
    fn web_push_http_allowlist_rejects_other_schemes_ports_userinfo_and_hosts() {
        for endpoint in [
            "http://fcm.googleapis.com/fcm/send/token",
            "https://fcm.googleapis.com/fcm/send/token#fragment",
            "https://fcm.googleapis.com:8443/fcm/send/token",
            concat!(
                "https://user:pass",
                "@",
                "fcm.googleapis.com/fcm/send/token"
            ),
            "https://127.0.0.1/push",
            "https://localhost/push",
            "https://evil.fcm.googleapis.com/fcm/send/token",
            "https://fcm.googleapis.com.evil.com/fcm/send/token",
            "https://a.b.notify.windows.com/w/",
            "https://updates.push.services.mozilla.com.evil.com/wpush/v2/token",
            "not a url",
        ] {
            assert!(
                web_push_endpoint_host(endpoint).is_err(),
                "{endpoint} should be rejected"
            );
        }
    }
}
