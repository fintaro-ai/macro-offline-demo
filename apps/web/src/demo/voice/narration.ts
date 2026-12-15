/**
 * Optional spoken narration with the browser's `speechSynthesis`, limited to
 * voices that run on this device (`localService`). Chrome also lists voices
 * that send the text to a server; those are never used, and when no local
 * voice exists for the language nothing is spoken. Off until `setEnabled`.
 */
import type { SpokenLanguage } from './core/types';

export type SpeakOptions = { volume?: number };

export type Narration = {
  /** Whether this browser has speech synthesis at all. */
  supported(): boolean;
  enabled(): boolean;
  setEnabled(enabled: boolean): void;
  /** Whether a voice on this device speaks the language. */
  available(language: SpokenLanguage): Promise<boolean>;
  /**
   * Speaks `text`; resolves `false` when off or without a local voice.
   * `volume` (0 to 1) is the utterance's loudness.
   */
  speak(
    text: string,
    language: SpokenLanguage,
    options?: SpeakOptions
  ): Promise<boolean>;
  /** Stops speaking now. */
  cancel(): void;
};

/** Among `voices`, the local one for `language`, the system's default first. */
export function pickLocalVoice(
  voices: readonly SpeechSynthesisVoice[],
  language: SpokenLanguage
): SpeechSynthesisVoice | undefined {
  const prefix = language;
  const local = voices.filter(
    (voice) =>
      voice.localService === true &&
      voice.lang.toLowerCase().replace('_', '-').startsWith(prefix)
  );
  return local.find((voice) => voice.default) ?? local[0];
}

/** Voices load late in Chrome: wait for the list once, at most a second. */
function loadVoices(
  synthesis: SpeechSynthesis
): Promise<SpeechSynthesisVoice[]> {
  const now = synthesis.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      synthesis.removeEventListener('voiceschanged', done);
      resolve(synthesis.getVoices());
    };
    const timer = setTimeout(done, 1000);
    synthesis.addEventListener('voiceschanged', done);
  });
}

export function createNarration(
  synthesis: SpeechSynthesis | undefined = typeof speechSynthesis ===
  'undefined'
    ? undefined
    : speechSynthesis
): Narration {
  let enabled = false;
  let generation = 0;

  // A voice list can arrive after cancellation, even after re-enabling.
  const cancel = () => {
    generation++;
    synthesis?.cancel();
  };

  return {
    supported: () => synthesis !== undefined,
    enabled: () => enabled,
    setEnabled(next) {
      enabled = next;
      if (!next) cancel();
    },
    async available(language) {
      if (!synthesis) return false;
      return Boolean(pickLocalVoice(await loadVoices(synthesis), language));
    },
    async speak(text, language, options) {
      if (!enabled || !synthesis || !text.trim()) return false;
      const request = generation;
      const voice = pickLocalVoice(await loadVoices(synthesis), language);
      if (!voice || !enabled || request !== generation) return false;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      if (options?.volume !== undefined) {
        utterance.volume = Math.min(Math.max(options.volume, 0), 1);
      }
      synthesis.cancel();
      return new Promise((resolve) => {
        utterance.onend = () => resolve(true);
        utterance.onerror = () => resolve(false);
        synthesis.speak(utterance);
      });
    },
    cancel,
  };
}
