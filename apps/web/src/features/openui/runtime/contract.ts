/** Persisted catalog identity. Changing allowed behavior requires a new version. */
export const OPENUI_LIBRARY_VERSION = 'macro-openui-v1';
export const OPENUI_MAX_SOURCE_BYTES = 256 * 1024;
export const OPENUI_MAX_STATEMENTS = 512;
export const OPENUI_MAX_LOCAL_ACTIONS = 32;
export const OPENUI_MAX_STATE_BYTES = 64 * 1024;

export const OPENUI_COMPONENT_NAMES = [
  'Stack',
  'Card',
  'CardHeader',
  'TextContent',
  'Separator',
  'Tabs',
  'TabItem',
  'Form',
  'FormControl',
  'Label',
  'Input',
  'TextArea',
  'Select',
  'SelectItem',
  'Button',
  'Buttons',
  'Table',
  'Col',
  'BarChart',
  'LineChart',
  'Series',
  'PieChart',
] as const;

export type OpenUIValue =
  | null
  | boolean
  | number
  | string
  | OpenUIValue[]
  | { [key: string]: OpenUIValue };

/** Raw SDK state: $bindings and local form fields. The host owns persistence. */
export type OpenUIState = Record<string, OpenUIValue>;

export type OpenUIValidationCode =
  | 'empty'
  | 'too-large'
  | 'too-complex'
  | 'incomplete'
  | 'unresolved'
  | 'invalid-source'
  | 'unsupported'
  | 'invalid-state'
  | 'runtime-unavailable';

export type OpenUIValidationResult =
  | { valid: true }
  | { valid: false; code: OpenUIValidationCode; message: string };

export type OpenUIHostStatus =
  | { kind: 'loading' }
  | { kind: 'ready' }
  | { kind: 'invalid'; code: OpenUIValidationCode }
  | { kind: 'error' };

export type OpenUIHostProps = {
  source: string;
  /** Include account/session, artifact/document, and revision in this key. */
  identityKey: string;
  mode: 'light' | 'dark';
  /** Used once per identity/source. Later parent updates do not overwrite input. */
  initialState?: OpenUIState;
  onStateChange?: (state: OpenUIState) => void;
  onStatusChange?: (status: OpenUIHostStatus) => void;
  class?: string;
};

export type OpenUIIssue = {
  kind: OpenUIValidationCode;
};

/** This diagnostic is deliberately independent of source and parser messages. */
export function invalidOpenUI(code: OpenUIValidationCode): OpenUIValidationResult {
  return {
    valid: false,
    code,
    message: 'OpenUI source does not meet the requirements of macro-openui-v1.',
  };
}
