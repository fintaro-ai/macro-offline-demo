use bot_id::BotId;
use macro_authorization::{
    BotAuthentication, BotScope, CredentialOrigin, MacroAuthorization, MacroUserAuthentication,
};
use macro_user_id::user_id::MacroUserIdStr;
use models_permissions::share_permission::access_level::AccessLevel;
use uuid::Uuid;

use super::{document_token, token_identity};

const SECRET: &str = "document-token-secret";

#[test]
fn bot_tokens_keep_the_actor_without_inventing_a_user() {
    let bot_id = BotId::new_from_uuid(Uuid::from_u128(42));
    let bot = BotAuthentication {
        bot_id,
        token_id: Uuid::nil(),
        bot_scope: BotScope::Team,
        team_id: Some(Uuid::from_u128(7)),
        acting_user: None,
    };

    assert_eq!(
        token_identity(Some(&MacroAuthorization::Bot(bot))),
        Ok((None, Some(bot_id.into_storage_id().to_string())))
    );
}

#[test]
fn anonymous_and_identityless_internal_tokens_have_no_identity_claims() {
    assert_eq!(token_identity(None), Ok((None, None)));
    assert_eq!(
        token_identity(Some(&MacroAuthorization::Internal(None))),
        Ok((None, None))
    );
}

#[test]
fn bot_tokens_keep_the_scope_they_were_authorized_in() {
    for (bot_scope, expected) in [(BotScope::Team, "team"), (BotScope::User, "user")] {
        let acting_user = MacroUserAuthentication {
            origin: CredentialOrigin::Bot,
            agent_id: None,
            agent_via: None,
            routine_id: None,
            macro_user_id: MacroUserIdStr::try_from("macro|user@example.com".to_string()).unwrap(),
            user_context: Default::default(),
        };
        let bot = MacroAuthorization::Bot(BotAuthentication {
            bot_id: BotId::new_from_uuid(Uuid::from_u128(42)),
            token_id: Uuid::nil(),
            bot_scope,
            team_id: Some(Uuid::from_u128(7)),
            acting_user: Some(acting_user),
        });
        let token = document_token(Some(&bot), "doc".into(), AccessLevel::Edit, SECRET).unwrap();
        let claims: serde_json::Value =
            macro_sync_service_jwt::decode(token.as_str(), SECRET).unwrap();
        assert_eq!(claims["bot_scope"], expected);
    }
}
