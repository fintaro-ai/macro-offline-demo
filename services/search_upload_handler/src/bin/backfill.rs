//! Re-send the content-uploaded event for existing pdf and txt documents.

use std::num::NonZeroU32;
use std::process::ExitCode;

use clap::Parser;
use macro_env_var::env_vars;
use search_upload_handler::{
    BackfillOptions, S3ObjectSource, StopReason, document_client_from_env, run_backfill,
};

env_vars! {
    struct DocumentStorageBucket;
}

const MAX_PAGE_SIZE: i32 = 1000;

/// Re-send the content-uploaded event of existing pdf and txt documents.
///
/// Without `--execute` the run only looks documents up and logs their ids.
#[derive(Debug, Parser)]
#[command(version, about)]
struct Args {
    /// Send the events. Omit for a dry run.
    #[arg(long)]
    execute: bool,

    /// Look at no more than this many documents.
    #[arg(long, value_parser = clap::value_parser!(u64).range(1..))]
    limit: Option<u64>,

    /// Continue after this object key, as printed by an earlier run.
    #[arg(long)]
    after_id: Option<String>,

    /// Relay no more than this many documents per second.
    #[arg(long, default_value = "5")]
    per_second: NonZeroU32,

    /// Stop after this many failed documents in a row.
    #[arg(long, default_value = "5")]
    max_consecutive_failures: NonZeroU32,

    /// Keys per listing request.
    #[arg(long, default_value_t = 500, value_parser = clap::value_parser!(i32).range(1..=MAX_PAGE_SIZE as i64))]
    page_size: i32,
}

#[tokio::main]
async fn main() -> anyhow::Result<ExitCode> {
    macro_entrypoint::MacroEntrypoint::default().init();
    let args = Args::parse();
    if !args.execute {
        tracing::warn!("dry run: pass --execute to send the events");
    }

    let bucket = DocumentStorageBucket::new()?.to_string();
    let source = S3ObjectSource::new(macro_aws_config::s3_client().await, bucket);
    let dss_client = document_client_from_env()?;
    let report = run_backfill(
        &source,
        &dss_client,
        &BackfillOptions {
            execute: args.execute,
            limit: args.limit.and_then(|limit| usize::try_from(limit).ok()),
            after: args.after_id,
            per_second: args.per_second,
            max_consecutive_failures: args.max_consecutive_failures,
            page_size: args.page_size,
        },
    )
    .await;

    // The object key holds the owner: print it for the operator only, never log it.
    if let Some(after) = &report.resume_after {
        println!("resume with --after-id '{after}'");
    }
    if let Some(id) = &report.last_failed_id {
        println!("last failed document id: {id}");
    }
    Ok(match report.stop {
        StopReason::Exhausted | StopReason::Limit => ExitCode::SUCCESS,
        StopReason::Failures | StopReason::ListingFailed => ExitCode::FAILURE,
    })
}
