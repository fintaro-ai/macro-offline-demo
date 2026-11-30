#![recursion_limit = "256"]

//! Scheduled email recovery, shared by the EventBridge Lambda (`main.rs`) and the
//! self-hosted minute worker (`src/bin/local_worker.rs`).

pub mod config;
pub mod context;
pub mod handler;
pub mod outbound;
pub mod worker;

#[cfg(test)]
mod test;
