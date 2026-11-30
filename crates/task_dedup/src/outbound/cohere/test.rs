use std::borrow::Cow;

use embedding::{LabeledEmbedding, Match};

use super::*;

const DIMS: usize = 3;

fn search_result(metadata: &str, contents: &[&str]) -> SearchResults<String, DIMS> {
    SearchResults {
        metadata: metadata.to_string(),
        matches: contents
            .iter()
            .map(|content| Match {
                score: 0.5,
                embedding: LabeledEmbedding {
                    search_key: "title",
                    content: Cow::Owned(content.to_string()),
                    embedding: [0.0; DIMS],
                },
            })
            .collect(),
    }
}

#[test]
fn document_text_joins_matched_field_contents() {
    let result = search_result("doc-1", &["fix the login bug", "users cannot sign in"]);
    assert_eq!(
        document_text(&result),
        "fix the login bug\nusers cannot sign in"
    );
}

#[test]
fn document_text_of_empty_matches_is_empty() {
    let result = search_result("doc-1", &[]);
    assert_eq!(document_text(&result), "");
}

#[test]
fn order_by_relevance_reorders_candidates_by_result_index() {
    let results = vec![
        CohereRerankResult {
            index: 2,
            relevance_score: 0.9,
        },
        CohereRerankResult {
            index: 0,
            relevance_score: 0.4,
        },
        CohereRerankResult {
            index: 1,
            relevance_score: 0.1,
        },
    ];
    let reranked = order_by_relevance(results, vec!["a", "b", "c"]).unwrap();
    let ordered: Vec<_> = reranked
        .iter()
        .map(|reranked| (reranked.item, reranked.score))
        .collect();
    assert_eq!(ordered, vec![("c", 0.9), ("a", 0.4), ("b", 0.1)]);
}

#[test]
fn order_by_relevance_rejects_out_of_range_index() {
    let results = vec![CohereRerankResult {
        index: 3,
        relevance_score: 0.9,
    }];
    let error = order_by_relevance(results, vec!["a"]).err().unwrap();
    assert!(error.to_string().contains("out-of-range index 3"));
}

#[test]
fn order_by_relevance_rejects_duplicate_index() {
    let results = vec![
        CohereRerankResult {
            index: 0,
            relevance_score: 0.9,
        },
        CohereRerankResult {
            index: 0,
            relevance_score: 0.4,
        },
    ];
    let error = order_by_relevance(results, vec!["a", "b"]).err().unwrap();
    assert!(error.to_string().contains("duplicate index 0"));
}

fn scored_result(metadata: &str, scores: &[f32]) -> SearchResults<String, DIMS> {
    SearchResults {
        metadata: metadata.to_string(),
        matches: scores
            .iter()
            .map(|score| Match {
                score: *score,
                embedding: LabeledEmbedding {
                    search_key: "title",
                    content: Cow::Owned(String::new()),
                    embedding: [0.0; DIMS],
                },
            })
            .collect(),
    }
}

#[tokio::test]
async fn disabled_reranker_orders_by_best_vector_score() {
    let reranker = CohereReranker::disabled();
    assert!(!reranker.is_enabled());
    let ranked = RerankModel::<DIMS>::rerank(
        &reranker,
        Cow::Borrowed("query"),
        vec![
            scored_result("low", &[0.4]),
            scored_result("high", &[0.3, 0.9]),
            scored_result("mid", &[0.6, 0.5]),
        ],
    )
    .await
    .unwrap();
    let order: Vec<(&str, f32)> = ranked.iter().map(|r| (r.item.as_str(), r.score)).collect();
    assert_eq!(order, vec![("high", 0.9), ("mid", 0.6), ("low", 0.4)]);
}

#[tokio::test]
async fn disabled_reranker_with_no_candidates_is_empty() {
    let ranked = RerankModel::<DIMS>::rerank(
        &CohereReranker::disabled(),
        Cow::Borrowed("query"),
        Vec::<SearchResults<String, DIMS>>::new(),
    )
    .await
    .unwrap();
    assert!(ranked.is_empty());
}
