//! Domain layer: models, ports, and the service implementation.

pub mod analytics_id;
pub mod models;
pub mod terms;

#[cfg(feature = "ports")]
pub mod ports;

#[cfg(feature = "ports")]
pub mod service;
