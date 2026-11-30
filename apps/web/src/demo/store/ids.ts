import { v5 as uuidv5, v7 as uuidv7 } from 'uuid';

/** Fixed namespace, so seed ids are the same in every locale and on every load. */
const DEMO_ID_NAMESPACE = '5f9a1d3c-7b2e-4c8a-9d4f-2a6b8e1c0d37';

export type DemoIds = {
  /** A deterministic uuid (v5) for a seed key such as `doc:okr-q1`. */
  uuid(key: string): string;
  /** A fresh uuid (v7) for something created while the demo runs. */
  fresh(): string;
};

export const ids: DemoIds = {
  uuid: (key) => uuidv5(key, DEMO_ID_NAMESPACE),
  fresh: () => uuidv7(),
};

/** The Macro user id format the backend uses: `macro|<email>`. */
export function macroUserId(email: string): string {
  return `macro|${email.toLowerCase()}`;
}
