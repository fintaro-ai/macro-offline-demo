use super::*;

#[test]
fn names_the_skill_and_tells_the_agent_to_read_it() {
    let line = render(&TaskStandardSkill {
        document_id: "0193e5b4-0000-7000-8000-000000000001".to_string(),
        name: "Task standard".to_string(),
    });

    assert!(line.contains("\"Task standard\""));
    assert!(line.contains("0193e5b4-0000-7000-8000-000000000001"));
    assert!(line.contains("ReadSkill"));
    assert_eq!(line.lines().count(), 1);
}
