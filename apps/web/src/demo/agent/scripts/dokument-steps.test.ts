import { describe, expect, it } from 'vitest';
import { driveFiltered } from './dokument-steps';

describe('driveFiltered', () => {
  it('is false for Drive without search', () => {
    expect(driveFiltered('#/drive')).toBe(false);
    expect(driveFiltered('#/drive/folder/abc')).toBe(false);
  });

  it('ignores where and how Drive lists', () => {
    expect(driveFiltered('#/drive?s0.drive.scope=all&s0.drive.sort=name')).toBe(
      false
    );
    expect(driveFiltered('#/drive?s0.drive.commentId=c1')).toBe(false);
  });

  it('sees the type filter a Drive type entry leaves behind', () => {
    expect(driveFiltered('#/drive?s0.drive.scope=all&s0.drive.type=form')).toBe(
      true
    );
    expect(driveFiltered('#/drive?s1.drive.type=doc-canvas')).toBe(true);
  });

  it('sees any other facet filter', () => {
    expect(driveFiltered('#/drive?s0.drive.owner=me')).toBe(true);
  });

  it('ignores other views’ search', () => {
    expect(driveFiltered('#/tasks?s0.tasks.status=open')).toBe(false);
  });
});
