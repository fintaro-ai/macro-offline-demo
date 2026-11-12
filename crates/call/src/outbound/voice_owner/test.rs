use super::*;
use jsonwebtoken::{EncodingKey, Header, encode};

fn binding() -> VcdOwnerBinding {
    VcdOwnerBinding::parse(&serde_json::json!({
        "issuer":"https://issuer.invalid", "audience":"vcd-project", "projectId":"vcd-project",
        "ownerSub":"approved-regular-owner", "target":"macro",
        "jwks":serde_json::from_str::<serde_json::Value>(include_str!("test-jwks.json")).unwrap()
    }).to_string()).unwrap()
}
fn claims() -> serde_json::Value {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_secs();
    serde_json::json!({"sub":"approved-regular-owner", "iss":"https://issuer.invalid",
        "aud":["vcd-project"], "exp":now + 60, "nbf":now - 1,
        "urn:zitadel:iam:org:project:vcd-project:roles":{"vc.user":{"org":"Synthetic"}}})
}
fn token(claims: &serde_json::Value) -> String {
    let mut header = Header::new(Algorithm::RS256);
    header.kid = Some("synthetic".into());
    // Reuse the repository's existing non-production signing fixture.
    let key = EncodingKey::from_rsa_pem(include_bytes!(
        "../s3_recording_storage/test_private_key.pem"
    ))
    .unwrap();
    encode(&header, claims, &key).unwrap()
}
#[tokio::test]
async fn verifies_regular_owner_signature_and_project_role() {
    assert!(binding().verify(&token(&claims())).await.is_ok());
}
#[tokio::test]
async fn rejects_foreign_owner_expiry_audience_issuer_and_missing_user_role() {
    for (key, value) in [
        ("sub", serde_json::json!("foreign-owner")),
        ("exp", serde_json::json!(1)),
        ("aud", serde_json::json!(["other-project"])),
        ("iss", serde_json::json!("https://other.invalid")),
        ("nbf", serde_json::json!(4_000_000_000_u64)),
        (
            "urn:zitadel:iam:org:project:vcd-project:roles",
            serde_json::json!({"vc.admin":{"org":"Synthetic"}}),
        ),
    ] {
        let mut claims = claims();
        claims[key] = value;
        assert!(binding().verify(&token(&claims)).await.is_err(), "{key}");
    }
    let mut invalid = token(&claims());
    invalid.push('x');
    assert!(binding().verify(&invalid).await.is_err());
}
