use std::collections::BTreeMap;

use axum::http::Request;
use http_body_util::BodyExt;

use super::*;
use crate::domain::models::{
    ArtifactPath, ArtifactVersion, Manifest, Scene, SceneId, Sha256, StoredFile,
};
use crate::domain::service::ArtifactServiceImpl;
use crate::testing::{
    FakeTokens, MemoryDocuments, MemoryObjectStore, MemoryRepository, RecordingNotifier,
};

const DOCUMENT_ID: &str = "0193f3a4-7d1e-7c2a-9f00-5a1b2c3d4e5f";
const OTHER_DOCUMENT_ID: &str = "0193f3a4-7d1e-7c2a-9f00-000000000002";
const PAGE_SHA: &str = "0f8ca7467b0a55599c03aad0aed980d35f15acafcfa344cfdcd152af3044f7e8";
const SCENE_SHA: &str = "12e931809c117b92d600e65c55051bc2286c7c9e4bcee9ecce82e52b7d86cfb9";
const EXPECTED_POLICY: &str = "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net; font-src 'self' data: https://fonts.gstatic.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors https://macro.com tauri://localhost";

/// The content origin the stack serves from, read from `ArtifactContentUrl`
/// so these tests do not depend on the configured host.
fn origin() -> ContentOrigin {
    crate::wiring::content_origin(&macro_service_urls::ArtifactContentUrl::local()).unwrap()
}

/// `Host` header of one artifact, optionally with the origin's port.
fn artifact_host(document_id: &str) -> String {
    format!("{document_id}.{}", origin().host)
}

/// GET `path` on `host` with `extra` headers.
async fn get(host: &str, path: &str, extra: &[(&str, &str)]) -> Response {
    let mut request = Request::get(path);
    if !host.is_empty() {
        request = request.header("host", host);
    }
    for (name, value) in extra {
        request = request.header(*name, *value);
    }
    router()
        .oneshot(request.body(Body::empty()).unwrap())
        .await
        .unwrap()
}

/// Every header the isolation depends on is on `response`, whatever its status.
fn assert_isolation_headers(response: &Response, context: &str) {
    assert_eq!(
        header(response, "content-security-policy"),
        Some(EXPECTED_POLICY),
        "{context}"
    );
    assert_eq!(
        header(response, "x-content-type-options"),
        Some("nosniff"),
        "{context}"
    );
    assert_eq!(
        header(response, "referrer-policy"),
        Some("no-referrer"),
        "{context}"
    );
    assert_eq!(
        header(response, "cross-origin-resource-policy"),
        Some("same-origin"),
        "{context}"
    );
    assert_eq!(header(response, "set-cookie"), None, "{context}");
    assert_eq!(
        header(response, "access-control-allow-origin"),
        None,
        "{context}"
    );
}

/// A content router over one artifact with version 1: `index.html` and a
/// scene page.
fn router() -> Router {
    let repository = MemoryRepository::default();
    repository.versions.lock().unwrap().insert(
        DOCUMENT_ID.to_string(),
        vec![ArtifactVersion {
            number: 1,
            manifest: Manifest {
                files: BTreeMap::from([
                    (
                        ArtifactPath("index.html".to_string()),
                        StoredFile {
                            sha256: Sha256(PAGE_SHA.to_string()),
                            size: 11,
                            content_type: "text/html".to_string(),
                        },
                    ),
                    (
                        ArtifactPath("scenes/empty state.html".to_string()),
                        StoredFile {
                            sha256: Sha256(SCENE_SHA.to_string()),
                            size: 12,
                            content_type: "text/html".to_string(),
                        },
                    ),
                ]),
                scenes: vec![Scene {
                    id: SceneId("empty".to_string()),
                    title: "Empty".to_string(),
                    path: ArtifactPath("scenes/empty state.html".to_string()),
                }],
            },
            message: None,
            created_by: "macro|alice@artifacts.test".to_string(),
            created_by_agent: None,
            created_at: "2026-11-04T12:00:00Z".parse().unwrap(),
        }],
    );

    let object_store = MemoryObjectStore::default();
    object_store.objects.lock().unwrap().extend([
        (
            (DOCUMENT_ID.to_string(), PAGE_SHA.to_string()),
            b"<h1>Hi</h1>".to_vec(),
        ),
        (
            (DOCUMENT_ID.to_string(), SCENE_SHA.to_string()),
            b"<p>Empty</p>".to_vec(),
        ),
    ]);

    let origin = origin();
    let service = ArtifactServiceImpl::new(
        repository,
        object_store,
        MemoryDocuments::new(DOCUMENT_ID),
        FakeTokens::default(),
        RecordingNotifier::default(),
        origin.clone(),
    );

    content_router(ContentRouterState::new(
        Arc::new(service),
        origin,
        ContentHeaders::new(&[
            "https://macro.com".to_string(),
            "tauri://localhost".to_string(),
        ])
        .unwrap(),
    ))
}

fn header<'a>(response: &'a Response, name: &str) -> Option<&'a str> {
    response
        .headers()
        .get(name)
        .map(|value| value.to_str().unwrap())
}

#[tokio::test]
async fn serves_index_html_with_the_isolation_headers() {
    let response = router()
        .oneshot(
            Request::get(format!("/t/token-for-{DOCUMENT_ID}/v/1/"))
                .header("host", format!("{DOCUMENT_ID}.artifacts.localhost:8086"))
                .header("sec-fetch-dest", "iframe")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(header(&response, "content-type"), Some("text/html"));
    assert_eq!(header(&response, "content-length"), Some("11"));
    assert_eq!(
        header(&response, "content-security-policy"),
        Some(EXPECTED_POLICY)
    );
    assert_eq!(header(&response, "x-content-type-options"), Some("nosniff"));
    assert_eq!(header(&response, "referrer-policy"), Some("no-referrer"));
    assert_eq!(
        header(&response, "cross-origin-resource-policy"),
        Some("same-origin")
    );
    assert_eq!(
        header(&response, "cache-control"),
        Some("private, max-age=31536000, immutable")
    );
    assert_eq!(header(&response, "set-cookie"), None);

    let body = response.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(body.as_ref(), b"<h1>Hi</h1>");
}

#[tokio::test]
async fn serves_a_scene_page_by_its_encoded_path() {
    let response = router()
        .oneshot(
            Request::get(format!(
                "/t/token-for-{DOCUMENT_ID}/v/1/scenes/empty%20state.html"
            ))
            .header("host", format!("{DOCUMENT_ID}.artifacts.localhost"))
            .body(Body::empty())
            .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(body.as_ref(), b"<p>Empty</p>");
}

#[tokio::test]
async fn answers_a_matching_entity_tag_with_not_modified() {
    let response = router()
        .oneshot(
            Request::get(format!("/t/token-for-{DOCUMENT_ID}/v/1/index.html"))
                .header("host", format!("{DOCUMENT_ID}.artifacts.localhost"))
                .header("if-none-match", format!("\"{PAGE_SHA}\""))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_MODIFIED);
    assert_eq!(
        header(&response, "content-security-policy"),
        Some(EXPECTED_POLICY)
    );
}

#[tokio::test]
async fn refuses_top_level_navigation() {
    let response = router()
        .oneshot(
            Request::get(format!("/t/token-for-{DOCUMENT_ID}/v/1/"))
                .header("host", format!("{DOCUMENT_ID}.artifacts.localhost"))
                .header("sec-fetch-dest", "document")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::FORBIDDEN);
    assert_eq!(header(&response, "cache-control"), Some("no-store"));
    assert_eq!(
        header(&response, "content-security-policy"),
        Some(EXPECTED_POLICY)
    );
}

#[tokio::test]
async fn refuses_a_token_for_another_artifact() {
    let response = router()
        .oneshot(
            Request::get(format!("/t/token-for-{OTHER_DOCUMENT_ID}/v/1/"))
                .header("host", format!("{DOCUMENT_ID}.artifacts.localhost"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::FORBIDDEN);

    // The token's own artifact has no such version either way: the host
    // decides which artifact is served.
    let response = router()
        .oneshot(
            Request::get(format!("/t/token-for-{DOCUMENT_ID}/v/1/"))
                .header("host", format!("{OTHER_DOCUMENT_ID}.artifacts.localhost"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn refuses_an_invalid_token() {
    let response = router()
        .oneshot(
            Request::get("/t/forged/v/1/")
                .header("host", format!("{DOCUMENT_ID}.artifacts.localhost"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn unknown_paths_and_versions_are_not_found() {
    for path in [
        format!("/t/token-for-{DOCUMENT_ID}/v/1/missing.html"),
        format!("/t/token-for-{DOCUMENT_ID}/v/2/"),
        format!("/t/token-for-{DOCUMENT_ID}/v/one/"),
        "/index.html".to_string(),
    ] {
        let response = router()
            .oneshot(
                Request::get(&path)
                    .header("host", format!("{DOCUMENT_ID}.artifacts.localhost"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::NOT_FOUND, "{path}");
    }
}

#[tokio::test]
async fn the_bare_content_host_names_no_artifact() {
    let response = router()
        .oneshot(
            Request::get(format!("/t/token-for-{DOCUMENT_ID}/v/1/"))
                .header("host", "artifacts.localhost:8086")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn dispatch_sends_only_artifact_hosts_to_the_content_router() {
    let origin = ContentOrigin {
        scheme: "http".to_string(),
        host: "artifacts.localhost".to_string(),
        port: Some(8086),
    };
    let api = Router::new().fallback(|| async { "api" });
    let content = Router::new().fallback(|| async { "content" });
    let app = dispatch_by_host(api, content, origin);

    for (host, expected) in [
        ("localhost:8086", "api"),
        ("dev-gateway.macro.com", "api"),
        ("evilartifacts.localhost", "api"),
        ("artifacts.localhost:8086", "content"),
        ("artifacts.localhost.:8086", "content"),
        (
            "0193f3a4-7d1e-7c2a-9f00-5a1b2c3d4e5f.artifacts.localhost.",
            "content",
        ),
        (
            "0193F3A4-7D1E-7C2A-9F00-5A1B2C3D4E5F.ARTIFACTS.LOCALHOST",
            "content",
        ),
    ] {
        let response = app
            .clone()
            .oneshot(
                Request::get("/documents")
                    .header("host", host)
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        let body = response.into_body().collect().await.unwrap().to_bytes();
        assert_eq!(body.as_ref(), expected.as_bytes(), "{host}");
    }
}

#[test]
fn recorded_paths_never_carry_the_view_token() {
    assert_eq!(
        redact_path("/t/eyJhbGciOiJIUzI1NiJ9.e30.signature/v/1/scenes/empty%20state.html"),
        "/t/<redacted>/v/1/scenes/empty%20state.html"
    );
    assert_eq!(
        redact_path("/t/eyJhbGciOiJIUzI1NiJ9.e30.signature/v/1/"),
        "/t/<redacted>/v/1/"
    );
    assert_eq!(
        redact_path("/t/eyJhbGciOiJIUzI1NiJ9.e30.signature"),
        "/t/<redacted>"
    );
    assert_eq!(redact_path("/favicon.ico"), "/favicon.ico");
}

// --- Negative tests: host, token, headers, paths -------------------------

#[tokio::test]
async fn hosts_that_do_not_name_one_artifact_serve_nothing() {
    let content_host = origin().host;
    for host in [
        String::new(),
        content_host.clone(),
        format!("{DOCUMENT_ID}.{content_host}.evil.test"),
        format!("{content_host}.evil.test"),
        format!("{DOCUMENT_ID}.evil.test"),
        format!("evil.{DOCUMENT_ID}.{content_host}"),
        format!("{DOCUMENT_ID}..{content_host}"),
        format!(".{content_host}"),
        format!("{DOCUMENT_ID}.{content_host}@evil.test"),
        format!("evil.test:80.{DOCUMENT_ID}.{content_host}"),
    ] {
        let response = get(&host, &format!("/t/token-for-{DOCUMENT_ID}/v/1/"), &[]).await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND, "{host:?}");
        assert_isolation_headers(&response, &host);
    }
}

#[tokio::test]
async fn a_host_label_that_is_not_a_document_serves_nothing() {
    for label in ["not-a-uuid", "0193f3a4", "%30", "a_b", "-"] {
        let response = get(
            &artifact_host(label),
            &format!("/t/token-for-{label}/v/1/"),
            &[],
        )
        .await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND, "{label}");
    }
}

#[tokio::test]
async fn the_host_is_matched_ignoring_case_and_port() {
    let host = artifact_host(DOCUMENT_ID);
    for host in [
        host.to_ascii_uppercase(),
        format!("{host}:8086"),
        format!("{host}:1"),
        format!("{host}."),
    ] {
        let response = get(&host, &format!("/t/token-for-{DOCUMENT_ID}/v/1/"), &[]).await;
        assert_eq!(response.status(), StatusCode::OK, "{host}");
    }

    // Case and port never let one artifact's token read another's.
    let other = artifact_host(OTHER_DOCUMENT_ID).to_ascii_uppercase();
    let response = get(
        &format!("{other}:8086"),
        &format!("/t/token-for-{DOCUMENT_ID}/v/1/"),
        &[],
    )
    .await;
    assert_eq!(response.status(), StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn dispatch_sends_look_alike_hosts_to_the_api() {
    let origin = origin();
    let content_host = origin.host.clone();
    let api = Router::new().fallback(|| async { "api" });
    let content = Router::new().fallback(|| async { "content" });
    let app = dispatch_by_host(api, content, origin);

    for host in [
        format!("{content_host}.evil.test"),
        format!("{DOCUMENT_ID}.{content_host}.evil.test"),
        format!("{DOCUMENT_ID}.{content_host}@evil.test"),
        format!("x{content_host}"),
        format!("evil.test:{content_host}"),
        format!("evil.test/{content_host}"),
        String::new(),
    ] {
        let mut request = Request::get("/documents");
        if !host.is_empty() {
            request = request.header("host", &host);
        }
        let response = app
            .clone()
            .oneshot(request.body(Body::empty()).unwrap())
            .await
            .unwrap();
        let body = response.into_body().collect().await.unwrap().to_bytes();
        assert_eq!(body.as_ref(), b"api", "{host:?}");
    }
}

#[tokio::test]
async fn a_token_is_only_read_from_the_path() {
    let host = artifact_host(DOCUMENT_ID);
    let token = format!("token-for-{DOCUMENT_ID}");
    for (name, value) in [
        ("authorization", format!("Bearer {token}")),
        ("cookie", format!("token={token}")),
        ("x-view-token", token.clone()),
    ] {
        let response = get(&host, "/v/1/index.html", &[(name, &value)]).await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND, "{name}");

        // A forged path token stays refused next to a valid credential header.
        let response = get(&host, "/t/forged/v/1/", &[(name, &value)]).await;
        assert_eq!(response.status(), StatusCode::FORBIDDEN, "{name}");
    }

    // The query string carries no token either.
    let response = get(&host, &format!("/v/1/index.html?token={token}"), &[]).await;
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn no_response_sets_cookies_or_repeats_credentials() {
    let host = artifact_host(DOCUMENT_ID);
    let credentials = [
        ("authorization", "Bearer viewer-api-credential"),
        ("cookie", "macro_session=viewer-session-cookie"),
    ];
    for (path, expected) in [
        (format!("/t/token-for-{DOCUMENT_ID}/v/1/"), StatusCode::OK),
        (
            format!("/t/token-for-{DOCUMENT_ID}/v/1/missing.html"),
            StatusCode::NOT_FOUND,
        ),
        ("/t/forged/v/1/".to_string(), StatusCode::FORBIDDEN),
    ] {
        let response = get(&host, &path, &credentials).await;
        assert_eq!(response.status(), expected, "{path}");
        assert_isolation_headers(&response, &path);
        for (name, value) in response.headers() {
            let value = value.to_str().unwrap();
            assert!(
                !value.contains("viewer-api-credential")
                    && !value.contains("viewer-session-cookie"),
                "{path}: {name} repeats a credential"
            );
        }
        let body = response.into_body().collect().await.unwrap().to_bytes();
        let body = String::from_utf8_lossy(&body);
        assert!(
            !body.contains("viewer-"),
            "{path}: body repeats a credential"
        );
    }
}

#[tokio::test]
async fn every_status_carries_the_security_headers() {
    let host = artifact_host(DOCUMENT_ID);
    let valid = format!("/t/token-for-{DOCUMENT_ID}/v/1/");

    let ok = get(&host, &valid, &[]).await;
    assert_eq!(ok.status(), StatusCode::OK);
    assert_isolation_headers(&ok, "200");

    let not_modified = get(
        &host,
        &valid,
        &[("if-none-match", &format!("\"{PAGE_SHA}\""))],
    )
    .await;
    assert_eq!(not_modified.status(), StatusCode::NOT_MODIFIED);
    assert_isolation_headers(&not_modified, "304");

    let navigation = get(&host, &valid, &[("sec-fetch-dest", "document")]).await;
    assert_eq!(navigation.status(), StatusCode::FORBIDDEN);
    assert_isolation_headers(&navigation, "403 navigation");

    for (label, path, status) in [
        ("403 token", "/t/forged/v/1/".to_string(), 403),
        ("404 file", format!("/t/token-for-{DOCUMENT_ID}/v/1/x"), 404),
        ("404 shape", "/".to_string(), 404),
    ] {
        let response = get(&host, &path, &[]).await;
        assert_eq!(response.status().as_u16(), status, "{label}");
        assert_isolation_headers(&response, label);
        assert_eq!(
            header(&response, "cache-control"),
            Some("no-store"),
            "{label}"
        );
    }

    for method in [
        Method::POST,
        Method::PUT,
        Method::DELETE,
        Method::PATCH,
        Method::OPTIONS,
    ] {
        let response = router()
            .oneshot(
                Request::builder()
                    .method(method.clone())
                    .uri(&valid)
                    .header("host", &host)
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(
            response.status(),
            StatusCode::METHOD_NOT_ALLOWED,
            "{method}"
        );
        assert_isolation_headers(&response, method.as_str());
    }
}

#[tokio::test]
async fn the_policy_blocks_embedding_and_exfiltration() {
    let response = get(
        &artifact_host(DOCUMENT_ID),
        &format!("/t/token-for-{DOCUMENT_ID}/v/1/"),
        &[],
    )
    .await;
    let policy = header(&response, "content-security-policy").unwrap();
    for directive in [
        "default-src 'self'",
        "connect-src 'self'",
        "form-action 'none'",
        "base-uri 'none'",
        "frame-ancestors https://macro.com tauri://localhost",
    ] {
        assert!(policy.contains(directive), "missing {directive}");
    }
    // No wildcard source and no network-capable fallback.
    assert!(!policy.contains(" * "));
    assert!(!policy.contains("connect-src *"));
    assert!(!policy.contains("http:"));
}

#[tokio::test]
async fn path_traversal_stays_inside_the_artifact() {
    let host = artifact_host(DOCUMENT_ID);
    for file in [
        "../index.html",
        "..%2findex.html",
        "%2e%2e/index.html",
        "%2e%2e%2findex.html",
        "%2E%2E%2Findex.html",
        "scenes/../index.html",
        "scenes%2f..%2findex.html",
        "./index.html",
        "%252e%252e%252findex.html",
        "..%5cindex.html",
        "..\\index.html",
        "%00index.html",
        "index.html%00.png",
        "/index.html",
        "%2findex.html",
        "../../../etc/passwd",
        "..%2f..%2f..%2fetc%2fpasswd",
        "..%2f0193f3a4-7d1e-7c2a-9f00-000000000002%2findex.html",
    ] {
        let response = get(
            &host,
            &format!("/t/token-for-{DOCUMENT_ID}/v/1/{file}"),
            &[],
        )
        .await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND, "{file}");
        assert_isolation_headers(&response, file);
    }
}

#[tokio::test]
async fn a_version_in_the_path_cannot_reach_another_artifacts_files() {
    // The other artifact has no versions at all: the host picks the artifact,
    // never the path, so even its own token finds nothing to serve.
    let response = get(
        &artifact_host(OTHER_DOCUMENT_ID),
        &format!("/t/token-for-{OTHER_DOCUMENT_ID}/v/1/index.html"),
        &[],
    )
    .await;
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
    assert_isolation_headers(&response, "other artifact");
}
