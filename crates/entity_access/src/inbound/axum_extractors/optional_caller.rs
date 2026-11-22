//! The caller of a route that also answers signed-out requests.

use macro_authorization::UserOrInternalServiceAuthorization;

use crate::domain::models::EntityAccessAuth;

/// Who to check access as. An internal service acts as the user it names, and
/// as itself only when it names none.
pub fn optional_caller_auth(
    authorization: Option<&UserOrInternalServiceAuthorization>,
) -> EntityAccessAuth {
    match authorization {
        None => EntityAccessAuth::Unauthenticated,
        Some(UserOrInternalServiceAuthorization::Internal(None)) => EntityAccessAuth::Internal,
        Some(
            UserOrInternalServiceAuthorization::User(user)
            | UserOrInternalServiceAuthorization::Internal(Some(user)),
        ) => EntityAccessAuth::Authenticated(user.macro_user_id.clone()),
    }
}
