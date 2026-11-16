//! Browser push endpoint checks.
//!
//! The sender later calls whatever URL the browser registered. Only the
//! public push services on port 443 are accepted, so a subscription cannot
//! point the server at an internal host.

use url::Url;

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
/// `Err(Some(host))` means the URL parsed far enough to name a host and was
/// still rejected. `Err(None)` means it did not parse. Callers log the host
/// and never the raw URL.
pub(crate) fn web_push_endpoint_host(endpoint: &str) -> Result<String, Option<String>> {
    let Ok(url) = Url::parse(endpoint) else {
        return Err(None);
    };
    let host = url.host_str().map(str::to_ascii_lowercase);
    if url.scheme() != "https" || !url.username().is_empty() || url.password().is_some() {
        return Err(host);
    }
    if url.port_or_known_default() != Some(443) {
        return Err(host);
    }
    let Some(host) = host else {
        return Err(None);
    };
    if !host_allowed(&host) {
        return Err(Some(host));
    }
    Ok(host)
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
            "https://fcm.googleapis.com:8443/fcm/send/token",
            "https://user:pass@fcm.googleapis.com/fcm/send/token",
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
