interface ImportMetaEnv {
  readonly VITE_ENABLE_CRM_SELECTIVE_EMAIL_CONTRIBUTION?: string;
  readonly __APP_VERSION__: string;
  /** When this build was made, in ms since the epoch. Unset outside app builds. */
  readonly __APP_BUILD_TIME__?: number;
  readonly __LOCAL_JWT__: string;
  readonly __GIT_BRANCH__: string;

  readonly VITE_SEGMENT_WRITE_KEY: string;
  readonly VITE_POSTHOG_API_KEY: string;

  /** `true` in the offline showcase: the backend is answered in the page (src/demo). */
  readonly VITE_DEMO_MODE?: string;
  /**
   * Build switches of the offline showcase, read by `vite.base.ts` only
   * (docs/demo/HOSTING.md): the base (`./` for a static host; default `/app`),
   * `false` to leave out source maps, and the site folder that holds the
   * local AI's models (`./models/`).
   */
  readonly VITE_DEMO_BASE?: string;
  readonly VITE_DEMO_SOURCEMAP?: string;
  readonly VITE_DEMO_MODELS_URL?: string;
  /** The demo site's public address; set, the page carries the link-preview tags. */
  readonly VITE_DEMO_SITE_URL?: string;
  /**
   * `true` in the GitHub Pages build (`demo:pages:build`): the Demo button
   * shows at rest at the bottom right (`DEMO_PAGES` in `src/demo/mode.ts`).
   */
  readonly VITE_DEMO_PAGES?: string;
  /** `true` turns the workspace shell on over the app (`WORKSPACE_SHELL`). */
  readonly VITE_WORKSPACE_SHELL?: string;
  /** The workspace shell's wordmark name (`workspaceShellName`). */
  readonly VITE_WORKSPACE_SHELL_NAME?: string;
  /** `true` in bundles `just stack` builds, which count as local (`LOCAL_ONLY`). */
  readonly VITE_LOCAL_ONLY?: string;
  /**
   * `true` when `run_local` / `just stack` serves the app: the backend is a
   * self-contained local stack whose proxy keeps each instance's cookies apart.
   * Unset for `run_dev`, whose proxy shares cookies with the dev gateway.
   */
  readonly VITE_LOCAL_STACK?: string;
  readonly VITE_OTEL_EXPORTER_URL?: string;
  readonly VITE_OTEL_ENV?: string;
  readonly VITE_ENABLE_BROWSER_OTEL?: string;
  /** `true` logs each `perfMark` as a `[perf]` console line. */
  readonly VITE_PERF_LOG?: string;
  readonly VITE_ENABLE_REMINDERS?: string;
  readonly VITE_ENABLE_HOTKEY_PROFILES?: string;
  readonly VITE_ENABLE_AI_BUDDY_MASCOT?: string;
  readonly VITE_ENABLE_TASK_TEMPLATES?: string;
  readonly VITE_ENABLE_TASK_START_DATE?: string;
  readonly VITE_ENABLE_TIME_TRACKING?: string;
  readonly VITE_ENABLE_CALENDAR_TIME_LAYER?: string;
  readonly VITE_ENABLE_ACTIVITY_WATCH?: string;
  readonly VITE_ENABLE_FUSION_IMPORT?: string;
  readonly VITE_ENABLE_ENTITY_APPEARANCE?: string;
  readonly VITE_ENABLE_AGENT_DASHBOARDS?: string;
  readonly VITE_ENABLE_AGENT_NOTIFICATIONS?: string;
  readonly VITE_ENABLE_ROUTINE_SHARING?: string;
  readonly VITE_ENABLE_EVENT_ROUTINES?: string;
  readonly VITE_ENABLE_ROUTINE_STARTER_TEMPLATES?: string;
  readonly VITE_ENABLE_ROUTINE_CODE_STEPS?: string;
  readonly VITE_ENABLE_ROUTINE_BACKGROUND_DRAFTS?: string;
  readonly VITE_ENABLE_ROUTINE_SUGGESTIONS?: string;
  readonly VITE_ENABLE_SUGGESTIONS?: string;
  readonly VITE_ENABLE_AGENT_RESPONSE_FEEDBACK?: string;
  readonly VITE_ENABLE_CHAT_SIDEBAR_SECTIONS?: string;
  readonly VITE_ENABLE_CHANNEL_NOTIFICATION_SETTINGS?: string;
  readonly VITE_ENABLE_CHAT_SIDEBAR_SECTION_RESIZE?: string;
  readonly VITE_ENABLE_CHANNEL_NOTIFICATION_GUTTER?: string;
  readonly VITE_DISABLE_BROWSER_TURSO_CACHE?: string;
  readonly VITE_DISABLE_CRM_CONTACT_SEARCH?: string;
  readonly VITE_ENABLE_CONTACT_LISTS?: string;
  readonly VITE_ENABLE_WHATSAPP_LINKED?: string;
  readonly VITE_ENABLE_LINK_PREVIEWS?: string;
  readonly VITE_ENABLE_DATABASE_ROW_SEARCH?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
