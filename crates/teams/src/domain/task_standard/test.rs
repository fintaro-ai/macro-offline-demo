use std::sync::Mutex;

use macro_user_id::user_id::MacroUserIdStr;
use model_entity::EntityType;

use super::*;

const TEAM: Uuid = Uuid::from_u128(0x2222);
const SKILL: Uuid = Uuid::from_u128(0x5555);
const NOT_A_SKILL: Uuid = Uuid::from_u128(0x6666);

fn admin_receipt() -> EntityAccessReceipt<AdminTeamRole> {
    EntityAccessReceipt::dangerously_assert_authenticated_user(
        MacroUserIdStr::try_from_email("admin@example.com").unwrap(),
        &TEAM.to_string(),
        EntityType::Team,
    )
}

fn member_receipt() -> EntityAccessReceipt<MemberTeamRole> {
    EntityAccessReceipt::dangerously_assert_authenticated_user(
        MacroUserIdStr::try_from_email("member@example.com").unwrap(),
        &TEAM.to_string(),
        EntityType::Team,
    )
}

fn skill() -> TaskStandardSkill {
    TaskStandardSkill {
        document_id: SKILL,
        name: "Task standard".to_string(),
    }
}

#[derive(Default)]
struct FakeRepository {
    stored: Mutex<Option<Uuid>>,
    writes: Mutex<Vec<(Uuid, Option<Uuid>)>>,
    fail: bool,
}

impl TaskStandardRepository for FakeRepository {
    async fn task_skill(&self, _team_id: &Uuid) -> Result<Option<TaskStandardSkill>, Report> {
        if self.fail {
            return Err(rootcause::report!("database unavailable"));
        }
        Ok(self.stored.lock().unwrap().map(|_| skill()))
    }

    async fn skill_document(
        &self,
        document_id: &Uuid,
    ) -> Result<Option<TaskStandardSkill>, Report> {
        Ok((*document_id == SKILL).then(skill))
    }

    async fn set_task_skill(
        &self,
        team_id: &Uuid,
        document_id: Option<&Uuid>,
    ) -> Result<(), Report> {
        *self.stored.lock().unwrap() = document_id.copied();
        self.writes
            .lock()
            .unwrap()
            .push((*team_id, document_id.copied()));
        Ok(())
    }
}

#[tokio::test]
async fn admin_sets_a_skill_and_members_read_it() {
    let service = TaskStandardServiceImpl::new(FakeRepository::default());

    let set = service
        .set_task_standard(admin_receipt(), Some(SKILL))
        .await
        .unwrap();
    assert_eq!(set, Some(skill()));
    assert_eq!(
        service.task_standard(member_receipt()).await.unwrap(),
        Some(skill())
    );
    assert_eq!(
        *service.repository.writes.lock().unwrap(),
        vec![(TEAM, Some(SKILL))]
    );
}

#[tokio::test]
async fn a_document_that_is_not_a_skill_is_rejected_and_nothing_is_saved() {
    let service = TaskStandardServiceImpl::new(FakeRepository::default());

    let error = service
        .set_task_standard(admin_receipt(), Some(NOT_A_SKILL))
        .await
        .unwrap_err();

    assert_eq!(*error.current_context(), TaskStandardError::NotASkill);
    assert!(service.repository.writes.lock().unwrap().is_empty());
}

#[tokio::test]
async fn null_clears_the_task_standard() {
    let service = TaskStandardServiceImpl::new(FakeRepository::default());
    service
        .set_task_standard(admin_receipt(), Some(SKILL))
        .await
        .unwrap();

    let cleared = service
        .set_task_standard(admin_receipt(), None)
        .await
        .unwrap();

    assert_eq!(cleared, None);
    assert_eq!(service.task_standard(member_receipt()).await.unwrap(), None);
}

#[tokio::test]
async fn storage_failures_are_reported_as_storage_errors() {
    let service = TaskStandardServiceImpl::new(FakeRepository {
        fail: true,
        ..Default::default()
    });

    let error = service.task_standard_for_team(&TEAM).await.unwrap_err();

    assert_eq!(*error.current_context(), TaskStandardError::Storage);
}
