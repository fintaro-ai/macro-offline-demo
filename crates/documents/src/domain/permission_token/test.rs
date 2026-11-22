use bot_id::{BotId, MACRO_AI_BOT_ID, NonSystemBotId};
use macro_user_id::user_id::MacroUserIdStr;
use model_owner::CreationPrincipal;
use models_permissions::share_permission::access_level::AccessLevel;
use uuid::Uuid;

use super::{decode_permission_token, encode_principal_permission_token};

const SECRET: &str = "creation-token-secret";

fn user() -> MacroUserIdStr<'static> {
    MacroUserIdStr::try_from("macro|user@macro.com".to_string()).expect("valid user id")
}

fn identity_claims(principal: &CreationPrincipal) -> (Option<String>, Option<String>) {
    let token = encode_principal_permission_token(
        principal,
        None,
        "doc-1".to_string(),
        AccessLevel::Edit,
        SECRET,
    )
    .expect("token should encode");
    let claims = decode_permission_token(&token, SECRET).expect("token should decode");
    assert_eq!(claims.document_id, "doc-1");
    assert_eq!(claims.access_level, AccessLevel::Edit);
    (
        claims.user_id.map(|user| user.as_ref().to_string()),
        claims.actor,
    )
}

#[test]
fn user_token_names_the_user_without_an_actor() {
    assert_eq!(
        identity_claims(&CreationPrincipal::User(user())),
        (Some("macro|user@macro.com".to_string()), None),
    );
}

#[test]
fn bot_for_user_token_names_the_user_and_the_bot_actor() {
    let principal = CreationPrincipal::BotForUser {
        bot: MACRO_AI_BOT_ID,
        user: user(),
    };
    assert_eq!(
        identity_claims(&principal),
        (
            Some("macro|user@macro.com".to_string()),
            Some("bot|00000000-0000-0000-0000-00000000a1a1".to_string()),
        ),
    );
}

#[test]
fn team_bot_token_names_the_bot_actor_without_a_user() {
    let principal = CreationPrincipal::TeamBot {
        bot: NonSystemBotId::new(BotId::TEST_A).expect("test bot is not a system bot"),
        team: Uuid::from_u128(7),
    };
    assert_eq!(
        identity_claims(&principal),
        (
            None,
            Some("bot|00000000-0000-0000-0000-00000000b07a".to_string()),
        ),
    );
}

#[tokio::test]
async fn signed_document_grant_retains_invocation_attribution() {
    let id = Uuid::now_v7();
    let principal = CreationPrincipal::BotForUser {
        bot: MACRO_AI_BOT_ID,
        user: user(),
    };
    let token = agent_correlation::context::scope(Some(id), async {
        encode_principal_permission_token(
            &principal,
            None,
            "doc-fixture".into(),
            AccessLevel::Edit,
            SECRET,
        )
        .unwrap()
    })
    .await;
    assert_eq!(
        decode_permission_token(&token, SECRET)
            .unwrap()
            .agent_correlation_id,
        Some(id)
    );
    assert!(decode_permission_token(&token, "wrong-fixture-key").is_err());
    let ordinary = encode_principal_permission_token(
        &principal,
        None,
        "doc-fixture".into(),
        AccessLevel::Edit,
        SECRET,
    )
    .unwrap();
    assert_eq!(
        decode_permission_token(&ordinary, SECRET)
            .unwrap()
            .agent_correlation_id,
        None
    );
}

#[test]
fn a_principal_token_names_only_the_scope_it_is_given() {
    let principal = CreationPrincipal::BotForUser {
        bot: BotId::TEST_A,
        user: user(),
    };
    for (given, named) in [
        (None, serde_json::Value::Null),
        (Some(super::BotTokenScope::User), serde_json::json!("user")),
        (Some(super::BotTokenScope::Team), serde_json::json!("team")),
        (
            Some(super::BotTokenScope::Agent),
            serde_json::json!("agent"),
        ),
    ] {
        let token = encode_principal_permission_token(
            &principal,
            given,
            "doc-1".to_string(),
            AccessLevel::Edit,
            SECRET,
        )
        .expect("token should encode");
        let claims: serde_json::Value =
            macro_sync_service_jwt::decode(token.as_str(), SECRET).expect("token should decode");
        assert_eq!(claims["bot_scope"], named);
    }
}

#[test]
fn a_receipt_token_names_the_scope_the_access_was_resolved_in() {
    use entity_access::domain::models::{
        BotReceiptScope, EditAccessLevel, Entity, EntityAccessReceipt, EntityPermission, EntityType,
    };
    let entity = || Entity {
        entity_id: "doc-1".to_string(),
        entity_type: EntityType::Document,
    };
    let permission = || EntityPermission::AccessLevel {
        access_level: AccessLevel::Edit,
    };
    let bot = |scope| {
        EntityAccessReceipt::<EditAccessLevel>::try_new_bot(
            BotId::TEST_A.into_storage_id(),
            scope,
            entity(),
            permission(),
        )
        .expect("receipt should be valid")
    };
    let cases = [
        (
            bot(BotReceiptScope::User {
                acting_user: user(),
            }),
            serde_json::json!("user"),
        ),
        (
            bot(BotReceiptScope::Team {
                team_id: Uuid::from_u128(7),
            }),
            serde_json::json!("team"),
        ),
        (
            EntityAccessReceipt::try_new_authenticated_user(user(), entity(), permission())
                .expect("receipt should be valid"),
            serde_json::Value::Null,
        ),
    ];
    for (receipt, expected) in cases {
        let token = super::encode_receipt_permission_token(&receipt, AccessLevel::Edit, SECRET)
            .expect("token should encode");
        let claims: serde_json::Value =
            macro_sync_service_jwt::decode(token.as_str(), SECRET).expect("token should decode");
        assert_eq!(claims["bot_scope"], expected);
    }
}
