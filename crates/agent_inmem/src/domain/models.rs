//! Models the in-memory Macro agent advertises over ACP.

use std::sync::OnceLock;

use chat::domain::models::CHAT_MODELS;

/// Picker entry that lets Macro choose the model. Turns run on
/// [`AUTO_TARGET`]; [`resolve`] maps it before routing.
pub const AUTO_MODEL: &str = "auto";

/// The model an [`AUTO_MODEL`] turn runs on.
const AUTO_TARGET: &str = "google/gemini-3.8-flash";

/// The routable id a turn runs on: [`AUTO_MODEL`] becomes its target, every
/// other id is already routable.
#[must_use]
pub fn resolve(id: &str) -> &str {
    if id == AUTO_MODEL { AUTO_TARGET } else { id }
}

/// Models the in-memory agent offers beyond the closed chat catalog, paired
/// with the house name the picker shows.
///
/// Catalog ids are `<provider>/<slug>`, matching the router's provider
/// registry.
pub const ROUTED_MODELS: &[(&str, &str)] = &[
    (AUTO_MODEL, "Auto"),
    ("cerebras/gpt-oss-120b", "GPT OSS 120B"),
    ("google/gemini-3.8-flash", "Gemini 3.8 Flash"),
];

/// House name for an advertised id, or the id itself when the catalog has
/// none (closed chat models keep their frontend names).
#[must_use]
pub fn display_name(id: &str) -> &str {
    ROUTED_MODELS
        .iter()
        .find_map(|(model, name)| (*model == id).then_some(*name))
        .unwrap_or(id)
}

/// Auto, then the closed chat models, then the routed extras, in picker order.
#[must_use]
pub fn advertised_models() -> &'static [&'static str] {
    static MODELS: OnceLock<Vec<&'static str>> = OnceLock::new();
    MODELS
        .get_or_init(|| {
            let mut models = Vec::with_capacity(CHAT_MODELS.len() + ROUTED_MODELS.len());
            models.push(AUTO_MODEL);
            models.extend_from_slice(CHAT_MODELS);
            for (model, _) in ROUTED_MODELS {
                if !models.contains(model) {
                    models.push(model);
                }
            }
            models
        })
        .as_slice()
}

/// Image input support for the models in Macro's catalog.
///
/// Unknown models remain unknown rather than being advertised as text-only.
#[must_use]
pub fn supports_images(id: &str) -> Option<bool> {
    let id = resolve(id);
    if CHAT_MODELS.contains(&id) {
        return Some(true);
    }
    match id {
        "cerebras/gpt-oss-120b" => Some(false),
        _ => None,
    }
}

/// How many tokens of context the provider accepts for each catalog model.
/// Unknown models have no context limit in the catalog.
#[must_use]
pub fn context_window(id: &str) -> Option<u64> {
    Some(match resolve(id) {
        "anthropic/claude-sonnet-5-5"
        | "anthropic/claude-opus-5-5"
        | "anthropic/claude-haiku-5-5" => 1_000_000,
        "anthropic/claude-haiku-4-5" => 200_000,
        "openai/gpt-6-astra" | "openai/gpt-6.1-sol" | "openai/gpt-5.6" | "openai/gpt-5.5" => {
            1_050_000
        }
        "openai/gpt-5.6-mini" | "openai/gpt-5-mini" => 400_000,
        "google/gemini-3.8-flash" => 1_048_576,
        "cerebras/gpt-oss-120b" => 131_072,
        _ => return None,
    })
}

#[cfg(test)]
mod test;
