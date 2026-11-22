use std::sync::Arc;

use axum::{
    Router,
    body::Body,
    http::{
        Request, StatusCode,
        header::{AUTHORIZATION, CONTENT_TYPE},
    },
};
use entity_access::{
    domain::{
        models::{BotIdStr, BotReceiptAuth, BotReceiptScope, EntityAccessAuth},
        service::EntityAccessServiceImpl,
    },
    outbound::PgAccessRepository,
};
use entity_registry::{BotFacts, EntityRegistryResult, NonUserOwners, OwnerGrantPolicy};
use entity_registry_db_utils::OwnedEntityRegistrar;
use http_body_util::BodyExt;
use macro_authorization::{
    CredentialOrigin, INTERNAL_API_KEY_HEADER, INTERNAL_MACRO_USER_ID_HEADER, InternalAuthConfig,
    JwtValidator, MacroAuthorizationError, MacroAuthorizationServiceImpl, MacroAuthorizationState,
    NoBotAuthorizer, NoUserApiKeyAuthorizer, ValidatedCredential,
};
use macro_db_migrator::MACRO_DB_MIGRATIONS;
use macro_user_id::user_id::MacroUserIdStr;
use model_user::UserContext;
use rootcause::Report;
use serde_json::{Value, json};
use sqlx::PgPool;
use tower::ServiceExt;

use crate::{
    domain::{ports::ProjectService, service::tests::service_with_repo},
    inbound::axum_router::{ProjectRouterState, projects_router},
    outbound::pg_project_repo::PgProjectRepo,
};

const INTERNAL_KEY: &str = "test-internal-key";

#[derive(Clone)]
struct NoBots;

impl BotFacts for NoBots {
    async fn sponsor(
        &self,
        _bot: bot_id::BotId,
    ) -> EntityRegistryResult<Option<model_owner::Owner>> {
        Ok(None)
    }
}

/// A validator whose tokens are the signed-in user's id, or `agent:` and the
/// id of the user whose agent signed the request.
#[derive(Clone)]
struct UserIdTokens;

impl JwtValidator for UserIdTokens {
    fn validate_credential(
        &self,
        jwt: &str,
    ) -> Result<ValidatedCredential, Report<MacroAuthorizationError>> {
        let agent_of = jwt.strip_prefix("agent:");
        let mut credential = ValidatedCredential::session(UserContext {
            user_id: agent_of.unwrap_or(jwt).to_owned(),
            fusion_user_id: "test-fusion-user".to_owned(),
            permissions: None,
            organization_id: None,
        });
        if agent_of.is_some() {
            credential.origin = CredentialOrigin::MacroApiJwt;
            credential.identity.agent_id = Some(bot_id::MACRO_AI_BOT_ID);
        }
        Ok(credential)
    }
}

async fn app(pool: PgPool) -> Router {
    let repo = PgProjectRepo::new(
        pool.clone(),
        OwnedEntityRegistrar::new(OwnerGrantPolicy::new(NoBots)),
    );
    projects_router(ProjectRouterState {
        service: Arc::new(service_with_repo(repo)),
        access_service: Arc::new(EntityAccessServiceImpl::new(PgAccessRepository::new(pool))),
        authorization_state: MacroAuthorizationState::new(Arc::new(
            MacroAuthorizationServiceImpl::new(
                UserIdTokens,
                InternalAuthConfig {
                    api_key: INTERNAL_KEY.into(),
                    // As document_storage_service, which serves this router, configures it.
                    default_user_id: Some("macro|INTERNAL@macro.com".into()),
                },
                NoBotAuthorizer,
                NoUserApiKeyAuthorizer,
            ),
        )),
        non_user_owners: NonUserOwners::Disabled,
    })
}

fn token(user: &str) -> &str {
    user
}

const OWNER: &str = "macro|owner@preview.test";
const TEAMMATE: &str = "macro|teammate@preview.test";
const MEMBER: &str = "macro|member@preview.test";
const OTHER: &str = "macro|other@preview.test";

#[derive(Clone, Copy)]
enum Caller {
    SignedOut,
    User(&'static str),
    InternalService,
    InternalFor(&'static str),
}

fn item(number: &str) -> String {
    match number {
        "legacy" => "legacy-item".to_owned(),
        _ => format!("f7000000-0000-0000-0000-0000000000{number}"),
    }
}

/// The previews of one request, as `number: name` or `number: response type`.
async fn preview(pool: &PgPool, caller: Caller, numbers: &[&str]) -> Vec<String> {
    let ids: Vec<String> = numbers.iter().map(|number| item(number)).collect();
    let mut request = Request::builder()
        .method("POST")
        .uri("/preview")
        .header(CONTENT_TYPE, "application/json");
    request = match caller {
        Caller::SignedOut => request,
        Caller::User(user) => request.header(AUTHORIZATION, format!("Bearer {}", token(user))),
        Caller::InternalService => request.header(INTERNAL_API_KEY_HEADER, INTERNAL_KEY),
        Caller::InternalFor(user) => request
            .header(INTERNAL_API_KEY_HEADER, INTERNAL_KEY)
            .header(INTERNAL_MACRO_USER_ID_HEADER, user),
    };
    let response = app(pool.clone())
        .await
        .oneshot(
            request
                .body(Body::from(json!({"projectIds": ids}).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    let body: Value = serde_json::from_slice(&body).unwrap();

    let mut previews: Vec<String> = body["previews"]
        .as_array()
        .unwrap()
        .iter()
        .map(|preview| {
            let id = preview["id"].as_str().unwrap();
            let number = match id {
                "legacy-item" => "legacy",
                _ => &id[id.len() - 2..],
            };
            let kind = preview["access"].as_str().unwrap();
            let shown = match kind {
                "access" => preview["name"].as_str().unwrap(),
                // Any other answer carries the id and nothing else.
                _ => {
                    assert_eq!(preview, &json!({"access": kind, "id": id}));
                    kind
                }
            };
            format!("{number}: {shown}")
        })
        .collect();
    previews.sort();
    previews
}

/// Checks a caller's answer for every fixture item, asked both as one batch (a
/// message's mentions) and one id at a time (a pasted link).
async fn assert_previews(pool: &PgPool, caller: Caller, expected: &[&str]) {
    let numbers = [
        "01", "02", "03", "04", "05", "06", "07", "08", "09", "99", "legacy",
    ];
    let mention = preview(pool, caller, &numbers).await;

    let mut link = Vec::new();
    for number in numbers {
        link.extend(preview(pool, caller, &[number]).await);
    }
    link.sort();

    assert_eq!((mention, link), (strings(expected), strings(expected)));
}

fn strings(values: &[&str]) -> Vec<String> {
    values.iter().map(|value| value.to_string()).collect()
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(
        path = "../../../../../entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn owner_previews_own_items(pool: PgPool) {
    assert_previews(
        &pool,
        Caller::User(OWNER),
        &[
            "01: project 01",
            "02: project 02",
            "03: project 03",
            "04: project 04",
            "05: project 05",
            "06: project 06",
            "07: project 07",
            "08: project 08",
            "09: project 09",
            "99: does_not_exist",
            "legacy: project legacy",
        ],
    )
    .await;
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(
        path = "../../../../../entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn teammate_previews_what_the_team_can_view(pool: PgPool) {
    assert_previews(
        &pool,
        Caller::User(TEAMMATE),
        &[
            "01: no_access",
            "02: project 02",
            "03: project 03",
            "04: no_access",
            "05: project 05",
            "06: project 06",
            "07: no_access",
            "08: project 08",
            "09: no_access",
            "99: does_not_exist",
            "legacy: no_access",
        ],
    )
    .await;
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(
        path = "../../../../../entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn agent_previews_what_the_user_it_acts_for_can_view(pool: PgPool) {
    assert_previews(
        &pool,
        Caller::User("agent:macro|teammate@preview.test"),
        &[
            "01: no_access",
            "02: project 02",
            "03: project 03",
            "04: no_access",
            "05: project 05",
            "06: project 06",
            "07: no_access",
            "08: project 08",
            "09: no_access",
            "99: does_not_exist",
            "legacy: no_access",
        ],
    )
    .await;
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(
        path = "../../../../../entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn channel_member_previews_what_the_channel_can_view(pool: PgPool) {
    assert_previews(
        &pool,
        Caller::User(MEMBER),
        &[
            "01: no_access",
            "02: no_access",
            "03: no_access",
            "04: project 04",
            "05: project 05",
            "06: no_access",
            "07: no_access",
            "08: no_access",
            "09: no_access",
            "99: does_not_exist",
            "legacy: no_access",
        ],
    )
    .await;
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(
        path = "../../../../../entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn user_of_another_team_previews_shared_items(pool: PgPool) {
    assert_previews(
        &pool,
        Caller::User(OTHER),
        &[
            "01: no_access",
            "02: no_access",
            "03: no_access",
            "04: no_access",
            "05: project 05",
            "06: no_access",
            "07: no_access",
            "08: no_access",
            "09: project 09",
            "99: does_not_exist",
            "legacy: no_access",
        ],
    )
    .await;
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(
        path = "../../../../../entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn signed_out_caller_previews_link_shared_items(pool: PgPool) {
    assert_previews(
        &pool,
        Caller::SignedOut,
        &[
            "01: no_access",
            "02: no_access",
            "03: no_access",
            "04: no_access",
            "05: project 05",
            "06: no_access",
            "07: no_access",
            "08: no_access",
            "09: no_access",
            "99: does_not_exist",
            "legacy: no_access",
        ],
    )
    .await;
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(
        path = "../../../../../entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn internal_service_for_a_user_previews_as_that_user(pool: PgPool) {
    assert_previews(
        &pool,
        Caller::InternalFor(TEAMMATE),
        &[
            "01: no_access",
            "02: project 02",
            "03: project 03",
            "04: no_access",
            "05: project 05",
            "06: project 06",
            "07: no_access",
            "08: project 08",
            "09: no_access",
            "99: does_not_exist",
            "legacy: no_access",
        ],
    )
    .await;
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(
        path = "../../../../../entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn internal_service_without_a_user_previews_as_the_internal_account(pool: PgPool) {
    assert_previews(
        &pool,
        Caller::InternalService,
        &[
            "01: no_access",
            "02: no_access",
            "03: no_access",
            "04: no_access",
            "05: project 05",
            "06: no_access",
            "07: no_access",
            "08: no_access",
            "09: no_access",
            "99: does_not_exist",
            "legacy: no_access",
        ],
    )
    .await;
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(
        path = "../../../../../entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn mixed_batch_answers_each_id_once(pool: PgPool) {
    let previews = preview(
        &pool,
        Caller::User(TEAMMATE),
        &["02", "01", "99", "02", "07", "05"],
    )
    .await;

    assert_eq!(
        previews,
        strings(&[
            "01: no_access",
            "02: project 02",
            "05: project 05",
            "07: no_access",
            "99: does_not_exist",
        ])
    );
}

/// The folder names each caller gets in a preview's path.
async fn path(pool: &PgPool, caller: Caller, number: &str) -> Value {
    batch(pool, caller, &[item(number)]).await[0]["path"].clone()
}

/// The previews of one request as they are sent.
async fn batch(pool: &PgPool, caller: Caller, ids: &[String]) -> Vec<Value> {
    let mut request = Request::builder()
        .method("POST")
        .uri("/preview")
        .header(CONTENT_TYPE, "application/json");
    request = match caller {
        Caller::SignedOut => request,
        Caller::User(user) => request.header(AUTHORIZATION, format!("Bearer {}", token(user))),
        Caller::InternalService => request.header(INTERNAL_API_KEY_HEADER, INTERNAL_KEY),
        Caller::InternalFor(user) => request
            .header(INTERNAL_API_KEY_HEADER, INTERNAL_KEY)
            .header(INTERNAL_MACRO_USER_ID_HEADER, user),
    };
    let response = app(pool.clone())
        .await
        .oneshot(
            request
                .body(Body::from(json!({"projectIds": ids}).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    let body = response.into_body().collect().await.unwrap().to_bytes();
    let body: Value = serde_json::from_slice(&body).unwrap();
    body["previews"].as_array().unwrap().clone()
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(
        path = "../../../../../entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn path_names_only_folders_the_caller_can_view(pool: PgPool) {
    let cases = [
        (
            Caller::User(OWNER),
            "06",
            json!(["project 01", "project 02", "project 06"]),
        ),
        (
            Caller::User(OWNER),
            "08",
            json!(["project 07", "project 08"]),
        ),
        (
            Caller::User(TEAMMATE),
            "06",
            json!(["project 02", "project 06"]),
        ),
        (Caller::User(TEAMMATE), "08", json!(["project 08"])),
        (Caller::User(OTHER), "09", json!(["project 09"])),
        (Caller::SignedOut, "05", json!(["project 05"])),
        (Caller::InternalService, "05", json!(["project 05"])),
        (
            Caller::InternalFor(TEAMMATE),
            "06",
            json!(["project 02", "project 06"]),
        ),
    ];

    let mut actual = Vec::new();
    let mut expected = Vec::new();
    for (caller, number, names) in cases {
        actual.push(path(&pool, caller, number).await);
        expected.push(names);
    }
    assert_eq!(actual, expected);
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(
        path = "../../../../../entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn batch_is_limited_to_500_ids(pool: PgPool) {
    let mut statuses = Vec::new();
    for count in [500, 501] {
        let ids: Vec<String> = (0..count).map(|n| format!("missing-{n}")).collect();
        let request = Request::builder()
            .method("POST")
            .uri("/preview")
            .header(CONTENT_TYPE, "application/json")
            .body(Body::from(json!({"projectIds": ids}).to_string()))
            .unwrap();
        let response = app(pool.clone()).await.oneshot(request).await.unwrap();
        statuses.push(response.status());
    }
    assert_eq!(statuses, [StatusCode::OK, StatusCode::BAD_REQUEST]);
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(
        path = "../../../../../entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn batch_checks_each_of_500_existing_ids(pool: PgPool) {
    let ids: Vec<String> = sqlx::query_scalar(
        r#"INSERT INTO "Project" (id, name, "userId")
           SELECT 'f8000000-0000-0000-0000-' || lpad(n::text, 12, '0'), 'limit', $1
           FROM generate_series(1, 500) AS n
           RETURNING id"#,
    )
    .bind(OWNER)
    .fetch_all(&pool)
    .await
    .unwrap();
    let request = Request::builder()
        .method("POST")
        .uri("/preview")
        .header(CONTENT_TYPE, "application/json")
        .body(Body::from(json!({"projectIds": ids}).to_string()))
        .unwrap();
    let response = app(pool).await.oneshot(request).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    let body: Value = serde_json::from_slice(&body).unwrap();
    let previews = body["previews"].as_array().unwrap();
    let refused = previews
        .iter()
        .filter(|preview| preview["access"] == "no_access");

    assert_eq!((previews.len(), refused.count()), (500, 500));
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(
        path = "../../../../../entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn user_header_counts_only_with_the_internal_key(pool: PgPool) {
    let mut answers = Vec::new();
    for key in [None, Some("another-key")] {
        let mut request = Request::builder()
            .method("POST")
            .uri("/preview")
            .header(CONTENT_TYPE, "application/json")
            .header(INTERNAL_MACRO_USER_ID_HEADER, TEAMMATE);
        if let Some(key) = key {
            request = request.header(INTERNAL_API_KEY_HEADER, key);
        }
        let request = request
            .body(Body::from(json!({"projectIds": [item("02")]}).to_string()))
            .unwrap();
        let response = app(pool.clone()).await.oneshot(request).await.unwrap();
        let status = response.status();
        let body = response.into_body().collect().await.unwrap().to_bytes();
        let preview = (status == StatusCode::OK).then(|| {
            let body: Value = serde_json::from_slice(&body).unwrap();
            body["previews"][0]["access"].clone()
        });
        answers.push((status, preview));
    }

    assert_eq!(
        answers,
        [
            (StatusCode::OK, Some(json!("no_access"))),
            (StatusCode::UNAUTHORIZED, None),
        ]
    );
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(
        path = "../../../../../entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn owner_stored_in_mixed_case_previews_own_item(pool: PgPool) {
    sqlx::query(
        r#"WITH account AS (
               INSERT INTO macro_user (id, username, email, stripe_customer_id)
               VALUES ('a7000000-0000-0000-0000-00000000000a', 'mixed', 'mixed@preview.test', 'cus_preview_mixed')
               RETURNING id, email
           )
           INSERT INTO "User" (id, email, macro_user_id)
           SELECT 'macro|Mixed@preview.test', email, id FROM account"#,
    )
    .execute(&pool)
    .await
    .unwrap();
    sqlx::query(r#"UPDATE "Project" SET "userId" = 'macro|Mixed@preview.test' WHERE id = $1"#)
        .bind(item("01"))
        .execute(&pool)
        .await
        .unwrap();

    let previews = preview(&pool, Caller::User("macro|mixed@preview.test"), &["01"]).await;

    assert_eq!(previews, strings(&["01: project 01"]));
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(
        path = "../../../../../entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn only_the_owner_previews_a_project_in_the_trash(pool: PgPool) {
    // 07 is shared with the team and by a public link, 01 with no one.
    sqlx::query(r#"UPDATE "Project" SET "deletedAt" = now() WHERE id = $1"#)
        .bind(item("01"))
        .execute(&pool)
        .await
        .unwrap();

    let owners = [Caller::User(OWNER), Caller::InternalFor(OWNER)];
    let others = [
        Caller::User(TEAMMATE),
        Caller::User(MEMBER),
        Caller::User(OTHER),
        Caller::InternalFor(TEAMMATE),
        Caller::InternalService,
        Caller::SignedOut,
        Caller::User("agent:macro|teammate@preview.test"),
    ];

    let mut actual = Vec::new();
    let mut expected = Vec::new();
    for caller in owners {
        actual.push(preview(&pool, caller, &["01", "07", "99"]).await);
        expected.push(strings(&[
            "01: project 01",
            "07: project 07",
            "99: does_not_exist",
        ]));
    }
    for caller in others {
        actual.push(preview(&pool, caller, &["01", "07", "99"]).await);
        expected.push(strings(&[
            "01: no_access",
            "07: no_access",
            "99: does_not_exist",
        ]));
    }
    assert_eq!(actual, expected);
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(
        path = "../../../../../entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn trashed_parent_neither_shows_its_name_nor_hides_its_child(pool: PgPool) {
    // 02 is the parent of 06 and, like it, shared with the team.
    sqlx::query(r#"UPDATE "Project" SET "deletedAt" = now() WHERE id = $1"#)
        .bind(item("02"))
        .execute(&pool)
        .await
        .unwrap();

    let refused = json!({"access": "no_access", "id": item("02")});
    let parent_and_child = [item("02"), item("06")];
    let mut previews = batch(&pool, Caller::User(TEAMMATE), &parent_and_child).await;
    previews.sort_by_key(|preview| preview["id"].to_string());

    assert_eq!(previews[0], refused);
    assert_eq!(previews[1]["access"], "access");
    assert_eq!(previews[1]["path"], json!(["project 06"]));

    let mut previews = batch(&pool, Caller::User(OWNER), &parent_and_child).await;
    previews.sort_by_key(|preview| preview["id"].to_string());

    assert_eq!(previews[0]["path"], json!(["project 01", "project 02"]));
    assert_eq!(
        previews[1]["path"],
        json!(["project 01", "project 02", "project 06"])
    );
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(
        path = "../../../../../entity_access/fixtures",
        scripts("batch_preview")
    )
)]
async fn bots_and_unrestricted_internal_callers_get_no_details_of_trashed_projects(pool: PgPool) {
    let service = service_with_repo(PgProjectRepo::new(
        pool.clone(),
        OwnedEntityRegistrar::new(OwnerGrantPolicy::new(NoBots)),
    ));
    let access = EntityAccessServiceImpl::new(PgAccessRepository::new(pool));

    // Neither reaches the service through this router: it refuses bots, and
    // document_storage_service names an account for internal callers.
    let callers = [
        EntityAccessAuth::Internal,
        EntityAccessAuth::Bot(BotReceiptAuth::new(
            BotIdStr::parse_from_str("bot|01900000-0000-7000-8000-000000000004").unwrap(),
            BotReceiptScope::User {
                acting_user: MacroUserIdStr::parse_from_str(OWNER).unwrap(),
            },
        )),
    ];
    for caller in callers {
        let previews = service
            .get_batch_preview(caller, &access, vec![item("07"), item("99")])
            .await
            .unwrap();
        let mut previews: Vec<Value> = previews
            .iter()
            .map(|preview| serde_json::to_value(preview).unwrap())
            .collect();
        previews.sort_by_key(|preview| preview["id"].to_string());

        assert_eq!(
            previews,
            [
                json!({"access": "no_access", "id": item("07")}),
                json!({"access": "does_not_exist", "id": item("99")}),
            ]
        );
    }
}
