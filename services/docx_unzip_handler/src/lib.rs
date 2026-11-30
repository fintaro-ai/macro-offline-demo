//! DOCX unzip application.
//!
//! Production upstream invokes it as a Lambda on S3 events. Self-hosted and
//! local stacks poll the same events from SQS. Both adapters call the same
//! processing pipeline.

#[allow(
    warnings,
    reason = "RMME after PR https://github.com/macro-inc/macro-api/pull/1816"
)]
pub mod config;
pub mod context;
pub mod handler;
pub mod inbound;
mod models;
mod service;
