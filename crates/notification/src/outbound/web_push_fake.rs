//! Local stand-in for a browser push service.
//!
//! The listener accepts connections on `127.0.0.1` only. A scripted status is
//! returned for each POST. The path is the push token and the body is the
//! encrypted payload, so neither is written to a tracing event. Callers may
//! log the endpoint host.

use std::collections::VecDeque;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use url::Url;

/// How many times each push-service status was returned.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) struct StatusCounts {
    /// HTTP 201.
    pub created: u32,
    /// HTTP 401.
    pub unauthorized: u32,
    /// HTTP 404.
    pub not_found: u32,
    /// HTTP 410.
    pub gone: u32,
    /// HTTP 429.
    pub too_many_requests: u32,
}

/// Headers of one accepted POST. The authorization value and the path are omitted.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub(crate) struct PushRequestHeaders {
    /// `TTL` header.
    pub ttl: String,
    /// `Urgency` header.
    pub urgency: String,
    /// `Content-Encoding` header.
    pub content_encoding: String,
    /// Whether an `Authorization` header was present. The value is not kept.
    pub has_authorization: bool,
}

struct Shared {
    shutdown: AtomicBool,
    script: Mutex<VecDeque<u16>>,
    counts: Mutex<StatusCounts>,
    logs: Mutex<Option<CapturedLogs>>,
    headers: Mutex<Vec<PushRequestHeaders>>,
    /// Ciphertext kept for tests. It is not written to a tracing event.
    bodies: Mutex<Vec<Vec<u8>>>,
}

/// Push service bound to localhost. Dropping it stops the accept loop.
pub(crate) struct FakePushServer {
    addr: SocketAddr,
    shared: Arc<Shared>,
    join: Option<JoinHandle<()>>,
}

impl FakePushServer {
    /// Bind `127.0.0.1:0` and answer POSTs on a background thread.
    pub(crate) fn spawn() -> std::io::Result<Self> {
        let listener = TcpListener::bind(SocketAddr::from(([127, 0, 0, 1], 0)))?;
        let addr = listener.local_addr()?;
        let shared = Arc::new(Shared {
            shutdown: AtomicBool::new(false),
            script: Mutex::new(VecDeque::new()),
            counts: Mutex::new(StatusCounts::default()),
            logs: Mutex::new(None),
            headers: Mutex::new(Vec::new()),
            bodies: Mutex::new(Vec::new()),
        });
        let background = Arc::clone(&shared);
        let join = thread::Builder::new()
            .name("web-push-fake".into())
            .spawn(move || accept_loop(listener, background))?;
        Ok(Self {
            addr,
            shared,
            join: Some(join),
        })
    }

    /// Status codes to return, in order. An empty queue answers 201.
    pub(crate) fn script(&self, statuses: impl IntoIterator<Item = u16>) {
        *self.shared.script.lock().expect("push fake script") = VecDeque::from_iter(statuses);
    }

    /// Capture tracing from this server into `logs`.
    pub(crate) fn capture_logs(&self, logs: CapturedLogs) {
        *self.shared.logs.lock().expect("push fake logs") = Some(logs);
    }

    /// Address of the local listener.
    pub(crate) fn addr(&self) -> SocketAddr {
        self.addr
    }

    /// Status counts since spawn.
    pub(crate) fn counts(&self) -> StatusCounts {
        *self.shared.counts.lock().expect("push fake counts")
    }

    /// Headers of each accepted POST, in order. No URL and no authorization value.
    pub(crate) fn request_headers(&self) -> Vec<PushRequestHeaders> {
        self.shared
            .headers
            .lock()
            .expect("push fake headers")
            .clone()
    }

    /// Ciphertext of each accepted POST, in order. Not for logs.
    pub(crate) fn bodies(&self) -> Vec<Vec<u8>> {
        self.shared.bodies.lock().expect("push fake bodies").clone()
    }
}

impl Drop for FakePushServer {
    fn drop(&mut self) {
        self.shared.shutdown.store(true, Ordering::SeqCst);
        // Unblock `accept` without waiting for a timeout.
        let _ = TcpStream::connect(self.addr);
        if let Some(join) = self.join.take() {
            let _ = join.join();
        }
    }
}

/// Log only the host of a subscription endpoint.
///
/// The path is the push token. It must not appear in the event.
pub(crate) fn trace_endpoint_host(endpoint: &str) {
    let host = Url::parse(endpoint)
        .ok()
        .and_then(|url| url.host_str().map(str::to_string))
        .filter(|host| !host.contains('/'))
        .unwrap_or_else(|| "invalid".to_string());
    tracing::info!(host = %host, "web push target");
}

/// In-memory tracing writer shared by the test thread and the server thread.
#[derive(Clone, Default)]
pub(crate) struct CapturedLogs(Arc<Mutex<Vec<u8>>>);

impl CapturedLogs {
    pub(crate) fn text(&self) -> String {
        let bytes = self.0.lock().expect("captured logs").clone();
        String::from_utf8_lossy(&bytes).into_owned()
    }

    pub(crate) fn subscriber(&self) -> impl tracing::Subscriber + Send + Sync {
        tracing_subscriber::fmt()
            .without_time()
            .with_ansi(false)
            .with_max_level(tracing::Level::TRACE)
            .with_writer(self.clone())
            .finish()
    }
}

impl std::io::Write for CapturedLogs {
    fn write(&mut self, bytes: &[u8]) -> std::io::Result<usize> {
        self.0
            .lock()
            .expect("captured logs")
            .extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

impl<'a> tracing_subscriber::fmt::MakeWriter<'a> for CapturedLogs {
    type Writer = Self;

    fn make_writer(&'a self) -> Self::Writer {
        self.clone()
    }
}

fn accept_loop(listener: TcpListener, shared: Arc<Shared>) {
    while !shared.shutdown.load(Ordering::SeqCst) {
        match listener.accept() {
            Ok((stream, _)) if !shared.shutdown.load(Ordering::SeqCst) => {
                let _ = handle_connection(stream, &shared);
            }
            Ok(_) | Err(_) => break,
        }
    }
}

fn handle_connection(stream: TcpStream, shared: &Shared) -> std::io::Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(2)))?;
    stream.set_write_timeout(Some(Duration::from_secs(2)))?;
    let mut reader = BufReader::new(stream);
    let mut request_line = String::new();
    reader.read_line(&mut request_line)?;

    let mut host = String::from("invalid");
    let mut content_length = 0usize;
    let mut ttl = String::new();
    let mut urgency = String::new();
    let mut content_encoding = String::new();
    let mut has_authorization = false;
    loop {
        let mut line = String::new();
        reader.read_line(&mut line)?;
        if line == "\r\n" || line == "\n" {
            break;
        }
        let lower = line.to_ascii_lowercase();
        if let Some(value) = lower.strip_prefix("host:") {
            host = hostname_only(value);
        } else if let Some(value) = lower.strip_prefix("content-length:") {
            content_length = value.trim().parse().unwrap_or(0);
        } else if let Some(value) = lower.strip_prefix("ttl:") {
            ttl = value.trim().to_string();
        } else if let Some(value) = lower.strip_prefix("urgency:") {
            urgency = value.trim().to_string();
        } else if let Some(value) = lower.strip_prefix("content-encoding:") {
            content_encoding = value.trim().to_string();
        } else if lower.starts_with("authorization:") {
            has_authorization = true;
        }
    }
    shared
        .headers
        .lock()
        .expect("push fake headers")
        .push(PushRequestHeaders {
            ttl,
            urgency,
            content_encoding,
            has_authorization,
        });

    // The body is the encrypted payload. Keep it for the test that decrypts it.
    // Do not trace it.
    let capped = content_length.min(64 * 1024);
    let mut body = vec![0u8; capped];
    if capped > 0 {
        reader.read_exact(&mut body)?;
    }
    let unread = content_length.saturating_sub(capped);
    if unread > 0 {
        std::io::copy(
            &mut reader.by_ref().take(unread as u64),
            &mut std::io::sink(),
        )?;
    }
    shared.bodies.lock().expect("push fake bodies").push(body);
    drop(request_line);

    let status = next_status(shared);
    record_status(shared, status);
    emit_response_log(shared, &host, status);

    let reason = reason_phrase(status);
    let response =
        format!("HTTP/1.1 {status} {reason}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
    reader.get_mut().write_all(response.as_bytes())?;
    Ok(())
}

fn hostname_only(value: &str) -> String {
    let host = value.trim().split(':').next().unwrap_or("invalid");
    if host.is_empty() || host.contains('/') || host.contains(' ') {
        return "invalid".to_string();
    }
    host.to_string()
}

fn next_status(shared: &Shared) -> u16 {
    shared
        .script
        .lock()
        .expect("push fake script")
        .pop_front()
        .unwrap_or(201)
}

fn record_status(shared: &Shared, status: u16) {
    let mut counts = shared.counts.lock().expect("push fake counts");
    match status {
        201 => counts.created += 1,
        401 => counts.unauthorized += 1,
        404 => counts.not_found += 1,
        410 => counts.gone += 1,
        429 => counts.too_many_requests += 1,
        _ => {}
    }
}

fn emit_response_log(shared: &Shared, host: &str, status: u16) {
    let logs = shared.logs.lock().expect("push fake logs").clone();
    let Some(logs) = logs else {
        tracing::info!(host, status, "web push fake responded");
        return;
    };
    tracing::subscriber::with_default(logs.subscriber(), || {
        tracing::info!(host, status, "web push fake responded");
    });
}

fn reason_phrase(status: u16) -> &'static str {
    match status {
        201 => "Created",
        401 => "Unauthorized",
        404 => "Not Found",
        410 => "Gone",
        429 => "Too Many Requests",
        _ => "OK",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const FIXTURE_ENDPOINT: &str = "https://updates.push.services.mozilla.com/wpush/v2/GEHEIM";
    const BODY_MARKER: &str = "PUSHBODYMARKER";

    #[test]
    fn web_push_fake_counts_statuses_and_omits_body_and_url_from_logs() {
        let server = FakePushServer::spawn().expect("bind fake push server");
        server.script([201, 401, 404, 410, 429]);
        let logs = CapturedLogs::default();
        server.capture_logs(logs.clone());

        let path = "/wpush/v2/GEHEIM";
        let body = format!(r#"{{"payload":"{BODY_MARKER}"}}"#);
        let mut saw = Vec::new();
        for _ in 0..5 {
            saw.push(post(server.addr(), path, &body).expect("fake push response"));
        }

        tracing::subscriber::with_default(logs.subscriber(), || {
            trace_endpoint_host(FIXTURE_ENDPOINT);
        });

        assert_eq!(saw, vec![201, 401, 404, 410, 429]);
        assert_eq!(
            server.counts(),
            StatusCounts {
                created: 1,
                unauthorized: 1,
                not_found: 1,
                gone: 1,
                too_many_requests: 1,
            }
        );

        let text = logs.text();
        assert!(
            text.contains("updates.push.services.mozilla.com"),
            "host may be logged: {text}"
        );
        assert!(!text.contains("GEHEIM"), "push token leaked: {text}");
        assert!(!text.contains(BODY_MARKER), "body leaked: {text}");
        assert!(!text.contains(path), "url path leaked: {text}");
        assert!(
            !text.contains(FIXTURE_ENDPOINT),
            "endpoint url leaked: {text}"
        );
    }

    fn post(addr: SocketAddr, path: &str, body: &str) -> std::io::Result<u16> {
        let mut stream = TcpStream::connect(addr)?;
        stream.set_read_timeout(Some(Duration::from_secs(2)))?;
        stream.set_write_timeout(Some(Duration::from_secs(2)))?;
        let request = format!(
            "POST {path} HTTP/1.1\r\nHost: updates.push.services.mozilla.com\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
            body.len()
        );
        stream.write_all(request.as_bytes())?;
        let mut response = String::new();
        stream.read_to_string(&mut response)?;
        let status = response
            .split_whitespace()
            .nth(1)
            .and_then(|code| code.parse().ok())
            .unwrap_or(0);
        Ok(status)
    }
}
