/**
 * Every feature flag of this build with the value the demo gives it, read
 * from the flag registry itself (`lib/core/constant/featureFlags.ts`), so the
 * list in „Über diese Demo“ can never drift from what the app does.
 */
import * as registry from '@core/constant/featureFlags';
import {
  type EnvFlag,
  isFeatureEnabled,
  type RemoteFlag,
} from '@core/constant/featureFlags';

export type DemoFlag = {
  /** The export name in the registry, e.g. `enableGantt`. */
  name: string;
  /** The PostHog key of a remote flag, e.g. `enable-gantt`. */
  key?: string;
  on: boolean;
};

/** Env-only flags exported as their boolean (`ENABLE_PDF_TABS`). */
const BOOLEAN_FLAG_NAME = /^(ENABLE|DISABLE|SHOW|USE|UNIFIED)_/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isRemoteFlag(value: unknown): value is RemoteFlag {
  return (
    isRecord(value) && typeof value.key === 'string' && 'override' in value
  );
}

function isEnvFlag(value: unknown): value is EnvFlag {
  return (
    isRecord(value) &&
    typeof value.enabled === 'boolean' &&
    Object.keys(value).length === 1
  );
}

function readFlag(name: string, value: unknown): DemoFlag | undefined {
  if (isRemoteFlag(value)) {
    return { name, key: value.key, on: isFeatureEnabled(value) };
  }
  if (isEnvFlag(value)) return { name, on: value.enabled };
  if (typeof value === 'boolean' && BOOLEAN_FLAG_NAME.test(name)) {
    return { name, on: value };
  }
  return undefined;
}

/** The build's flags, sorted by name. */
export function listDemoFlags(): DemoFlag[] {
  return Object.entries(registry)
    .flatMap(([name, value]) => {
      const flag = readFlag(name, value);
      return flag ? [flag] : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
