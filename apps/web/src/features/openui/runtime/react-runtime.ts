import { Renderer } from '@openuidev/react-lang';
import { ThemeProvider } from '@openuidev/react-ui';
import { Result } from 'neverthrow';
import {
  Component,
  createElement,
  useEffect,
  type ReactNode,
} from 'react';
import { createRoot } from 'react-dom/client';
import '@openuidev/react-ui/styles/index.css';
import type { OpenUIIssue } from './contract';
import type {
  OpenUIMount,
  OpenUIMountOptions,
  OpenUIRuntime,
} from './runtime-types';
import { createMacroOpenUILibrary } from './safe-library';
import { createSourceValidator } from './validation';

type BoundaryProps = {
  children?: ReactNode;
  onError: () => void;
};

type BoundaryState = { failed: boolean };

class RuntimeBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { failed: false };

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

const LIBRARY = createMacroOpenUILibrary();
const VALIDATE = createSourceValidator(LIBRARY);

function mount(target: HTMLElement, options: OpenUIMountOptions): OpenUIMount {
  let disposed = false;
  let failed = false;
  let mode = options.mode;

  function reportError() {
    if (disposed || failed) return;
    failed = true;
    options.onError();
    // The SDK can report an error during an effect. Clear its last-good subtree
    // after that commit, including any portalled select content.
    queueMicrotask(() => {
      if (!disposed) root.render(null);
    });
  }

  const root = createRoot(target, {
    identifierPrefix: target.id,
    onCaughtError: reportError,
    onUncaughtError: reportError,
    onRecoverableError: reportError,
  });

  function Content() {
    useEffect(() => {
      if (!disposed && !failed) options.onReady();
    }, []);
    return createElement(Renderer, {
      response: options.source,
      library: LIBRARY,
      isStreaming: false,
      initialState: options.initialState,
      publishObservability: false,
      // Deliberately no toolProvider or host action capability.
      onAction: () => undefined,
      onStateUpdate: (state) => {
        if (!disposed && !failed) options.onStateChange(state);
      },
      onError: (errors) => {
        if (errors.length > 0) reportError();
      },
    });
  }

  function render() {
    if (disposed || failed) return;
    root.render(
      createElement(
        RuntimeBoundary,
        { onError: reportError },
        createElement(
          ThemeProvider,
          { mode, cssSelector: '#' + target.id },
          createElement(Content)
        )
      )
    );
  }

  render();
  return {
    updateMode(nextMode) {
      if (mode === nextMode) return;
      mode = nextMode;
      render();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.unmount();
    },
  };
}

export const OPENUI_RUNTIME: OpenUIRuntime = {
  validate: VALIDATE,
  mount: Result.fromThrowable(
    mount,
    (): OpenUIIssue => ({ kind: 'runtime-unavailable' })
  ),
};
