type VoiceParticipant = {
  isAgent: boolean;
  identity: string;
  attributes?: Record<string, string>;
};

/** Authoritative lifecycle projection for the currently joined call/account. */
export type ExpectedVoiceParticipant = {
  generation: string;
  botIdentity: string;
};

/** Reserved attributes alone cannot authorize a stale worker from another generation. */
export function isTrustedVoiceParticipant(
  participant: VoiceParticipant,
  expected?: ExpectedVoiceParticipant
): boolean {
  const generation = participant.attributes?.['macro.voice.generation'];
  return (
    !!expected &&
    generation === expected.generation &&
    participant.identity === expected.botIdentity &&
    participant.isAgent &&
    participant.attributes?.['macro.voice.role'] === 'speaking' &&
    typeof generation === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
      generation
    ) &&
    participant.identity === `bot|${generation}`
  );
}

export function isVisibleCallParticipant(
  participant: VoiceParticipant,
  expected?: ExpectedVoiceParticipant
): boolean {
  return (
    !participant.isAgent || isTrustedVoiceParticipant(participant, expected)
  );
}
