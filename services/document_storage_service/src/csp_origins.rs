//! The browser origins the web app's Content Security Policy must allow at runtime.
//!
//! Object storage, CDN and LiveKit addresses are infrastructure-generated and
//! differ per deployment, so the web app asks this service instead of
//! hard-coding them. The answer comes only from this service's own
//! configuration, is computed once at startup and never contains a wildcard.

use std::{collections::BTreeSet, sync::Arc};

use anyhow::{Context, bail};
use axum::{
    Json, Router,
    extract::State,
    http::{HeaderValue, header::CACHE_CONTROL},
    response::IntoResponse,
    routing::get,
};
use serde::Serialize;
use url::Url;
use utoipa::ToSchema;

use crate::config::Config;

#[cfg(test)]
mod test;

/// Route of the public origins endpoint (also served under `/dss`).
pub(crate) const PATH: &str = "/csp/origins";

/// Browsers may reuse the answer for a few minutes; it only changes on deploy.
const CACHE_CONTROL_VALUE: &str = "public, max-age=300";

/// Origins for the web app's `connect-src` and `media-src` directives.
///
/// Every entry is `scheme://host[:port]`: lowercase, no path, no default
/// port, no wildcard. Both lists are sorted and free of duplicates.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CspOrigins {
    /// Origins fetched, uploaded to or connected to by script: presigned S3
    /// hosts, CloudFront downloads, and LiveKit over `wss`/`https`.
    pub connect_origins: Vec<String>,
    /// Origins audio and video elements load from: presigned S3 hosts and
    /// CloudFront (documents, email attachments, call recordings).
    pub media_origins: Vec<String>,
}

/// How presigned object-storage URLs are addressed.
#[derive(Clone, Copy, Debug)]
pub(crate) enum ObjectStorage<'a> {
    /// AWS S3: the SDK presigner builds `https://<bucket>.s3.<region>.amazonaws.com`.
    Aws { region: &'a str },
    /// LocalStack: presigned URLs are rewritten to this browser-facing origin
    /// (see `macro_aws_config::transform_aws_url`).
    Local { origin: &'a str },
}

/// Everything the origins are derived from.
#[derive(Clone, Copy, Debug)]
pub(crate) struct CspOriginSources<'a> {
    pub storage: ObjectStorage<'a>,
    /// Buckets the browser receives presigned URLs for.
    pub buckets: &'a [&'a str],
    /// CloudFront distribution URLs the browser downloads from.
    pub cloudfront_urls: &'a [&'a str],
    /// The LiveKit server URL clients connect to.
    pub livekit_server_url: &'a str,
}

/// Derives the sorted, deduplicated origins. Fails on anything that is not a
/// plain origin so a misconfiguration stops startup instead of loosening the CSP.
pub(crate) fn derive_origins(sources: &CspOriginSources<'_>) -> anyhow::Result<CspOrigins> {
    let mut storage = BTreeSet::new();
    match sources.storage {
        ObjectStorage::Aws { region } => {
            for bucket in sources.buckets {
                storage.insert(s3_origin(region, bucket)?);
            }
        }
        ObjectStorage::Local { origin } => {
            storage.insert(origin_of(&parse_url(origin, HTTP)?));
        }
    }
    for url in sources.cloudfront_urls {
        storage.insert(origin_of(&parse_url(url, HTTP)?));
    }

    // LiveKit is reached over WebSocket for signalling and HTTPS for its
    // Twirp/validate endpoints, so both schemes of the configured host are needed.
    let livekit = parse_url(sources.livekit_server_url, LIVEKIT)?;
    let livekit_schemes: [&str; 2] = match livekit.scheme() {
        "wss" | "https" => ["wss", "https"],
        _ => ["ws", "http"],
    };
    let mut connect = storage.clone();
    for scheme in livekit_schemes {
        let mut url = livekit.clone();
        url.set_scheme(scheme)
            .map_err(|()| anyhow::anyhow!("cannot use scheme {scheme} for the LiveKit origin"))?;
        connect.insert(origin_of(&url));
    }
    for host in livekit_cloud_regional_hosts(&livekit) {
        for scheme in ["wss", "https"] {
            connect.insert(format!("{scheme}://{host}"));
        }
    }

    Ok(CspOrigins {
        connect_origins: connect.into_iter().collect(),
        media_origins: storage.into_iter().collect(),
    })
}

/// Realtime regions of LiveKit Cloud (`<project>.<region>.rtc.livekit.cloud`,
/// <https://docs.livekit.io/deploy/admin/regions/endpoints.md>).
const LIVEKIT_CLOUD_REGIONS: [&str; 5] = ["canada", "eu", "india", "japan", "us"];

/// The regional hosts of a LiveKit Cloud project, empty for any other server.
///
/// The LiveKit client fails over to another region when the configured one is
/// unreachable, but only for `<project>.livekit.cloud`. The hosts are listed
/// exactly, bound to this project, instead of allowing `*.livekit.cloud`: a
/// wildcard would let script reach any other tenant's LiveKit project.
fn livekit_cloud_regional_hosts(url: &Url) -> Vec<String> {
    let Some(host) = url.host_str() else {
        return Vec::new();
    };
    let Some(project) = host.strip_suffix(".livekit.cloud") else {
        return Vec::new();
    };
    if project.is_empty() || project.contains('.') {
        return Vec::new();
    }
    LIVEKIT_CLOUD_REGIONS
        .iter()
        .map(|region| format!("{project}.{region}.rtc.livekit.cloud"))
        .collect()
}

const HTTP: &[&str] = &["http", "https"];
const LIVEKIT: &[&str] = &["http", "https", "ws", "wss"];

/// Parses `raw` as an absolute URL with a host and one of `schemes`. Anything
/// else, including any `*`, is refused.
fn parse_url(raw: &str, schemes: &[&str]) -> anyhow::Result<Url> {
    let raw = raw.trim();
    if raw.contains('*') {
        bail!("origin `{raw}` contains a wildcard");
    }
    let url = Url::parse(raw).with_context(|| format!("origin `{raw}` is not a valid URL"))?;
    if !schemes.contains(&url.scheme()) {
        bail!("origin `{raw}` must use one of {schemes:?}");
    }
    if url.host_str().is_none_or(str::is_empty) {
        bail!("origin `{raw}` has no host");
    }
    Ok(url)
}

/// `scheme://host[:port]`, lowercase, default port omitted, no path.
fn origin_of(url: &Url) -> String {
    url.origin().ascii_serialization()
}

/// The host the AWS SDK presigner uses for `bucket`: virtual-hosted style
/// (`https://<bucket>.s3.<region>.amazonaws.com`). A bucket name with a dot is
/// refused: its presigned URLs would use the shared path-style host
/// `s3.<region>.amazonaws.com`, and allowing that host lets the page reach any
/// bucket, not just ours.
fn s3_origin(region: &str, bucket: &str) -> anyhow::Result<String> {
    let region_ok = !region.is_empty()
        && region
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
    if !region_ok {
        bail!("`{region}` is not a valid AWS region");
    }
    let bucket_ok = (3..=63).contains(&bucket.len())
        && bucket
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-' || b == b'.')
        && !bucket.starts_with(['.', '-'])
        && !bucket.ends_with(['.', '-']);
    if !bucket_ok {
        bail!("`{bucket}` is not a valid S3 bucket name");
    }
    if bucket.contains('.') {
        bail!(
            "S3 bucket `{bucket}` contains a dot; its presigned URLs would need the shared \
             path-style host s3.{region}.amazonaws.com, which allows any bucket"
        );
    }
    let host = format!("{bucket}.s3.{region}.amazonaws.com");
    Ok(origin_of(&parse_url(&format!("https://{host}"), HTTP)?))
}

/// The browser-facing LocalStack origin, mirroring `macro_aws_config::transform_aws_url`:
/// `LOCAL_AWS_PUBLIC_URL` when set, else `http://localhost:<LOCAL_AWS_URL port, 4566>`.
pub(crate) fn local_storage_origin(
    local_aws_url: &str,
    public_url: Option<&str>,
) -> anyhow::Result<String> {
    if let Some(public_url) = public_url {
        return Ok(public_url.to_owned());
    }
    let port = parse_url(local_aws_url, HTTP)?.port().unwrap_or(4566);
    Ok(format!("http://localhost:{port}"))
}

/// Derives the origins from the loaded service configuration; run once at startup.
///
/// Where each address comes from (the same keys the owning service reads):
/// - `DOCUMENT_STORAGE_BUCKET`, `DOCX_DOCUMENT_UPLOAD_BUCKET`, `UPLOAD_STAGING_BUCKET`:
///   this service's presigned upload/download buckets.
/// - `STATIC_STORAGE_BUCKET`: static-file-service's bucket.
/// - `ATTACHMENT_BUCKET`: email-service's attachment bucket.
/// - S3 region: the SDK config of `macro_aws_config`, which presigns with it.
/// - `DOCUMENT_STORAGE_SERVICE_CLOUDFRONT_DISTRIBUTION_URL`: document downloads
///   and call recording playback (one shared distribution).
/// - `EMAIL_SERVICE_CLOUDFRONT_DISTRIBUTION_URL`: email-service attachment downloads.
/// - `LIVEKIT_SERVER_URL`: the LiveKit server clients join calls on.
/// - `LOCAL_AWS_URL` / `LOCAL_AWS_PUBLIC_URL`: LocalStack, replacing every S3 host locally.
pub(crate) fn from_config(config: &Config, region: Option<&str>) -> anyhow::Result<CspOrigins> {
    let local_aws_url = macro_aws_config::LocalAwsUrl::new();
    let local_public_url = macro_aws_config::LocalAwsPublicUrl::new();
    let local_origin = match &local_aws_url {
        Some(url) => Some(local_storage_origin(
            url.as_ref(),
            local_public_url.as_ref().map(|url| url.as_ref()),
        )?),
        None => None,
    };
    let storage = match (&local_origin, region) {
        (Some(origin), _) => ObjectStorage::Local { origin },
        (None, Some(region)) => ObjectStorage::Aws { region },
        (None, None) => bail!("the AWS SDK config has no region"),
    };
    derive_origins(&CspOriginSources {
        storage,
        buckets: &[
            config.document_storage_bucket.as_ref(),
            config.docx_document_upload_bucket.as_ref(),
            config.upload_staging_bucket.as_ref(),
            config.static_storage_bucket.as_ref(),
            config.attachment_bucket.as_ref(),
        ],
        cloudfront_urls: &[
            config
                .document_storage_service_cloudfront_distribution_url
                .as_ref(),
            config.email_service_cloudfront_distribution_url.as_ref(),
        ],
        livekit_server_url: config.livekit_server_url.as_ref(),
    })
}

/// The origins the web app's CSP must allow for `connect-src` and `media-src`.
#[utoipa::path(
    get,
    path = "/csp/origins",
    tag = "macro cloud storage service",
    responses(
        (status = 200, description = "Origins for connect-src and media-src; public and cacheable for a few minutes", body = CspOrigins),
    )
)]
pub(crate) async fn get_csp_origins(State(origins): State<Arc<CspOrigins>>) -> impl IntoResponse {
    (
        [(CACHE_CONTROL, HeaderValue::from_static(CACHE_CONTROL_VALUE))],
        Json(origins.as_ref().clone()),
    )
}

/// Public, read-only router; it carries no authentication and no user data.
pub(crate) fn router(origins: Arc<CspOrigins>) -> Router {
    Router::new()
        .route(PATH, get(get_csp_origins))
        .with_state(origins)
}
