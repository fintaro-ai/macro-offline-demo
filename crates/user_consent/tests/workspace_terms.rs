//! Integration tests for versioned terms evidence.

#![cfg(feature = "postgres")]

use macro_db_migrator::MACRO_DB_MIGRATIONS;
use macro_user_id::user_id::MacroUserIdStr;
use sqlx::PgPool;
use user_consent::domain::{
    analytics_id::AnalyticsIdKey,
    models::UserConsentError,
    service::UserConsentServiceImpl,
    terms::{
        AcceptWorkspaceTerms, TermsClient, TermsSource, WorkspaceTermsRepo, WorkspaceTermsService,
    },
};
use user_consent::outbound::pg_user_consent_repo::PgUserConsentRepo;

const TERMS_VERSION: &str = "2026-11-26";

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(path = "../fixtures", scripts("terms_users"))
)]
async fn terms_acceptance_is_versioned_account_scoped_and_idempotent(pool: PgPool) {
    let repo = PgUserConsentRepo::new(pool);
    let service = UserConsentServiceImpl::new(repo.clone(), AnalyticsIdKey::new("test").unwrap())
        .with_workspace_terms_version(Some(TERMS_VERSION.into()));
    let new_user = MacroUserIdStr::parse_from_str("macro|new@example.com").unwrap();
    let existing_user = MacroUserIdStr::parse_from_str("macro|existing@example.com").unwrap();

    assert!(
        !service
            .workspace_terms_status(&new_user)
            .await
            .unwrap()
            .accepted
    );

    repo.append_terms_acceptance(
        &existing_user,
        &AcceptWorkspaceTerms {
            expected_user_id: existing_user.as_ref().into(),
            text_version: "2026-11-25".into(),
            app_version: "1.0".into(),
            client: TermsClient::Desktop,
            source: TermsSource::Registrierung,
        },
    )
    .await
    .unwrap();

    let stale = service
        .accept_workspace_terms(
            &new_user,
            AcceptWorkspaceTerms {
                expected_user_id: new_user.as_ref().into(),
                text_version: "2026-11-25".into(),
                app_version: "1.0".into(),
                client: TermsClient::Web,
                source: TermsSource::Dialog,
            },
        )
        .await;
    assert!(matches!(stale, Err(UserConsentError::Invalid(_))));
    assert!(
        service
            .terms_acceptance(&new_user, "2026-11-25")
            .await
            .unwrap()
            .is_none()
    );
    assert!(
        !service
            .workspace_terms_status(&existing_user)
            .await
            .unwrap()
            .accepted
    );

    let acceptance = |user: &MacroUserIdStr<'_>| AcceptWorkspaceTerms {
        expected_user_id: user.as_ref().into(),
        text_version: TERMS_VERSION.into(),
        app_version: "1.0".into(),
        client: TermsClient::Web,
        source: TermsSource::Dialog,
    };
    let (first, retried) = tokio::join!(
        service.accept_workspace_terms(&new_user, acceptance(&new_user)),
        service.accept_workspace_terms(&new_user, acceptance(&new_user)),
    );
    assert!(first.unwrap().accepted);
    assert!(retried.unwrap().accepted);
    let proof = service
        .terms_acceptance(&new_user, TERMS_VERSION)
        .await
        .unwrap()
        .unwrap();
    assert_eq!(proof.client, "web");

    let mut other_client = acceptance(&new_user);
    other_client.client = TermsClient::Desktop;
    service
        .accept_workspace_terms(&new_user, other_client)
        .await
        .unwrap();
    assert_eq!(
        service
            .terms_acceptance(&new_user, TERMS_VERSION)
            .await
            .unwrap(),
        Some(proof)
    );

    assert!(
        !service
            .workspace_terms_status(&existing_user)
            .await
            .unwrap()
            .accepted
    );
    assert!(matches!(
        service
            .accept_workspace_terms(&existing_user, acceptance(&new_user))
            .await,
        Err(UserConsentError::Invalid(_))
    ));
    assert!(
        !service
            .workspace_terms_status(&existing_user)
            .await
            .unwrap()
            .accepted
    );
    assert!(
        service
            .accept_workspace_terms(&existing_user, acceptance(&existing_user))
            .await
            .unwrap()
            .accepted
    );
    assert!(
        service
            .workspace_terms_status(&new_user)
            .await
            .unwrap()
            .accepted
    );
    assert_eq!(
        service
            .terms_acceptance(&existing_user, "2026-11-25")
            .await
            .unwrap()
            .unwrap()
            .client,
        "desktop"
    );
}
