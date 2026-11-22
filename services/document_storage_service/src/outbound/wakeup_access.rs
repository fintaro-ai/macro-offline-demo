//! Document access for sync-service wakeups.

#[cfg(test)]
mod test;

use std::sync::Arc;

use entity_access::domain::{models::AccessError, ports::EntityAccessService};
use macro_user_id::user_id::MacroUserIdStr;
use sync_service_hex::domain::ports::WakeupAccess;

/// Answers wakeup access from the entity access service.
pub(crate) struct EntityWakeupAccess<Svc>(pub Arc<Svc>);

impl<Svc: EntityAccessService> WakeupAccess for EntityWakeupAccess<Svc> {
    type Err = AccessError;

    async fn viewable_documents(
        &self,
        user_id: &MacroUserIdStr<'static>,
        document_ids: Vec<String>,
    ) -> Result<Vec<String>, AccessError> {
        let receipts = self
            .0
            .generate_document_view_access_receipts(user_id, &document_ids)
            .await
            .inspect_err(|error| tracing::error!(?error, "failed to check wakeup access"))?;

        Ok(document_ids
            .into_iter()
            .filter(|document_id| receipts.contains_key(document_id))
            .collect())
    }
}
