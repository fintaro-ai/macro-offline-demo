//! CloudFront signing shared by document locations and exports.

use cloudfront_sign::{SignedOptions, get_signed_url};
use std::time::{SystemTime, UNIX_EPOCH};

/// Creates signed options for the cloudfront presigned url
#[tracing::instrument(skip(private_key), err)]
pub(crate) fn get_cloudfront_signed_options(
    public_key_id: &str,
    private_key: &str,
    presigned_url_expiry_seconds: u64,
) -> anyhow::Result<SignedOptions> {
    let current_unix_timestamp = SystemTime::now().duration_since(UNIX_EPOCH)?.as_secs();
    let date_less_than = current_unix_timestamp + presigned_url_expiry_seconds;

    Ok(SignedOptions {
        key_pair_id: public_key_id.to_string(),
        date_less_than,
        private_key: private_key.to_string(),
        ..Default::default()
    })
}

/// Makes a cloudfront presigned url for the provided key
#[tracing::instrument(skip(options), err)]
pub(crate) fn get_presigned_url(
    cloudfront_distribution_url: &str,
    key: &str,
    options: &SignedOptions,
) -> anyhow::Result<String> {
    let constructed_url = format!("{}/{}", cloudfront_distribution_url, key);

    let signed_url = if !macro_aws_config::is_local_aws() {
        get_signed_url(&constructed_url, options)?
    } else {
        constructed_url
    };

    Ok(signed_url)
}

/// The URL a browser downloads a document-storage object from, for an
/// unencoded object key. AWS deployments serve it through a signed CloudFront
/// URL. Deployments on S3-compatible object storage (`is_local_aws`) have no
/// CloudFront, and the store rejects unsigned reads, so they get an S3
/// presigned GET with the same lifetime.
pub(crate) async fn document_download_url(
    s3_client: &crate::service::s3::S3,
    cloudfront_distribution_url: &str,
    key: &str,
    options: &SignedOptions,
    expiry_seconds: u64,
) -> anyhow::Result<String> {
    if macro_aws_config::is_local_aws() {
        return s3_client
            .get_document_storage_presigned_url(key, std::time::Duration::from_secs(expiry_seconds))
            .await;
    }
    get_presigned_url(
        cloudfront_distribution_url,
        &s3_key::document_key_url_path(key),
        options,
    )
}
