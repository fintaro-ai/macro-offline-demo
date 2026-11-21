//! Parallel test-only browser authentication through ZITADEL.
pub mod bootstrap;
pub mod config;
pub mod http;
pub mod lifecycle;
mod login_budget;
pub mod model;
pub mod oidc;
pub mod secret;
pub mod service;
pub mod store;

#[cfg(test)]
mod test;
