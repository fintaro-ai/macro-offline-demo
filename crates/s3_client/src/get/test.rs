use super::{ByteStream, collect_limited};

#[tokio::test]
async fn rejects_a_large_object_reported_in_the_response_header() {
    let body = ByteStream::from_static(b"fits");
    assert!(collect_limited(Some(12), body, 4).await.is_err());
}

#[tokio::test]
async fn enforces_the_size_limit_without_a_content_length() -> anyhow::Result<()> {
    let body = ByteStream::from_static(b"too long");
    assert!(collect_limited(None, body, 4).await.is_err());

    let body = ByteStream::from_static(b"fits");
    assert_eq!(collect_limited(None, body, 4).await?, b"fits");
    Ok(())
}
