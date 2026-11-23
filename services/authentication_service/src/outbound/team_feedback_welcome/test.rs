use super::*;

#[test]
fn the_welcome_is_the_configured_text_without_mentions_or_thread() {
    let message = welcome_message("Hello **team**".to_owned());

    assert_eq!(message.content, "Hello **team**");
    assert!(message.mentions.is_empty());
    assert!(message.attachments.is_empty());
    assert_eq!(message.thread_id, None);
    assert_eq!(message.nonce, None);
    assert_eq!(
        message.notification_policy,
        PostMessageNotificationPolicy::MentionsOnly
    );
}
