use std::sync::{Arc, Mutex};

use tracing::span::{Attributes, Id, Record};
use tracing::{Event, Metadata, Subscriber};

/// A span's name and the names of its fields.
type Span = (&'static str, Vec<&'static str>);

/// Remembers the fields of every span opened while it is the subscriber.
#[derive(Clone, Default)]
struct SpanFields(Arc<Mutex<Vec<Span>>>);

impl Subscriber for SpanFields {
    fn enabled(&self, _: &Metadata<'_>) -> bool {
        true
    }
    fn new_span(&self, span: &Attributes<'_>) -> Id {
        let fields = span.metadata().fields().iter().map(|f| f.name()).collect();
        self.0
            .lock()
            .unwrap()
            .push((span.metadata().name(), fields));
        Id::from_u64(1)
    }
    fn record(&self, _: &Id, _: &Record<'_>) {}
    fn record_follows_from(&self, _: &Id, _: &Id) {}
    fn event(&self, _: &Event<'_>) {}
    fn enter(&self, _: &Id) {}
    fn exit(&self, _: &Id) {}
}

fn client() -> aws_sdk_s3::Client {
    aws_sdk_s3::Client::from_conf(
        aws_sdk_s3::Config::builder()
            .behavior_version(aws_sdk_s3::config::BehaviorVersion::latest())
            .region(aws_sdk_s3::config::Region::new("test"))
            .endpoint_url("http://127.0.0.1:9")
            .retry_config(aws_sdk_s3::config::retry::RetryConfig::disabled())
            .build(),
    )
}

/// A span records its fields as text for as long as it lives, and an object
/// written as text takes about five bytes for each of its own.
#[tokio::test]
async fn spans_around_a_put_leave_out_the_content() {
    let spans = SpanFields::default();
    {
        let _subscriber = tracing::subscriber::set_default(spans.clone());
        // Nothing listens there, so both fail. Only their spans matter.
        let _ = crate::S3::new(client())
            .put("bucket", "key", b"content")
            .await;
        let _ = crate::put::put(&client(), "bucket", "key", b"content").await;
    }

    let spans = spans.0.lock().unwrap();
    let puts: Vec<_> = spans.iter().filter(|(name, _)| *name == "put").collect();
    // S3::put opens its own span and the one of put::put.
    assert_eq!(puts.len(), 3, "{spans:?}");
    for (_, fields) in puts {
        assert!(!fields.contains(&"content"), "{fields:?}");
    }
}
