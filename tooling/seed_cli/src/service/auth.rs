//! Auth service wrapper.

use std::net::{IpAddr, Ipv4Addr};

#[cfg(test)]
pub use MockSeedAuth as Auth;
#[cfg(not(test))]
pub use SeedAuth as Auth;

use fusionauth::{FusionAuthClient, error::FusionAuthClientError};
#[allow(unused_imports)]
use mockall::automock;

/// Wrapper around the FusionAuth client.
#[cfg_attr(test, allow(dead_code))]
pub struct SeedAuth {
    /// Fusionauth client
    inner: FusionAuthClient,
}

#[cfg_attr(test, automock)]
#[cfg_attr(test, allow(dead_code))]
impl SeedAuth {
    /// Create a new auth wrapper.
    pub fn new(inner: FusionAuthClient) -> Self {
        Self { inner }
    }

    #[tracing::instrument(skip(self), err)]
    pub async fn create_user<'a>(
        &self,
        user: fusionauth::user::create::User<'a>,
    ) -> anyhow::Result<String> {
        let result = self
            .inner
            .create_user(
                user,
                true, /*skip_verification*/
                IpAddr::V4(Ipv4Addr::LOCALHOST),
            )
            .await?;

        Ok(result)
    }

    /// Whether a FusionAuth account exists for `email`. Read-only; also
    /// returns false when FusionAuth is unreachable.
    pub async fn user_exists(&self, email: &str) -> anyhow::Result<bool> {
        Ok(self.inner.get_user_id_by_email(email).await.is_ok())
    }

    /// Match a local E2E session to the account already seeded in MacroDB.
    pub async fn ensure_local_e2e_user(&self, email: &str, id: &str) -> anyhow::Result<()> {
        match self.inner.get_user_id_by_email(email).await {
            Ok(existing) => {
                anyhow::ensure!(
                    existing == id,
                    "FusionAuth user does not match the seeded account"
                );
            }
            Err(FusionAuthClientError::UserDoesNotExist) => {
                self.inner
                    .create_user_with_id(
                        id,
                        fusionauth::user::create::User {
                            email: email.into(),
                            password: format!("E2e!{}", uuid::Uuid::new_v4()).into(),
                            username: None,
                            data: None,
                        },
                        true,
                        IpAddr::V4(Ipv4Addr::LOCALHOST),
                    )
                    .await?;
            }
            Err(error) => return Err(error.into()),
        }
        match self.inner.register_user(id).await {
            Ok(()) | Err(FusionAuthClientError::UserAlreadyRegistered) => Ok(()),
            Err(error) => Err(error.into()),
        }
    }

    /// Ensure a FusionAuth user exists and is registered to the application,
    /// so the account can log in through the real passwordless flow.
    /// Returns whether the user was created (false = already existed).
    ///
    /// Creating the user fires the `user.create` webhook, which writes the
    /// base macrodb rows — call this BEFORE seeding user rows directly.
    #[tracing::instrument(skip(self), err)]
    pub async fn ensure_user(&self, email: String) -> anyhow::Result<bool> {
        if self.inner.get_user_id_by_email(&email).await.is_ok() {
            return Ok(false);
        }

        self.create_user(fusionauth::user::create::User {
            data: None,
            email: std::borrow::Cow::Owned(email.clone()),
            username: None,
            password: "hardcodeLocalPassword123!".into(),
        })
        .await?;

        self.inner
            .register_user_from_email(&email)
            .await
            .inspect_err(|e| tracing::warn!(error=?e, "user registration failed, continuing"))
            .ok();

        Ok(true)
    }
}
