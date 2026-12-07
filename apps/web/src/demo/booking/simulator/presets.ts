/**
 * The simulator's variants: which booking link (profile and event type)
 * each one shows, and with which brand. Pure, so it is tested without a
 * store (`presets.test.ts`).
 */

export type SimulatorPreset = 'individual' | 'team' | 'collective' | 'portal';

export const SIMULATOR_PRESETS: readonly SimulatorPreset[] = [
  'individual',
  'team',
  'collective',
  'portal',
];

/** The fictional company whose website embeds the portal variant. */
export const PORTAL_BRAND_KIT_ID = 'donautal';

type EventTypeLike = {
  slug: string;
  mode: string;
  enabled: boolean;
  title: string;
};

export type ProfileLike = {
  id: string;
  owner: string;
  eventTypes: readonly EventTypeLike[];
};

export type SimulatorTarget = {
  profileId: string;
  /** No slug shows the link's overview of event types. */
  slug?: string;
};

const PORTAL_SLUG = /kunden|customer|support/i;

function enabled(profile: ProfileLike): EventTypeLike[] {
  return profile.eventTypes.filter((eventType) => eventType.enabled);
}

/** The booking link and event type a variant opens, if the world has one. */
export function presetTarget(
  preset: SimulatorPreset,
  profiles: readonly ProfileLike[],
  viewerId: string | undefined
): SimulatorTarget | undefined {
  const own = profiles.find((profile) => profile.owner === viewerId);
  const team = profiles.find((profile) => profile.owner.startsWith('team:'));
  if (preset === 'individual') {
    if (!own) return undefined;
    return { profileId: own.id, slug: enabled(own)[0]?.slug };
  }
  if (preset === 'team') {
    const profile =
      profiles.find((candidate) =>
        enabled(candidate).some((eventType) => eventType.mode === 'roundRobin')
      ) ?? team;
    if (!profile) return undefined;
    const eventType =
      enabled(profile).find((candidate) => candidate.mode === 'roundRobin') ??
      enabled(profile)[0];
    return { profileId: profile.id, slug: eventType?.slug };
  }
  if (preset === 'collective') {
    // The team's shared link where every host joins (the team profile first).
    const candidates = team
      ? [team, ...profiles.filter((profile) => profile !== team)]
      : profiles;
    for (const profile of candidates) {
      const eventType = enabled(profile).find(
        (candidate) => candidate.mode === 'collective'
      );
      if (eventType) return { profileId: profile.id, slug: eventType.slug };
    }
    return undefined;
  }
  if (!own) return undefined;
  const eventTypes = enabled(own);
  const eventType =
    eventTypes.find((candidate) => PORTAL_SLUG.test(candidate.slug)) ??
    eventTypes[0];
  return { profileId: own.id, slug: eventType?.slug };
}

/** The public booking page path of a target (`#/book/<profile>/<slug>`). */
export function bookingPath(target: SimulatorTarget): string {
  const profile = encodeURIComponent(target.profileId);
  return target.slug
    ? `/book/${profile}/${encodeURIComponent(target.slug)}`
    : `/book/${profile}`;
}
