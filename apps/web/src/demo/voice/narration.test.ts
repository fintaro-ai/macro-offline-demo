import { describe, expect, it, vi } from 'vitest';
import { createNarration, pickLocalVoice } from './narration';

function voice(
  name: string,
  lang: string,
  localService: boolean,
  isDefault = false
): SpeechSynthesisVoice {
  return { name, lang, localService, default: isDefault, voiceURI: name };
}

const VOICES = [
  voice('Online Deutsch', 'de-DE', false, true),
  voice('Anna', 'de-DE', true),
  voice('Markus', 'de_AT', true, true),
  voice('Online English', 'en-US', false),
  voice('Samantha', 'en-US', true),
];

/** A stand-in for `speechSynthesis` that finishes every utterance at once. */
function fakeSynthesis(voices: SpeechSynthesisVoice[]) {
  const spoken: { text: string; voice: string | undefined }[] = [];
  const synthesis = {
    getVoices: () => voices,
    cancel: vi.fn(),
    speak: (utterance: SpeechSynthesisUtterance) => {
      spoken.push({ text: utterance.text, voice: utterance.voice?.name });
      utterance.onend?.(new Event('end') as SpeechSynthesisEvent);
    },
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  return { synthesis: synthesis as unknown as SpeechSynthesis, spoken };
}

describe('narration', () => {
  it('only ever picks a voice that runs on the device', () => {
    expect(pickLocalVoice(VOICES, 'de')?.name).toBe('Markus');
    expect(pickLocalVoice(VOICES, 'en')?.name).toBe('Samantha');
    const online = VOICES.filter((entry) => !entry.localService);
    expect(pickLocalVoice(online, 'de')).toBeUndefined();
    expect(pickLocalVoice(online, 'en')).toBeUndefined();
  });

  it('is off until turned on, and silent without a local voice', async () => {
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        voice: SpeechSynthesisVoice | null = null;
        lang = '';
        onend: ((event: Event) => void) | null = null;
        onerror: ((event: Event) => void) | null = null;
        constructor(readonly text: string) {}
      }
    );
    const { synthesis, spoken } = fakeSynthesis(VOICES);
    const narration = createNarration(synthesis);
    expect(narration.enabled()).toBe(false);
    expect(await narration.speak('Guten Morgen', 'de')).toBe(false);
    expect(spoken).toHaveLength(0);

    narration.setEnabled(true);
    expect(await narration.available('de')).toBe(true);
    expect(await narration.speak('Guten Morgen', 'de')).toBe(true);
    expect(spoken).toEqual([{ text: 'Guten Morgen', voice: 'Markus' }]);

    const remote = fakeSynthesis(VOICES.filter((entry) => !entry.localService));
    const silent = createNarration(remote.synthesis);
    silent.setEnabled(true);
    expect(await silent.available('en')).toBe(false);
    expect(await silent.speak('Good morning', 'en')).toBe(false);
    expect(remote.spoken).toHaveLength(0);
    vi.unstubAllGlobals();
  });

  it('drops pending speech on cancellation or disable, even after re-enabling', async () => {
    const { synthesis, spoken } = fakeSynthesis(VOICES);
    const narration = createNarration(synthesis);
    narration.setEnabled(true);

    vi.useFakeTimers();
    try {
      const voices = vi.spyOn(synthesis, 'getVoices');
      voices.mockReturnValueOnce([]);
      const cancelled = narration.speak('First sample', 'en');
      narration.cancel();
      await vi.runAllTimersAsync();
      expect(await cancelled).toBe(false);

      voices.mockReturnValueOnce([]);
      const revoked = narration.speak('Second sample', 'en');
      narration.setEnabled(false);
      narration.setEnabled(true);
      await vi.runAllTimersAsync();
      expect(await revoked).toBe(false);
      expect(spoken).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reports no support without speech synthesis', async () => {
    const narration = createNarration(undefined);
    expect(narration.supported()).toBe(false);
    narration.setEnabled(true);
    expect(await narration.speak('hello', 'en')).toBe(false);
  });
});
