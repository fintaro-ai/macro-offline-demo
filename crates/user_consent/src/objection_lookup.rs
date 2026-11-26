//! Answers "did this person object?" for server-side usage events.
//!
//! Reads the latest `widerspruch` decision from the consent store and keeps
//! the answer for a few minutes, so an event costs no query in the common case
//! and an objection takes effect within [`OBJECTION_CACHE_TTL`].

#[cfg(test)]
mod test;

use std::{
    collections::HashMap,
    future::Future,
    pin::Pin,
    sync::Mutex,
    time::{Duration, Instant},
};

use analytics_client::ConsentLookup;

use crate::domain::models::ConsentPurpose;
use crate::domain::ports::UserConsentRepo;

/// How long an answer is reused. An objection reaches events after at most
/// this long (per service replica).
pub const OBJECTION_CACHE_TTL: Duration = Duration::from_secs(120);

/// Most answers kept; beyond this, new answers are looked up but not stored.
const MAX_CACHED: usize = 50_000;

/// [`ConsentLookup`] on the consent store, with a short cache.
///
/// Fails closed: when the store cannot be read, the user counts as having
/// objected, so the event is sent without `id` and `team`. Such an answer is
/// not cached, and a failure drops all cached answers, so no user keeps an
/// older answer while the store is unreadable.
pub struct ObjectionLookup<R> {
    repo: R,
    ttl: Duration,
    cache: Mutex<Cache>,
}

#[derive(Default)]
struct Cache {
    answers: HashMap<String, (bool, Instant)>,
    /// Bumped on every store failure. A read that began under an older value
    /// may be stale, so its answer is not stored.
    generation: u64,
}

impl<R: UserConsentRepo> ObjectionLookup<R> {
    /// A lookup over `repo` with the default cache time.
    pub fn new(repo: R) -> Self {
        Self::with_ttl(repo, OBJECTION_CACHE_TTL)
    }

    /// A lookup over `repo` with the given cache time.
    pub fn with_ttl(repo: R, ttl: Duration) -> Self {
        Self {
            repo,
            ttl,
            cache: Mutex::new(Cache::default()),
        }
    }

    fn cached(&self, user_id: &str) -> Option<bool> {
        let cache = self.cache.lock().unwrap_or_else(|e| e.into_inner());
        cache
            .answers
            .get(user_id)
            .filter(|(_, at)| at.elapsed() < self.ttl)
            .map(|(objected, _)| *objected)
    }

    fn generation(&self) -> u64 {
        self.cache
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .generation
    }

    /// Stores an answer read under `generation`; dropped if a failure came since.
    fn store(&self, user_id: &str, objected: bool, generation: u64) {
        let mut cache = self.cache.lock().unwrap_or_else(|e| e.into_inner());
        if cache.generation != generation {
            return;
        }
        if cache.answers.len() >= MAX_CACHED {
            let ttl = self.ttl;
            cache.answers.retain(|_, (_, at)| at.elapsed() < ttl);
        }
        if cache.answers.len() < MAX_CACHED {
            cache
                .answers
                .insert(user_id.to_owned(), (objected, Instant::now()));
        }
    }

    fn invalidate(&self) {
        let mut cache = self.cache.lock().unwrap_or_else(|e| e.into_inner());
        cache.answers.clear();
        cache.generation += 1;
    }

    async fn lookup(&self, user_id: &str) -> bool {
        if let Some(objected) = self.cached(user_id) {
            return objected;
        }
        let generation = self.generation();
        match self.repo.latest(user_id, ConsentPurpose::Widerspruch).await {
            Ok(latest) => {
                let objected = latest.is_some_and(|s| s.granted);
                self.store(user_id, objected, generation);
                objected
            }
            Err(error) => {
                // A store that fails may be behind on objections: stop
                // trusting every cached answer so each user is looked up again.
                self.invalidate();
                tracing::warn!(
                    error = %error,
                    "consent store unreadable; sending usage event without id"
                );
                true
            }
        }
    }
}

impl<R: UserConsentRepo> ConsentLookup for ObjectionLookup<R> {
    fn objected<'a>(&'a self, user_id: &'a str) -> Pin<Box<dyn Future<Output = bool> + Send + 'a>> {
        Box::pin(self.lookup(user_id))
    }
}

/// The lookup every service passes to `UmamiConfig`: the consent store in
/// PostgreSQL with the default cache.
#[cfg(feature = "postgres")]
pub fn pg_objection_lookup(pool: sqlx::PgPool) -> std::sync::Arc<dyn ConsentLookup> {
    std::sync::Arc::new(ObjectionLookup::new(
        crate::outbound::pg_user_consent_repo::PgUserConsentRepo::new(pool),
    ))
}
