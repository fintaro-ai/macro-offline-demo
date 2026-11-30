//! Owned configuration/provider credentials with an explicit exposure boundary.
//!
//! Debug is always redacted. Display, Deref and Serialize are intentionally absent.
//! Owned buffers are zeroized on drop; copies made by SDKs are outside this wrapper.
use serde::{Deserialize, Deserializer};
use zeroize::Zeroizing;

/// A credential that cannot be implicitly formatted, serialized or borrowed as text.
///
/// ```compile_fail
/// use authentication_service_next::secret::SecretString;
/// let secret = SecretString::from("synthetic");
/// println!("{secret}"); // No Display implementation.
/// ```
///
/// ```compile_fail
/// use authentication_service_next::secret::SecretString;
/// let secret = SecretString::from("synthetic");
/// serde_json::to_string(&secret).unwrap(); // No Serialize implementation.
/// ```
#[derive(Clone)]
pub struct SecretString(Zeroizing<String>);

impl SecretString {
    /// Expose only at a protocol, cryptographic or database boundary.
    pub fn expose(&self) -> &str {
        &self.0
    }
}

impl From<String> for SecretString {
    fn from(value: String) -> Self {
        Self(Zeroizing::new(value))
    }
}
impl From<&str> for SecretString {
    fn from(value: &str) -> Self {
        Self::from(value.to_owned())
    }
}
impl std::fmt::Debug for SecretString {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("SecretString([REDACTED])")
    }
}

impl<'de> Deserialize<'de> for SecretString {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        String::deserialize(deserializer).map(Self::from)
    }
}

#[cfg(test)]
mod test;
