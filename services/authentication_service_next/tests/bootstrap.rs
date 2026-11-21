//! Exercise the actual composition root; adapter errors must never escape to stderr.
use std::process::Command;

fn configured_process() -> Command {
    let mut command = Command::new(env!("CARGO_BIN_EXE_authentication_service_next"));
    command.env_clear().envs([
        ("ZITADEL_CLIENT_AUTH_METHOD", "none"),
        ("ZITADEL_CLIENT_ID", "synthetic-client"),
        ("ZITADEL_PROJECT_ID", "synthetic-project"),
        (
            "ZITADEL_PROJECT_AUDIENCES",
            r#"["synthetic-client","synthetic-project"]"#,
        ),
        ("ZITADEL_ORGANIZATION_ID", "synthetic-org"),
        (
            "AUTH_NEXT_CALLBACK_URL",
            "https://macro-test.servas.ai/auth/oauth/redirect",
        ),
        ("AUTH_NEXT_FRONTEND_URL", "https://macro-test.servas.ai"),
        (
            "AUTH_NEXT_POST_LOGOUT_URL",
            "https://macro-test.servas.ai/app/login",
        ),
        (
            "AUTH_NEXT_MACRO_SIGNING_KEY",
            "synthetic-signing-credential-canary-at-least-32",
        ),
        (
            "AUTH_NEXT_MACRO_TENANT_ID",
            "11111111-1111-4111-8111-111111111111",
        ),
        (
            "DATABASE_URL",
            "postgres://synthetic:database-credential-canary@localhost:invalid/database",
        ),
    ]);
    command
}

#[test]
fn malformed_database_configuration_reports_only_the_typed_phase() {
    let output = configured_process().output().unwrap();
    assert!(!output.status.success());
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert!(stderr.contains("auth_next_database_connection_failed"));
    assert!(!stderr.contains("credential-canary"));
    assert!(!stderr.contains("postgres://"));
    assert!(!stderr.contains("invalid port"));
}

#[test]
fn invalid_lifecycle_key_path_does_not_escape_into_startup_diagnostics() {
    let output = configured_process()
        .env("AUTH_NEXT_LIFECYCLE_ENABLED", "true")
        .env(
            "AUTH_NEXT_LIFECYCLE_KEY_FILE",
            "/missing/credential-canary/key.json",
        )
        .output()
        .unwrap();
    assert!(!output.status.success());
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert!(stderr.contains("auth_next_lifecycle_configuration_failed"));
    assert!(!stderr.contains("credential-canary"));
    assert!(!stderr.contains("key.json"));
}

#[test]
fn rejected_client_secret_is_not_formatted_during_configuration_failure() {
    let output = configured_process()
        .env("ZITADEL_CLIENT_SECRET", "provider-credential-canary")
        .output()
        .unwrap();
    assert!(!output.status.success());
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert!(stderr.contains("auth_next_configuration_failed"));
    assert!(!stderr.contains("credential-canary"));
}
