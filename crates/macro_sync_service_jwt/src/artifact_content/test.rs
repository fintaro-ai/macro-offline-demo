use std::time::{SystemTime, UNIX_EPOCH};

use super::*;
use crate::{ISSUER, decode, encode, session::decode_surface};

const SECRET: &str = "artifact-content-test-secret";
const DOCUMENT_ID: &str = "0193f3a4-7d1e-7c2a-9f00-5a1b2c3d4e5f";

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_secs()
}

fn artifact_token() -> String {
    encode_artifact_content(
        &ArtifactContentClaims::new(DOCUMENT_ID.to_string(), now_secs()),
        SECRET,
    )
    .unwrap()
}

/// The page can decode its own token, so it carries no claim beyond these.
#[test]
fn an_artifact_content_token_names_no_viewer() {
    #[derive(serde::Deserialize)]
    #[serde(deny_unknown_fields)]
    #[expect(dead_code, reason = "deserialized only to reject unknown claims")]
    struct OnlyTheseClaims {
        document_id: String,
        exp: u64,
        iss: String,
        aud: String,
    }

    let mut validation = jsonwebtoken::Validation::new(jsonwebtoken::Algorithm::HS256);
    validation.set_issuer(&[ARTIFACT_CONTENT_ISSUER]);
    validation.set_audience(&[ARTIFACT_CONTENT_AUDIENCE]);
    jsonwebtoken::decode::<OnlyTheseClaims>(
        &artifact_token(),
        &jsonwebtoken::DecodingKey::from_secret(SECRET.as_bytes()),
        &validation,
    )
    .unwrap();
}

#[test]
fn an_artifact_content_token_verifies_for_its_document() {
    let claims = decode_artifact_content(&artifact_token(), SECRET).unwrap();

    assert_eq!(claims.document_id, DOCUMENT_ID);
    assert_eq!(claims.aud, "artifact-content");
    assert!(decode_artifact_content(&artifact_token(), "another-secret").is_err());
}

/// sync-service, the AI editing path and DSS decode document grants with
/// [`decode`]; none of them may accept a token a page can read from its URL.
#[test]
fn document_grant_decoders_reject_an_artifact_content_token() {
    let token = artifact_token();

    assert!(decode::<serde_json::Value>(&token, SECRET).is_err());
    assert!(decode_surface(&token, SECRET).is_err());

    // DSS `/documents/permissions_token/validate` decodes with this validation.
    let mut validation = jsonwebtoken::Validation::new(jsonwebtoken::Algorithm::HS256);
    validation.set_issuer(&[ISSUER]);
    assert!(
        jsonwebtoken::decode::<serde_json::Value>(
            &token,
            &jsonwebtoken::DecodingKey::from_secret(SECRET.as_bytes()),
            &validation,
        )
        .is_err()
    );
}

#[test]
fn a_document_grant_is_not_an_artifact_content_token() {
    let grant = encode(
        &serde_json::json!({
            "document_id": DOCUMENT_ID,
            "access_level": "owner",
            "exp": now_secs() + 3600,
            "iss": ISSUER,
        }),
        SECRET,
    )
    .unwrap();

    assert!(decode_artifact_content(grant.as_str(), SECRET).is_err());
}

/// Sign arbitrary claims the way DSS does, for tokens that differ from a
/// genuine artifact content token in one claim.
fn sign(claims: serde_json::Value, algorithm: jsonwebtoken::Algorithm) -> String {
    jsonwebtoken::encode(
        &jsonwebtoken::Header::new(algorithm),
        &claims,
        &jsonwebtoken::EncodingKey::from_secret(SECRET.as_bytes()),
    )
    .unwrap()
}

fn claims_with(overrides: serde_json::Value) -> serde_json::Value {
    let mut claims = serde_json::json!({
        "document_id": DOCUMENT_ID,
        "exp": now_secs() + 3600,
        "iss": ARTIFACT_CONTENT_ISSUER,
        "aud": ARTIFACT_CONTENT_AUDIENCE,
    });
    for (key, value) in overrides.as_object().unwrap() {
        if value.is_null() {
            claims.as_object_mut().unwrap().remove(key);
        } else {
            claims[key] = value.clone();
        }
    }
    claims
}

#[test]
fn a_hand_signed_genuine_token_verifies() {
    // Guards the helpers below: each rejection differs by one claim only.
    let token = sign(
        claims_with(serde_json::json!({})),
        jsonwebtoken::Algorithm::HS256,
    );
    assert!(decode_artifact_content(&token, SECRET).is_ok());
}

#[test]
fn an_expired_artifact_content_token_is_rejected() {
    let token = sign(
        claims_with(serde_json::json!({ "exp": now_secs() - 3600 })),
        jsonwebtoken::Algorithm::HS256,
    );
    assert!(decode_artifact_content(&token, SECRET).is_err());

    let claims = ArtifactContentClaims::new(DOCUMENT_ID.to_string(), now_secs() - 2 * 3600);
    let token = encode_artifact_content(&claims, SECRET).unwrap();
    assert!(decode_artifact_content(&token, SECRET).is_err());
}

#[test]
fn a_token_with_the_wrong_issuer_is_rejected() {
    for issuer in [
        serde_json::json!(ISSUER),
        serde_json::json!("document_storage_service/artifact_content/evil"),
        serde_json::json!(""),
        serde_json::Value::Null,
    ] {
        let token = sign(
            claims_with(serde_json::json!({ "iss": issuer })),
            jsonwebtoken::Algorithm::HS256,
        );
        assert!(decode_artifact_content(&token, SECRET).is_err(), "{issuer}");
    }
}

#[test]
fn a_token_with_the_wrong_audience_is_rejected() {
    for audience in [
        serde_json::json!("document"),
        serde_json::json!("Artifact-Content"),
        serde_json::json!(["document", "other"]),
        serde_json::json!(""),
        serde_json::Value::Null,
    ] {
        let token = sign(
            claims_with(serde_json::json!({ "aud": audience })),
            jsonwebtoken::Algorithm::HS256,
        );
        assert!(
            decode_artifact_content(&token, SECRET).is_err(),
            "{audience}"
        );
    }
}

#[test]
fn a_token_without_a_document_or_expiry_is_rejected() {
    for missing in ["document_id", "exp"] {
        let token = sign(
            claims_with(serde_json::json!({ missing: null })),
            jsonwebtoken::Algorithm::HS256,
        );
        assert!(
            decode_artifact_content(&token, SECRET).is_err(),
            "{missing}"
        );
    }
}

/// The token format has one version: HS256 with a matching signature.
#[test]
fn a_token_of_another_format_is_rejected() {
    let genuine = artifact_token();

    // Another algorithm, however well signed.
    for algorithm in [
        jsonwebtoken::Algorithm::HS384,
        jsonwebtoken::Algorithm::HS512,
    ] {
        let token = sign(claims_with(serde_json::json!({})), algorithm);
        assert!(
            decode_artifact_content(&token, SECRET).is_err(),
            "{algorithm:?}"
        );
    }

    // `alg: none` with no signature.
    use base64::Engine as _;
    let encode = |bytes: &[u8]| base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(bytes);
    let payload = encode(claims_with(serde_json::json!({})).to_string().as_bytes());
    let unsigned = format!("{}.{payload}.", encode(br#"{"alg":"none","typ":"JWT"}"#));
    assert!(decode_artifact_content(&unsigned, SECRET).is_err());

    // A tampered payload or signature, and garbage.
    let mut parts: Vec<&str> = genuine.split('.').collect();
    let other_payload = encode(
        claims_with(serde_json::json!({ "document_id": "0193f3a4-7d1e-7c2a-9f00-000000000002" }))
            .to_string()
            .as_bytes(),
    );
    parts[1] = &other_payload;
    assert!(decode_artifact_content(&parts.join("."), SECRET).is_err());
    assert!(decode_artifact_content(&format!("{genuine}x"), SECRET).is_err());
    for garbage in ["", "forged", "a.b.c", "..", "Bearer token"] {
        assert!(
            decode_artifact_content(garbage, SECRET).is_err(),
            "{garbage:?}"
        );
    }
}
