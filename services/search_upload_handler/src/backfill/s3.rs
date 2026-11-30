//! The document bucket as an [`ObjectSource`].

use anyhow::Context;

use super::{ListedObject, ObjectSource, Page};

/// Lists the objects of the document storage bucket.
pub struct S3ObjectSource {
    client: aws_sdk_s3::Client,
    bucket: String,
}

impl S3ObjectSource {
    /// Lists `bucket` through `client`.
    pub fn new(client: aws_sdk_s3::Client, bucket: String) -> Self {
        Self { client, bucket }
    }
}

impl ObjectSource for S3ObjectSource {
    async fn list_page(&self, after: Option<&str>, max_keys: i32) -> anyhow::Result<Page> {
        let response = self
            .client
            .list_objects_v2()
            .bucket(&self.bucket)
            .max_keys(max_keys)
            .set_start_after(after.map(str::to_owned))
            .send()
            .await
            .context("failed to list the document bucket")?;
        let objects = response
            .contents()
            .iter()
            .filter_map(|object| {
                Some(ListedObject {
                    key: object.key()?.to_owned(),
                    size: object.size().and_then(|size| u64::try_from(size).ok()),
                })
            })
            .collect();
        Ok(Page {
            objects,
            exhausted: !response.is_truncated().unwrap_or(false),
        })
    }
}
