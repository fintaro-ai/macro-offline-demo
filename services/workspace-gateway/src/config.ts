/**
 * The gateway's configuration, read once at startup from the process
 * environment and validated here. A missing or malformed required value
 * stops the process with the variable's name. The external systems are
 * optional: without a base URL their routes answer 503.
 */
import { z } from 'zod';

const OPTIONAL_URL = z.url().optional();

const CONFIG_SCHEMA = z.object({
  PORT: z.coerce.number().int().min(1).max(65_535).default(8080),
  /** Macro's gateway origin; the auth service is under `/auth`, DSS under `/dss`. */
  MACRO_API_URL: z.url(),
  /** SQLite file of the gateway's own store; `:memory:` for tests. */
  DATABASE_PATH: z.string().min(1),
  BRAIN_API_URL: OPTIONAL_URL,
  BRAIN_API_TOKEN: z.string().min(1).optional(),
  SYNCLOGIN_API_URL: OPTIONAL_URL,
  SYNCLOGIN_API_TOKEN: z.string().min(1).optional(),
  PAPERCLIP_API_URL: OPTIONAL_URL,
  PAPERCLIP_API_TOKEN: z.string().min(1).optional(),
  SANDBOX_API_URL: OPTIONAL_URL,
  SANDBOX_API_TOKEN: z.string().min(1).optional(),
  /** Standard OTLP trace endpoint; without it spans are not exported. */
  OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: OPTIONAL_URL,
  OTEL_DEPLOYMENT_ENVIRONMENT: z.string().min(1).default('local'),
});

export type Config = z.infer<typeof CONFIG_SCHEMA>;

/** Parses the environment; throws one error naming every invalid variable. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const result = CONFIG_SCHEMA.safeParse(env);
  if (result.success) return result.data;

  const problems = result.error.issues.map(
    (issue) => `${issue.path.join('.')}: ${issue.message}`
  );
  throw new Error(`Invalid configuration: ${problems.join('; ')}`);
}
