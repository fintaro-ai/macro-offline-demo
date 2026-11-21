//! Parallel test-only browser authentication through ZITADEL.
pub mod config;
pub mod http;
pub mod model;
pub mod oidc;
pub mod service;
pub mod store;

#[cfg(test)]
mod test;
