use super::*;

fn contains_scope(scopes: &str, scope: &str) -> bool {
    scopes.split_ascii_whitespace().any(|value| value == scope)
}

fn has_calendar(scopes: &str) -> bool {
    calendar_events::domain::models::GOOGLE_CALENDAR_SCOPES
        .iter()
        .all(|scope| contains_scope(scopes, scope))
}

fn has_mailbox(scopes: &str) -> bool {
    GMAIL_SCOPES
        .iter()
        .all(|scope| contains_scope(scopes, scope))
}

/// A deployment with the Gmail mailbox and, as asked, the calendar scopes.
fn with_mailbox(calendar_enabled: bool) -> ConsentScopePolicy {
    ConsentScopePolicy {
        gmail_mailbox_enabled: true,
        calendar_enabled,
    }
}

fn requested(policy: ConsentScopePolicy, asking: ConsentScopes) -> String {
    gmail_authorization_scopes(policy, asking).unwrap()
}

#[test]
fn calendar_scopes_require_both_the_kill_switch_and_an_asking_caller() {
    assert!(has_calendar(&requested(
        with_mailbox(true),
        ConsentScopes::Calendar
    )));
    assert!(has_calendar(&requested(
        with_mailbox(true),
        ConsentScopes::GmailAndCalendar
    )));
    assert!(!has_calendar(&requested(
        with_mailbox(true),
        ConsentScopes::Gmail
    )));

    for asking in [ConsentScopes::Calendar, ConsentScopes::GmailAndCalendar] {
        assert!(
            !has_calendar(&requested(with_mailbox(false), asking)),
            "the kill switch must veto calendar for {asking:?}"
        );
    }
}

#[test]
fn a_calendar_upgrade_asks_for_calendar_alone() {
    let scopes = requested(with_mailbox(true), ConsentScopes::Calendar);

    assert!(
        !has_mailbox(&scopes),
        "an inbox that is already connected must not re-consent to mailbox access"
    );
    for identity_scope in IDENTITY_SCOPES.split_ascii_whitespace() {
        assert!(
            contains_scope(&scopes, identity_scope),
            "{identity_scope} is required for the callback to identify the account"
        );
    }
}

#[test]
fn every_other_consent_keeps_the_mailbox_scopes() {
    for (calendar_scope_enabled, asking) in [
        (true, ConsentScopes::Gmail),
        (true, ConsentScopes::GmailAndCalendar),
        (false, ConsentScopes::Gmail),
        (false, ConsentScopes::GmailAndCalendar),
        // A vetoed calendar upgrade falls back to the mailbox consent.
        (false, ConsentScopes::Calendar),
    ] {
        assert!(
            has_mailbox(&requested(with_mailbox(calendar_scope_enabled), asking)),
            "mailbox scopes must be requested for {asking:?} (calendar enabled: {calendar_scope_enabled})"
        );
    }
}

#[test]
fn authorization_url_requests_incremental_calendar_access() {
    let scopes = requested(with_mailbox(true), ConsentScopes::Calendar);
    let url = google_authorization_url(
        &Url::parse("https://accounts.google.com/o/oauth2/v2/auth").unwrap(),
        "client-id",
        "https://auth.example.com/oauth2/callback",
        &scopes,
        "state",
    );
    let params = url
        .query_pairs()
        .collect::<std::collections::HashMap<_, _>>();

    assert_eq!(
        params
            .get("include_granted_scopes")
            .map(|value| value.as_ref()),
        Some("true")
    );
    assert_eq!(
        params.get("access_type").map(|value| value.as_ref()),
        Some("offline")
    );
    assert_eq!(
        params.get("prompt").map(|value| value.as_ref()),
        Some("consent")
    );
    let granted = params.get("scope").unwrap();
    for calendar_scope in calendar_events::domain::models::GOOGLE_CALENDAR_SCOPES {
        assert!(
            granted
                .split_ascii_whitespace()
                .any(|scope| scope == calendar_scope)
        );
    }
}

#[test]
fn without_the_mailbox_every_consent_asks_for_login_and_calendar_exactly() {
    let policy = ConsentScopePolicy {
        gmail_mailbox_enabled: false,
        calendar_enabled: true,
    };
    let expected: std::collections::BTreeSet<&str> = [
        "openid",
        "email",
        "profile",
        "https://www.googleapis.com/auth/calendar.events",
        "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
    ]
    .into();

    for asking in [
        ConsentScopes::Gmail,
        ConsentScopes::GmailAndCalendar,
        ConsentScopes::Calendar,
    ] {
        let scopes = requested(policy, asking);
        let scopes: std::collections::BTreeSet<&str> = scopes.split_ascii_whitespace().collect();
        assert_eq!(scopes, expected, "consent for {asking:?}");
    }
}

#[test]
fn without_the_mailbox_or_calendar_no_consent_can_start() {
    let policy = ConsentScopePolicy {
        gmail_mailbox_enabled: false,
        calendar_enabled: false,
    };

    for asking in [
        ConsentScopes::Gmail,
        ConsentScopes::GmailAndCalendar,
        ConsentScopes::Calendar,
    ] {
        assert_eq!(gmail_authorization_scopes(policy, asking), None);
    }
}
