use super::*;

#[test]
fn endpoint_accepts_http_and_https_origins() {
    assert_eq!(
        EgressS3Config::validate_endpoint("http://s3.macro.svc:7070"),
        Ok("http://s3.macro.svc:7070".to_owned())
    );
    assert_eq!(
        EgressS3Config::validate_endpoint(" https://s3.example.test/ "),
        Ok("https://s3.example.test".to_owned())
    );
}

#[test]
fn endpoint_rejects_non_http_urls() {
    for raw in [
        "",
        "s3.example.test",
        "ftp://s3.example.test",
        "http://",
        "https:///",
    ] {
        assert!(
            EgressS3Config::validate_endpoint(raw).is_err(),
            "{raw:?} should be rejected"
        );
    }
}

#[test]
fn endpoint_rejects_credentials_paths_queries_and_fragments() {
    for raw in [
        "https://user:pw@s3.example.test",
        "https://s3.example.test/bucket",
        "https://s3.example.test?x=1",
        "https://s3.example.test#frag",
    ] {
        assert_eq!(
            EgressS3Config::validate_endpoint(raw),
            Err(InvalidEgressEndpoint::NotBareOrigin),
            "{raw:?}"
        );
    }
}
