use super::*;
use jsonwebtoken::{EncodingKey, Header, encode};

fn binding() -> VcdOwnerBinding {
    binding_for("https://issuer.invalid")
}
fn binding_for(issuer: &str) -> VcdOwnerBinding {
    VcdOwnerBinding::parse(&serde_json::json!({
        "issuer":issuer, "audience":"vcd-project", "projectId":"vcd-project",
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

/// An operator-configured issuer replaces, never widens, the trusted issuer: the
/// worker's former default and the fixture issuer are both foreign to it.
#[tokio::test]
async fn overridden_issuer_keeps_the_issuer_check() {
    let operator = "https://auth.operator.invalid";
    let binding = binding_for(operator);
    let mut own = claims();
    own["iss"] = serde_json::json!(operator);
    assert!(binding.verify(&token(&own)).await.is_ok());
    for foreign in [
        "https://auth.servas.ai",
        "https://issuer.invalid",
        "https://auth.operator.invalid/",
    ] {
        let mut claims = claims();
        claims["iss"] = serde_json::json!(foreign);
        assert!(binding.verify(&token(&claims)).await.is_err(), "{foreign}");
    }
}

/// Switch from the old to a new issuer at the verifier. `voice_grant` calls
/// `verify` first and for first grant and renewal alike, so this is the acceptance
/// gate for both; it does not run `voice_grant` itself (that needs the full call
/// service and a database, not buildable in the offline test setup). A pod still
/// minting at the old issuer is refused once DSS holds the new binding.
#[tokio::test]
async fn issuer_switch_refuses_old_issuer_tokens_at_the_verifier() {
    let (old, new) = ("https://auth.servas.ai", "https://auth.operator.invalid");
    let (old_binding, new_binding) = (binding_for(old), binding_for(new));
    let mut old_token = claims();
    old_token["iss"] = serde_json::json!(old);
    let mut new_token = claims();
    new_token["iss"] = serde_json::json!(new);
    let (old_token, new_token) = (token(&old_token), token(&new_token));
    assert!(old_binding.verify(&old_token).await.is_ok());
    assert!(old_binding.verify(&new_token).await.is_err());
    assert!(new_binding.verify(&old_token).await.is_err());
    assert!(new_binding.verify(&new_token).await.is_ok());
}

#[test]
fn binding_without_https_issuer_is_refused() {
    for issuer in ["http://auth.operator.invalid", "auth.operator.invalid", ""] {
        let raw = serde_json::json!({
            "issuer":issuer, "audience":"vcd-project", "projectId":"vcd-project",
            "ownerSub":"approved-regular-owner", "target":"macro",
            "jwks":serde_json::from_str::<serde_json::Value>(include_str!("test-jwks.json")).unwrap()
        })
        .to_string();
        assert!(VcdOwnerBinding::parse(&raw).is_err(), "{issuer}");
    }
}
