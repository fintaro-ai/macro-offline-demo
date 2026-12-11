import type { State } from './state';

// DemoStore advances ISO dates as its world ages. Statement dates must stay
// aligned with the PDFs, the Q4 import window and the fixed forecast horizon.
// Keeping a full snapshot also protects date-like references in imported CSVs.
export function accountSnapshot() {
  let cached: { text: string; state: State } | undefined;

  return {
    write(state: State) {
      const text = JSON.stringify(state);
      // The pane compares the changed entry by identity before allowing undo.
      cached = { text, state };
      return text;
    },
    read(value: State | string | undefined): State | undefined {
      // Earlier builds stored an ordinary object.
      if (typeof value !== 'string') return value;
      if (cached?.text === value) return cached.state;
      const state: State = JSON.parse(value);
      cached = { text: value, state };
      return state;
    },
  };
}
