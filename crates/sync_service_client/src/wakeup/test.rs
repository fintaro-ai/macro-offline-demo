use std::io::{Read, Write};

use crate::SyncServiceClient;

#[tokio::test]
async fn wakeups_are_dispatched_only_for_document_ids() {
    let client = SyncServiceClient::new("test-key".into(), "http://127.0.0.1:9".into());
    let ids = ["not-a-uuid", "", "a/b"].map(String::from).to_vec();

    assert_eq!(client.bulk_wakeup_fire_and_forget(ids), 0);
}

#[tokio::test]
async fn a_wakeup_path_names_the_canonical_document_id() {
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    let peer = tokio::task::spawn_blocking(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut request = Vec::new();
        let mut buffer = [0; 1024];
        while !request.windows(4).any(|window| window == b"\r\n\r\n") {
            let read = stream.read(&mut buffer).unwrap();
            assert_ne!(read, 0, "request ended early");
            request.extend_from_slice(&buffer[..read]);
        }
        stream
            .write_all(b"HTTP/1.1 204 No Content\r\nconnection: close\r\n\r\n")
            .unwrap();
        String::from_utf8(request).unwrap()
    });
    let client = SyncServiceClient::new("test-key".into(), url);

    let dispatched = client
        .bulk_wakeup_fire_and_forget(vec!["D0000000-0000-0000-0000-00000000000A".to_string()]);

    assert_eq!(dispatched, 1);
    let request = peer.await.unwrap();
    assert_eq!(
        request.lines().next(),
        Some("HEAD /document/d0000000-0000-0000-0000-00000000000a/wakeup HTTP/1.1")
    );
}
