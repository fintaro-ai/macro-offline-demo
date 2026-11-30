use anyhow::Context;
use aws_sdk_s3 as s3;
use aws_sdk_s3::presigning::{PresignedRequest, PresigningConfig};
use aws_sdk_s3::{Client, primitives::ByteStream};
use std::time::Duration;

/// Gets a given item from the bucket
#[tracing::instrument(skip(client))]
pub async fn get(client: &s3::Client, bucket: &str, key: &str) -> anyhow::Result<Vec<u8>> {
    let resp = client
        .get_object()
        .bucket(bucket)
        .key(key)
        .send()
        .await
        .context(format!("could not get item {key} from bucket {bucket}"))?;

    let body = resp
        .body
        .collect()
        .await
        .context("could not collect body")?;
    Ok(body.into_bytes().to_vec())
}

pub(super) async fn get_limited(
    client: &s3::Client,
    bucket: &str,
    key: &str,
    max_bytes: usize,
) -> anyhow::Result<Vec<u8>> {
    let response = client.get_object().bucket(bucket).key(key).send().await?;
    collect_limited(response.content_length(), response.body, max_bytes).await
}

async fn collect_limited(
    content_length: Option<i64>,
    mut body: ByteStream,
    max_bytes: usize,
) -> anyhow::Result<Vec<u8>> {
    if let Some(length) = content_length {
        anyhow::ensure!(
            usize::try_from(length).is_ok_and(|size| size <= max_bytes),
            "object exceeds the {max_bytes}-byte download limit"
        );
    }

    // Check the stream as well, including responses with no Content-Length.
    let mut bytes = Vec::new();
    while let Some(chunk) = body.try_next().await? {
        anyhow::ensure!(
            chunk.len() <= max_bytes - bytes.len(),
            "object exceeds the {max_bytes}-byte download limit"
        );
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

/// Generate a URL for a presigned GET request.
pub async fn get_presigned_url(
    client: &Client,
    bucket: &str,
    object: &str,
    duration_seconds: u64,
) -> anyhow::Result<PresignedRequest> {
    let expires_in = Duration::from_secs(duration_seconds);
    let presigned_request = client
        .get_object()
        .bucket(bucket)
        .key(object)
        .presigned(PresigningConfig::expires_in(expires_in)?)
        .await?;

    Ok(presigned_request)
}

#[cfg(test)]
mod test;
