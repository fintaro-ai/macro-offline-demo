//! Which items of a batch a caller can view.

use std::collections::HashSet;

use futures::stream::{self, StreamExt};
use model_entity::EntityType;
use model_owner::Owner;

use super::{
    models::{AccessError, EntityAccessAuth, EntityPermission, ViewAccessLevel},
    ports::EntityAccessService,
    service::MAX_CONCURRENT_BATCH_ACCESS_CHECKS,
};

/// The most ids one batch preview request may name: outside of signed-in
/// document previews each id costs its own access check. The app sends up to
/// 50, the SDK as many as its caller lists, and a list page holds up to 500.
pub const MAX_BATCH_PREVIEW_IDS: usize = 500;

/// The ids of `items`, given as `(id, owner)`, that `caller` can view, decided
/// as the single-item access extractors decide it: `EntityAccessAuth::Internal`
/// views everything, an owner their own items, anyone else what the access
/// service grants them. An internal caller that names no user is `Internal`
/// only where the service configures no default account for such callers; with
/// one (document_storage_service), it is checked as that account.
///
/// The caller leaves out items in the trash that are not the viewer's own:
/// grants outlive a move to the trash. A failed check fails the whole batch,
/// so that an error is never answered as a refusal.
#[tracing::instrument(err, skip(service, caller, items))]
pub async fn viewable_ids<S: EntityAccessService>(
    service: &S,
    caller: &EntityAccessAuth,
    entity_type: EntityType,
    items: &[(&str, &str)],
) -> Result<HashSet<String>, AccessError> {
    let user = match caller {
        EntityAccessAuth::Internal => {
            return Ok(items.iter().map(|(id, _)| (*id).to_owned()).collect());
        }
        // A bot's grants come with its scope, which a batch does not resolve.
        EntityAccessAuth::Bot(_) => return Ok(HashSet::new()),
        EntityAccessAuth::Authenticated(user) => Some(user),
        EntityAccessAuth::Unauthenticated => None,
    };

    let mut viewable = HashSet::new();
    let mut to_check = HashSet::new();
    for (id, owner) in items {
        let owns = user.is_some_and(|user| {
            Owner::from_principal_str(owner).is_ok_and(|owner| owner.is_user(user))
        });
        if owns {
            viewable.insert((*id).to_owned());
        } else {
            to_check.insert(*id);
        }
    }
    if to_check.is_empty() {
        return Ok(viewable);
    }

    if let (EntityType::Document, Some(user)) = (entity_type, user) {
        let ids: Vec<String> = to_check.into_iter().map(str::to_owned).collect();
        let receipts = service
            .generate_document_view_access_receipts(user, &ids)
            .await?;
        viewable.extend(receipts.into_keys());
        return Ok(viewable);
    }

    let mut checks = Vec::with_capacity(to_check.len());
    for id in to_check {
        checks.push(async move {
            let level = service
                .get_access_level(user.map(|user| &**user), id, entity_type)
                .await;
            (id, level)
        });
    }
    let mut checks = stream::iter(checks).buffer_unordered(MAX_CONCURRENT_BATCH_ACCESS_CHECKS);
    while let Some((id, level)) = checks.next().await {
        match level {
            Ok(Some(access_level))
                if (EntityPermission::AccessLevel { access_level })
                    .satisfies::<ViewAccessLevel>() =>
            {
                viewable.insert(id.to_owned());
            }
            // Ids from before UUIDs have no grants to look up.
            Ok(_) | Err(AccessError::BadRequest(_) | AccessError::NotFound(_)) => {}
            Err(error) => return Err(error),
        }
    }
    Ok(viewable)
}
