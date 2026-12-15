/**
 * The part of jsdom's API the demo's tests use (`artifacts.test.ts`,
 * `runtime/storage-scope.test.ts`); the package ships no
 * types and `@types/jsdom` is not a dependency.
 */
declare module 'jsdom' {
  export class VirtualConsole {
    on(event: 'jsdomError', listener: (error: Error) => void): this;
    on(event: 'error', listener: (message: unknown) => void): this;
  }

  export type JSDOMOptions = {
    /** The page's address; a page with an origin has localStorage. */
    url?: string;
    runScripts?: 'dangerously' | 'outside-only';
    pretendToBeVisual?: boolean;
    virtualConsole?: VirtualConsole;
  };

  export class JSDOM {
    constructor(html?: string, options?: JSDOMOptions);
    readonly window: Window & typeof globalThis;
  }
}
