interface ImportMetaEnv {
  readonly VITE_ENABLE_CRM_SELECTIVE_EMAIL_CONTRIBUTION?: string;
  readonly __APP_VERSION__: string;
  readonly __APP_COMMIT__: string;
  /** When this build was made, in ms since the epoch. Unset outside app builds. */
  readonly __APP_BUILD_TIME__?: number;
  readonly __LOCAL_JWT__: string;
  readonly __GIT_BRANCH__: string;
  readonly __VITE_COMMAND__: 'serve' | 'build';

  readonly VITE_SEGMENT_WRITE_KEY: string;
  readonly VITE_POSTHOG_API_KEY: string;
  readonly VITE_POSTHOG_HOST?: string;
  /** `required`: no analytics before a yes. Default `none`. */
  readonly VITE_ANALYTICS_CONSENT?: string;
  /** `true` when heatmaps are configured, which shows their consent switch. */
  readonly VITE_ANALYTICS_HEATMAPS?: string;
  /** Umami host (`https://…`); empty turns Umami off. */
  readonly VITE_UMAMI_HOST_URL?: string;
  /** Umami website id; empty turns Umami off. */
  readonly VITE_UMAMI_WEBSITE_ID?: string;
  /** `on` lets the person's heatmaps consent start the Umami heatmap recorder. */
  readonly VITE_UMAMI_HEATMAPS?: string;
  /** `on` lets the Umami consent start behaviour-signal (`friction`) events. Default off. */
  readonly VITE_UMAMI_FRICTION?: string;

  /** `true` in bundles `just stack` builds, which count as local (`LOCAL_ONLY`). */
  readonly VITE_LOCAL_ONLY?: string;
  /**
   * `true` when `run_local` / `just stack` serves the app: the backend is a
   * self-contained local stack whose proxy keeps each instance's cookies apart.
   * Unset for `run_dev`, whose proxy shares cookies with the dev gateway.
   */
  readonly VITE_LOCAL_STACK?: string;
  readonly VITE_OTEL_EXPORTER_URL?: string;
  readonly VITE_DESKTOP_DOWNLOAD_BASE_URL?: string;
  readonly VITE_OTEL_ENV?: string;
  readonly VITE_ENABLE_BROWSER_OTEL?: string;
  readonly VITE_ENABLE_SPEAKING_CALL_PARTICIPANT?: string;
  /** `true` logs each `perfMark` as a `[perf]` console line. */
  readonly VITE_PERF_LOG?: string;
  readonly VITE_ENABLE_REMINDERS?: string;
  readonly VITE_ENABLE_TASK_TEMPLATES?: string;
  readonly VITE_ENABLE_TASK_START_DATE?: string;
  readonly VITE_ENABLE_TIME_TRACKING?: string;
  readonly VITE_ENABLE_UPSTREAM_BILLING?: string;
  readonly VITE_ENABLE_ENTITY_APPEARANCE?: string;
  readonly VITE_ENABLE_AGENT_NOTIFICATIONS?: string;
  /** Defaults to true. False omits scheduling, routines, and For you. */
  readonly VITE_ENABLE_SCHEDULED_ACTIONS?: string;
  /** Defaults to true. False skips GitHub account status checks. */
  readonly VITE_ENABLE_GITHUB_LINK_STATUS?: string;
  /** Defaults to true. False disables the storage job socket. */
  readonly VITE_ENABLE_STORAGE_WEBSOCKET?: string;
  readonly VITE_ENABLE_ROUTINE_SHARING?: string;
  readonly VITE_ENABLE_EVENT_ROUTINES?: string;
  readonly VITE_ENABLE_ROUTINE_STARTER_TEMPLATES?: string;
  readonly VITE_ENABLE_ROUTINE_CODE_STEPS?: string;
  readonly VITE_ENABLE_ROUTINE_BACKGROUND_DRAFTS?: string;
  readonly VITE_ENABLE_ROUTINE_SUGGESTIONS?: string;
  readonly VITE_ENABLE_SUGGESTIONS?: string;
  readonly VITE_ENABLE_CHAT_SIDEBAR_SECTIONS?: string;
  readonly VITE_ENABLE_CHANNEL_NOTIFICATION_SETTINGS?: string;
  readonly VITE_ENABLE_CHAT_SIDEBAR_SECTION_RESIZE?: string;
  readonly VITE_ENABLE_CHANNEL_NOTIFICATION_GUTTER?: string;
  readonly VITE_DISABLE_BROWSER_TURSO_CACHE?: string;
  readonly VITE_DISABLE_CRM_CONTACT_SEARCH?: string;
  readonly VITE_ENABLE_CONTACT_LISTS?: string;
  readonly VITE_ENABLE_WHATSAPP_LINKED?: string;
  /** Desktop builds only: the self-hosted web origin, e.g. `https://app.example.com`. */
  readonly VITE_APP_ORIGIN?: string;
  /** Product label in browser titles and sign-in screens; defaults to Macro. */
  readonly VITE_APP_NAME?: string;
  readonly VITE_APP_THEME_COLOR?: string;
  readonly VITE_IOS_APP_STORE_URL?: string;
  readonly VITE_ANDROID_PLAY_STORE_URL?: string;
  readonly VITE_TERMS_URL?: string;
  readonly VITE_PRIVACY_URL?: string;
  /** Legal notice (Impressum); without it no imprint link is shown. */
  readonly VITE_IMPRINT_URL?: string;
  readonly VITE_PRIVACY_CONTACT_EMAIL?: string;
  /** Self-hosted builds: the identity-provider name every SSO login uses. */
  readonly VITE_SSO_IDP_NAME?: string;
  /** Label of the single sign-in button; defaults to the provider name. */
  readonly VITE_SSO_LOGIN_LABEL?: string;
  /**
   * Self-hosted builds: FusionAuth id of an extra sign-in identity provider.
   * Sign-in (not sign-up) then offers it in place of Microsoft.
   */
  readonly VITE_LOGIN_IDP_ID?: string;
  /** Label of that sign-in button. */
  readonly VITE_LOGIN_IDP_LABEL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
