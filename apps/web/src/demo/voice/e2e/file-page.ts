/**
 * The page `voice-file-e2e.ts` packs into one HTML file and opens from
 * file://: the speech input alone, without the app's interface, so the test
 * needs no production build of the demo. A folder input, a microphone button
 * and a log of what the engine reported.
 */
import type { VoiceLanguage } from '../core/types';
import { voiceFolderFromFiles } from '../engine/files';
import type { DevicePreference } from '../engine/protocol';
import { createVoiceInput } from '../voice-input';

type LoggedEvent = { at: number; type: string; detail: unknown };

declare global {
  interface Window {
    __MACRO_DEMO_VOICE_FILE_PAGE__?: {
      events: LoggedEvent[];
      state(): string;
      error(): unknown;
      engine(): unknown;
      isolated(): boolean;
    };
  }
}

const params = new URLSearchParams(window.location.search);
const voice = createVoiceInput(
  {
    language: (params.get('language') as VoiceLanguage | null) ?? 'auto',
    model: 'fast',
  },
  { device: (params.get('device') as DevicePreference | null) ?? 'wasm' }
);

const events: LoggedEvent[] = [];
const log = (type: string, detail: unknown) =>
  events.push({ at: Math.round(performance.now()), type, detail });
voice.onPartial((partial) => log('partial', partial));
voice.onFinal((final) => log('final', final));
voice.onPass((pass) => log('pass', pass));

const folder = document.createElement('input');
folder.type = 'file';
folder.id = 'folder';
folder.multiple = true;
folder.setAttribute('webkitdirectory', '');
folder.setAttribute('aria-label', 'models folder');
folder.addEventListener('change', async () => {
  log('folder', await voiceFolderFromFiles([...(folder.files ?? [])]));
  log('loaded', await voice.load());
});

const microphone = document.createElement('button');
microphone.id = 'microphone';
microphone.textContent = 'microphone';
microphone.addEventListener('click', async () => {
  if (voice.state() === 'listening') await voice.stop();
  else log('started', await voice.start());
});

document.body.append(folder, microphone);

window.__MACRO_DEMO_VOICE_FILE_PAGE__ = {
  events,
  state: () => voice.state(),
  error: () => voice.error(),
  engine: () => voice.engine(),
  isolated: () => crossOriginIsolated,
};
