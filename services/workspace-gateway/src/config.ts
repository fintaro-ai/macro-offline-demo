/**
 * The gateway's configuration, read once at startup from the process
 * environment and validated here. A missing or malformed required value
 * stops the process with the variable's name. The external systems are
 * optional: without a base URL their routes answer 503; with one, its token
 * is required. Outside `local` every URL must be https and the trace
 * environment must be named.
 */
import { z } from 'zod';

const SYSTEMS = ['BRAIN', 'SYNCLOGIN', 'PAPERCLIP', 'SANDBOX'] as const;

const TOKEN = z.string().min(1).optional();

const CONFIG_SCHEMA = z
  .object({
    /** `local` allows http URLs and local-only tools (order advancing). */
    ENVIRONMENT: z.enum(['local', 'dev', 'prod']),
    PORT: z.coerce.number().int().min(1).max(65_535).default(8080),
    /** Macro's gateway origin; the auth service is under `/auth`, DSS under `/dss`. */
    MACRO_API_URL: z.url(),
    /** SQLite file of the gateway's own store; `:memory:` for tests. */
    DATABASE_PATH: z.string().min(1),
    BRAIN_API_URL: z.url().optional(),
    BRAIN_API_TOKEN: TOKEN,
    SYNCLOGIN_API_URL: z.url().optional(),
    SYNCLOGIN_API_TOKEN: TOKEN,
    PAPERCLIP_API_URL: z.url().optional(),
    PAPERCLIP_API_TOKEN: TOKEN,
    SANDBOX_API_URL: z.url().optional(),
    SANDBOX_API_TOKEN: TOKEN,
    /** Standard OTLP trace endpoint; without it spans are not exported. */
    OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: z.url().optional(),
    /** Required outside `local`, where it defaults to `local`. */
    OTEL_DEPLOYMENT_ENVIRONMENT: z.string().min(1).optional(),
  })
  .superRefine((config, ctx) => {
    const local = config.ENVIRONMENT === 'local';

    const urls: [string, string | undefined][] = [
      ['MACRO_API_URL', config.MACRO_API_URL],
      ...SYSTEMS.map((s): [string, string | undefined] => [
        `${s}_API_URL`,
        config[`${s}_API_URL`],
      ]),
    ];
    for (const [name, url] of urls) {
      if (url && !local && !url.startsWith('https:')) {
        ctx.addIssue({
          code: 'custom',
          path: [name],
          message: 'must be https',
        });
      }
    }

    for (const system of SYSTEMS) {
      if (config[`${system}_API_URL`] && !config[`${system}_API_TOKEN`]) {
        ctx.addIssue({
          code: 'custom',
          path: [`${system}_API_TOKEN`],
          message: `required when ${system}_API_URL is set`,
        });
      }
    }

    if (!local && !config.OTEL_DEPLOYMENT_ENVIRONMENT) {
      ctx.addIssue({
        code: 'custom',
        path: ['OTEL_DEPLOYMENT_ENVIRONMENT'],
        message: 'required outside local',
      });
    }
  })
  .transform((config) => ({
    ...config,
    OTEL_DEPLOYMENT_ENVIRONMENT: config.OTEL_DEPLOYMENT_ENVIRONMENT ?? 'local',
  }));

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
