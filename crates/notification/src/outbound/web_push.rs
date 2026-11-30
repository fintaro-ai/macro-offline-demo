//! Encrypted browser-push delivery.
//!
//! The payload is at most 128 bytes. Logs carry the stored host and the HTTP
//! status. The endpoint, the browser keys, the VAPID private key, and the
//! payload stay out of tracing events. A transport error is not logged either:
//! its `Display` includes the endpoint URL.

use std::time::Duration;

use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use http::Uri;
use rootcause::Report;
use web_push_native::jwt_simple::algorithms::{ECDSAP256PublicKeyLike, ES256KeyPair};
use web_push_native::{Auth, WebPushBuilder};

#[cfg(test)]
use crate::outbound::web_push_subscription::WebPushSubscriptionDbOps;

use crate::domain::models::queue_message::WebPushStoredSubscription;
use crate::domain::ports::WebPushSender;
use crate::domain::web_push::{MAX_PAYLOAD_BYTES, WebPushDelivery, browser_keys};
#[cfg(test)]
use crate::domain::web_push::{WebPushRowWrite, web_push_row_write};

const PUSH_TTL: Duration = Duration::from_secs(60);
const HTTP_TIMEOUT: Duration = Duration::from_secs(10);
/// One stored browser subscription. The endpoint is the dial target.
pub struct WebPushTarget<'a> {
    /// Push-service URL. Never log this.
    pub endpoint: &'a str,
    /// Host column written at registration. Safe to log.
    pub endpoint_host: &'a str,
    /// Browser P-256 key, base64url. Never log this.
    pub p256dh: &'a str,
    /// Browser auth secret, base64url. Never log this.
    pub auth: &'a str,
}

/// Uncompressed P-256 public key, base64url, for `applicationServerKey`.
///
/// `private_b64url` is 32 bytes, base64url, no padding.
pub fn vapid_public_key(private_b64url: &str) -> Result<String, Report> {
    let pair = vapid_key_pair(private_b64url)?;
    let uncompressed = pair.public_key().public_key().to_bytes_uncompressed();
    Ok(URL_SAFE_NO_PAD.encode(uncompressed))
}

/// Public key handed to browsers, or `None` when the channel stays off.
///
/// `WEB_PUSH_ENABLED=true` without a parseable key refuses startup. A disabled
/// channel ignores a missing or unusable key so the service still starts.
pub fn vapid_public_key_when_enabled(
    enabled: bool,
    private_b64url: Option<&str>,
) -> Result<Option<String>, Report> {
    if !enabled {
        return Ok(None);
    }
    let Some(private_b64url) = private_b64url.filter(|key| !key.is_empty()) else {
        return Err(rootcause::report!(
            "VAPID_PRIVATE_KEY must be provided when WEB_PUSH_ENABLED is true"
        ));
    };
    Ok(Some(vapid_public_key(private_b64url)?))
}

#[cfg(test)]
async fn deliver_web_push<D: WebPushSubscriptionDbOps>(
    db: &D,
    subscription_id: uuid::Uuid,
    vapid_private_key: &str,
    target: WebPushTarget<'_>,
    payload: &[u8],
) -> Result<WebPushDelivery, Report> {
    let delivery = HttpWebPushSender::new(vapid_private_key, "https://example.test".to_owned())?
        .attempt(target, payload)
        .await?;
    apply_delivery(db, subscription_id, delivery).await
}

/// HTTPS sender for browser push, with a shared connection pool and VAPID key.
pub struct HttpWebPushSender {
    client: reqwest::Client,
    vapid_key: ES256KeyPair,
    contact: String,
}

impl HttpWebPushSender {
    /// Set up a sender at startup. Push services cannot redirect requests.
    pub fn new(private_b64url: &str, contact: String) -> Result<Self, Report> {
        let client = reqwest::Client::builder()
            .timeout(HTTP_TIMEOUT)
            .connect_timeout(HTTP_TIMEOUT)
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .map_err(|_| rootcause::report!("web push client"))?;
        let vapid_key = vapid_key_pair(private_b64url)?;
        Ok(Self {
            client,
            vapid_key,
            contact,
        })
    }

    async fn attempt(
        &self,
        target: WebPushTarget<'_>,
        payload: &[u8],
    ) -> Result<WebPushDelivery, Report> {
        if payload.len() > MAX_PAYLOAD_BYTES {
            return Err(rootcause::report!("web push payload exceeds 128 bytes"));
        }
        post_web_push(
            &self.client,
            &self.vapid_key,
            &self.contact,
            &target,
            payload,
        )
        .await
    }
}

impl WebPushSender for HttpWebPushSender {
    fn send<'a>(
        &'a self,
        subscription: &'a WebPushStoredSubscription,
        payload: &'a [u8],
    ) -> futures::future::BoxFuture<'a, Result<WebPushDelivery, Report>> {
        Box::pin(self.attempt(
            WebPushTarget {
                endpoint: &subscription.endpoint,
                endpoint_host: &subscription.endpoint_host,
                p256dh: &subscription.p256dh,
                auth: &subscription.auth_secret,
            },
            payload,
        ))
    }
}

#[cfg(test)]
async fn apply_delivery<D: WebPushSubscriptionDbOps>(
    db: &D,
    subscription_id: uuid::Uuid,
    delivery: WebPushDelivery,
) -> Result<WebPushDelivery, Report> {
    match web_push_row_write(delivery) {
        WebPushRowWrite::Success => db.record_web_push_success(subscription_id).await?,
        WebPushRowWrite::Delete => {
            db.delete_web_push_subscription_by_id(subscription_id)
                .await?;
        }
        WebPushRowWrite::RateLimit => db.record_web_push_rate_limit(subscription_id).await?,
        WebPushRowWrite::Retry | WebPushRowWrite::None => {}
    }
    Ok(delivery)
}

async fn post_web_push(
    client: &reqwest::Client,
    vapid_key: &ES256KeyPair,
    contact: &str,
    target: &WebPushTarget<'_>,
    payload: &[u8],
) -> Result<WebPushDelivery, Report> {
    let host = loggable_host(target.endpoint_host);
    if !endpoint_may_be_dialed(target.endpoint) {
        tracing::info!(host = %host, "web push endpoint rejected");
        return Ok(WebPushDelivery::Failed { status: 0 });
    }
    let request = match build_web_push_request(vapid_key, contact, target, payload) {
        Ok(request) => request,
        Err(()) => {
            tracing::info!(host = %host, "web push subscription rejected");
            return Ok(WebPushDelivery::Failed { status: 0 });
        }
    };

    let (parts, body) = request.into_parts();
    let method: reqwest::Method = parts
        .method
        .as_str()
        .parse()
        .map_err(|_| rootcause::report!("web push client"))?;
    let url = parts
        .uri
        .to_string()
        .parse::<reqwest::Url>()
        .map_err(|_| rootcause::report!("web push client"))?;
    let mut builder = client.request(method, url);
    for (name, value) in parts.headers.iter() {
        builder = builder.header(name.as_str(), value.as_bytes());
    }
    // Drop the reqwest error. Its Display contains the endpoint URL.
    let status = match builder.body(body).send().await {
        Ok(response) => response.status().as_u16(),
        Err(_) => {
            tracing::info!(host = %host, "web push transport failed");
            return Ok(WebPushDelivery::Retry { status: 0 });
        }
    };
    tracing::info!(host = %host, status, "web push response");
    Ok(classify_status(status))
}

fn classify_status(status: u16) -> WebPushDelivery {
    match status {
        201 | 204 => WebPushDelivery::Delivered,
        404 | 410 => WebPushDelivery::Gone,
        429 => WebPushDelivery::Retry { status },
        500..=599 => WebPushDelivery::Retry { status },
        _ => WebPushDelivery::Failed { status },
    }
}

fn build_web_push_request(
    vapid_key: &ES256KeyPair,
    contact: &str,
    target: &WebPushTarget<'_>,
    payload: &[u8],
) -> Result<http::Request<Vec<u8>>, ()> {
    let uri: Uri = target.endpoint.parse().map_err(|_| ())?;
    let (public, auth) = browser_keys(target.p256dh, target.auth)?;
    let mut request = WebPushBuilder::new(uri, public, Auth::from(auth))
        .with_valid_duration(PUSH_TTL)
        .with_vapid(vapid_key, contact)
        .build(payload.to_vec())
        .map_err(|_| ())?;
    request.headers_mut().insert(
        http::HeaderName::from_static("urgency"),
        http::HeaderValue::from_static("normal"),
    );
    Ok(request)
}

fn vapid_key_pair(private_b64url: &str) -> Result<ES256KeyPair, Report> {
    let bytes = URL_SAFE_NO_PAD
        .decode(private_b64url)
        .map_err(|_| rootcause::report!("invalid VAPID private key"))?;
    if bytes.len() != 32 {
        return Err(rootcause::report!("invalid VAPID private key"));
    }
    ES256KeyPair::from_bytes(&bytes).map_err(|_| rootcause::report!("invalid VAPID private key"))
}

fn endpoint_may_be_dialed(endpoint: &str) -> bool {
    if crate::domain::web_push::web_push_endpoint_host(endpoint).is_ok() {
        return true;
    }
    #[cfg(test)]
    {
        local_fake_push_endpoint(endpoint)
    }
    #[cfg(not(test))]
    {
        false
    }
}

/// The column is a host. A value with a path or a space is not logged.
fn loggable_host(endpoint_host: &str) -> &str {
    if endpoint_host.is_empty()
        || endpoint_host.contains('/')
        || endpoint_host.contains(' ')
        || endpoint_host.contains('@')
    {
        "invalid"
    } else {
        endpoint_host
    }
}

/// The local fake server is plain HTTP on `127.0.0.1`. Production builds
/// reject that host. Tests are the only caller.
#[cfg(test)]
fn local_fake_push_endpoint(endpoint: &str) -> bool {
    let Ok(url) = url::Url::parse(endpoint) else {
        return false;
    };
    url.scheme() == "http"
        && url.host_str() == Some("127.0.0.1")
        && url.username().is_empty()
        && url.password().is_none()
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use base64::Engine as _;
    use base64::engine::general_purpose::URL_SAFE_NO_PAD;
    use macro_db_migrator::MACRO_DB_MIGRATIONS;
    use macro_user_id::user_id::MacroUserIdStr;
    use web_push_native::p256::elliptic_curve::rand_core::OsRng;
    use web_push_native::p256::elliptic_curve::sec1::ToEncodedPoint;

    use super::{
        HttpWebPushSender, MAX_PAYLOAD_BYTES, WebPushDelivery, WebPushTarget, deliver_web_push,
        loggable_host, vapid_key_pair, vapid_public_key, vapid_public_key_when_enabled,
    };
    use crate::outbound::web_push_fake::{CapturedLogs, FakePushServer};
    use crate::outbound::web_push_subscription::WebPushSubscriptionDbOps;

    const VAPID_CONTACT: &str = "https://example.test";
    const STORED_HOST: &str = "updates.push.services.mozilla.com";
    const AUTH_RAW: &[u8; 16] = b"0123456789abcdef";

    struct FixtureKeys {
        vapid_private: String,
        p256dh: String,
        auth: String,
        ua_secret: web_push_native::p256::SecretKey,
    }

    fn fixture_keys() -> FixtureKeys {
        let vapid = web_push_native::p256::SecretKey::random(&mut OsRng);
        let ua = web_push_native::p256::SecretKey::random(&mut OsRng);
        let p256dh = URL_SAFE_NO_PAD.encode(ua.public_key().to_encoded_point(false).as_bytes());
        FixtureKeys {
            vapid_private: URL_SAFE_NO_PAD.encode(vapid.to_bytes()),
            p256dh,
            auth: URL_SAFE_NO_PAD.encode(AUTH_RAW),
            ua_secret: ua,
        }
    }

    fn target<'a>(endpoint: &'a str, keys: &'a FixtureKeys) -> WebPushTarget<'a> {
        WebPushTarget {
            endpoint,
            endpoint_host: STORED_HOST,
            p256dh: &keys.p256dh,
            auth: &keys.auth,
        }
    }

    #[test]
    fn web_push_send_public_key_is_uncompressed_and_required_only_when_enabled() {
        let keys = fixture_keys();
        let encoded = vapid_public_key(&keys.vapid_private).expect("public key");
        let decoded = URL_SAFE_NO_PAD.decode(&encoded).expect("decode public key");
        assert_eq!(decoded.len(), 65);
        assert_eq!(decoded[0], 0x04);
        let secret = web_push_native::p256::SecretKey::from_slice(
            &URL_SAFE_NO_PAD
                .decode(&keys.vapid_private)
                .expect("decode private"),
        )
        .expect("p256 secret");
        assert_eq!(
            decoded.as_slice(),
            secret.public_key().to_encoded_point(false).as_bytes()
        );

        assert!(vapid_public_key("not-a-key").is_err());
        assert!(vapid_public_key("").is_err());
        assert!(vapid_public_key_when_enabled(true, None).is_err());
        assert!(vapid_public_key_when_enabled(true, Some("")).is_err());
        assert!(vapid_public_key_when_enabled(true, Some("qq")).is_err());
        assert_eq!(
            vapid_public_key_when_enabled(false, Some("qq")).expect("disabled ignores a bad key"),
            None
        );
        assert_eq!(
            vapid_public_key_when_enabled(true, Some(&keys.vapid_private)).expect("enabled"),
            Some(encoded)
        );
    }

    #[test]
    fn web_push_send_roundtrip_decrypts_128_byte_payload() {
        let keys = fixture_keys();
        let payload = vec![b'A'; MAX_PAYLOAD_BYTES];
        let endpoint = "https://updates.push.services.mozilla.com/wpush/v2/fixture";
        let request = super::build_web_push_request(
            &vapid_key_pair(&keys.vapid_private).expect("fixture key"),
            VAPID_CONTACT,
            &target(endpoint, &keys),
            &payload,
        )
        .expect("build");

        assert_eq!(request.headers().get("ttl").expect("ttl").as_bytes(), b"60");
        assert_eq!(
            request
                .headers()
                .get("urgency")
                .expect("urgency")
                .as_bytes(),
            b"normal"
        );
        assert_eq!(
            request
                .headers()
                .get("content-encoding")
                .expect("encoding")
                .as_bytes(),
            b"aes128gcm"
        );
        let authorization = request
            .headers()
            .get("authorization")
            .expect("vapid")
            .to_str()
            .expect("authorization ascii");
        assert_eq!(jwt_subject(authorization), VAPID_CONTACT);

        let decrypted = super::decrypt_web_push_for_test(request.body(), &keys.ua_secret, AUTH_RAW);
        assert_eq!(decrypted, payload);
    }

    #[tokio::test(flavor = "current_thread")]
    async fn web_push_send_logs_host_and_status_without_the_token() {
        let server = FakePushServer::spawn().expect("bind fake push server");
        server.script([201]);
        let keys = fixture_keys();
        let endpoint = format!("http://{}/wpush/v2/GEHEIM", server.addr());
        let payload = b"PUSHBODYMARKER________________";
        let logs = CapturedLogs::default();
        let subscriber = tracing_subscriber::fmt()
            .without_time()
            .with_ansi(false)
            .with_max_level(tracing::Level::INFO)
            .with_writer(logs.clone())
            .finish();
        let _guard = tracing::subscriber::set_default(subscriber);

        let delivery = HttpWebPushSender::new(&keys.vapid_private, VAPID_CONTACT.to_owned())
            .expect("fixture sender")
            .attempt(target(&endpoint, &keys), payload)
            .await
            .expect("post");
        drop(_guard);

        assert_eq!(delivery, WebPushDelivery::Delivered);
        assert_eq!(server.counts().created, 1);
        let text = logs.text();
        assert!(
            text.contains(STORED_HOST),
            "stored host may be logged: {text}"
        );
        assert!(!text.contains("GEHEIM"), "push token leaked: {text}");
        assert!(!text.contains("PUSHBODYMARKER"), "body leaked: {text}");
        assert!(!text.contains("/wpush/"), "url path leaked: {text}");
        assert!(!text.contains(&endpoint), "endpoint url leaked: {text}");
        assert_eq!(loggable_host("https://evil.example/token"), "invalid");
    }

    #[sqlx::test(
        migrator = "MACRO_DB_MIGRATIONS",
        fixtures(path = "../../fixtures", scripts("web_push_users"))
    )]
    async fn web_push_send_applies_push_service_status_to_the_row(pool: sqlx::PgPool) {
        let server = FakePushServer::spawn().expect("bind fake push server");
        let keys = fixture_keys();
        let user = MacroUserIdStr::try_from_email("push@example.com").expect("fixture user");

        let oversized = format!("http://{}/wpush/v2/oversize", server.addr());
        let oversized_id = seed(&pool, &user, &oversized, &keys).await;
        let too_big = vec![b'B'; MAX_PAYLOAD_BYTES + 1];
        let error = deliver_web_push(
            &pool,
            oversized_id,
            &keys.vapid_private,
            target(&oversized, &keys),
            &too_big,
        )
        .await
        .expect_err("payload over 128 bytes");
        assert!(!error.to_string().contains("BBBB"));
        assert_eq!(stored_failure_count(&pool, &oversized).await, Some(3));
        assert!(server.request_headers().is_empty());

        let blocked = "http://127.0.0.2/latest";
        let blocked_id = seed(&pool, &user, blocked, &keys).await;
        let blocked_delivery = deliver_web_push(
            &pool,
            blocked_id,
            &keys.vapid_private,
            target(blocked, &keys),
            b"blocked",
        )
        .await
        .expect("rejected endpoint");
        assert_eq!(blocked_delivery, WebPushDelivery::Failed { status: 0 });
        assert_eq!(stored_failure_count(&pool, blocked).await, Some(3));
        assert!(server.request_headers().is_empty());

        let cases = [
            (
                201_u16,
                "created",
                WebPushDelivery::Delivered,
                Some(0),
                true,
            ),
            (204, "no-content", WebPushDelivery::Delivered, Some(0), true),
            (404, "missing", WebPushDelivery::Gone, None, false),
            (410, "gone", WebPushDelivery::Gone, None, false),
            (
                401,
                "unauthorized",
                WebPushDelivery::Failed { status: 401 },
                Some(3),
                false,
            ),
            (
                429,
                "rate-limit",
                WebPushDelivery::Retry { status: 429 },
                Some(4),
                false,
            ),
            (
                500,
                "upstream",
                WebPushDelivery::Retry { status: 500 },
                Some(3),
                false,
            ),
            (
                400,
                "bad-request",
                WebPushDelivery::Failed { status: 400 },
                Some(3),
                false,
            ),
        ];
        server.script(cases.iter().map(|(status, _, _, _, _)| *status));
        for (status, suffix, expected, failure_count, success) in cases {
            let endpoint = format!("http://{}/wpush/v2/{suffix}", server.addr());
            let subscription_id = seed(&pool, &user, &endpoint, &keys).await;
            let delivery = tokio::time::timeout(
                Duration::from_secs(5),
                deliver_web_push(
                    &pool,
                    subscription_id,
                    &keys.vapid_private,
                    target(&endpoint, &keys),
                    b"id",
                ),
            )
            .await
            .expect("push attempt timed out")
            .expect("deliver");
            assert_eq!(delivery, expected, "status {status}");
            assert_eq!(
                stored_failure_count(&pool, &endpoint).await,
                failure_count,
                "status {status}"
            );
            assert_eq!(
                has_success_timestamp(&pool, &endpoint).await,
                success,
                "status {status}"
            );
        }

        let headers = server.request_headers();
        assert_eq!(headers.len(), cases.len());
        for header in headers {
            assert_eq!(header.ttl, "60");
            assert_eq!(header.urgency, "normal");
            assert_eq!(header.content_encoding, "aes128gcm");
            assert!(header.has_authorization);
        }
    }

    async fn seed(
        pool: &sqlx::PgPool,
        user: &MacroUserIdStr<'static>,
        endpoint: &str,
        keys: &FixtureKeys,
    ) -> uuid::Uuid {
        pool.upsert_web_push_subscription(
            user.clone(),
            endpoint,
            STORED_HOST,
            &keys.p256dh,
            &keys.auth,
        )
        .await
        .expect("upsert");
        sqlx::query_scalar!(
            r#"
            UPDATE notification_web_push_subscription
            SET failure_count = 3, last_success_at = NULL
            WHERE endpoint = $1
            RETURNING id
            "#,
            endpoint,
        )
        .fetch_one(pool)
        .await
        .expect("seed failure count")
    }

    async fn stored_failure_count(pool: &sqlx::PgPool, endpoint: &str) -> Option<i32> {
        sqlx::query_scalar!(
            r#"
            SELECT failure_count
            FROM notification_web_push_subscription
            WHERE endpoint = $1
            "#,
            endpoint,
        )
        .fetch_optional(pool)
        .await
        .expect("read failure count")
    }

    async fn has_success_timestamp(pool: &sqlx::PgPool, endpoint: &str) -> bool {
        let stamped = sqlx::query_scalar!(
            r#"
            SELECT last_success_at IS NOT NULL AS "stamped!"
            FROM notification_web_push_subscription
            WHERE endpoint = $1
            "#,
            endpoint,
        )
        .fetch_optional(pool)
        .await
        .expect("read success timestamp");
        stamped.unwrap_or(false)
    }

    fn jwt_subject(authorization: &str) -> String {
        let token = authorization
            .split(',')
            .next()
            .and_then(|part| part.trim().strip_prefix("vapid t="))
            .expect("vapid token");
        let payload = token.split('.').nth(1).expect("jwt payload");
        let bytes = URL_SAFE_NO_PAD.decode(payload).expect("jwt payload bytes");
        let json: serde_json::Value = serde_json::from_slice(&bytes).expect("jwt json");
        json["sub"].as_str().expect("sub").to_string()
    }
}

/// Decrypt a push the way the browser does. Test-only.
#[cfg(test)]
pub(crate) fn decrypt_web_push_for_test(
    ciphertext: &[u8],
    ua_secret: &web_push_native::p256::SecretKey,
    auth: &[u8],
) -> Vec<u8> {
    use web_push_native::p256::elliptic_curve::sec1::ToEncodedPoint;

    assert!(ciphertext.len() >= 21, "aes128gcm header");
    let idlen = usize::from(ciphertext[20]);
    let as_public_bytes = &ciphertext[21..21 + idlen];
    let as_public = web_push_native::p256::PublicKey::from_sec1_bytes(as_public_bytes)
        .expect("ephemeral public key");
    let ua_public = ua_secret.public_key();
    let shared = web_push_native::p256::ecdh::diffie_hellman(
        ua_secret.to_nonzero_scalar(),
        as_public.as_affine(),
    );
    let mut info = Vec::new();
    info.extend_from_slice(b"WebPush: info");
    info.push(0);
    info.extend_from_slice(ua_public.to_encoded_point(false).as_bytes());
    info.extend_from_slice(as_public.to_encoded_point(false).as_bytes());
    let mut ikm = [0u8; 32];
    hkdf::Hkdf::<sha2::Sha256>::new(Some(auth), shared.raw_secret_bytes())
        .expand(&info, &mut ikm)
        .expect("ikm");
    ece_native::decrypt(ikm, ciphertext.to_vec()).expect("ece decrypt")
}
