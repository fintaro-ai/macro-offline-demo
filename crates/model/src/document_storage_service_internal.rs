use crate::{
    document::{DocumentBasic, FileType},
    item::{ShareableItem, UserAccessibleItem},
};
use macro_user_id::user_id::MacroUserIdStr;
use models_permissions::share_permission::channel_share_permission::UpdateOperation;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

/// Opt in to the initial version lookup on the internal basic document route.
#[derive(Debug, Default, Deserialize, Serialize)]
pub struct DocumentBasicQuery {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub include_initial_version: Option<bool>,
}

/// Basic document metadata with the initial version, if requested and available.
#[derive(Debug, Deserialize, Serialize)]
pub struct DocumentBasicResponse {
    #[serde(flatten)]
    pub document: DocumentBasic,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub initial_version_id: Option<i64>,
}

/// Request body for the internal content-uploaded notification.
#[derive(Debug, Deserialize, Serialize)]
pub struct ContentUploadedRequest {
    pub file_type: FileType,
    pub document_version_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub original_mime_type: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub original_size_bytes: Option<u64>,
}

#[derive(serde::Serialize, serde::Deserialize, Eq, PartialEq, Debug, Clone)]
#[serde(rename_all = "snake_case")]
pub struct UpdateChannelSharePermissionRequest {
    /// The id of the channel to add/remove from the share permissions
    pub channel_id: String,
    /// The user who initiated the update
    pub user_id: MacroUserIdStr<'static>,
    /// The item id
    pub item_id: String,
    /// The item type
    pub item_type: String,
    /// The type of the channel
    /// The valid channel types are: direct_message, private, organization, public
    pub channel_type: String,
}

#[derive(serde::Serialize, serde::Deserialize, Eq, PartialEq, Debug, Clone)]
#[serde(rename_all = "snake_case")]
pub struct UpdateUserChannelPermissionsRequest {
    /// The users to add/remove perms for
    pub user_ids: Vec<String>,
    /// The channel id
    pub channel_id: String,
    /// The operation we are performing for the user
    pub operation: UpdateOperation,
}

#[derive(Serialize, Deserialize, Debug, ToSchema)]
pub struct GetItemIDsResponse {
    pub items: Vec<UserAccessibleItem>,
}

#[derive(Serialize, Deserialize, Debug, ToSchema)]
pub struct ValidateItemIDsRequest {
    /// The list of items to validate
    pub items: Vec<ShareableItem>,
}

#[derive(Serialize, Deserialize, Debug, ToSchema)]
pub struct ValidateItemIDsResponse {
    /// The list of items that the user has access to
    /// This list is generated from the items provided in the request
    pub items: Vec<UserAccessibleItem>,
}

/// Request payload for batch document metadata retrieval
#[derive(serde::Serialize, serde::Deserialize, Eq, PartialEq, Debug)]
pub struct GetDocumentsMetadataRequest {
    pub document_ids: Vec<String>,
}

/// Response data for document metadata
#[derive(serde::Serialize, serde::Deserialize, Eq, PartialEq, Debug)]
pub struct GetDocumentsMetadataResponse {
    pub documents: Vec<DocumentMetadata>,
}

#[derive(serde::Serialize, serde::Deserialize, Eq, PartialEq, Debug, Clone)]
pub struct DocumentMetadata {
    pub item_id: String,
    pub item_name: String,
    pub item_owner: MacroUserIdStr<'static>,
    pub file_type: Option<String>,
}

/// Response for the internal starter-docs initialization endpoint.
#[derive(serde::Serialize, serde::Deserialize, Eq, PartialEq, Debug)]
pub struct InitializeStarterDocsResponse {
    /// The user's "Macro how to guide": freshly created, or resolved by name
    /// when the starter set had already been seeded. `None` when the guide
    /// could not be resolved (e.g. a partial seed created only the tasks).
    #[serde(default)]
    pub how_to_guide: Option<StarterDocHowToGuide>,
}

/// Reference to the seeded "Macro how to guide" document.
#[derive(serde::Serialize, serde::Deserialize, Eq, PartialEq, Debug, Clone)]
pub struct StarterDocHowToGuide {
    /// Document id.
    pub document_id: String,
    /// Document display name.
    pub document_name: String,
}
