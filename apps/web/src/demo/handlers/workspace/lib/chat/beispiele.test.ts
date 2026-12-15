import { expect, it } from 'vitest';
import { DATEIEN } from '../brain/data';
import { BEISPIELE } from './assistent';

it('answers every example question from a note that exists', () => {
  const paths = new Set(DATEIEN.map((file) => file.pfad));
  expect(BEISPIELE.filter((example) => !paths.has(example.pfad))).toEqual([]);
});
