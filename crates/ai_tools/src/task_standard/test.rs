use entity_access::domain::models::{AdminTeamRole, EntityAccessReceipt, MemberTeamRole};
use rootcause::Report;
use skills::domain::model::{SkillContent, SkillError, SkillMatchType, SkillSummary};
use teams::domain::task_standard::{TaskStandardError, TaskStandardSkill};

use super::*;

const TEAM: Uuid = Uuid::from_u128(1);
const SKILL: Uuid = Uuid::from_u128(2);

fn user() -> MacroUserIdStr<'static> {
    MacroUserIdStr::try_from_email("member@example.com").unwrap()
}

enum Team {
    Member,
    None,
    Fails,
}

impl UserTeams for Team {
    async fn user_team(&self, _user_id: &MacroUserIdStr<'_>) -> Result<Option<Uuid>, AccessError> {
        match self {
            Team::Member => Ok(Some(TEAM)),
            Team::None => Ok(None),
            Team::Fails => Err(AccessError::internal("database unavailable")),
        }
    }
}

enum Setting {
    Skill,
    None,
    Fails,
}

impl TaskStandardService for Setting {
    async fn task_standard(
        &self,
        _receipt: EntityAccessReceipt<MemberTeamRole>,
    ) -> Result<Option<TaskStandardSkill>, Report<TaskStandardError>> {
        panic!("unexpected task_standard call")
    }

    async fn set_task_standard(
        &self,
        _receipt: EntityAccessReceipt<AdminTeamRole>,
        _document_id: Option<Uuid>,
    ) -> Result<Option<TaskStandardSkill>, Report<TaskStandardError>> {
        panic!("unexpected set_task_standard call")
    }

    async fn task_standard_for_team(
        &self,
        team_id: &Uuid,
    ) -> Result<Option<TaskStandardSkill>, Report<TaskStandardError>> {
        assert_eq!(*team_id, TEAM);
        match self {
            Setting::Skill => Ok(Some(TaskStandardSkill {
                document_id: SKILL,
                name: "Stored name".to_string(),
            })),
            Setting::None => Ok(None),
            Setting::Fails => Err(Report::new(TaskStandardError::Storage)),
        }
    }
}

enum Skills {
    Readable,
    NotASkill,
}

impl SkillService for Skills {
    async fn read_skill(
        &self,
        _user_id: &MacroUserIdStr<'_>,
        document_id: Uuid,
    ) -> Result<SkillContent, SkillError> {
        match self {
            Skills::Readable => Ok(SkillContent {
                document_id,
                name: "Task standard".to_string(),
                content: "Every task names an owner.".to_string(),
            }),
            Skills::NotASkill => Err(SkillError::NotASkill),
        }
    }

    async fn search_skills(
        &self,
        _user_id: &MacroUserIdStr<'_>,
        _query: &str,
        _match_type: SkillMatchType,
    ) -> Result<Vec<SkillSummary>, SkillError> {
        panic!("unexpected search_skills call")
    }

    async fn list_skills(
        &self,
        _user_id: &MacroUserIdStr<'_>,
    ) -> Result<Vec<SkillSummary>, SkillError> {
        panic!("unexpected list_skills call")
    }

    async fn list_routable_skills(
        &self,
        _user_id: &MacroUserIdStr<'_>,
    ) -> Result<Vec<SkillSummary>, SkillError> {
        panic!("unexpected list_routable_skills call")
    }
}

async fn resolve(team: Team, setting: Setting, skills: Skills) -> Option<TaskStandard> {
    TeamTaskStandard::new(team, setting, Arc::new(skills))
        .task_standard(&user())
        .await
}

#[tokio::test]
async fn resolves_the_skill_with_the_users_access() {
    assert_eq!(
        resolve(Team::Member, Setting::Skill, Skills::Readable).await,
        Some(TaskStandard {
            document_id: SKILL,
            name: "Task standard".to_string(),
            markdown: "Every task names an owner.".to_string(),
        })
    );
}

#[tokio::test]
async fn every_missing_or_failing_step_resolves_to_none() {
    assert_eq!(
        resolve(Team::None, Setting::Skill, Skills::Readable).await,
        None
    );
    assert_eq!(
        resolve(Team::Fails, Setting::Skill, Skills::Readable).await,
        None
    );
    assert_eq!(
        resolve(Team::Member, Setting::None, Skills::Readable).await,
        None
    );
    assert_eq!(
        resolve(Team::Member, Setting::Fails, Skills::Readable).await,
        None
    );
    assert_eq!(
        resolve(Team::Member, Setting::Skill, Skills::NotASkill).await,
        None
    );
}
