use super::*;

// Pinned values of what is shipped: the ids must never change, or every
// person and team gets a new pseudonym in the usage statistics.
// Vectors computed independently with Python `hmac`/`hashlib`.
const VECTORS: &[(&str, &str, &str)] = &[
    (
        "key",
        "The quick brown fox jumps over the lazy dog",
        "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8",
    ),
    (
        "user-secret",
        "macro|someone@example.com",
        "250eb79bac54aad47efae73d28c2ca1451affb7e54cccdaa5722c090a7b3b53d",
    ),
    (
        "team-secret",
        "0191a4e0-0000-7000-8000-000000000001",
        "e5dc45738f779c0dacd5bc60f0b41e1da31c94f879192afbbfae91a5fb89ae34",
    ),
];

#[test]
fn team_hash_is_the_full_pinned_hmac() {
    for (key, id, expected) in VECTORS {
        assert_eq!(team_hash(key.as_bytes(), id), *expected);
    }
}

#[test]
fn user_id_is_the_first_32_chars_of_the_pinned_hmac() {
    for (key, id, expected) in VECTORS {
        let got = user_id(key.as_bytes(), id);
        assert_eq!(got.len(), USER_ID_LEN);
        assert_eq!(got, expected[..USER_ID_LEN]);
    }
}
