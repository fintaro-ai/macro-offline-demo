//! Disconnecting a WhatsApp account and removing a chat delete the chats
//! with everything they hold, for everyone they were shared with; WhatsApp
//! logging the account out deletes nothing.
use super::media::Files;
use super::*;
use external_chat::domain::media::MediaService;
use sha2::{Digest, Sha256};

/// Rows still stored for a chat, by table.
#[derive(Debug, PartialEq, Eq)]
struct Rows {
    chat: i64,
    messages: i64,
    reactions: i64,
    attachments: i64,
    blobs: i64,
    people: i64,
    sends: i64,
    grants: i64,
    entities: i64,
    read_states: i64,
}

impl Rows {
    fn none() -> Self {
        Rows {
            chat: 0,
            messages: 0,
            reactions: 0,
            attachments: 0,
            blobs: 0,
            people: 0,
            sends: 0,
            grants: 0,
            entities: 0,
            read_states: 0,
        }
    }
}

async fn rows(pool: &PgPool, chat: Uuid) -> Rows {
    sqlx::query!(
        r#"SELECT
            (SELECT count(*) FROM external_chat WHERE id = $1) AS "chat!",
            (SELECT count(*) FROM external_chat_message WHERE chat_id = $1) AS "messages!",
            (SELECT count(*) FROM external_chat_reaction r JOIN external_chat_message m ON m.id = r.message_id WHERE m.chat_id = $1) AS "reactions!",
            (SELECT count(*) FROM external_chat_attachment WHERE chat_id = $1) AS "attachments!",
            (SELECT count(*) FROM external_chat_media_blob WHERE chat_id = $1) AS "blobs!",
            (SELECT count(*) FROM external_chat_person WHERE chat_id = $1) AS "people!",
            (SELECT count(*) FROM whatsapp_send WHERE chat_id = $1) AS "sends!",
            (SELECT count(*) FROM entity_access WHERE entity_id = $1) AS "grants!",
            (SELECT count(*) FROM entity WHERE id = $1) AS "entities!",
            (SELECT count(*) FROM external_chat_read_state WHERE chat_id = $1) AS "read_states!""#,
        chat
    )
    .fetch_one(pool)
    .await
    .map(|row| Rows {
        chat: row.chat,
        messages: row.messages,
        reactions: row.reactions,
        attachments: row.attachments,
        blobs: row.blobs,
        people: row.people,
        sends: row.sends,
        grants: row.grants,
        entities: row.entities,
        read_states: row.read_states,
    })
    .unwrap()
}

async fn viewable(pool: &PgPool, chat: Uuid, viewer: &str) -> bool {
    sqlx::query_scalar!(
        r#"SELECT external_chat_can_view($1, $2) AS "visible!""#,
        chat,
        viewer
    )
    .fetch_one(pool)
    .await
    .unwrap()
}

async fn picture_rows(pool: &PgPool, account: Uuid) -> i64 {
    sqlx::query_scalar!(
        r#"SELECT count(*) AS "count!" FROM whatsapp_profile_picture WHERE account_id = $1"#,
        account
    )
    .fetch_one(pool)
    .await
    .unwrap()
}

async fn released_files(pool: &PgPool) -> Vec<Uuid> {
    sqlx::query_scalar!("SELECT file_id FROM external_chat_file_deletion ORDER BY file_id")
        .fetch_all(pool)
        .await
        .unwrap()
}

/// Fill Alice's chat: a photo stored as a static file, a reaction, a send, a
/// read position and a ready profile picture. Returns the files the chat owns.
async fn fill(
    linked: &Linked,
    session: &SessionService,
    pool: &PgPool,
    chat: Uuid,
    alice: SessionScope,
) -> (Uuid, Uuid, Arc<Files>) {
    let bytes = b"jpeg bytes".to_vec();
    let mut photo = text(1, CUSTOMER_JID, "3EB0PIC", "");
    if let InboundKind::Message(message) = &mut photo.kind {
        message.media = vec![Media {
            mime: "image/jpeg".into(),
            filename: "receipt.jpg".into(),
            size: bytes.len() as u64,
            sha256: Sha256::digest(&bytes).into(),
            locator: b"sealed locator".to_vec(),
            width: Some(800),
            height: Some(600),
            duration_seconds: None,
            presentation: None,
        }];
    }
    session.ingest_event(alice, &photo).await.unwrap();
    session
        .ingest_event(alice, &text(2, CUSTOMER_JID, "3EB0TXT", "Call me"))
        .await
        .unwrap();
    let mut reaction = text(3, CUSTOMER_JID, "REACT-1", "👍");
    let InboundKind::Message(message) = &mut reaction.kind else {
        unreachable!()
    };
    message.kind = MessageKind::Reaction;
    message.revision = 1;
    message.target = Some(Target {
        source_id: "3EB0TXT".into(),
        sender_jid: CUSTOMER_JID.into(),
    });
    session.ingest_event(alice, &reaction).await.unwrap();
    // A blob that has not been imported yet is chat content too.
    let claimed = session.claim_media_imports(alice, 8).await.unwrap();
    session
        .complete_media_import(alice, &claimed[0].attachment, &bytes)
        .await
        .unwrap();
    let files = Arc::new(Files::default());
    let media = MediaService::new(linked.store.clone(), files.clone());
    assert_eq!(media.import_pending().await.unwrap(), 1);
    let media_file = files.stored.lock().unwrap()[0].file_id;
    linked
        .chats
        .send_reply(
            &receipt::<MessageWrite>(ALICE, chat),
            &SendReply {
                idempotency_key: Uuid::now_v7(),
                message: ReplyContent::Text {
                    text: "later".into(),
                    mentions: vec![],
                },
                reply_to: None,
                user_confirmation: None,
            },
            SendAuthority::Human,
        )
        .await
        .unwrap();
    sqlx::query!(
        "INSERT INTO external_chat_read_state (user_id, chat_id, message_id, read_at) SELECT $1, chat_id, id, now() FROM external_chat_message WHERE chat_id = $2 LIMIT 1",
        BOB,
        chat
    )
    .execute(pool)
    .await
    .unwrap();
    let picture_file = Uuid::now_v7();
    sqlx::query!(
        "UPDATE whatsapp_profile_picture SET state = 'ready', picture_id = '1700000001', static_file_id = $2 WHERE jid = $1",
        CUSTOMER_JID,
        picture_file
    )
    .execute(pool)
    .await
    .unwrap();
    (media_file, picture_file, files)
}

/// Bob adds the same group as his own chat, with a message in it.
async fn bobs_own_chat(linked: &Linked, session: &SessionService, bob: SessionScope) -> Uuid {
    let chat = linked
        .chats
        .add(
            &person(BOB),
            &AddChat {
                provider: ExternalChatProvider::WhatsApp,
                remote_id: GROUP.into(),
                kind: ExternalChatKind::Group,
            },
            SendAuthority::Human,
        )
        .await
        .unwrap();
    session
        .ingest_event(bob, &text(40, CUSTOMER_JID, "3EB0BOB", "for bob"))
        .await
        .unwrap();
    chat.id
}

#[sqlx::test(migrator = "MACRO_DB_MIGRATIONS")]
async fn disconnecting_deletes_the_owners_chats_with_everything_and_keeps_others(pool: PgPool) {
    let (linked, session, _, binding, alice, bob) = adopted(&pool).await;
    let (media_file, picture_file, files) = fill(&linked, &session, &pool, binding.id, alice).await;
    let bobs = bobs_own_chat(&linked, &session, bob).await;
    assert!(rows(&pool, binding.id).await.messages > 0);
    assert!(viewable(&pool, binding.id, BOB).await);
    let bobs_before = rows(&pool, bobs).await;
    assert!(bobs_before.messages > 0);

    let account = linked
        .whatsapp
        .account(&person(ALICE))
        .await
        .unwrap()
        .unwrap();
    linked
        .whatsapp
        .disconnect(
            &person(ALICE),
            account.authorization_generation,
            SendAuthority::Human,
        )
        .await
        .unwrap();

    assert_eq!(rows(&pool, binding.id).await, Rows::none());
    assert!(
        !viewable(&pool, binding.id, BOB).await,
        "the chat is gone for the people it was shared with"
    );
    assert_eq!(picture_rows(&pool, alice.account_id).await, 0);
    let released = released_files(&pool).await;
    assert!(released.contains(&media_file) && released.contains(&picture_file));
    let media = MediaService::new(linked.store.clone(), files.clone());
    media.delete_released().await.unwrap();
    let deleted = files.deleted.lock().unwrap().clone();
    assert!(deleted.contains(&media_file) && deleted.contains(&picture_file));

    assert_eq!(
        rows(&pool, bobs).await,
        bobs_before,
        "another owner's chat stays"
    );
    assert!(viewable(&pool, bobs, BOB).await);
}

#[sqlx::test(migrator = "MACRO_DB_MIGRATIONS")]
async fn removing_a_chat_deletes_it_with_everything_for_everyone(pool: PgPool) {
    let (linked, session, _, binding, alice, bob) = adopted(&pool).await;
    let (media_file, picture_file, _) = fill(&linked, &session, &pool, binding.id, alice).await;
    let bobs = bobs_own_chat(&linked, &session, bob).await;
    let bobs_before = rows(&pool, bobs).await;

    // A person it is shared with, or anyone else, can't delete it.
    for (user, authority) in [
        (BOB, SendAuthority::Human),
        (CAROL, SendAuthority::Human),
        (ALICE, SendAuthority::UserApiToken),
        (ALICE, SendAuthority::Automation),
    ] {
        let error = linked
            .chats
            .remove(&receipt::<MessageView>(user, binding.id), authority)
            .await
            .unwrap_err();
        assert_eq!(error.current_context(), &ExternalChatError::Forbidden);
    }
    assert_eq!(rows(&pool, binding.id).await.chat, 1);
    assert!(viewable(&pool, binding.id, BOB).await);

    linked
        .chats
        .remove(
            &receipt::<MessageView>(ALICE, binding.id),
            SendAuthority::Human,
        )
        .await
        .unwrap();

    assert_eq!(rows(&pool, binding.id).await, Rows::none());
    assert!(!viewable(&pool, binding.id, BOB).await);
    assert!(!viewable(&pool, binding.id, ALICE).await);
    let released = released_files(&pool).await;
    assert!(
        released.contains(&media_file),
        "the chat's media file is queued for deletion"
    );
    // The customer's picture was only shown by this chat.
    assert!(released.contains(&picture_file));
    assert_eq!(picture_rows(&pool, alice.account_id).await, 0);
    assert_eq!(rows(&pool, bobs).await, bobs_before);
    assert!(linked.chats.list(&person(ALICE)).await.unwrap().is_empty());
}

#[sqlx::test(migrator = "MACRO_DB_MIGRATIONS")]
async fn whatsapp_logging_the_account_out_deletes_nothing(pool: PgPool) {
    let (linked, session, _, binding, alice, bob) = adopted(&pool).await;
    let (media_file, _, _) = fill(&linked, &session, &pool, binding.id, alice).await;
    let bobs = bobs_own_chat(&linked, &session, bob).await;
    let before = (rows(&pool, binding.id).await, rows(&pool, bobs).await);
    let files_before = released_files(&pool).await;
    let pictures_before = picture_rows(&pool, alice.account_id).await;
    assert!(pictures_before > 0);

    session.logged_out(alice).await.unwrap();

    assert_eq!(
        (rows(&pool, binding.id).await, rows(&pool, bobs).await),
        before
    );
    assert_eq!(released_files(&pool).await, files_before);
    assert!(!released_files(&pool).await.contains(&media_file));
    assert!(viewable(&pool, binding.id, BOB).await);
    assert!(viewable(&pool, binding.id, ALICE).await);
    assert_eq!(linked.chats.list(&person(ALICE)).await.unwrap().len(), 1);

    // Linking the same number again through the normal pairing path finds
    // the chats, messages, grants and pictures as they were.
    let again = pair(&linked, &session, ALICE, ALICE_JID).await;
    assert_eq!(again.account_id, alice.account_id);
    assert_eq!(
        (rows(&pool, binding.id).await, rows(&pool, bobs).await),
        before
    );
    assert_eq!(picture_rows(&pool, again.account_id).await, pictures_before);
    assert_eq!(released_files(&pool).await, files_before);
    assert!(viewable(&pool, binding.id, BOB).await);
    assert!(viewable(&pool, binding.id, ALICE).await);
    assert_eq!(linked.chats.list(&person(ALICE)).await.unwrap().len(), 1);
}
