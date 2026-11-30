# Product configuration

Set build variables in the build process environment before compiling the web
app. Set runtime variables through the service configuration at startup. Brand
assets and starter templates belong in the deployment configuration.

| Variable | Default | Operator value |
| --- | --- | --- |
| `VITE_APP_NAME` | `Macro` | Display name for HTML, manifest, UI and email signatures |
| `VITE_APP_THEME_COLOR` | Upstream HTML, manifest and light accent colors | Optional six-digit hex color |
| `BRANDING_ASSET_DIR` | Bundled upstream assets | Build-host directory with replacement files named as in `apps/web/branding/` |
| `VITE_TERMS_URL` | Upstream terms page | Operator's published workspace terms |
| `WORKSPACE_TERMS_VERSION` | Unset (acceptance off, as upstream) | Published terms date in `YYYY-MM-DD`, configured on the authentication service |
| `VITE_PRIVACY_URL` | Upstream privacy page | Operator's published privacy notice |
| `VITE_POSTHOG_HOST` | Unset | Explicit PostHog API base, including the proxy path if used. PostHog also requires `VITE_POSTHOG_API_KEY`. |
| `VITE_PRIVACY_CONTACT_EMAIL` | Empty | Optional contact for objections to usage statistics |
| `VITE_LOGIN_IDP_ID` | Unset | Optional sign-in provider ID |
| `VITE_LOGIN_IDP_LABEL` | `Continue with SSO` when an ID is set | Optional sign-in button label |
| `VITE_IOS_APP_STORE_URL` | Upstream App Store listing | Operator's iOS listing |
| `VITE_ANDROID_PLAY_STORE_URL` | Upstream Google Play listing | Operator's Android listing |
| `VITE_ENABLE_APP_STORE_QR_CODE` | `true` | `false` until the operator's store listings are available |
| `MACRO_APP_ORIGIN` | Unset | Optional desktop build origin |
| `STARTER_DOCUMENTS_JSON` | Upstream guide and three tasks | Runtime JSON for document storage |
| `SIGNUP_SUPPORT_CHANNEL_ENABLED` | `true` | Set `false` to disable per-account signup support |
| `SIGNUP_SUPPORT_CHANNEL_CONTACTS` | Empty | Comma-separated operator account emails, required to create a channel |
| `SIGNUP_SUPPORT_CHANNEL_NAME` | `Macro Support x {user}` | Optional title template. `{user}` is the new account’s email local part. |
| `SIGNUP_SUPPORT_CHANNEL_WELCOME` | Generic welcome message | Optional Markdown from the first configured channel contact |
| `TEAM_FEEDBACK_CHANNEL_CONTACTS` | Empty (off) | Operator account emails for team feedback |
| `TEAM_FEEDBACK_CHANNEL_NAME` | `{team} · Feedback` | Optional team name template |
| `TEAM_FEEDBACK_CHANNEL_WELCOME` | Empty (no message) | Optional Markdown for the team welcome |

Set `WORKSPACE_TERMS_VERSION` together with the matching published text at
`VITE_TERMS_URL` and the privacy link at `VITE_PRIVACY_URL`. When upgrading a
deployment that already requires acceptance, set its current published date
before starting the authentication service. The same date reuses prior
acceptances, and a new date requires a new acceptance.

The asset names `dev-icon.png` and `local-icon.png` target the icons at
`public/dev/icon.png` and `public/local/icon.png` respectively.

The individual support channel is provisioned during the 30-minute signup
window after the first successful email-code or provider sign-in. Both callbacks
claim the same pending signup, so switching login methods creates one channel.

## Starter documents

`STARTER_DOCUMENTS_JSON` uses this shape. Each entry has a nonempty `name` and
`markdown`. Omit `example_task` for two starter tasks.

```json
{
  "guide": { "name": "Getting started", "markdown": "# Getting started" },
  "intro_task": { "name": "Try a task", "markdown": "Mark this task complete." },
  "advanced_task": { "name": "Plan your work", "markdown": "Set a due date." }
}
```

Use `LEARN_ABOUT_TASKS_ID`, `ADVANCED_TASK_FEATURES_ID` and, when the example task
is present, `HOW_WE_USE_TASKS_ID` for seeded task references. Use the corresponding
`_NAME` tokens as JSON string values for mention labels. See the bundled
templates under `services/document_storage_service/src/api/documents/template/`
for examples of task and tag mentions. Display names can change while document
IDs stay stable across retries and deployments.

## Native iOS

The iOS target reads its display name and primary icon from Xcode build
settings. With no override, it uses the upstream name `macro` and icon set
`AppIcon`.

| Xcode build setting | Upstream default | Fintaro value |
| --- | --- | --- |
| `IOS_APP_DISPLAY_NAME` | `macro` | `Fintaro Workspace` |
| `ASSETCATALOG_COMPILER_APPICON_NAME` | `AppIcon` | `WorkspaceAppIcon` |

To override either value, add the desired settings to
`apps/web/tauri/src-tauri/gen/apple/branding.local.xcconfig` in your build
checkout. The iOS app target loads this ignored file in Debug and Release.

```xcconfig
IOS_APP_DISPLAY_NAME = Fintaro Workspace
ASSETCATALOG_COMPILER_APPICON_NAME = WorkspaceAppIcon
```

The icon setting names an `.appiconset` in
`apps/web/tauri/src-tauri/gen/apple/Assets.xcassets`. The display name is
expanded into `CFBundleDisplayName` when Xcode processes the app's plist.
