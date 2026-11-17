// All database adapters share this conversion, including the focused voice
// feature which does not compile call-record/team-share persistence.
impl From<sqlx::Error> for crate::domain::models::CallError {
    fn from(error: sqlx::Error) -> Self {
        Self::Internal(error.into())
    }
}
