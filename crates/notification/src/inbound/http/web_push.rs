//! HTTP handlers for browser push subscriptions.
//!
//! The endpoint URL and its keys stay out of responses and tracing events.
//! Callers log `endpoint_host` only.

use axum::{
    Json, Router,
    extract::State,
    routing::{get, put},
};
use macro_authorization::{MacroAuthorizationExtractor, MacroAuthorizationService, UserOnly};
use model_error_response::ErrorResponse;
use reqwest::StatusCode;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::domain::service::NotificationReader;
use crate::domain::web_push::{browser_keys, web_push_endpoint_host};
use crate::inbound::http::NotificationRouterState;

/// Response for the public VAPID key.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct VapidPublicKeyResponse {
    /// Uncompressed public key, base64url, derived from the server's private key.
    pub public_key: String,
}

/// Browser push subscription sent by `pushManager.subscribe`.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct WebPushSubscriptionRequest {
    /// Push service URL. The path is a token and is not logged.
    pub endpoint: String,
    /// Browser P-256 public key, base64url.
    pub p256dh: String,
    /// Browser auth secret, base64url.
    pub auth: String,
}

/// Endpoint to remove for the signed-in user.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct WebPushUnsubscribeRequest {
    /// Push service URL to delete for this user.
    pub endpoint: String,
}

/// Construct the browser push router.
pub fn router<S, Auth>() -> Router<NotificationRouterState<S, Auth>>
where
    S: NotificationReader,
    Auth: MacroAuthorizationService,
{
    Router::new()
        .route(
            "/vapid_public_key",
            get(get_web_push_vapid_public_key::<S, Auth>),
        )
        .route(
            "/subscriptions",
            put(put_web_push_subscription::<S, Auth>)
                .delete(delete_web_push_subscription::<S, Auth>),
        )
}

/// Return the public VAPID key, or 503 when the channel is off.
#[utoipa::path(
    get,
    operation_id = "get_web_push_vapid_public_key",
    path = "/v1/web_push/vapid_public_key",
    responses(
        (status = 200, body = VapidPublicKeyResponse),
        (status = 401, body = ErrorResponse),
        (status = 503, body = ErrorResponse),
    )
)]
pub async fn get_web_push_vapid_public_key<
    S: NotificationReader,
    Auth: MacroAuthorizationService,
>(
    State(state): State<NotificationRouterState<S, Auth>>,
    _user: MacroAuthorizationExtractor<Auth, UserOnly>,
) -> Result<Json<VapidPublicKeyResponse>, (StatusCode, Json<ErrorResponse<'static>>)> {
    let Some(public_key) = state.inner.web_push_vapid_public_key() else {
        return Err((
            StatusCode::SERVICE_UNAVAILABLE,
            Json(ErrorResponse {
                message: "web push is disabled".into(),
            }),
        ));
    };
    Ok(Json(VapidPublicKeyResponse { public_key }))
}

/// Store the signed-in user's browser push subscription.
#[utoipa::path(
    put,
    operation_id = "put_web_push_subscription",
    path = "/v1/web_push/subscriptions",
    request_body = WebPushSubscriptionRequest,
    responses(
        (status = 200),
        (status = 400, body = ErrorResponse),
        (status = 401, body = ErrorResponse),
        (status = 500, body = ErrorResponse),
        (status = 503, body = ErrorResponse),
    )
)]
#[tracing::instrument(skip_all)]
pub async fn put_web_push_subscription<S: NotificationReader, Auth: MacroAuthorizationService>(
    State(state): State<NotificationRouterState<S, Auth>>,
    user: MacroAuthorizationExtractor<Auth, UserOnly>,
    Json(body): Json<WebPushSubscriptionRequest>,
) -> Result<Json<()>, (StatusCode, Json<ErrorResponse<'static>>)> {
    if state.inner.web_push_vapid_public_key().is_none() {
        return Err((
            StatusCode::SERVICE_UNAVAILABLE,
            Json(ErrorResponse {
                message: "web push is disabled".into(),
            }),
        ));
    }
    if browser_keys(&body.p256dh, &body.auth).is_err() {
        return Err(invalid_subscription_keys());
    }
    let host = allowed_host(&body.endpoint)?;
    state
        .inner
        .upsert_web_push_subscription(
            user.authorization.macro_user_id,
            &body.endpoint,
            &host,
            &body.p256dh,
            &body.auth,
        )
        .await
        .map_err(|_| {
            tracing::error!(endpoint_host = %host, "failed to store web push subscription");
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(ErrorResponse {
                    message: "unable to store subscription".into(),
                }),
            )
        })?;
    tracing::info!(endpoint_host = %host, "stored web push subscription");
    Ok(Json(()))
}

/// Delete the signed-in user's browser push subscription.
#[utoipa::path(
    delete,
    operation_id = "delete_web_push_subscription",
    path = "/v1/web_push/subscriptions",
    request_body = WebPushUnsubscribeRequest,
    responses(
        (status = 200),
        (status = 400, body = ErrorResponse),
        (status = 401, body = ErrorResponse),
        (status = 404, body = ErrorResponse),
    )
)]
#[tracing::instrument(skip_all)]
pub async fn delete_web_push_subscription<
    S: NotificationReader,
    Auth: MacroAuthorizationService,
>(
    State(state): State<NotificationRouterState<S, Auth>>,
    user: MacroAuthorizationExtractor<Auth, UserOnly>,
    Json(body): Json<WebPushUnsubscribeRequest>,
) -> Result<Json<()>, (StatusCode, Json<ErrorResponse<'static>>)> {
    let host = allowed_host(&body.endpoint)?;
    let removed = state
        .inner
        .delete_web_push_subscription(user.authorization.macro_user_id, &body.endpoint)
        .await
        .map_err(|_| {
            tracing::error!(endpoint_host = %host, "failed to delete web push subscription");
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(ErrorResponse {
                    message: "unable to store subscription".into(),
                }),
            )
        })?;
    if !removed {
        return Err((
            StatusCode::NOT_FOUND,
            Json(ErrorResponse {
                message: "subscription not found".into(),
            }),
        ));
    }
    tracing::info!(endpoint_host = %host, "deleted web push subscription");
    Ok(Json(()))
}

fn allowed_host(endpoint: &str) -> Result<String, (StatusCode, Json<ErrorResponse<'static>>)> {
    let host = web_push_endpoint_host(endpoint)
        .and_then(|host| endpoint.parse::<http::Uri>().map(|_| host).map_err(|_| ()));
    match host {
        Ok(host) => Ok(host),
        Err(()) => {
            tracing::info!("rejected web push endpoint");
            Err((
                StatusCode::BAD_REQUEST,
                Json(ErrorResponse {
                    message: "invalid subscription endpoint".into(),
                }),
            ))
        }
    }
}

fn invalid_subscription_keys() -> (StatusCode, Json<ErrorResponse<'static>>) {
    (
        StatusCode::BAD_REQUEST,
        Json(ErrorResponse {
            message: "invalid subscription keys".into(),
        }),
    )
}

#[cfg(test)]
mod tests {
    use std::{
        collections::{HashMap, HashSet},
        sync::{Arc, Mutex},
    };

    use axum::{Router, http::Request};
    use hmac::{Hmac, Mac};
    use http_body_util::BodyExt;
    use macro_authorization::{
        INTERNAL_API_KEY_HEADER, INTERNAL_MACRO_USER_ID_HEADER, InternalIdentityClaims,
        MacroAuthorizationError, MacroAuthorizationService, MacroAuthorizationState,
    };
    use macro_user_id::user_id::MacroUserIdStr;
    use model_entity::Entity;
    use model_user::UserContext;
    use models_pagination::{CreatedAt, Paginated, Query};
    use reqwest::StatusCode;
    use rootcause::Report;
    use serde::de::DeserializeOwned;
    use sha2::Sha256;
    use tower::util::ServiceExt;
    use uuid::Uuid;

    use crate::domain::{
        models::{
            DisabledNotificationType, UserNotificationRow,
            device::DeviceType,
            request::{
                GetNotificationsByEventItemIdsRequest, UpdateNotificationsForEntitiesRequest,
                UpdateNotificationsRequest,
            },
        },
        service::NotificationReader,
    };
    use crate::inbound::http::NotificationRouterState;
    use crate::outbound::web_push_fake::CapturedLogs;

    const VALID_BEARER_TOKEN: &str = "valid-token";
    const VALID_AUTHORIZATION_HEADER: &str = "Bearer valid-token";
    const VALID_INTERNAL_KEY: &str = "valid-internal-key";
    const VALID_USER_ID: &str = "macro|user@example.com";
    const FIXTURE_PUBLIC_KEY: &str = "fixture-vapid-public";
    const ALLOWED_ENDPOINT: &str =
        "https://updates.push.services.mozilla.com/wpush/v2/GEHEIM?k=QUERYSECRET";
    const P256DH: &str =
        "BGsX0fLhLEJH-Lzm5WOkQPJ3A32BLeszoPShOUXYmMKWT-NC4v4af5uO5-tKfA-eFivOM1drMV7Oy7ZAaDe_UfU";
    const AUTH_SECRET: &str = "MDEyMzQ1Njc4OWFiY2RlZg";

    #[derive(Clone)]
    struct FakeAuthorizationService;

    impl MacroAuthorizationService for FakeAuthorizationService {
        async fn authorize(
            &self,
            token: &str,
        ) -> Result<UserContext, Report<MacroAuthorizationError>> {
            if token != VALID_BEARER_TOKEN {
                return Err(Report::new(MacroAuthorizationError::InvalidCredentials));
            }
            Ok(test_user(VALID_USER_ID))
        }

        async fn authorize_identity(
            &self,
            jwt: &str,
        ) -> Result<macro_authorization::ValidatedCredential, Report<MacroAuthorizationError>>
        {
            self.authorize(jwt)
                .await
                .map(macro_authorization::ValidatedCredential::session)
        }

        async fn authorize_internal(
            &self,
            provided_key: &str,
            claims: InternalIdentityClaims,
        ) -> Result<Option<UserContext>, Report<MacroAuthorizationError>> {
            if provided_key != VALID_INTERNAL_KEY {
                return Err(Report::new(MacroAuthorizationError::InvalidCredentials));
            }
            Ok(claims.user_id.map(|user_id| test_user(user_id)))
        }
    }

    fn test_user(user_id: impl Into<String>) -> UserContext {
        UserContext {
            user_id: user_id.into(),
            fusion_user_id: "fusion-user-id".to_string(),
            organization_id: None,
            permissions: None,
        }
    }

    struct StoredSubscription {
        user_id: String,
        p256dh: String,
        auth: String,
    }

    struct WebPushHttpService {
        public_key: Option<String>,
        fail_store: bool,
        rows: Arc<Mutex<HashMap<String, StoredSubscription>>>,
    }

    impl WebPushHttpService {
        fn enabled() -> Self {
            Self::new(Some(FIXTURE_PUBLIC_KEY.to_string()), false)
        }

        fn disabled() -> Self {
            Self::new(None, false)
        }

        fn failing_store() -> Self {
            Self::new(Some(FIXTURE_PUBLIC_KEY.to_string()), true)
        }

        fn new(public_key: Option<String>, fail_store: bool) -> Self {
            Self {
                public_key,
                fail_store,
                rows: Arc::new(Mutex::new(HashMap::new())),
            }
        }
    }

    impl NotificationReader for WebPushHttpService {
        fn web_push_vapid_public_key(&self) -> Option<String> {
            self.public_key.clone()
        }

        fn upsert_web_push_subscription(
            &self,
            user_id: MacroUserIdStr<'_>,
            endpoint: &str,
            _endpoint_host: &str,
            p256dh: &str,
            auth_secret: &str,
        ) -> impl Future<Output = Result<(), Report>> + Send {
            let fail_store = self.fail_store;
            let user_id = user_id.as_ref().to_string();
            let endpoint = endpoint.to_string();
            let p256dh = p256dh.to_string();
            let auth_secret = auth_secret.to_string();
            let rows = Arc::clone(&self.rows);
            async move {
                if fail_store {
                    return Err(rootcause::report!("store failed"));
                }
                rows.lock().expect("rows").insert(
                    endpoint,
                    StoredSubscription {
                        user_id,
                        p256dh,
                        auth: auth_secret,
                    },
                );
                Ok(())
            }
        }

        fn delete_web_push_subscription(
            &self,
            user_id: MacroUserIdStr<'_>,
            endpoint: &str,
        ) -> impl Future<Output = Result<bool, Report>> + Send {
            let user_id = user_id.as_ref().to_string();
            let endpoint = endpoint.to_string();
            let rows = Arc::clone(&self.rows);
            async move {
                let mut rows = rows.lock().expect("rows");
                match rows.get(&endpoint) {
                    Some(row) if row.user_id == user_id => {
                        rows.remove(&endpoint);
                        Ok(true)
                    }
                    _ => Ok(false),
                }
            }
        }

        fn update_notifications(
            &self,
            _req: UpdateNotificationsRequest,
        ) -> impl Future<Output = Result<(), Report>> + Send {
            async { unreachable!("should not be called") }
        }

        fn update_notifications_and_return<T: DeserializeOwned + Send>(
            &self,
            _req: UpdateNotificationsRequest,
        ) -> impl Future<Output = Result<Vec<UserNotificationRow<T>>, Report>> + Send {
            async { unreachable!("should not be called") }
        }

        fn update_notifications_for_entities<T: DeserializeOwned + Send>(
            &self,
            _req: UpdateNotificationsForEntitiesRequest,
        ) -> impl Future<Output = Result<Vec<UserNotificationRow<T>>, Report>> + Send {
            async { unreachable!("should not be called") }
        }

        fn get_user_notifications<T: DeserializeOwned + Send>(
            &self,
            _user_id: MacroUserIdStr<'_>,
            _limit: Option<u32>,
            _cursor: Query<Uuid, CreatedAt, ()>,
            _filters: crate::domain::models::request::NotificationListFilters,
        ) -> impl Future<Output = Result<Paginated<UserNotificationRow<T>, String>, Report>> + Send
        {
            async { unreachable!("should not be called") }
        }

        fn get_user_notifications_by_event_item_ids<T: DeserializeOwned + Send>(
            &self,
            _req: GetNotificationsByEventItemIdsRequest<'_>,
        ) -> impl Future<Output = Result<Paginated<UserNotificationRow<T>, String>, Report>> + Send
        {
            async { unreachable!("should not be called") }
        }

        fn get_entity_notifications_batch<T: DeserializeOwned + Send>(
            &self,
            _user_id: MacroUserIdStr<'_>,
            _entity_refs: Vec<Entity<'static>>,
            _query: crate::domain::models::entity_query::EntityNotificationQuery,
        ) -> impl Future<
            Output = Result<HashMap<Entity<'static>, Vec<UserNotificationRow<T>>>, Report>,
        > + Send {
            async { unreachable!("should not be called") }
        }

        fn get_user_notification_by_id<T: DeserializeOwned + Send>(
            &self,
            _user_id: MacroUserIdStr<'_>,
            _notification_id: Uuid,
        ) -> impl Future<Output = Result<Option<UserNotificationRow<T>>, Report>> + Send {
            async { unreachable!("should not be called") }
        }

        fn delete_user_notification(
            &self,
            _user_id: MacroUserIdStr<'_>,
            _notification_id: Uuid,
        ) -> impl Future<Output = Result<(), Report>> + Send {
            async { unreachable!("should not be called") }
        }

        fn bulk_delete_user_notifications(
            &self,
            _user_id: MacroUserIdStr<'_>,
            _notification_ids: &[Uuid],
        ) -> impl Future<Output = Result<(), Report>> + Send {
            async { unreachable!("should not be called") }
        }

        fn register_device(
            &self,
            _user_id: MacroUserIdStr<'_>,
            _device_token: &str,
            _device_type: &DeviceType,
            _native_call_capable: bool,
        ) -> impl Future<Output = Result<(), Report>> + Send {
            async { unreachable!("should not be called") }
        }

        fn unregister_device(
            &self,
            _user_id: MacroUserIdStr<'_>,
            _device_token: &str,
            _device_type: &DeviceType,
        ) -> impl Future<Output = Result<(), Report>> + Send {
            async { unreachable!("should not be called") }
        }

        fn get_disabled_notification_types(
            &self,
            _user_id: MacroUserIdStr<'_>,
        ) -> impl Future<Output = Result<Vec<DisabledNotificationType>, Report>> + Send {
            async { unreachable!("should not be called") }
        }

        fn disable_notification_type(
            &self,
            _user_id: MacroUserIdStr<'_>,
            _type_name: &str,
        ) -> impl Future<Output = Result<(), Report>> + Send {
            async { unreachable!("should not be called") }
        }

        fn enable_notification_type(
            &self,
            _user_id: MacroUserIdStr<'_>,
            _type_name: &str,
        ) -> impl Future<Output = Result<(), Report>> + Send {
            async { unreachable!("should not be called") }
        }
    }

    static BLOCKABLE: std::sync::LazyLock<HashSet<&'static str>> =
        std::sync::LazyLock::new(HashSet::new);

    fn test_router(
        service: WebPushHttpService,
    ) -> (Router, Arc<Mutex<HashMap<String, StoredSubscription>>>) {
        let rows = Arc::clone(&service.rows);
        let hmac_key = Hmac::<Sha256>::new_from_slice(b"test-key").unwrap();
        let authorization_state = MacroAuthorizationState::new(Arc::new(FakeAuthorizationService));
        let state =
            NotificationRouterState::new(service, &BLOCKABLE, hmac_key, authorization_state);
        let router = Router::new()
            .nest(
                "/v1/web_push",
                super::router::<WebPushHttpService, FakeAuthorizationService>(),
            )
            .with_state(state);
        (router, rows)
    }

    fn row_exists(rows: &Arc<Mutex<HashMap<String, StoredSubscription>>>, endpoint: &str) -> bool {
        rows.lock().expect("rows").contains_key(endpoint)
    }

    fn subscription_body() -> String {
        serde_json::json!({
            "endpoint": ALLOWED_ENDPOINT,
            "p256dh": P256DH,
            "auth": AUTH_SECRET,
        })
        .to_string()
    }

    async fn exchange(
        router: &Router,
        method: &str,
        uri: &str,
        body: Option<&str>,
        headers: &[(&str, &str)],
    ) -> (StatusCode, String) {
        let mut builder = Request::builder().uri(uri).method(method);
        for &(name, value) in headers {
            builder = builder.header(name, value);
        }
        if body.is_some() {
            builder = builder.header("content-type", "application/json");
        }
        let request = builder
            .body(axum::body::Body::from(body.unwrap_or_default().to_string()))
            .unwrap();
        let response = router.clone().oneshot(request).await.unwrap();
        let status = response.status();
        let bytes = response.into_body().collect().await.unwrap().to_bytes();
        (status, String::from_utf8(bytes.to_vec()).unwrap())
    }

    fn bearer() -> [(&'static str, &'static str); 1] {
        [("authorization", VALID_AUTHORIZATION_HEADER)]
    }

    fn assert_omits_secrets(body: &str) {
        assert!(!body.contains("GEHEIM"), "endpoint leaked: {body}");
        assert!(!body.contains("QUERYSECRET"), "query leaked: {body}");
        assert!(!body.contains(P256DH), "p256dh leaked: {body}");
        assert!(!body.contains(AUTH_SECRET), "auth leaked: {body}");
        assert!(
            !body.contains(ALLOWED_ENDPOINT),
            "endpoint url leaked: {body}"
        );
    }

    #[tokio::test]
    async fn web_push_http_without_token_is_unauthorized() {
        let (router, _) = test_router(WebPushHttpService::enabled());
        for (method, uri, body) in [
            ("GET", "/v1/web_push/vapid_public_key", None),
            (
                "PUT",
                "/v1/web_push/subscriptions",
                Some(subscription_body()),
            ),
            (
                "DELETE",
                "/v1/web_push/subscriptions",
                Some(subscription_body()),
            ),
        ] {
            let (status, _) = exchange(&router, method, uri, body.as_deref(), &[]).await;
            assert_eq!(status, StatusCode::UNAUTHORIZED, "{method} {uri}");
        }
    }

    #[tokio::test]
    async fn web_push_http_internal_key_is_forbidden() {
        let (router, _) = test_router(WebPushHttpService::enabled());
        let headers = [
            (INTERNAL_API_KEY_HEADER, VALID_INTERNAL_KEY),
            (INTERNAL_MACRO_USER_ID_HEADER, VALID_USER_ID),
        ];
        let (status, _) = exchange(
            &router,
            "GET",
            "/v1/web_push/vapid_public_key",
            None,
            &headers,
        )
        .await;
        assert_eq!(status, StatusCode::FORBIDDEN);
    }

    #[tokio::test]
    async fn web_push_http_public_key_is_unavailable_when_channel_is_off() {
        let (router, _) = test_router(WebPushHttpService::disabled());
        let (status, body) = exchange(
            &router,
            "GET",
            "/v1/web_push/vapid_public_key",
            None,
            &bearer(),
        )
        .await;
        assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
        assert!(body.contains("web push is disabled"), "{body}");
    }

    #[tokio::test]
    async fn web_push_http_valid_token_stores_allowed_host() {
        let (router, rows) = test_router(WebPushHttpService::enabled());
        let (status, body) = exchange(
            &router,
            "GET",
            "/v1/web_push/vapid_public_key",
            None,
            &bearer(),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert!(body.contains(FIXTURE_PUBLIC_KEY), "{body}");
        assert_omits_secrets(&body);

        let stored = subscription_body();
        let (status, body) = exchange(
            &router,
            "PUT",
            "/v1/web_push/subscriptions",
            Some(&stored),
            &bearer(),
        )
        .await;
        assert_eq!(status, StatusCode::OK, "{body}");
        assert_omits_secrets(&body);
        {
            let guard = rows.lock().expect("rows");
            let row = guard.get(ALLOWED_ENDPOINT).expect("stored subscription");
            assert_eq!(row.p256dh, P256DH);
            assert_eq!(row.auth, AUTH_SECRET);
            assert_eq!(row.user_id, VALID_USER_ID);
        }

        let delete_body = serde_json::json!({ "endpoint": ALLOWED_ENDPOINT }).to_string();
        let (status, body) = exchange(
            &router,
            "DELETE",
            "/v1/web_push/subscriptions",
            Some(&delete_body),
            &bearer(),
        )
        .await;
        assert_eq!(status, StatusCode::OK, "{body}");
        assert!(!row_exists(&rows, ALLOWED_ENDPOINT));

        let (status, body) = exchange(
            &router,
            "DELETE",
            "/v1/web_push/subscriptions",
            Some(&delete_body),
            &bearer(),
        )
        .await;
        assert_eq!(status, StatusCode::NOT_FOUND, "{body}");
        assert!(body.contains("subscription not found"), "{body}");
        assert_omits_secrets(&body);
    }

    #[tokio::test]
    async fn web_push_http_rejects_http_and_loopback() {
        let (router, rows) = test_router(WebPushHttpService::enabled());
        for endpoint in [
            "http://fcm.googleapis.com/fcm/send/token",
            "https://127.0.0.1/push",
            concat!(
                "https://user:pass",
                "@",
                "fcm.googleapis.com/fcm/send/token"
            ),
            "https://fcm.googleapis.com:8443/fcm/send/token",
        ] {
            let body = serde_json::json!({
                "endpoint": endpoint,
                "p256dh": P256DH,
                "auth": AUTH_SECRET,
            })
            .to_string();
            let (status, response) = exchange(
                &router,
                "PUT",
                "/v1/web_push/subscriptions",
                Some(&body),
                &bearer(),
            )
            .await;
            assert_eq!(status, StatusCode::BAD_REQUEST, "{endpoint}: {response}");
            assert!(
                response.contains("invalid subscription endpoint"),
                "{response}"
            );
            assert!(!response.contains(endpoint), "{response}");
            assert!(!row_exists(&rows, endpoint));
        }
    }

    #[tokio::test]
    async fn web_push_http_store_failure_uses_fixed_error() {
        let (router, _) = test_router(WebPushHttpService::failing_store());
        let body = subscription_body();
        let (status, response) = exchange(
            &router,
            "PUT",
            "/v1/web_push/subscriptions",
            Some(&body),
            &bearer(),
        )
        .await;
        assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR, "{response}");
        assert!(
            response.contains("unable to store subscription"),
            "{response}"
        );
        assert_omits_secrets(&response);
    }

    #[tokio::test(flavor = "current_thread")]
    async fn web_push_http_logs_host_and_omits_endpoint_and_keys() {
        let logs = CapturedLogs::default();
        let _guard = tracing::subscriber::set_default(logs.subscriber());
        let (router, _) = test_router(WebPushHttpService::enabled());
        let body = subscription_body();
        let (status, _) = exchange(
            &router,
            "PUT",
            "/v1/web_push/subscriptions",
            Some(&body),
            &bearer(),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        let text = logs.text();
        assert!(
            text.contains("updates.push.services.mozilla.com"),
            "host may be logged: {text}"
        );
        assert!(!text.contains("GEHEIM"), "push token leaked: {text}");
        assert!(!text.contains("QUERYSECRET"), "query leaked: {text}");
        assert!(!text.contains(P256DH), "p256dh leaked: {text}");
        assert!(!text.contains(AUTH_SECRET), "auth leaked: {text}");
        assert!(!text.contains(ALLOWED_ENDPOINT), "url leaked: {text}");
    }
}
