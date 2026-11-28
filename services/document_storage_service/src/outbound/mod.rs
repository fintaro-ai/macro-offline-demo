//! Outbound adapters owned by document storage service composition.

pub mod access_requests;
pub mod agent_dm_authorizer;
pub mod artifacts;
pub mod call_transcript_documents;
pub mod canvas_images;
pub mod docx_export;
pub mod entity_mutation;
pub mod filed_items;
pub mod passwords_access;
pub mod saved_view_changes;
pub mod stream_contacts;
pub(crate) mod usage_analytics;
pub(crate) mod wakeup_access;
