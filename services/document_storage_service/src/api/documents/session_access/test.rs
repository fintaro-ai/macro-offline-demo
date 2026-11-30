use super::*;
use serde_json::{Value, json};
use std::time::{Duration, Instant};

const OWNER: &str = "macro|owner@example.com";
const MEMBER: &str = "macro|member@example.com";
const STRANGER: &str = "macro|stranger@example.com";
const BOT: &str = "bot|01952cbd-76ad-7a65-9c21-020304050607";
const TEAM: Uuid = Uuid::from_u128(7);

#[derive(Default)]
struct Source {
    document: Option<DocumentRow>,
    parent: Option<Entity<'static>>,
    member: Option<AccessLevel>,
    public: Option<AccessLevel>,
    bot: Option<AccessLevel>,
    active_bot: Option<ActiveBot>,
    team_member: bool,
    failing: Option<&'static str>,
    hanging: Option<&'static str>,
    document_hangs: bool,
}

impl AccessSource for Source {
    async fn document(&self, _: &str) -> anyhow::Result<Option<DocumentRow>> {
        if self.document_hangs {
            std::future::pending::<()>().await;
        }
        Ok(self.document.clone())
    }

    async fn surface_parent(&self, _: &str) -> anyhow::Result<Option<Entity<'static>>> {
        Ok(self.parent.clone())
    }

    async fn document_level(
        &self,
        _: &str,
        user: Option<&MacroUserIdStr<'static>>,
    ) -> anyhow::Result<Option<AccessLevel>> {
        let user = user.map(|user| user.as_ref());
        if self.hanging.is_some() && user == self.hanging {
            std::future::pending::<()>().await;
        }
        anyhow::ensure!(
            self.failing.is_none() || user != self.failing,
            "unavailable"
        );
        Ok(match user {
            Some(MEMBER) => self.member.max(self.public),
            _ => self.public,
        })
    }

    async fn active_bot(&self, _: BotId) -> anyhow::Result<Option<ActiveBot>> {
        Ok(self.active_bot.clone())
    }

    async fn team_member(&self, _: &MacroUserIdStr<'static>, team: Uuid) -> anyhow::Result<bool> {
        Ok(self.team_member && team == TEAM)
    }

    async fn team_bot_level(
        &self,
        _: &str,
        _: BotId,
        team: Uuid,
    ) -> anyhow::Result<Option<AccessLevel>> {
        Ok(self.bot.filter(|_| team == TEAM))
    }

    async fn parent_permission(
        &self,
        _: &Entity<'static>,
        user: &MacroUserIdStr<'static>,
    ) -> anyhow::Result<Option<EntityPermission>> {
        anyhow::ensure!(self.failing != Some(user.as_ref()), "unavailable");
        Ok(self
            .member
            .filter(|_| user.as_ref() == MEMBER)
            .map(|access_level| EntityPermission::AccessLevel { access_level }))
    }
}

fn document(deleted: bool) -> Option<DocumentRow> {
    Some(DocumentRow {
        owner: Owner::from_principal_str(OWNER).unwrap(),
        deleted,
    })
}

async fn answers(source: &Source, principals: Value) -> anyhow::Result<Value> {
    let principals: Vec<Principal> = serde_json::from_value(principals)?;
    let access_levels = session_access(source, "id", &principals).await?;
    Ok(serde_json::to_value(SessionAccessResponse { access_levels })?["access_levels"].take())
}

async fn levels(source: &Source) -> Value {
    let principals = json!([
        { "user_id": OWNER },
        { "user_id": MEMBER },
        { "user_id": MEMBER, "actor": BOT, "bot_scope": "agent" },
        { "user_id": STRANGER },
        { "actor": BOT },
        {},
        { "user_id": "not a user" },
        { "actor": "not a bot" },
    ]);
    answers(source, principals).await.unwrap()
}

async fn bot_level(source: &Source, user: Option<&str>, scope: Option<&str>) -> Value {
    let mut principal = json!({ "actor": BOT });
    if let Some(user) = user {
        principal["user_id"] = json!(user);
    }
    if let Some(scope) = scope {
        principal["bot_scope"] = json!(scope);
    }
    answers(source, json!([principal])).await.unwrap()[0].take()
}

fn team_bot(member: Option<AccessLevel>, bot: Option<AccessLevel>) -> Source {
    Source {
        document: document(false),
        member,
        bot,
        active_bot: Some(ActiveBot::Team(TEAM)),
        team_member: true,
        ..Source::default()
    }
}

#[tokio::test]
async fn document_sessions_follow_document_access() {
    use AccessLevel::{Comment, Edit, View};
    let mut source = team_bot(Some(Edit), Some(Comment));
    assert_eq!(
        levels(&source).await,
        json!(["owner", "edit", "edit", null, "comment", null, null, null])
    );

    source.public = Some(View);
    source.member = None;
    source.bot = None;
    assert_eq!(
        levels(&source).await,
        json!(["owner", "view", "view", "view", null, "view", null, null])
    );
}

#[tokio::test]
async fn deleted_documents_are_for_owners_only() {
    let mut source = Source {
        document: document(true),
        public: Some(AccessLevel::View),
        ..team_bot(Some(AccessLevel::Owner), Some(AccessLevel::Edit))
    };
    assert_eq!(
        levels(&source).await,
        json!(["owner", null, null, null, null, null, null, null])
    );
    source.bot = Some(AccessLevel::Owner);
    assert_eq!(
        levels(&source).await,
        json!(["owner", null, null, null, "owner", null, null, null])
    );
    for scope in [None, Some("team")] {
        source.bot = Some(AccessLevel::Edit);
        assert_eq!(bot_level(&source, Some(OWNER), scope).await, Value::Null);
    }
}

#[tokio::test]
async fn team_scope_follows_the_bot_and_not_its_acting_user() {
    use AccessLevel::{Edit, View};
    for (member, bot, expected) in [
        (Some(Edit), None, json!(null)),
        (Some(Edit), Some(View), json!("view")),
        (None, Some(Edit), json!("edit")),
        (Some(View), Some(Edit), json!("edit")),
    ] {
        let source = team_bot(member, bot);
        assert_eq!(
            bot_level(&source, Some(MEMBER), Some("team")).await,
            expected
        );
    }
}

#[tokio::test]
async fn user_scope_follows_the_acting_user() {
    use AccessLevel::{Edit, View};
    for (member, bot, expected) in [
        (Some(Edit), None, json!("edit")),
        (None, Some(Edit), json!(null)),
        (Some(View), Some(Edit), json!("view")),
    ] {
        let source = team_bot(member, bot);
        assert_eq!(
            bot_level(&source, Some(MEMBER), Some("user")).await,
            expected
        );
    }
}

#[tokio::test]
async fn a_bot_acts_only_while_it_exists() {
    let source = Source {
        active_bot: None,
        ..team_bot(Some(AccessLevel::Edit), Some(AccessLevel::Edit))
    };
    for scope in [None, Some("team"), Some("user"), Some("agent")] {
        for user in [None, Some(MEMBER), Some(OWNER)] {
            assert_eq!(
                bot_level(&source, user, scope).await,
                Value::Null,
                "{scope:?}"
            );
        }
    }
}

#[tokio::test]
async fn a_bot_acts_only_for_users_it_may_act_for() {
    let mut source = team_bot(Some(AccessLevel::Edit), Some(AccessLevel::Edit));
    source.team_member = false;
    for scope in [None, Some("team"), Some("user")] {
        assert_eq!(bot_level(&source, Some(MEMBER), scope).await, Value::Null);
    }

    source.active_bot = Some(ActiveBot::User(STRANGER.to_owned()));
    for scope in [None, Some("team"), Some("user")] {
        assert_eq!(bot_level(&source, Some(MEMBER), scope).await, Value::Null);
    }
    source.active_bot = Some(ActiveBot::User(MEMBER.to_owned()));
    assert_eq!(bot_level(&source, Some(MEMBER), Some("user")).await, "edit");

    source.active_bot = Some(ActiveBot::System);
    assert_eq!(
        bot_level(&source, Some(MEMBER), Some("user")).await,
        Value::Null
    );
    assert_eq!(
        bot_level(&source, Some(MEMBER), Some("agent")).await,
        "edit"
    );
}

#[tokio::test]
async fn an_agent_has_exactly_its_users_access() {
    for bot in [
        ActiveBot::System,
        ActiveBot::User(STRANGER.to_owned()),
        ActiveBot::Team(TEAM),
    ] {
        let source = Source {
            active_bot: Some(bot),
            team_member: false,
            ..team_bot(Some(AccessLevel::Edit), None)
        };
        assert_eq!(
            bot_level(&source, Some(MEMBER), Some("agent")).await,
            "edit"
        );
    }
}

#[tokio::test]
async fn a_token_without_a_scope_gets_the_lower_level() {
    use AccessLevel::{Comment, Edit, View};
    for (member, bot, expected) in [
        (Some(Edit), None, json!(null)),
        (None, Some(Edit), json!(null)),
        (Some(Edit), Some(View), json!("view")),
        (Some(Comment), Some(Edit), json!("comment")),
    ] {
        let source = team_bot(member, bot);
        assert_eq!(bot_level(&source, Some(MEMBER), None).await, expected);
    }

    // Only an agent has a system bot and a user.
    let source = Source {
        active_bot: Some(ActiveBot::System),
        ..team_bot(Some(Edit), None)
    };
    assert_eq!(bot_level(&source, Some(MEMBER), None).await, "edit");
}

#[tokio::test]
async fn an_unknown_scope_grants_nothing() {
    let source = team_bot(Some(AccessLevel::Edit), Some(AccessLevel::Edit));
    for user in [None, Some(MEMBER)] {
        assert_eq!(bot_level(&source, user, Some("other")).await, Value::Null);
    }
    assert_eq!(bot_level(&source, None, Some("user")).await, Value::Null);
}

#[tokio::test]
async fn surface_sessions_follow_the_parent() {
    use AccessLevel::{Comment, Edit, Owner, View};
    for (parent, held, expected) in [
        (EntityType::Project, Some(Edit), json!("edit")),
        (EntityType::Project, Some(Comment), json!("view")),
        (EntityType::Project, None, json!(null)),
        (EntityType::Form, Some(View), json!(null)),
        (EntityType::Form, Some(Edit), json!("edit")),
    ] {
        let source = Source {
            parent: Some(parent.with_entity_string("parent".to_owned())),
            member: held,
            bot: Some(Owner),
            ..Source::default()
        };
        assert_eq!(
            levels(&source).await,
            json!([null, expected, expected, null, null, "owner", null, null])
        );
    }
}

#[tokio::test]
async fn an_unknown_id_grants_nothing() {
    let source = Source {
        member: Some(AccessLevel::Owner),
        public: Some(AccessLevel::View),
        ..Source::default()
    };
    assert_eq!(levels(&source).await, json!(vec![Value::Null; 8]));
}

#[tokio::test]
async fn a_failed_lookup_is_unknown_for_its_principal_only() {
    let source = Source {
        failing: Some(STRANGER),
        ..team_bot(Some(AccessLevel::Edit), None)
    };
    let answer = answers(
        &source,
        json!([{ "user_id": STRANGER }, { "user_id": MEMBER }]),
    )
    .await;
    assert_eq!(answer.ok(), Some(json!(["unavailable", "edit"])));
    assert!(granted::<()>(Err(AccessError::internal("unavailable"))).is_err());
    assert_eq!(granted::<()>(Err(AccessError::Unauthorized)).unwrap(), None);
}

#[tokio::test]
async fn slow_lookups_are_answered_within_the_callers_timeout() {
    // sync-service waits two seconds.
    const CALLER_TIMEOUT: Duration = Duration::from_millis(2_000);
    let source = Source {
        hanging: Some(STRANGER),
        ..team_bot(Some(AccessLevel::Edit), None)
    };
    let mut principals = vec![json!({ "user_id": STRANGER }); 7];
    principals.extend(vec![json!({ "user_id": MEMBER }); 7]);
    let started = Instant::now();
    let answer = tokio::time::timeout(CALLER_TIMEOUT, answers(&source, json!(principals)))
        .await
        .expect("answered within the caller's timeout")
        .unwrap();
    let mut expected = vec![json!("unavailable"); 7];
    expected.extend(vec![json!("edit"); 7]);
    assert_eq!(answer, json!(expected));
    assert!(started.elapsed() < Duration::from_millis(1_800));

    let source = Source {
        document_hangs: true,
        ..Source::default()
    };
    let answer = tokio::time::timeout(CALLER_TIMEOUT, answers(&source, json!([{}])))
        .await
        .expect("failed within the caller's timeout");
    assert!(answer.is_err());
}

#[test]
fn the_wire_format_matches_sync_service() {
    let request: SessionAccessRequest = serde_json::from_str(
        r#"{"principals":[{"user_id":"u"},{"actor":"a","bot_scope":"team"},{}]}"#,
    )
    .unwrap();
    assert_eq!(request.principals.len(), 3);
}

#[tokio::test]
async fn session_lookup_timeouts_return_service_unavailable() {
    let pool_timeout = anyhow::Error::new(sqlx::Error::PoolTimedOut).context("read document");
    let io_timeout = sqlx::Error::Io(std::io::Error::from(std::io::ErrorKind::TimedOut)).into();
    let deadline = tokio::time::timeout(Duration::ZERO, std::future::pending::<()>())
        .await
        .unwrap_err();
    let deadline = anyhow::Error::new(deadline).context("session lookup timed out");
    let surface_timeout = anyhow::Error::new(CollabSurfaceError::Internal(
        rootcause::Report::new(CollabSurfaceRepoErr::Db(sqlx::Error::PoolTimedOut)).into_dynamic(),
    ))
    .context("read surface");

    for error in [pool_timeout, io_timeout, deadline, surface_timeout] {
        assert_eq!(
            session_lookup_status(&error),
            StatusCode::SERVICE_UNAVAILABLE
        );
    }

    assert_eq!(
        session_lookup_status(&anyhow::anyhow!("invalid document owner")),
        StatusCode::INTERNAL_SERVER_ERROR
    );
}
