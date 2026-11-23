#![deny(missing_docs)]
//! The canonical list of generic (free / consumer) email provider domains.
//!
//! This is the single source of truth for "is this a company domain?"
//! wherever that judgment drives team behavior: signup-time domain
//! auto-join, claiming a domain on team creation, and the onboarding
//! flow's team suggestions all consult this list, so the UI can never
//! promise a domain team the server would refuse. (The CRM keeps its own,
//! much broader list for filtering bulk-mail senders — a different
//! concept; do not merge them.)

#[cfg(test)]
mod test;

/// Generic (free / consumer) email provider domains, sorted for binary
/// search. Keep entries lowercase and in order.
pub const GENERIC_EMAIL_DOMAINS: &[&str] = &[
    "126.com",
    "163.com",
    "a1.net",
    "aol.com",
    "aon.at",
    "arcor.de",
    "att.net",
    "bellsouth.net",
    "bluewin.ch",
    "btinternet.com",
    "charter.net",
    "chello.at",
    "comcast.net",
    "cox.net",
    "daum.net",
    "duck.com",
    "earthlink.net",
    "fastmail.com",
    "free.fr",
    "freenet.de",
    "gmail.com",
    "gmx.at",
    "gmx.ch",
    "gmx.com",
    "gmx.de",
    "gmx.eu",
    "gmx.info",
    "gmx.net",
    "gmx.org",
    "googlemail.com",
    "hey.com",
    "hotmail.at",
    "hotmail.co.uk",
    "hotmail.com",
    "hotmail.de",
    "hotmail.fr",
    "icloud.com",
    "kabsi.at",
    "laposte.net",
    "live.at",
    "live.com",
    "live.de",
    "liwest.at",
    "mac.com",
    "magenta.at",
    "mail.com",
    "mail.ru",
    "mailbox.org",
    "me.com",
    "msn.com",
    "naver.com",
    "online.de",
    "orange.fr",
    "outlook.at",
    "outlook.com",
    "outlook.de",
    "pm.me",
    "posteo.at",
    "posteo.de",
    "privaterelay.appleid.com",
    "proton.me",
    "protonmail.com",
    "qq.com",
    "rediffmail.com",
    "rocketmail.com",
    "sbcglobal.net",
    "seznam.cz",
    "sina.com",
    "sky.com",
    "t-online.de",
    "tele2.at",
    "tuta.com",
    "tuta.io",
    "tutanota.com",
    "utanet.at",
    "verizon.net",
    "wanadoo.fr",
    "web.de",
    "yahoo.at",
    "yahoo.co.in",
    "yahoo.co.uk",
    "yahoo.com",
    "yahoo.de",
    "yahoo.fr",
    "yandex.com",
    "yandex.ru",
    "ymail.com",
    "zoho.com",
];

/// Returns true when the email domain belongs to a generic (free /
/// consumer) email provider that may not be used for automatic team
/// joining. Matching is case-insensitive.
pub fn is_generic_email_domain(domain: &str) -> bool {
    let domain = domain.to_ascii_lowercase();
    GENERIC_EMAIL_DOMAINS
        .binary_search(&domain.as_str())
        .is_ok()
}
