//! SMTP delivery for local and self-hosted mode. Sends to a plaintext SMTP
//! relay (Mailpit locally) so email flows work without SES.

use anyhow::{Context, Result};
use lettre::message::header::ContentType;
use lettre::message::{Mailbox, MultiPart, SinglePart};
use lettre::{Address, AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor};

#[cfg(test)]
mod test;

/// The RFC 2047 prefix of a `Q`-encoded UTF-8 word, as senders write it.
const UTF8_Q_PREFIX: &str = "=?UTF-8?Q?";
/// The suffix that closes an encoded word.
const ENCODED_WORD_SUFFIX: &str = "?=";

/// One email for the SMTP relay.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SmtpEmail<'a> {
    /// The From header: a bare address, or `"Name" <address>`, where the name
    /// may be RFC 2047 `Q`-encoded UTF-8.
    pub from: &'a str,
    /// The recipient's address.
    pub to: &'a str,
    /// The address replies go to, when it is not the From address.
    pub reply_to: Option<&'a str>,
    /// The subject line.
    pub subject: &'a str,
    /// The HTML body.
    pub html_body: &'a str,
    /// The plain-text alternative to the HTML body.
    pub text_body: Option<&'a str>,
}

/// A plaintext SMTP relay (no TLS, no auth), as `SMTP_HOST`/`SMTP_PORT` name it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SmtpRelay<'a> {
    pub(crate) host: &'a str,
    pub(crate) port: u16,
}

impl SmtpRelay<'_> {
    /// Send one email through the relay.
    #[tracing::instrument(skip_all, fields(smtp.host = self.host, smtp.port = self.port), err)]
    pub async fn send(&self, email: &SmtpEmail<'_>) -> Result<()> {
        let message = build_message(email)?;
        let mailer: AsyncSmtpTransport<Tokio1Executor> =
            AsyncSmtpTransport::<Tokio1Executor>::builder_dangerous(self.host)
                .port(self.port)
                .build();
        mailer.send(message).await.context("sending via SMTP")?;
        Ok(())
    }
}

/// Send an HTML email over plaintext SMTP (no TLS/auth).
pub async fn send_email_smtp(
    host: &str,
    port: u16,
    from_email: &str,
    to_email: &str,
    subject: &str,
    content: &str,
) -> Result<()> {
    SmtpRelay { host, port }
        .send(&SmtpEmail {
            from: from_email,
            to: to_email,
            reply_to: None,
            subject,
            html_body: content,
            text_body: None,
        })
        .await
}

/// The MIME message for `email`: HTML only, or HTML with its plain-text
/// alternative.
pub(crate) fn build_message(email: &SmtpEmail<'_>) -> Result<Message> {
    let mut builder = Message::builder()
        .from(from_mailbox(email.from).context("parsing from header")?)
        .to(mailbox(email.to).context("parsing to address")?)
        .subject(email.subject);
    if let Some(reply_to) = email.reply_to {
        builder = builder.reply_to(mailbox(reply_to).context("parsing reply-to address")?);
    }
    let html = email.html_body.to_owned();
    let message = match email.text_body {
        Some(text) => builder.multipart(MultiPart::alternative_plain_html(text.to_owned(), html)),
        None => builder.singlepart(
            SinglePart::builder()
                .header(ContentType::TEXT_HTML)
                .body(html),
        ),
    };
    message.context("building SMTP message")
}

fn mailbox(email: &str) -> Result<Mailbox> {
    let address: Address = email
        .parse()
        .with_context(|| format!("invalid email '{email}'"))?;
    Ok(Mailbox::new(None, address))
}

/// A From header (`address` or `"Name" <address>`) as a mailbox, decoding a
/// `Q`-encoded display name so the relay re-encodes it once, not twice.
pub(crate) fn from_mailbox(header: &str) -> Result<Mailbox> {
    let header = header.trim();
    let Some((name, rest)) = header.split_once('<') else {
        return mailbox(header);
    };
    let address = rest
        .strip_suffix('>')
        .with_context(|| format!("unterminated address in '{header}'"))?;
    let address: Address = address
        .trim()
        .parse()
        .with_context(|| format!("invalid email '{address}'"))?;
    let name = name.trim().trim_matches('"').trim();
    let name = (!name.is_empty()).then(|| decode_q_words(name));
    Ok(Mailbox::new(name, address))
}

/// Decode a display name made only of RFC 2047 `=?UTF-8?Q?…?=` words; any
/// other name comes back unchanged.
pub(crate) fn decode_q_words(name: &str) -> String {
    let mut bytes = Vec::new();
    for word in name.split_whitespace() {
        let Some(encoded) = word
            .strip_prefix(UTF8_Q_PREFIX)
            .and_then(|word| word.strip_suffix(ENCODED_WORD_SUFFIX))
        else {
            return name.to_owned();
        };
        let mut chars = encoded.bytes();
        while let Some(byte) = chars.next() {
            match byte {
                b'_' => bytes.push(b' '),
                b'=' => {
                    let hex = [chars.next(), chars.next()];
                    let [Some(high), Some(low)] = hex else {
                        return name.to_owned();
                    };
                    let Ok(decoded) =
                        u8::from_str_radix(&String::from_utf8_lossy(&[high, low]), 16)
                    else {
                        return name.to_owned();
                    };
                    bytes.push(decoded);
                }
                other => bytes.push(other),
            }
        }
    }
    String::from_utf8(bytes).unwrap_or_else(|_| name.to_owned())
}
