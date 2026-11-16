use mcp_auth_proxy::domain::resource::McpResources;

#[cfg(test)]
mod test;

/// Resolve public bases at the same boundary used to wire the OAuth broker.
pub(super) fn build_mcp_resources(
    harness_public_url: &str,
    chatgpt_public_url: &str,
    extra_hosts: &[String],
) -> anyhow::Result<McpResources> {
    let canonical = url::Url::parse(harness_public_url)?;
    let aliases = extra_hosts
        .iter()
        .map(|authority| {
            let mut alias = url::Url::parse(&format!("https://{authority}"))?;
            alias.set_path(canonical.path());
            Ok(alias.to_string())
        })
        .collect::<Result<Vec<_>, url::ParseError>>()?;
    Ok(
        McpResources::new(harness_public_url.to_owned(), chatgpt_public_url.to_owned())
            .with_harness_aliases(aliases),
    )
}
