//! The interface language stored in Macro, read for dictation.

use crate::domain::{LanguageHint, LanguagePreferences};
use macro_user_id::user_id::MacroUserIdStr;
use sqlx::PgPool;

/// Reads `"User".language`, else the language of the user's team. A user
/// belongs to at most one team (`team_user_user_id_unique`).
pub struct PgLanguagePreferences {
    pool: PgPool,
}

impl PgLanguagePreferences {
    /// Read preferences from the Macro database.
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl LanguagePreferences for PgLanguagePreferences {
    #[tracing::instrument(name = "dictation.language_preference", skip_all)]
    async fn language(&self, user: &MacroUserIdStr<'static>) -> Option<LanguageHint> {
        let tag = sqlx::query_scalar!(
            r#"
            SELECT COALESCE(u.language, t.language) AS "language"
            FROM "User" u
            LEFT JOIN team_user tu ON tu.user_id = u.id
            LEFT JOIN team t ON t.id = tu.team_id
            WHERE u.id = $1
            "#,
            user.as_ref(),
        )
        .fetch_optional(&self.pool)
        .await
        .inspect_err(|error| tracing::warn!(%error, "dictation language lookup failed"))
        .ok()
        .flatten()
        .flatten();
        tag.as_deref().and_then(LanguageHint::from_bcp47)
    }
}
