pub(crate) mod agent_session;
pub(crate) mod email_search;
pub(crate) mod search_allowance;
pub(crate) mod search_lanes;
pub(crate) mod term_matching;

use macro_user_id::user_id::MacroUserIdStr;

/// Receives the result count of a successful search without the search terms.
pub trait SearchObserver: Send + Sync {
    /// Records a search and the number of results in its response.
    fn searched(&self, user_id: &MacroUserIdStr<'static>, hits: usize);
}
