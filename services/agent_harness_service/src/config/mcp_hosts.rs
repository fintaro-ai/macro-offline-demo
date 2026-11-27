use anyhow::{Context, bail};

#[cfg(test)]
mod test;

#[allow(
    dead_code,
    reason = "wired into the public MCP router by the app-origin change"
)]
pub(super) fn parse(value: Option<&str>) -> anyhow::Result<Vec<String>> {
    let Some(value) = value else {
        return Ok(Vec::new());
    };
    let hosts: Vec<String> = serde_json::from_str(value)
        .context("MCP_EXTRA_ALLOWED_HOSTS must be a JSON array of exact host authorities")?;
    for host in &hosts {
        let authority = host
            .parse::<http::uri::Authority>()
            .context("invalid MCP_EXTRA_ALLOWED_HOSTS authority")?;
        let parsed_host =
            url::Host::parse(authority.host()).context("invalid MCP_EXTRA_ALLOWED_HOSTS host")?;
        // Keep exact authorities and explicit ports without URL normalization.
        if parsed_host.to_string() != authority.host()
            || host.contains('@')
            || host.contains('*')
            || (authority.port_u16().is_none() && host != authority.host())
        {
            bail!("MCP_EXTRA_ALLOWED_HOSTS entries must be exact host authorities");
        }
    }
    Ok(hosts)
}

/// rmcp treats a portless host as any port; deployment aliases must keep an
/// exact HTTPS port instead. Unconfigured hosts retain rmcp's existing policy.
#[allow(
    dead_code,
    reason = "wired into the public MCP router by the app-origin change"
)]
pub(crate) fn has_allowed_port(value: &str, hosts: &[String]) -> bool {
    let Ok(authority) = value.parse::<http::uri::Authority>() else {
        return false;
    };
    if value.contains('@')
        || (authority.port_u16().is_none() && !value.eq_ignore_ascii_case(authority.host()))
    {
        return false;
    }
    let mut configured_host = false;
    for host in hosts {
        let Ok(allowed) = host.parse::<http::uri::Authority>() else {
            return false;
        };
        if allowed.host().eq_ignore_ascii_case(authority.host()) {
            configured_host = true;
            if allowed.port_u16().unwrap_or(443) == authority.port_u16().unwrap_or(443) {
                return true;
            }
        }
    }
    !configured_host
}
