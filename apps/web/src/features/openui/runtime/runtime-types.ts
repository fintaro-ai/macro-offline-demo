import type { Result, ResultAsync } from 'neverthrow';
import type {
  OpenUIHostProps,
  OpenUIIssue,
  OpenUIState,
} from './contract';

export type OpenUIMountOptions = {
  source: string;
  mode: OpenUIHostProps['mode'];
  initialState: OpenUIState;
  onStateChange: (state: Record<string, unknown>) => void;
  onReady: () => void;
  onError: () => void;
};

export type OpenUIMount = {
  updateMode: (mode: OpenUIHostProps['mode']) => void;
  dispose: () => void;
};

export type OpenUIRuntime = {
  validate: (source: string) => Result<void, OpenUIIssue>;
  mount: (
    target: HTMLElement,
    options: OpenUIMountOptions
  ) => Result<OpenUIMount, OpenUIIssue>;
};

export type OpenUIRuntimeLoader = () => ResultAsync<OpenUIRuntime, OpenUIIssue>;
