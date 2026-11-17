use super::*;
use crate::domain::task_standard::{NoTaskStandard, TaskStandard};
use crate::inbound::toolset::create_document::CreateDocumentResponse;

const SKILL: uuid::Uuid = uuid::Uuid::from_u128(7);

struct FixedTaskStandard;

#[async_trait::async_trait]
impl TaskStandardSource for FixedTaskStandard {
    async fn task_standard(&self, _user_id: &MacroUserIdStr<'_>) -> Option<TaskStandard> {
        Some(TaskStandard {
            document_id: SKILL,
            name: "Task standard".to_string(),
            markdown: "Every task names an owner.".to_string(),
        })
    }
}

fn user() -> MacroUserIdStr<'static> {
    MacroUserIdStr::try_from_email("user@example.com").unwrap()
}

#[tokio::test]
async fn no_team_standard_attaches_nothing() {
    assert_eq!(
        task_standard_note(&NoTaskStandard, &user(), TaskWrite::Created).await,
        None
    );
}

#[tokio::test]
async fn a_team_standard_is_attached_with_the_instruction() {
    let note = task_standard_note(&FixedTaskStandard, &user(), TaskWrite::Changed)
        .await
        .unwrap();

    assert_eq!(note.document_id, SKILL);
    assert_eq!(note.name, "Task standard");
    assert_eq!(note.markdown, "Every task names an owner.");
    assert_eq!(
        note.instruction,
        "Apply this team task standard to the task you just changed and fix the task if it does not comply."
    );
}

#[tokio::test]
async fn create_document_result_carries_the_standard_only_when_set() {
    let document_id = uuid::Uuid::from_u128(1);
    let without = CreateDocumentResponse {
        document_id,
        task_standard: None,
    };
    assert_eq!(
        serde_json::to_value(&without).unwrap(),
        serde_json::json!({ "documentId": document_id })
    );

    let with = CreateDocumentResponse {
        document_id,
        task_standard: task_standard_note(&FixedTaskStandard, &user(), TaskWrite::Created).await,
    };
    let value = serde_json::to_value(&with).unwrap();
    assert_eq!(value["taskStandard"]["documentId"], SKILL.to_string());
    assert_eq!(value["taskStandard"]["name"], "Task standard");
    assert_eq!(
        value["taskStandard"]["instruction"],
        "Apply this team task standard to the task you just created and fix the task if it does not comply."
    );
}
