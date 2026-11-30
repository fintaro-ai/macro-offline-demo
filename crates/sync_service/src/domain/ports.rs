use macro_user_id::user_id::MacroUserIdStr;

/// Answers which documents a user may view.
pub trait WakeupAccess: Send + Sync + 'static {
    type Err: Send;

    /// Return the given documents that the user may view.
    fn viewable_documents(
        &self,
        user_id: &MacroUserIdStr<'static>,
        document_ids: Vec<String>,
    ) -> impl Future<Output = Result<Vec<String>, Self::Err>> + Send;
}

pub trait SyncWakeupService: Send + Sync + 'static {
    /// Dispatch wakeups for the given documents and return the number accepted for dispatch.
    ///
    /// Implementations should not wait for sync-service responses.
    fn bulk_wakeup(&self, document_ids: Vec<String>) -> usize;
}
