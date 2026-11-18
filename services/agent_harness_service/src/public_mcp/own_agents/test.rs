use super::own_agent;
use bot_id::BotId;
use bots::domain::models::{Bot, BotKind, BotOwner};
use chrono::Utc;
use mcp_auth_proxy::domain::agent_selector::{AgentSelector, OwnAgent};
use uuid::Uuid;

const OWNER: &str = "macro|owner@example.com";

fn agent(id: &str, handle: &str, owner: Option<BotOwner>, deleted: bool) -> Bot {
    let now = Utc::now();
    Bot {
        id: BotId::new_from_uuid(Uuid::parse_str(id).unwrap()),
        kind: BotKind::Owned,
        owner,
        name: "Assistant".to_string(),
        handle: handle.to_string(),
        description: None,
        avatar_url: None,
        created_by: Some(OWNER.to_string()),
        created_at: now,
        updated_at: now,
        deleted_at: deleted.then_some(now),
        has_agent: true,
    }
}

fn owned_by(user_id: &str) -> Option<BotOwner> {
    Some(BotOwner::User {
        user_id: user_id.to_string(),
    })
}

#[test]
fn a_handle_finds_the_users_own_live_agent() {
    let agents = [
        agent(
            "01a1d642-36d1-7ce2-a522-e27d625c2795",
            "assistant",
            owned_by(OWNER),
            true,
        ),
        agent(
            "01a1d650-0d2e-79b7-934f-ba584f644fa8",
            "assistant",
            owned_by(OWNER),
            false,
        ),
        agent(
            "01a1bc93-f361-76ff-a3ad-1334f8b004d0",
            "helper",
            owned_by(OWNER),
            false,
        ),
    ];

    assert_eq!(
        own_agent(
            OWNER,
            &AgentSelector::Handle("Assistant".to_string()),
            &agents
        ),
        OwnAgent::Found(Uuid::parse_str("01a1d650-0d2e-79b7-934f-ba584f644fa8").unwrap())
    );
}

#[test]
fn team_and_other_users_agents_are_never_found() {
    let agents = [
        agent(
            "01a1d626-edba-738e-93b2-8242fb1c99f4",
            "assistant",
            Some(BotOwner::Team {
                team_id: Uuid::parse_str("01a1a31e-bb28-7c1e-af52-30403c164833").unwrap(),
            }),
            false,
        ),
        agent(
            "01a1d1a5-63a0-7d2a-b473-146342c9bb12",
            "assistant",
            owned_by("macro|someone-else@example.com"),
            false,
        ),
    ];

    assert_eq!(
        own_agent(
            OWNER,
            &AgentSelector::Handle("assistant".to_string()),
            &agents
        ),
        OwnAgent::NotFound
    );
    assert_eq!(
        own_agent(
            OWNER,
            &AgentSelector::Id(Uuid::parse_str("01a1d1a5-63a0-7d2a-b473-146342c9bb12").unwrap()),
            &agents
        ),
        OwnAgent::NotFound
    );
}

#[test]
fn two_own_agents_with_one_handle_are_ambiguous_but_each_id_is_found() {
    let agents = [
        agent(
            "01a1d642-36d1-7ce2-a522-e27d625c2795",
            "assistant",
            owned_by(OWNER),
            false,
        ),
        agent(
            "01a1d650-0d2e-79b7-934f-ba584f644fa8",
            "assistant",
            owned_by(OWNER),
            false,
        ),
    ];

    assert_eq!(
        own_agent(
            OWNER,
            &AgentSelector::Handle("assistant".to_string()),
            &agents
        ),
        OwnAgent::Ambiguous
    );
    assert_eq!(
        own_agent(
            OWNER,
            &AgentSelector::Id(Uuid::parse_str("01a1d642-36d1-7ce2-a522-e27d625c2795").unwrap()),
            &agents
        ),
        OwnAgent::Found(Uuid::parse_str("01a1d642-36d1-7ce2-a522-e27d625c2795").unwrap())
    );
}
