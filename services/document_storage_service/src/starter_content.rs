use anyhow::{Context, ensure};
use serde::Deserialize;
use system_properties::PriorityOption;

/// Stable guide key shared by initialization and lookup.
pub(crate) const HOW_TO_GUIDE_ID_KEY: &str = "Macro how to guide";

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct StarterDocument {
    pub name: String,
    pub markdown: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct StarterContent {
    pub guide: StarterDocument,
    intro_task: StarterDocument,
    advanced_task: StarterDocument,
    example_task: Option<StarterDocument>,
}

impl StarterContent {
    pub(crate) fn parse(value: Option<&str>) -> anyhow::Result<Self> {
        let Some(value) = value.map(str::trim).filter(|value| !value.is_empty()) else {
            return Ok(Self::default());
        };
        let content: Self =
            serde_json::from_str(value).context("invalid STARTER_DOCUMENTS_JSON")?;
        for document in content
            .tasks()
            .into_iter()
            .flatten()
            .chain([&content.guide])
        {
            ensure!(
                !document.name.trim().is_empty() && !document.markdown.trim().is_empty(),
                "STARTER_DOCUMENTS_JSON documents require a title and Markdown"
            );
            if content.example_task.is_none() {
                ensure!(
                    !document.markdown.contains("HOW_WE_USE_TASKS_ID")
                        && !document.markdown.contains("HOW_WE_USE_TASKS_NAME"),
                    "STARTER_DOCUMENTS_JSON references a missing example_task"
                );
            }
        }
        Ok(content)
    }

    pub(crate) fn tasks(&self) -> [Option<&StarterDocument>; 3] {
        [
            Some(&self.intro_task),
            Some(&self.advanced_task),
            self.example_task.as_ref(),
        ]
    }
}

impl Default for StarterContent {
    fn default() -> Self {
        Self {
            guide: StarterDocument {
                name: HOW_TO_GUIDE_ID_KEY.into(),
                markdown: include_str!("api/documents/template/macro_how_to_guide.md").into(),
            },
            intro_task: StarterDocument {
                name: STARTER_TASKS[0].id_key.into(),
                markdown: include_str!("api/documents/template/learn_about_tasks.md").into(),
            },
            advanced_task: StarterDocument {
                name: STARTER_TASKS[1].id_key.into(),
                markdown: include_str!("api/documents/template/advanced_task_features.md").into(),
            },
            example_task: Some(StarterDocument {
                name: STARTER_TASKS[2].id_key.into(),
                markdown: include_str!("api/documents/template/how_we_use_tasks.md").into(),
            }),
        }
    }
}

pub(crate) struct StarterTask {
    /// Keep the ID key stable even when the operator changes the display title.
    pub id_key: &'static str,
    pub id_placeholder: &'static str,
    pub name_placeholder: &'static str,
    pub priority: PriorityOption,
}

pub(crate) const STARTER_TASKS: [StarterTask; 3] = [
    StarterTask {
        id_key: "Intro to tasks",
        id_placeholder: "LEARN_ABOUT_TASKS_ID",
        name_placeholder: "LEARN_ABOUT_TASKS_NAME",
        priority: PriorityOption::High,
    },
    StarterTask {
        id_key: "Advanced task features",
        id_placeholder: "ADVANCED_TASK_FEATURES_ID",
        name_placeholder: "ADVANCED_TASK_FEATURES_NAME",
        priority: PriorityOption::Medium,
    },
    StarterTask {
        id_key: "How we use tasks at Macro",
        id_placeholder: "HOW_WE_USE_TASKS_ID",
        name_placeholder: "HOW_WE_USE_TASKS_NAME",
        priority: PriorityOption::Low,
    },
];
