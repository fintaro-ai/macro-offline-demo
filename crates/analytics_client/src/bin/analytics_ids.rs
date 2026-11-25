//! Prints the pseudonymous Umami ids of a user and a team, for deletion
//! requests (`delete-team.sh` expects `team` as 64 hex characters).
//!
//! Usage: `analytics_ids user <user id>` or `analytics_ids team <team id>`.
//! The secrets `ANALYTICS_ID_SECRET` and `ANALYTICS_TEAM_SECRET` come from
//! the environment (Doppler); the id is the only thing printed.

use analytics_client::AnalyticsIdKeys;
use macro_env_var::env_vars;

env_vars! {
    struct AnalyticsIdSecret;
    struct AnalyticsTeamSecret;
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut args = std::env::args().skip(1);
    let (Some(kind), Some(id), None) = (args.next(), args.next(), args.next()) else {
        return Err("usage: analytics_ids <user|team> <id>".into());
    };
    let keys = AnalyticsIdKeys::new(
        AnalyticsIdSecret::new()?.as_ref(),
        AnalyticsTeamSecret::new()?.as_ref(),
    );
    let out = match kind.as_str() {
        "user" => keys.user_id(&id),
        "team" => keys.team_hash(&id),
        _ => return Err("first argument must be `user` or `team`".into()),
    };
    println!("{out}");
    Ok(())
}
