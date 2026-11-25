use super::*;

fn keys() -> AnalyticsIdKeys {
    AnalyticsIdKeys::new("u", "t")
}

#[test]
fn ids_off_means_no_id_and_no_team() {
    let event = UsageEvent::new("team_join", Some("macro|a@example.com")).team(Some("team-1"));
    let p = pseudonyms(&event, &keys(), false, false);
    assert_eq!(
        p,
        Pseudonyms {
            id: None,
            team: None
        }
    );
}

#[test]
fn objection_means_no_id_and_no_team() {
    let event = UsageEvent::new("team_join", Some("macro|a@example.com")).team(Some("team-1"));
    let p = pseudonyms(&event, &keys(), true, true);
    assert_eq!(
        p,
        Pseudonyms {
            id: None,
            team: None
        }
    );
    let data = data(&event, Environment::Production, &p, false);
    assert!(!data.contains_key("team"));
}

#[test]
fn ids_on_hashes_both() {
    let event = UsageEvent::new("team_join", Some("macro|a@example.com")).team(Some("team-1"));
    let p = pseudonyms(&event, &keys(), true, false);
    assert_eq!(p.id.as_deref().map(str::len), Some(32));
    assert_eq!(p.team.as_deref().map(str::len), Some(64));
}

#[test]
fn payload_data_never_holds_plaintext_ids() {
    let event = UsageEvent::new("team_join", Some("macro|a@example.com"))
        .team(Some("team-1"))
        .client(UsageClient::Web)
        .detail(UsageDetail::Plan(UsagePlan::Team));
    let p = pseudonyms(&event, &keys(), true, false);
    let data = serde_json::to_string(&data(&event, Environment::Local, &p, false)).unwrap();
    let all = format!("{data}{}", p.id.unwrap());
    assert!(!all.contains("a@example.com"));
    assert!(!all.contains("team-1"));
    assert!(data.contains(r#""plan":"team""#));
    assert!(data.contains(r#""client":"web""#));
    assert!(data.contains(r#""intern":false"#));
    assert!(data.contains(r#""env":"local""#));
}

#[test]
fn internal_is_decided_by_the_domain_list() {
    let domains = vec!["example.test".to_owned()];
    assert!(is_internal(Some("macro|a@Example.test"), &domains));
    assert!(!is_internal(Some("macro|a@example.com"), &domains));
    assert!(!is_internal(Some("macro|a@sub.example.test"), &domains));
    assert!(!is_internal(None, &domains));
    assert!(!is_internal(Some("a@example.test"), &[]));
}
