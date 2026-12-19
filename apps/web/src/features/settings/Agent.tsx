import { t } from '@app/lib/i18n';
import { McpSetupCards } from '@core/component/AI/component/McpSetupCards';
import { enableDemoSyncLogin } from '@core/constant/featureFlags';
import { SettingsPage, SettingsSection } from './primitives';

/**
 * The "MCP server" tab: setup instructions for pointing other agents and MCP
 * clients (Claude Code, Codex, IDEs, ...) at Macro's own MCP server. Managing
 * Macro's outbound connectors lives on the Integrations tab (see
 * `Integrations.tsx`). With the demo's SyncLogin (`enableDemoSyncLogin`,
 * demo tools only) the page is named for SyncLogin.
 */
export function Agent() {
  return (
    <SettingsPage
      title={
        enableDemoSyncLogin.enabled
          ? t('demoSynclogin.mcpTitle')
          : 'Macro MCP server'
      }
      description={
        enableDemoSyncLogin.enabled
          ? t('demoSynclogin.mcpDescription')
          : 'Connect other agents and tools to your Macro workspace.'
      }
    >
      <SettingsSection
        title={
          enableDemoSyncLogin.enabled
            ? t('demoSynclogin.mcpConnectClient')
            : 'Connect a client'
        }
      >
        <McpSetupCards class="max-w-none" />
      </SettingsSection>
    </SettingsPage>
  );
}
