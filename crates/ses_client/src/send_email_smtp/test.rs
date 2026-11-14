use super::*;

#[test]
fn decodes_the_encoded_words_a_notification_sender_name_becomes() {
    assert_eq!(
        decode_q_words("=?UTF-8?Q?J=C3=BCrgen_M=C3=BCller_via_Macro?="),
        "Jürgen Müller via Macro"
    );
    assert_eq!(
        decode_q_words("=?UTF-8?Q?Zo=C3=AB?= =?UTF-8?Q?_via_Macro?="),
        "Zoë via Macro"
    );
}

#[test]
fn keeps_a_plain_or_malformed_name_unchanged() {
    assert_eq!(decode_q_words("Ada via Macro"), "Ada via Macro");
    assert_eq!(decode_q_words("=?UTF-8?Q?bad=Z1?="), "=?UTF-8?Q?bad=Z1?=");
}

#[test]
fn parses_bare_quoted_and_encoded_from_headers() {
    let bare = from_mailbox("macro@example.com").unwrap();
    assert_eq!(bare.name, None);
    assert_eq!(bare.email.to_string(), "macro@example.com");

    let quoted = from_mailbox(r#""Ada via Macro" <macro@example.com>"#).unwrap();
    assert_eq!(quoted.name.as_deref(), Some("Ada via Macro"));
    assert_eq!(quoted.email.to_string(), "macro@example.com");

    let encoded = from_mailbox("=?UTF-8?Q?J=C3=BCrgen_via_Macro?= <macro@example.com>").unwrap();
    assert_eq!(encoded.name.as_deref(), Some("Jürgen via Macro"));
}

#[test]
fn builds_reply_to_and_a_plain_text_alternative() {
    let message = build_message(&SmtpEmail {
        from: r#""Ada via Macro" <macro@example.com>"#,
        to: "bob@example.com",
        reply_to: Some("ada@example.com"),
        subject: "Hello",
        html_body: "<p>Hi</p>",
        text_body: Some("Hi"),
    })
    .unwrap();
    let raw = String::from_utf8(message.formatted()).unwrap();
    assert!(raw.contains("Reply-To: ada@example.com"), "{raw}");
    assert!(raw.contains("multipart/alternative"), "{raw}");
    assert!(raw.contains("text/plain"), "{raw}");
    assert!(raw.contains("<p>Hi</p>"), "{raw}");

    let html_only = build_message(&SmtpEmail {
        from: "macro@example.com",
        to: "bob@example.com",
        reply_to: None,
        subject: "Hello",
        html_body: "<p>Hi</p>",
        text_body: None,
    })
    .unwrap();
    let raw = String::from_utf8(html_only.formatted()).unwrap();
    assert!(!raw.contains("Reply-To"), "{raw}");
    assert!(raw.contains("text/html"), "{raw}");
}
