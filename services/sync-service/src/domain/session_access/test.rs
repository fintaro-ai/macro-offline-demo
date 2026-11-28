use super::*;
use macro_sync_service_jwt::session::SessionKind;

fn claims(level: AccessLevel) -> AuthToken {
    AuthToken {
        agent_correlation_id: None,
        user_id: Some("user".into()),
        document_id: "document".into(),
        access_level: level,
        actor: None,
        bot_scope: None,
        session_kind: SessionKind::Document,
        expires_at: None,
    }
}

fn known(level: Option<AccessLevel>) -> CurrentAccess {
    CurrentAccess::Known {
        document_id: "document".into(),
        principal: Principal::of(&claims(AccessLevel::View)),
        level,
        checked_at: 100,
    }
}

#[test]
fn a_grant_has_the_lower_level_and_a_bounded_lifetime() {
    use AccessLevel::{Comment, Edit, Owner, View};
    for (signed, current, expected) in [
        (Edit, View, View),
        (View, Owner, View),
        (Comment, Comment, Comment),
        (Owner, Edit, Edit),
    ] {
        let granted = known(Some(current)).grant(claims(signed)).unwrap();
        assert_eq!(granted.access_level, expected);
        assert_eq!(granted.expires_at, Some(100 + GRANT_SECS));
    }
}

#[test]
fn an_unknown_level_is_not_the_same_as_no_access() {
    let edit = || claims(AccessLevel::Edit);
    assert_eq!(
        known(None).grant(edit()).unwrap_err(),
        AccessCheckError::Denied
    );
    assert_eq!(
        CurrentAccess::Unavailable.grant(edit()).unwrap_err(),
        AccessCheckError::Unavailable
    );
    for other in [
        AuthToken {
            document_id: "other".into(),
            ..edit()
        },
        AuthToken {
            user_id: None,
            ..edit()
        },
        AuthToken {
            actor: Some("bot".into()),
            ..edit()
        },
        AuthToken {
            bot_scope: Some("team".into()),
            ..edit()
        },
    ] {
        assert_eq!(
            known(Some(AccessLevel::Edit)).grant(other).unwrap_err(),
            AccessCheckError::Unavailable
        );
    }
}

#[test]
fn refresh_extends_only_undiminished_sessions() {
    use AccessLevel::{Edit, Owner, View};
    assert_eq!(
        refreshed_expiry(&Edit, Some(&Edit), 5),
        Some(5 + GRANT_SECS)
    );
    assert_eq!(
        refreshed_expiry(&Edit, Some(&Owner), 5),
        Some(5 + GRANT_SECS)
    );
    assert_eq!(refreshed_expiry(&Edit, Some(&View), 5), None);
    assert_eq!(refreshed_expiry(&View, None, 5), None);
}

#[test]
fn schedule_spaces_checks() {
    let mut schedule = CheckSchedule::default();
    assert!(schedule.refresh_due(0));
    schedule.refreshed(100);
    assert!(!schedule.refresh_due(100 + CHECK_INTERVAL_SECS - 1));
    assert!(schedule.refresh_due(100 + CHECK_INTERVAL_SECS));
}
