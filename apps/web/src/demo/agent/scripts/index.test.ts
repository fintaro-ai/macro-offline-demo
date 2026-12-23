import { afterEach, describe, expect, it } from 'vitest';
import { activateWorldPackById } from '../../seed/world';
import { lessonChapter } from './index';

afterEach(() => {
  activateWorldPackById('alpenblick');
});

describe('lessonChapter', () => {
  it('is the chapter with a tutorial, in the world it tells of', () => {
    activateWorldPackById('kira');
    expect(lessonChapter(false)?.id).toBe('kira-tag');
  });

  it('is none on phones, whose screens have no room for a show', () => {
    activateWorldPackById('kira');
    expect(lessonChapter(true)).toBeUndefined();
  });

  it('is none in another world', () => {
    activateWorldPackById('alpenblick');
    expect(lessonChapter(false)).toBeUndefined();
  });
});
