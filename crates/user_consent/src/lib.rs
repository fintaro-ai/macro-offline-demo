//! Append-only proof of usage analytics consent and workspace terms acceptance,
//! the pseudonymous analytics id, and the objection check for server events.
//!
//! # Architecture
//!
//! - **domain**: models, the repository port, and the service
//! - **outbound**: the PostgreSQL repository (`postgres` feature)
//! - **inbound**: the Axum router (`inbound` feature)

#![deny(missing_docs)]

pub mod domain;

#[cfg(feature = "inbound")]
pub mod inbound;

#[cfg(feature = "outbound")]
pub mod outbound;

#[cfg(feature = "analytics")]
pub mod objection_lookup;
