import { describe, expect, it } from 'vitest';
import {
  isTrustedVoiceParticipant,
  isVisibleCallParticipant,
} from '../core/voice-participant';

const GENERATION = '00000000-0000-4000-8000-00000000b070';
const EXPECTED = { generation: GENERATION, botIdentity: `bot|${GENERATION}` };
const VOICE = {
  identity: `bot|${GENERATION}`,
  isAgent: true,
  attributes: {
    'macro.voice.role': 'speaking',
    'macro.voice.generation': GENERATION,
  },
};

describe('speaking participant trust boundary', () => {
  it('admits the named server voice role while hiding transcription agents', () => {
    expect(isTrustedVoiceParticipant(VOICE, EXPECTED)).toBe(true);
    expect(isVisibleCallParticipant(VOICE, EXPECTED)).toBe(true);
    expect(
      isVisibleCallParticipant(
        {
          identity: 'transcriber',
          isAgent: true,
          attributes: { 'macro.program': 'bot' },
        },
        EXPECTED
      )
    ).toBe(false);
    expect(
      isVisibleCallParticipant({ identity: 'human', isAgent: false })
    ).toBe(true);
  });
  it('fails closed without the current lifecycle and excludes another valid worker generation', () => {
    expect(isTrustedVoiceParticipant(VOICE)).toBe(false);
    expect(
      isTrustedVoiceParticipant(VOICE, {
        ...EXPECTED,
        generation: '00000000-0000-4000-8000-00000000b071',
      })
    ).toBe(false);
    expect(
      isTrustedVoiceParticipant(VOICE, {
        ...EXPECTED,
        botIdentity: 'bot|00000000-0000-4000-8000-00000000b071',
      })
    ).toBe(false);
    const staleGeneration = '00000000-0000-4000-8000-00000000b071';
    expect(
      isVisibleCallParticipant(
        {
          ...VOICE,
          identity: `bot|${staleGeneration}`,
          attributes: {
            ...VOICE.attributes,
            'macro.voice.generation': staleGeneration,
          },
        },
        EXPECTED
      )
    ).toBe(false);
    expect(isVisibleCallParticipant(VOICE, EXPECTED)).toBe(true);
  });
  it('rejects spoofed names, ordinary participants, malformed and mismatched generations', () => {
    expect(
      isTrustedVoiceParticipant({ ...VOICE, isAgent: false }, EXPECTED)
    ).toBe(false);
    expect(
      isTrustedVoiceParticipant(
        { ...VOICE, identity: 'AI participant' },
        EXPECTED
      )
    ).toBe(false);
    expect(
      isTrustedVoiceParticipant(
        {
          ...VOICE,
          identity: 'bot|00000000-0000-4000-8000-00000000b071',
        },
        EXPECTED
      )
    ).toBe(false);
    expect(
      isTrustedVoiceParticipant(
        {
          ...VOICE,
          attributes: {
            'macro.voice.role': 'speaking',
            'macro.voice.generation': 'invalid',
          },
        },
        EXPECTED
      )
    ).toBe(false);
    expect(
      isTrustedVoiceParticipant(
        {
          ...VOICE,
          attributes: {
            'macro.voice.role': 'transcribing',
            'macro.voice.generation': GENERATION,
          },
        },
        EXPECTED
      )
    ).toBe(false);
  });
  it('binds a STANDARD vcd participant to the current backend identity and generation', () => {
    const identity = `vcd-${'a'.repeat(64)}-00000000-0000-4000-8000-000000000001`;
    const expected = { ...EXPECTED, botIdentity: identity };
    const voice = {
      ...VOICE,
      identity,
      isAgent: false,
      attributes: { ...VOICE.attributes, 'macro.program': 'bot' },
    };
    expect(isTrustedVoiceParticipant(voice, expected)).toBe(true);
    expect(isVisibleCallParticipant(voice, expected)).toBe(true);
    expect(isVisibleCallParticipant(voice)).toBe(false);
    expect(
      isTrustedVoiceParticipant(
        { ...voice, identity: identity.replace('aaaa', 'bbbb') },
        expected
      )
    ).toBe(false);
    expect(
      isTrustedVoiceParticipant(
        { ...voice, attributes: VOICE.attributes },
        expected
      )
    ).toBe(false);
    expect(
      isTrustedVoiceParticipant(voice, { ...expected, generation: 'stale' })
    ).toBe(false);
  });
});
