import { McpSetupCards } from '@core/component/AI/component/McpSetupCards';
import { APP_NAME } from '@core/constant/appName';
import { SettingsPage, SettingsSection } from './primitives';

/**
 * The "MCP server" tab: setup instructions for pointing other agents and MCP
 * clients (Claude Code, Codex, IDEs, ...) at Macro's own MCP server. Managing
 * Macro's outbound connectors lives on the Integrations tab (see
 * `Integrations.tsx`).
 */
export function Agent() {
  return (
    <SettingsPage
      title="Macro MCP server"
      description={`Connect other agents and tools to your ${APP_NAME} workspace.`}
    >
      <SettingsSection title="Connect a client">
        <McpSetupCards class="max-w-none" />
      </SettingsSection>
    </SettingsPage>
  );
}
