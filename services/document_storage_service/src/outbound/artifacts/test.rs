use super::*;

#[test]
fn a_minted_view_token_verifies_for_its_document_only_with_the_secret() {
    let tokens = ArtifactContentViewTokens::new("artifact-test-secret");

    let minted = tokens.mint("0193f3a4-7d1e-7c2a-9f00-5a1b2c3d4e5f").unwrap();

    assert_eq!(
        tokens.verify(&minted.token),
        Some(VerifiedToken {
            document_id: "0193f3a4-7d1e-7c2a-9f00-5a1b2c3d4e5f".to_string(),
        })
    );
    assert_eq!(
        ArtifactContentViewTokens::new("another-secret").verify(&minted.token),
        None
    );
    assert_eq!(tokens.verify("not-a-token"), None);
}

/// A page can read the token from its URL; sync-service and DSS must not
/// accept it as a document grant.
#[test]
fn a_view_token_is_not_a_document_grant() {
    let tokens = ArtifactContentViewTokens::new("artifact-test-secret");
    let minted = tokens.mint("0193f3a4-7d1e-7c2a-9f00-5a1b2c3d4e5f").unwrap();

    let as_grant =
        macro_sync_service_jwt::decode::<serde_json::Value>(&minted.token, "artifact-test-secret");
    assert!(as_grant.is_err());
}

/// DSS `/documents/permissions_token/validate` decodes with the document
/// grant issuer into `DocumentPermissionsToken`; a view token must fail there.
#[test]
fn a_view_token_fails_the_permissions_token_validation() {
    let tokens = ArtifactContentViewTokens::new("artifact-test-secret");
    let minted = tokens.mint("0193f3a4-7d1e-7c2a-9f00-5a1b2c3d4e5f").unwrap();

    let mut validation = jsonwebtoken::Validation::new(jsonwebtoken::Algorithm::HS256);
    validation.set_issuer(&[macro_sync_service_jwt::ISSUER]);
    let decoded = jsonwebtoken::decode::<model::document::DocumentPermissionsToken>(
        &minted.token,
        &jsonwebtoken::DecodingKey::from_secret(b"artifact-test-secret"),
        &validation,
    );
    assert!(decoded.is_err());
}

/// Surface grants (sync-service sessions) share the secret too.
#[test]
fn a_view_token_is_not_a_surface_grant() {
    let tokens = ArtifactContentViewTokens::new("artifact-test-secret");
    let minted = tokens.mint("0193f3a4-7d1e-7c2a-9f00-5a1b2c3d4e5f").unwrap();

    assert!(
        macro_sync_service_jwt::session::decode_surface(&minted.token, "artifact-test-secret")
            .is_err()
    );
}

/// The content router must not accept a grant a document consumer accepts.
#[test]
fn a_document_grant_is_not_a_view_token() {
    let tokens = ArtifactContentViewTokens::new("artifact-test-secret");
    let now = u64::try_from(chrono::Utc::now().timestamp()).unwrap();
    let grant = macro_sync_service_jwt::encode(
        &serde_json::json!({
            "document_id": "0193f3a4-7d1e-7c2a-9f00-5a1b2c3d4e5f",
            "access_level": "owner",
            "exp": now + 3600,
            "iss": macro_sync_service_jwt::ISSUER,
        }),
        "artifact-test-secret",
    )
    .unwrap();

    assert_eq!(tokens.verify(grant.as_str()), None);
}

#[test]
fn an_expired_view_token_is_refused() {
    let tokens = ArtifactContentViewTokens::new("artifact-test-secret");
    let now = u64::try_from(chrono::Utc::now().timestamp()).unwrap();
    let expired = encode_artifact_content(
        &ArtifactContentClaims::new(
            "0193f3a4-7d1e-7c2a-9f00-5a1b2c3d4e5f".to_string(),
            now - 2 * 3600,
        ),
        "artifact-test-secret",
    )
    .unwrap();

    assert_eq!(tokens.verify(&expired), None);
}
