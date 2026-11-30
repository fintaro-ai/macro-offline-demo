/// Prefer the dedicated endpoint. Retry only on a distinct, configured shared endpoint.
pub(super) fn select<'a>(
    dedicated: Option<&'a str>,
    shared: Option<&'a str>,
) -> Option<(&'a str, Option<&'a str>)> {
    let dedicated = dedicated.map(str::trim).filter(|url| !url.is_empty());
    let shared = shared.map(str::trim).filter(|url| !url.is_empty());
    let primary = dedicated.or(shared)?;
    let fallback = shared.filter(|url| *url != primary);
    Some((primary, fallback))
}

#[cfg(test)]
mod test;
