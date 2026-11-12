//! Offline public-JWKS verification; unknown/rotated keys fail closed.
use crate::domain::{
    models::CallError,
    voice_bridge::{VoiceBridge, VoiceOwnerVerifier},
};
use jsonwebtoken::{Algorithm, DecodingKey, Validation, decode, decode_header, jwk::JwkSet};
use serde::Deserialize;
use std::sync::Arc;

/// Public configuration established by the regular-owner handoff; contains no credentials.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VcdOwnerBinding {
    issuer: String,
    audience: String,
    project_id: String,
    owner_sub: String,
    target: String,
    jwks: JwkSet,
}

#[derive(Deserialize)]
struct OwnerClaims {
    sub: String,
    exp: i64,
    #[serde(flatten)]
    extra: serde_json::Map<String, serde_json::Value>,
}

impl VcdOwnerBinding {
    /// Parse an explicitly approved public owner binding. No discovery or fallback login.
    pub fn parse(raw: &str) -> anyhow::Result<Self> {
        let binding: Self =
            serde_json::from_str(raw).map_err(|_| anyhow::anyhow!("invalid vcd owner binding"))?;
        if !binding.issuer.starts_with("https://")
            || binding.audience.is_empty()
            || binding.project_id.is_empty()
            || binding.owner_sub.is_empty()
            || binding.target.is_empty()
            || binding.jwks.keys.is_empty()
        {
            anyhow::bail!("incomplete vcd owner binding");
        }
        Ok(binding)
    }

    /// Build the immutable verified-owner boundary used by the domain service.
    pub fn into_bridge(self) -> VoiceBridge {
        VoiceBridge {
            owner_sub: self.owner_sub.clone(),
            target: self.target.clone(),
            verifier: Arc::new(self),
        }
    }
}

#[async_trait::async_trait]
impl VoiceOwnerVerifier for VcdOwnerBinding {
    async fn verify(&self, token: &str) -> Result<chrono::DateTime<chrono::Utc>, CallError> {
        let verify = || -> Option<chrono::DateTime<chrono::Utc>> {
            if token.len() > 16384 {
                return None;
            }
            let header = decode_header(token).ok()?;
            if header.alg != Algorithm::RS256 {
                return None;
            }
            let key = self.jwks.find(header.kid.as_deref()?)?;
            let key = DecodingKey::from_jwk(key).ok()?;
            let mut validation = Validation::new(Algorithm::RS256);
            validation.leeway = 0;
            validation.validate_nbf = true;
            validation.set_issuer(&[&self.issuer]);
            validation.set_audience(&[&self.audience]);
            validation.set_required_spec_claims(&["exp", "sub", "iss", "aud"]);
            let claims = decode::<OwnerClaims>(token, &key, &validation).ok()?.claims;
            // Zitadel encodes roles as role -> organization id -> organization name.
            // The configured vcd project must also be present in the audience.
            let audience_check = {
                let mut project_validation = validation.clone();
                project_validation.set_audience(&[&self.project_id]);
                decode::<OwnerClaims>(token, &key, &project_validation).ok()?
            };
            let roles = &audience_check.claims.extra;
            let role = roles
                .get(&format!(
                    "urn:zitadel:iam:org:project:{}:roles",
                    self.project_id
                ))
                .or_else(|| roles.get("urn:zitadel:iam:org:project:roles"))?
                .get("vc.user")?
                .as_object()?;
            if claims.sub != self.owner_sub || role.is_empty() {
                return None;
            }
            chrono::DateTime::from_timestamp(claims.exp, 0)
        };
        verify().ok_or_else(|| CallError::Forbidden("vcd owner authorization denied".into()))
    }
}

#[cfg(test)]
mod test;
