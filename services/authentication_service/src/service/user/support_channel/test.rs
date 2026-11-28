use super::*;

#[test]
fn support_requires_the_switch_and_at_least_one_valid_contact() {
    assert!(
        SignupSupportChannel::parse(false, Some("invalid"), None, None)
            .unwrap()
            .is_none()
    );
    assert!(
        SignupSupportChannel::parse(true, None, None, None)
            .unwrap()
            .is_none()
    );
    assert!(
        SignupSupportChannel::parse(true, Some(" , "), None, None)
            .unwrap()
            .is_none()
    );
    assert!(
        SignupSupportChannel::parse(true, Some("support@example.com,invalid"), None, None).is_err()
    );
}

#[test]
fn support_uses_upstream_name_and_welcome_when_blank() {
    let settings =
        SignupSupportChannel::parse(true, Some("support@example.com"), Some(" "), Some(" "))
            .unwrap()
            .unwrap();
    let owner = MacroUserIdStr::try_from_email("owner@example.com").unwrap();

    let (request, _) = settings.channel_request(&owner, false).unwrap();
    assert_eq!(request.name.as_deref(), Some("Macro Support x owner"));
    assert_eq!(
        settings.welcome,
        "Welcome! If you have a question or feedback, please share it here."
    );
}

#[test]
fn support_excludes_the_owner_and_uses_the_first_remaining_contact_as_sender() {
    let settings = SignupSupportChannel::parse(
        true,
        Some("OWNER@example.com, first@example.com, second@example.com, first@example.com"),
        None,
        Some("App Help · {user}"),
    )
    .unwrap()
    .unwrap();
    let owner = MacroUserIdStr::try_from_email("owner@example.com").unwrap();
    let first = MacroUserIdStr::try_from_email("first@example.com").unwrap();
    let second = MacroUserIdStr::try_from_email("second@example.com").unwrap();

    let (request, sender) = settings.channel_request(&owner, false).unwrap();
    assert_eq!(request.name.as_deref(), Some("App Help · owner"));
    assert!(matches!(request.channel_type, ChannelType::Private));
    assert_eq!(request.participants, HashSet::from([first.clone(), second]));
    assert_eq!(sender, &first);
}

#[test]
fn support_skips_agents_and_signups_without_a_remaining_contact() {
    let settings = SignupSupportChannel::parse(true, Some("support@example.com"), None, None)
        .unwrap()
        .unwrap();
    let support = MacroUserIdStr::try_from_email("support@example.com").unwrap();
    let agent = MacroUserIdStr::try_from_email("agent@example.com").unwrap();

    assert!(settings.channel_request(&support, false).is_none());
    assert!(settings.channel_request(&agent, true).is_none());
}
