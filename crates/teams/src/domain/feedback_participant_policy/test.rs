use super::*;
use std::collections::HashSet;

const CUSTOMER_TEAM: Uuid = Uuid::from_u128(1);
const OPERATOR_TEAM: Uuid = Uuid::from_u128(2);
const OTHER_TEAM: Uuid = Uuid::from_u128(3);
const FEEDBACK: Uuid = Uuid::from_u128(4);
const REGULAR: Uuid = Uuid::from_u128(5);

#[derive(Debug)]
struct Teams;

impl FeedbackParticipantRepository for Teams {
    async fn feedback_teams(&self, channels: &[Uuid]) -> anyhow::Result<Vec<Uuid>> {
        Ok(channels
            .iter()
            .filter(|&&channel| channel == FEEDBACK)
            .map(|_| CUSTOMER_TEAM)
            .collect())
    }

    async fn team_accounts(
        &self,
        users: &[String],
    ) -> anyhow::Result<(HashMap<String, TeamAccount>, ParticipantPolicyPermit)> {
        let accounts = [
            ("customer", CUSTOMER_TEAM, false),
            ("customer-agent", CUSTOMER_TEAM, true),
            ("operator", OPERATOR_TEAM, false),
            ("support", OPERATOR_TEAM, false),
            ("operator-agent", OPERATOR_TEAM, true),
            ("other", OTHER_TEAM, false),
        ]
        .into_iter()
        .filter_map(|(name, team_id, is_agent)| {
            let id = user(name).as_ref().to_owned();
            users
                .contains(&id)
                .then_some((id, TeamAccount { team_id, is_agent }))
        })
        .collect();
        Ok((accounts, ParticipantPolicyPermit::default()))
    }
}

fn user(name: &str) -> MacroUserIdStr<'static> {
    MacroUserIdStr::try_from_email(&format!("{name}@example.com")).unwrap()
}

#[tokio::test]
async fn feedback_admission_uses_current_team_and_principal_type() {
    let policy = FeedbackParticipantPolicy::new(Teams, Some("operator@example.com"));
    for (name, add_allowed, join_allowed) in [
        ("customer", true, true),
        ("support", true, true),
        ("operator-agent", true, false),
        ("customer-agent", false, false),
        ("other", false, false),
        ("no-team", false, false),
    ] {
        let user = user(name);
        let add = policy
            .check(
                &[FEEDBACK],
                ParticipantChange::AddUsers(&HashSet::from([user.clone()])),
            )
            .await;
        let join = policy
            .check(&[FEEDBACK], ParticipantChange::JoinUser(&user))
            .await;
        assert_eq!(
            add.is_ok(),
            add_allowed,
            "manual admission for {name}: {add:?}"
        );
        assert_eq!(
            join.is_ok(),
            join_allowed,
            "join or approval for {name}: {join:?}"
        );
        if !add_allowed {
            assert!(matches!(add, Err(ParticipantPolicyError::Forbidden(_))));
        }
        if !join_allowed {
            assert!(matches!(join, Err(ParticipantPolicyError::Forbidden(_))));
        }
    }

    let mixed = HashSet::from([user("customer"), user("other")]);
    assert!(matches!(
        policy
            .check(&[FEEDBACK], ParticipantChange::AddUsers(&mixed))
            .await,
        Err(ParticipantPolicyError::Forbidden(_))
    ));
}

#[tokio::test]
async fn feedback_removal_protects_operator_members_and_allows_self_removal() {
    let policy = FeedbackParticipantPolicy::new(Teams, Some("operator@example.com"));
    for (actor, target, allowed) in [
        ("customer", "operator", false),
        ("customer", "operator-agent", false),
        ("operator", "operator-agent", true),
        ("operator", "customer", true),
        ("operator-agent", "operator-agent", true),
        ("customer", "customer", true),
    ] {
        let targets = [user(target).as_ref().to_owned()];
        let result = policy
            .check(
                &[FEEDBACK],
                ParticipantChange::Remove {
                    actor: &user(actor),
                    targets: &targets,
                },
            )
            .await;
        assert_eq!(
            result.is_ok(),
            allowed,
            "{actor} removing {target}: {result:?}"
        );
        if !allowed {
            assert!(matches!(result, Err(ParticipantPolicyError::Forbidden(_))));
        }
    }
}

#[tokio::test]
async fn feedback_refuses_bots_and_lifecycle_changes_even_without_contacts() {
    let policy = FeedbackParticipantPolicy::new(Teams, None);
    for change in [ParticipantChange::AddBot, ParticipantChange::ModifyChannel] {
        assert!(matches!(
            policy.check(&[REGULAR, FEEDBACK], change).await,
            Err(ParticipantPolicyError::Forbidden(_))
        ));
    }
    for change in [ParticipantChange::AddBot, ParticipantChange::ModifyChannel] {
        assert!(policy.check(&[REGULAR], change).await.is_ok());
    }
    assert!(policy.manages_membership(FEEDBACK).await.unwrap());
    assert!(!policy.manages_membership(REGULAR).await.unwrap());
}

#[tokio::test]
async fn unresolved_operator_team_never_grants_support_membership() {
    for contacts in [None, Some("operator@example.com, other@example.com")] {
        let policy = FeedbackParticipantPolicy::new(Teams, contacts);
        assert!(matches!(
            policy
                .check(
                    &[FEEDBACK],
                    ParticipantChange::AddUsers(&HashSet::from([user("support")]))
                )
                .await,
            Err(ParticipantPolicyError::Forbidden(_))
        ));
        assert!(
            policy
                .check(
                    &[FEEDBACK],
                    ParticipantChange::AddUsers(&HashSet::from([user("customer")]))
                )
                .await
                .is_ok()
        );
    }
}
