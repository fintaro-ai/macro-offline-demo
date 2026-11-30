use super::{AgentSelector, InvalidAgentSelector, OwnAgent};
use uuid::Uuid;

#[test]
fn a_handle_parses_with_or_without_the_at_sign() {
    assert_eq!(
        AgentSelector::parse("watson"),
        Ok(AgentSelector::Handle("watson".to_owned()))
    );
    assert_eq!(
        AgentSelector::parse(" @Watson "),
        Ok(AgentSelector::Handle("Watson".to_owned()))
    );
}

#[test]
fn a_bot_id_parses_as_an_id() {
    let id = Uuid::parse_str("01a1d650-0d2e-79b7-934f-ba584f644fa8").unwrap();

    assert_eq!(
        AgentSelector::parse("01a1d650-0d2e-79b7-934f-ba584f644fa8"),
        Ok(AgentSelector::Id(id))
    );
}

#[test]
fn empty_overlong_and_spaced_selectors_are_refused() {
    assert_eq!(AgentSelector::parse(""), Err(InvalidAgentSelector::Empty));
    assert_eq!(
        AgentSelector::parse(" @ "),
        Err(InvalidAgentSelector::Empty)
    );
    assert_eq!(
        AgentSelector::parse(&"a".repeat(65)),
        Err(InvalidAgentSelector::TooLong)
    );
    assert_eq!(
        AgentSelector::parse("wat son"),
        Err(InvalidAgentSelector::InvalidCharacters)
    );
    assert_eq!(
        AgentSelector::parse("watson\n"),
        Ok(AgentSelector::Handle("watson".to_owned()))
    );
    assert_eq!(
        AgentSelector::parse("wat\u{0}son"),
        Err(InvalidAgentSelector::InvalidCharacters)
    );
}

#[test]
fn a_handle_names_an_agent_regardless_of_case_and_an_id_only_its_own() {
    let watson = Uuid::parse_str("01a1d650-0d2e-79b7-934f-ba584f644fa8").unwrap();
    let other = Uuid::parse_str("01a1bc93-f361-76ff-a3ad-1334f8b004d0").unwrap();

    let by_handle = AgentSelector::Handle("WATSON".to_owned());
    assert!(by_handle.names(watson, "watson"));
    assert!(!by_handle.names(watson, "watson-2"));

    let by_id = AgentSelector::Id(watson);
    assert!(by_id.names(watson, "anything"));
    assert!(!by_id.names(other, "watson"));
}

#[test]
fn only_a_single_match_is_found() {
    let watson = Uuid::parse_str("01a1d650-0d2e-79b7-934f-ba584f644fa8").unwrap();
    let other = Uuid::parse_str("01a1bc93-f361-76ff-a3ad-1334f8b004d0").unwrap();

    assert_eq!(OwnAgent::from_matches(&[]), OwnAgent::NotFound);
    assert_eq!(OwnAgent::from_matches(&[watson]), OwnAgent::Found(watson));
    assert_eq!(
        OwnAgent::from_matches(&[watson, other]),
        OwnAgent::Ambiguous
    );
}

#[test]
fn only_the_hyphenated_form_is_an_id() {
    assert_eq!(
        AgentSelector::parse("01a1d6500d2e79b7934fba584f644fa8"),
        Ok(AgentSelector::Handle(
            "01a1d6500d2e79b7934fba584f644fa8".to_owned()
        ))
    );
}
