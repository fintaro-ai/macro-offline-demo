use super::*;
use axum::{body::Body, http::Request};
use http_body_util::BodyExt;
use tower::ServiceExt;

const AWS: ObjectStorage<'static> = ObjectStorage::Aws {
    region: "us-east-1",
};

fn sources<'a>(
    storage: ObjectStorage<'a>,
    buckets: &'a [&'a str],
    cloudfront_urls: &'a [&'a str],
    livekit_server_url: &'a str,
) -> CspOriginSources<'a> {
    CspOriginSources {
        storage,
        buckets,
        cloudfront_urls,
        livekit_server_url,
    }
}

fn aws(buckets: &[&str], cloudfront: &[&str], livekit: &str) -> anyhow::Result<CspOrigins> {
    derive_origins(&sources(AWS, buckets, cloudfront, livekit))
}

#[test]
fn aws_buckets_become_virtual_hosted_origins_per_bucket() {
    let origins = aws(
        &["doc-storage-prod", "static-file-storage-prod"],
        &["https://d111.cloudfront.net"],
        "wss://lk.example.com",
    )
    .unwrap();

    assert_eq!(
        origins.media_origins,
        vec![
            "https://d111.cloudfront.net",
            "https://doc-storage-prod.s3.us-east-1.amazonaws.com",
            "https://static-file-storage-prod.s3.us-east-1.amazonaws.com",
        ]
    );
}

#[test]
fn connect_adds_livekit_wss_and_https_but_media_does_not() {
    let origins = aws(
        &["docs"],
        &["https://d111.cloudfront.net"],
        "wss://lk.example.com",
    )
    .unwrap();

    assert!(
        origins
            .connect_origins
            .contains(&"wss://lk.example.com".to_owned())
    );
    assert!(
        origins
            .connect_origins
            .contains(&"https://lk.example.com".to_owned())
    );
    assert!(
        !origins
            .media_origins
            .iter()
            .any(|o| o.contains("lk.example.com"))
    );
    assert!(
        origins
            .connect_origins
            .contains(&"https://docs.s3.us-east-1.amazonaws.com".to_owned())
    );
}

#[test]
fn livekit_http_scheme_yields_ws_and_http_for_local() {
    let origins = aws(
        &["docs"],
        &["https://d.cloudfront.net"],
        "http://localhost:7880",
    )
    .unwrap();

    assert!(
        origins
            .connect_origins
            .contains(&"ws://localhost:7880".to_owned())
    );
    assert!(
        origins
            .connect_origins
            .contains(&"http://localhost:7880".to_owned())
    );
}

#[test]
fn bucket_with_dots_is_refused_instead_of_allowing_the_shared_path_style_host() {
    let err = aws(&["my.dotted.bucket"], &[], "wss://lk.example.com").unwrap_err();

    assert!(
        format!("{err:#}").contains("contains a dot"),
        "unexpected error: {err:#}"
    );
}

#[test]
fn origins_are_normalized_sorted_and_deduplicated() {
    let origins = aws(
        &["docs", "docs"],
        &[
            "HTTPS://D111.CloudFront.net:443/some/path?x=1",
            "https://d111.cloudfront.net/other",
        ],
        "WSS://LK.Example.com:443/rtc",
    )
    .unwrap();

    assert_eq!(
        origins.media_origins,
        vec![
            "https://d111.cloudfront.net",
            "https://docs.s3.us-east-1.amazonaws.com",
        ]
    );
    assert_eq!(
        origins.connect_origins,
        vec![
            "https://d111.cloudfront.net",
            "https://docs.s3.us-east-1.amazonaws.com",
            "https://lk.example.com",
            "wss://lk.example.com",
        ]
    );
}

#[test]
fn explicit_non_default_ports_are_kept() {
    let origins = aws(
        &["docs"],
        &["https://cdn.example.com:8443/x"],
        "wss://lk.example.com:7443",
    )
    .unwrap();

    assert!(
        origins
            .media_origins
            .contains(&"https://cdn.example.com:8443".to_owned())
    );
    assert!(
        origins
            .connect_origins
            .contains(&"wss://lk.example.com:7443".to_owned())
    );
    assert!(
        origins
            .connect_origins
            .contains(&"https://lk.example.com:7443".to_owned())
    );
}

#[test]
fn wildcards_and_non_origins_are_rejected() {
    let cases: [(&[&str], &[&str], &str); 8] = [
        (&["*"], &[], "wss://lk.example.com"),
        (
            &["docs"],
            &["https://*.cloudfront.net"],
            "wss://lk.example.com",
        ),
        (&["docs"], &["https:"], "wss://lk.example.com"),
        (&["docs"], &[""], "wss://lk.example.com"),
        (
            &["docs"],
            &["ftp://cdn.example.com"],
            "wss://lk.example.com",
        ),
        (&["docs"], &[], "wss://*.example.com"),
        (&["docs"], &[], "wss:"),
        (&["docs"], &[], "https://lk.example.com,*"),
    ];
    for (buckets, cloudfront, livekit) in cases {
        assert!(
            aws(buckets, cloudfront, livekit).is_err(),
            "must reject {buckets:?} {cloudfront:?} {livekit:?}"
        );
    }
}

#[test]
fn bucket_names_that_could_change_the_host_are_rejected() {
    for bucket in [
        "",
        "a",
        "Docs",
        "docs/evil",
        "docs.s3.evil.com/",
        "do cs",
        "docs*",
        "a@b",
    ] {
        assert!(
            aws(&[bucket], &[], "wss://lk.example.com").is_err(),
            "must reject bucket {bucket:?}"
        );
    }
}

#[test]
fn no_output_origin_is_a_wildcard_or_has_a_path() {
    let origins = aws(
        &["docs", "static", "attachments"],
        &["https://d1.cloudfront.net", "https://d2.cloudfront.net/x"],
        "wss://lk.example.com",
    )
    .unwrap();

    for origin in origins.connect_origins.iter().chain(&origins.media_origins) {
        assert!(!origin.contains('*'), "{origin}");
        let rest = origin.split_once("://").expect("scheme").1;
        assert!(!rest.contains('/'), "{origin}");
        assert!(!rest.contains('?'), "{origin}");
        assert!(!origin.ends_with(':'), "{origin}");
    }
}

#[test]
fn local_storage_uses_the_public_origin_for_every_bucket_and_cloudfront() {
    let storage = ObjectStorage::Local {
        origin: "https://stack.example.test/local-storage",
    };
    let origins = derive_origins(&sources(
        storage,
        &[
            "doc-storage",
            "static-file-storage",
            "macro-email-attachments",
        ],
        &[
            "https://stack.example.test/local-storage/doc-storage",
            "https://stack.example.test/local-storage/macro-email-attachments",
        ],
        "http://localhost:7880",
    ))
    .unwrap();

    assert_eq!(origins.media_origins, vec!["https://stack.example.test"]);
    assert_eq!(
        origins.connect_origins,
        vec![
            "http://localhost:7880",
            "https://stack.example.test",
            "ws://localhost:7880",
        ]
    );
}

#[test]
fn local_defaults_contain_localstack_and_livekit_origins() {
    let origin = local_storage_origin("http://localstack:4566", None).unwrap();
    assert_eq!(origin, "http://localhost:4566");

    let origins = derive_origins(&sources(
        ObjectStorage::Local { origin: &origin },
        &["doc-storage"],
        &["http://localhost:4566/doc-storage"],
        "http://localhost:7880",
    ))
    .unwrap();

    assert_eq!(origins.media_origins, vec!["http://localhost:4566"]);
    assert!(
        origins
            .connect_origins
            .contains(&"http://localhost:4566".to_owned())
    );
    assert!(
        origins
            .connect_origins
            .contains(&"ws://localhost:7880".to_owned())
    );
    assert!(
        origins
            .connect_origins
            .contains(&"http://localhost:7880".to_owned())
    );
}

#[test]
fn local_origin_follows_the_local_url_port_and_prefers_the_public_url() {
    assert_eq!(
        local_storage_origin("http://localstack:4999", None).unwrap(),
        "http://localhost:4999"
    );
    assert_eq!(
        local_storage_origin("http://localstack", None).unwrap(),
        "http://localhost:4566"
    );
    assert_eq!(
        local_storage_origin(
            "http://localstack:4566",
            Some("https://x.example.test/local-storage/")
        )
        .unwrap(),
        "https://x.example.test/local-storage/"
    );
    assert!(local_storage_origin("not a url", None).is_err());
}

#[tokio::test]
async fn endpoint_is_public_cached_briefly_and_camel_case() {
    let origins = aws(
        &["docs"],
        &["https://d1.cloudfront.net"],
        "wss://lk.example.com",
    )
    .unwrap();
    let response = router(Arc::new(origins.clone()))
        .oneshot(Request::builder().uri(PATH).body(Body::empty()).unwrap())
        .await
        .unwrap();

    assert_eq!(response.status(), 200);
    assert_eq!(response.headers()[CACHE_CONTROL], "public, max-age=300");
    let body = response.into_body().collect().await.unwrap().to_bytes();
    let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(
        json["connectOrigins"],
        serde_json::json!(origins.connect_origins)
    );
    assert_eq!(
        json["mediaOrigins"],
        serde_json::json!(origins.media_origins)
    );
    assert_eq!(json.as_object().unwrap().len(), 2);
}

#[test]
fn livekit_cloud_project_gets_its_regional_hosts_but_no_wildcard() {
    let origins = aws(
        &["doc-storage-prod"],
        &[],
        "wss://acme-1a2b3c.livekit.cloud",
    )
    .unwrap();

    for region in ["canada", "eu", "india", "japan", "us"] {
        for scheme in ["wss", "https"] {
            let origin = format!("{scheme}://acme-1a2b3c.{region}.rtc.livekit.cloud");
            assert!(
                origins.connect_origins.contains(&origin),
                "missing {origin}"
            );
            assert!(!origins.media_origins.contains(&origin));
        }
    }
    assert!(origins.connect_origins.iter().all(|o| !o.contains('*')));
}

#[test]
fn self_hosted_livekit_gets_no_regional_hosts() {
    let origins = aws(&["doc-storage-prod"], &[], "wss://lk.example.com").unwrap();
    assert!(
        origins
            .connect_origins
            .iter()
            .all(|o| !o.contains("rtc.livekit.cloud"))
    );
    // Not a project host of LiveKit Cloud: no failover origins either.
    let origins = aws(&["doc-storage-prod"], &[], "wss://a.b.livekit.cloud").unwrap();
    assert!(
        origins
            .connect_origins
            .iter()
            .all(|o| !o.contains("rtc.livekit.cloud"))
    );
}
