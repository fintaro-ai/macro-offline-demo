import { macroUserId } from '../../store/ids';
import { initialsAvatar } from '../avatars';
import type { DemoPerson, DemoPersonInput } from './types';

/** A demo person: address, id and the initials avatar derive from the input. */
export function buildPerson(
  domain: string,
  input: DemoPersonInput
): DemoPerson {
  const { localPart, ...rest } = input;
  const email = `${localPart}@${domain}`;
  const name = `${input.firstName} ${input.lastName}`.trim();
  return {
    ...rest,
    email,
    name,
    userId: macroUserId(email),
    avatarUrl: initialsAvatar(name),
  };
}
