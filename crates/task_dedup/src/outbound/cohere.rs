//! Cohere reranker adapter for task duplicate detection.

use anyhow::Context as _;
use embedding::{Content, RerankModel, Reranked, SearchResults};
use serde::Deserialize;
use serde_json::json;

#[cfg(test)]
mod test;

/// The Cohere model used for reranking unless one is supplied explicitly.
pub const DEFAULT_COHERE_RERANK_MODEL: &str = "rerank-v3.5";

const COHERE_RERANK_URL: &str = "https://api.cohere.com/v2/rerank";

/// Reranker backed by Cohere's [rerank API].
///
/// Each candidate is presented to the API as its matched field contents joined
/// back together — the same reconstruction the service uses for judging — and
/// comes back scored by relevance to the query.
///
/// [rerank API]: https://docs.cohere.com/reference/rerank
///
/// A self-hosted deployment without a Cohere account can run it
/// [`disabled`](Self::disabled): candidates then keep their vector-similarity
/// order and score, and duplicate detection relies on the vector floor and the
/// LLM judge alone. A Cohere-compatible endpoint (e.g. a self-hosted
/// cross-encoder) can be used via [`with_url`](Self::with_url).
#[derive(Clone)]
pub struct CohereReranker {
    remote: Option<RemoteReranker>,
}

#[derive(Clone)]
struct RemoteReranker {
    client: reqwest::Client,
    api_key: String,
    model: String,
    url: String,
}

impl CohereReranker {
    /// Creates a reranker authenticated with `api_key`, using
    /// [`DEFAULT_COHERE_RERANK_MODEL`].
    ///
    /// The key is used directly — nothing is read from the environment.
    pub fn new(api_key: impl Into<String>) -> Self {
        Self::with_model(api_key, DEFAULT_COHERE_RERANK_MODEL)
    }

    /// Creates a reranker authenticated with `api_key` using an explicit Cohere
    /// rerank model.
    pub fn with_model(api_key: impl Into<String>, model: impl Into<String>) -> Self {
        Self::with_url(api_key, model, COHERE_RERANK_URL)
    }

    /// Creates a reranker against a Cohere-compatible rerank endpoint at `url`.
    pub fn with_url(
        api_key: impl Into<String>,
        model: impl Into<String>,
        url: impl Into<String>,
    ) -> Self {
        Self {
            remote: Some(RemoteReranker {
                client: reqwest::Client::new(),
                api_key: api_key.into(),
                model: model.into(),
                url: url.into(),
            }),
        }
    }

    /// Creates a reranker that calls no API: candidates are returned ordered by
    /// their best vector similarity, which also becomes their score.
    pub fn disabled() -> Self {
        Self { remote: None }
    }

    /// Whether this reranker calls a remote rerank API.
    pub fn is_enabled(&self) -> bool {
        self.remote.is_some()
    }
}

/// Orders candidates by their best vector similarity, highest first, keeping
/// that similarity as the score. Used when no rerank API is configured.
fn order_by_vector_score<T, const DIMS: usize>(
    candidates: Vec<SearchResults<T, DIMS>>,
) -> Vec<Reranked<T>> {
    let mut ranked: Vec<Reranked<T>> = candidates
        .into_iter()
        .map(|candidate| {
            let score = candidate
                .matches
                .iter()
                .map(|matched| matched.score)
                .fold(f32::NEG_INFINITY, f32::max);
            Reranked {
                item: candidate.metadata,
                score,
            }
        })
        .collect();
    ranked.sort_by(|a, b| b.score.total_cmp(&a.score));
    ranked
}

#[derive(Deserialize)]
struct CohereRerankResponse {
    results: Vec<CohereRerankResult>,
}

#[derive(Deserialize)]
struct CohereRerankResult {
    index: usize,
    relevance_score: f32,
}

/// A candidate's matched field contents joined back together, mirroring how
/// the service reconstructs candidate text for judging.
fn document_text<T, const DIMS: usize>(result: &SearchResults<T, DIMS>) -> String {
    result
        .matches
        .iter()
        .map(|matched| matched.embedding.content.as_ref())
        .collect::<Vec<_>>()
        .join("\n")
}

/// Reorders `candidates` by the API's relevance results, pairing each result's
/// `index` back to the candidate it scored. Rejects out-of-range and duplicate
/// indices rather than dropping or double-counting candidates.
fn order_by_relevance<T>(
    results: Vec<CohereRerankResult>,
    candidates: Vec<T>,
) -> anyhow::Result<Vec<Reranked<T>>> {
    let mut slots: Vec<Option<T>> = candidates.into_iter().map(Some).collect();
    results
        .into_iter()
        .map(|result| {
            let slot = slots
                .get_mut(result.index)
                .with_context(|| format!("Cohere returned out-of-range index {}", result.index))?;
            let item = slot
                .take()
                .with_context(|| format!("Cohere returned duplicate index {}", result.index))?;
            Ok(Reranked {
                item,
                score: result.relevance_score,
            })
        })
        .collect()
}

impl<const DIMS: usize> RerankModel<DIMS> for CohereReranker {
    async fn rerank<'a, T: Send>(
        &self,
        query: Content<'a>,
        candidates: Vec<SearchResults<T, DIMS>>,
    ) -> anyhow::Result<Vec<Reranked<T>>> {
        // The API rejects an empty document list, so short-circuit.
        if candidates.is_empty() {
            return Ok(Vec::new());
        }
        let Some(remote) = &self.remote else {
            return Ok(order_by_vector_score(candidates));
        };

        let documents: Vec<String> = candidates.iter().map(document_text).collect();
        let metadata: Vec<T> = candidates
            .into_iter()
            .map(|candidate| candidate.metadata)
            .collect();

        let response = remote
            .client
            .post(&remote.url)
            .bearer_auth(&remote.api_key)
            .json(&json!({
                "model": remote.model,
                "query": query.as_ref(),
                "documents": documents,
            }))
            .send()
            .await
            .context("Cohere rerank request failed")?;

        let status = response.status();
        if !status.is_success() {
            let body = response.text().await.unwrap_or_default();
            genai_telemetry::provider_account::report_provider_error(
                "cohere",
                Some(status.as_u16()),
                &body,
            );
            anyhow::bail!("Cohere rerank returned {status}: {body}");
        }

        let body: CohereRerankResponse = response
            .json()
            .await
            .context("Cohere rerank response was not valid JSON")?;

        if body.results.len() != metadata.len() {
            anyhow::bail!(
                "Cohere returned {} results for {} documents",
                body.results.len(),
                metadata.len(),
            );
        }

        order_by_relevance(body.results, metadata)
    }
}
