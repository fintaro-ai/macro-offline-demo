use super::SecretString;

#[test]
fn debug_redacts_owned_cloned_and_deserialized_credentials() {
    let input = "synthetic-credential-canary";
    let secret = SecretString::from(input);
    let clone = secret.clone();
    let parsed: SecretString = serde_json::from_str(&format!("\"{input}\"")).unwrap();
    assert_eq!(clone.expose(), input);
    assert_eq!(parsed.expose(), input);
    for rendered in [
        format!("{secret:?}"),
        format!("{clone:#?}"),
        format!("{parsed:?}"),
    ] {
        assert_eq!(rendered, "SecretString([REDACTED])");
        assert!(!rendered.contains(input));
    }
}
