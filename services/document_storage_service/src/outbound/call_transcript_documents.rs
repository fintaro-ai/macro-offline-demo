//! Saves a finished call's transcript as a markdown document its host owns,
//! in the host's "Call-Transkripte" folder. Nothing is shared: the host
//! shares the document or the folder when someone asks for it.

use std::collections::HashMap;
use std::fmt::Write as _;
use std::sync::Arc;

use call::domain::models::CallRecord;
use call::domain::ports::CallTranscriptDocuments;
use chrono::{DateTime, Utc};
use chrono_tz::Tz;
use documents_hex::domain::create::{
    DocumentCreator, MarkdownSubtype, NewDocumentMetadata, NewMarkdownTextDocument,
};
use documents_hex::domain::ports::create::{DocumentBytesUploadPort, DocumentCreationService};
use documents_hex::domain::ports::markdown::MarkdownInitializationPort;
use documents_hex::domain::ports::mentions::DocumentMentionTrackingPort;
use macro_user_id::user_id::MacroUserIdStr;
use model::project::request::CreateProjectRequest;
use model_owner::CreationPrincipal;
use projects_hex::domain::ports::ProjectService;
use sqlx::PgPool;
use uuid::Uuid;

#[cfg(test)]
mod test;

/// The root folder each host's transcripts are filed in.
const FOLDER_NAME: &str = "Call-Transkripte";

/// Namespace for the transcript document id derived from the call id, so a
/// call gets at most one document even when its completion runs twice.
/// Two calls of one host ending together can still create two folders; later
/// saves file into the oldest.
const DOCUMENT_ID_NAMESPACE: Uuid = uuid::uuid!("4f0a5f9e-7c1d-4b8e-9a51-2d6c3b7e8f10");

/// Times in the document are written in this zone.
const DOCUMENT_TIME_ZONE: Tz = chrono_tz::Europe::Vienna;

/// [`CallTranscriptDocuments`] over the document and project services.
pub struct CallTranscriptDocumentsAdapter<Svc, MarkdownInit, BytesUpload, MentionTracker, Projects>
{
    db: PgPool,
    creator: DocumentCreator<Svc, MarkdownInit, BytesUpload, MentionTracker>,
    projects: Arc<Projects>,
}

impl<Svc, MarkdownInit, BytesUpload, MentionTracker, Projects>
    CallTranscriptDocumentsAdapter<Svc, MarkdownInit, BytesUpload, MentionTracker, Projects>
{
    /// Create documents with `creator` and folders with `projects`.
    pub fn new(
        db: PgPool,
        creator: DocumentCreator<Svc, MarkdownInit, BytesUpload, MentionTracker>,
        projects: Arc<Projects>,
    ) -> Self {
        Self {
            db,
            creator,
            projects,
        }
    }
}

impl<Svc, MarkdownInit, BytesUpload, MentionTracker, Projects>
    CallTranscriptDocumentsAdapter<Svc, MarkdownInit, BytesUpload, MentionTracker, Projects>
where
    Projects: ProjectService,
{
    /// The host's transcript folder, created on first use.
    async fn folder(
        &self,
        principal: &CreationPrincipal,
        host: &str,
    ) -> Result<Uuid, rootcause::Report> {
        let existing = sqlx::query_scalar!(
            r#"
            SELECT id FROM "Project"
            WHERE "userId" = $1 AND name = $2 AND "parentId" IS NULL AND "deletedAt" IS NULL
            ORDER BY "createdAt"
            LIMIT 1
            "#,
            host,
            FOLDER_NAME,
        )
        .fetch_optional(&self.db)
        .await
        .map_err(|error| rootcause::report!("failed to look up the transcript folder: {error}"))?;
        let id = match existing {
            Some(id) => id,
            None => {
                self.projects
                    .create_project(
                        principal,
                        CreateProjectRequest {
                            name: FOLDER_NAME.to_owned(),
                            project_parent_id: None,
                        },
                    )
                    .await
                    .map_err(|error| {
                        rootcause::report!("failed to create the transcript folder: {error}")
                    })?
                    .id
            }
        };
        Uuid::parse_str(&id)
            .map_err(|error| rootcause::report!("transcript folder id is not a uuid: {error}"))
    }

    /// Display names for the call's account participants and speakers.
    async fn member_names(
        &self,
        record: &CallRecord,
    ) -> Result<HashMap<String, String>, rootcause::Report> {
        let mut ids: Vec<String> = record
            .participants
            .iter()
            .map(|participant| participant.user_id.clone())
            .chain(
                record
                    .transcript
                    .iter()
                    .map(|segment| segment.speaker_id.clone()),
            )
            .filter(|id| id.starts_with("macro|"))
            .collect();
        ids.sort();
        ids.dedup();
        let rows = sqlx::query!(
            r#"
            SELECT u.id,
                   COALESCE(i.first_name, u."firstName") AS first_name,
                   COALESCE(i.last_name, u."lastName") AS last_name,
                   u.name
            FROM "User" u
            LEFT JOIN macro_user_info i ON i.macro_user_id = u.macro_user_id
            WHERE u.id = ANY($1)
            "#,
            &ids,
        )
        .fetch_all(&self.db)
        .await
        .map_err(|error| rootcause::report!("failed to load speaker names: {error}"))?;
        Ok(rows
            .into_iter()
            .filter_map(|row| {
                let full = [row.first_name, row.last_name]
                    .into_iter()
                    .flatten()
                    .map(|part| part.trim().to_owned())
                    .filter(|part| !part.is_empty())
                    .collect::<Vec<_>>()
                    .join(" ");
                let name = Some(full)
                    .filter(|full| !full.is_empty())
                    .or(row.name.filter(|name| !name.trim().is_empty()))?;
                Some((row.id, name))
            })
            .collect())
    }
}

#[async_trait::async_trait]
impl<Svc, MarkdownInit, BytesUpload, MentionTracker, Projects> CallTranscriptDocuments
    for CallTranscriptDocumentsAdapter<Svc, MarkdownInit, BytesUpload, MentionTracker, Projects>
where
    Svc: DocumentCreationService + 'static,
    MarkdownInit: MarkdownInitializationPort + 'static,
    BytesUpload: DocumentBytesUploadPort + 'static,
    MentionTracker: DocumentMentionTrackingPort + 'static,
    Projects: ProjectService,
{
    async fn save(&self, record: &CallRecord) -> Result<(), rootcause::Report> {
        let document_id = transcript_document_id(record.call_id);
        let exists = sqlx::query_scalar!(
            r#"SELECT EXISTS(SELECT 1 FROM "Document" WHERE id = $1) AS "exists!""#,
            document_id.to_string(),
        )
        .fetch_one(&self.db)
        .await
        .map_err(|error| rootcause::report!("failed to check the transcript document: {error}"))?;
        if exists {
            return Ok(());
        }
        let host = MacroUserIdStr::try_from(record.created_by.clone())
            .map_err(|_| rootcause::report!("call host is not a user id"))?;
        let principal = CreationPrincipal::User(host);
        let names = speaker_names(record, self.member_names(record).await?);
        let folder = self.folder(&principal, &record.created_by).await?;
        let document = transcript_document(record, &names, DOCUMENT_TIME_ZONE);
        let metadata = NewDocumentMetadata::builder(document.title)
            .id(document_id)
            .project_id(folder)
            .build();
        self.creator
            .create_markdown_text(
                &principal,
                NewMarkdownTextDocument {
                    metadata,
                    markdown: document.markdown,
                    subtype: MarkdownSubtype::Note,
                },
            )
            .await
            .map_err(|error| {
                rootcause::report!("failed to create the transcript document: {error}")
            })?;
        tracing::info!(call_id = %record.call_id, %document_id, "saved call transcript document");
        Ok(())
    }
}

/// The one document id a call's transcript is saved under.
fn transcript_document_id(call_id: Uuid) -> Uuid {
    Uuid::new_v5(&DOCUMENT_ID_NAMESPACE, call_id.as_bytes())
}

/// Speaker names by speaker id: members from `members`, guests by the name
/// they joined with.
fn speaker_names(
    record: &CallRecord,
    mut members: HashMap<String, String>,
) -> HashMap<String, String> {
    for guest in &record.guests {
        members.insert(
            guest.id.to_string(),
            format!("{} (Gast)", guest.display_name),
        );
    }
    members
}

/// A transcript document's title and markdown body.
#[derive(Debug)]
struct TranscriptDocument {
    title: String,
    markdown: String,
}

/// Title, date, participants, summary, then the transcript with one
/// paragraph per uninterrupted turn, stamped with its offset into the call.
fn transcript_document(
    record: &CallRecord,
    names: &HashMap<String, String>,
    zone: Tz,
) -> TranscriptDocument {
    let started = record.started_at.with_timezone(&zone);
    let call_name = record
        .custom_name
        .as_deref()
        .map(str::trim)
        .filter(|name| !name.is_empty())
        .unwrap_or("Call");
    let title = format!("{call_name} · Transkript {}", started.format("%d.%m.%Y"));
    let name_of = |id: &str| -> String {
        names
            .get(id)
            .cloned()
            .unwrap_or_else(|| id.strip_prefix("macro|").unwrap_or(id).to_owned())
    };

    let mut markdown = String::new();
    let _ = writeln!(markdown, "# {call_name}\n");
    let mut when = format!("**Datum:** {}", started.format("%d.%m.%Y, %H:%M"));
    if let Some(ended) = record.ended_at {
        let _ = write!(when, "–{}", ended.with_timezone(&zone).format("%H:%M"));
    }
    if let Some(ms) = record.duration_ms {
        let _ = write!(when, " ({} min)", (ms + 59_999) / 60_000);
    }
    let _ = writeln!(markdown, "{when}  ");
    let mut participants: Vec<String> = record
        .participants
        .iter()
        .map(|participant| name_of(&participant.user_id))
        .chain(
            record
                .guests
                .iter()
                .map(|guest| name_of(&guest.id.to_string())),
        )
        .collect();
    let mut seen = std::collections::HashSet::new();
    participants.retain(|name| seen.insert(name.clone()));
    if !participants.is_empty() {
        let _ = writeln!(markdown, "**Teilnehmer:** {}", participants.join(", "));
    }

    if let Some(summary) = record
        .summary
        .as_deref()
        .filter(|summary| !summary.trim().is_empty())
    {
        let _ = writeln!(markdown, "\n## Zusammenfassung\n\n{}", summary.trim());
    }

    let anchor = record.recording_started_at.unwrap_or(record.started_at);
    let _ = writeln!(markdown, "\n## Transkript");
    let mut turn: Option<(&str, DateTime<Utc>, Vec<&str>)> = None;
    let flush = |markdown: &mut String, turn: Option<(&str, DateTime<Utc>, Vec<&str>)>| {
        if let Some((speaker, at, parts)) = turn {
            let _ = writeln!(
                markdown,
                "\n**[{}] {}:** {}",
                offset(anchor, at),
                name_of(speaker),
                parts.join(" ")
            );
        }
    };
    for segment in &record.transcript {
        let content = segment.content.trim();
        if content.is_empty() {
            continue;
        }
        match &mut turn {
            Some((speaker, _, parts)) if *speaker == segment.speaker_id => parts.push(content),
            _ => {
                flush(&mut markdown, turn.take());
                turn = Some((
                    segment.speaker_id.as_str(),
                    segment.started_at,
                    vec![content],
                ));
            }
        }
    }
    flush(&mut markdown, turn);
    TranscriptDocument { title, markdown }
}

/// `mm:ss`, or `h:mm:ss` past the first hour, from `anchor` to `at`.
fn offset(anchor: DateTime<Utc>, at: DateTime<Utc>) -> String {
    let seconds = (at - anchor).num_seconds().max(0);
    let (hours, minutes, seconds) = (seconds / 3600, seconds / 60 % 60, seconds % 60);
    if hours > 0 {
        format!("{hours}:{minutes:02}:{seconds:02}")
    } else {
        format!("{minutes:02}:{seconds:02}")
    }
}
