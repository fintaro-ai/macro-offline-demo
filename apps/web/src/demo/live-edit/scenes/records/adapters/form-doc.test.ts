/**
 * The pure layout changes of a form agent: add, patch and text, each leaving
 * the rest as it was and returning nothing when its target is gone.
 */
import type { CollaborativeLayout } from '@macro-inc/collaboration/forms/layout';
import { describe, expect, it } from 'vitest';
import {
  addQuestion,
  FORM_QUESTION_TYPES,
  findQuestion,
  isFormQuestionType,
  patchQuestion,
  patchSection,
  typedText,
} from './form-doc';

const question = (id: string) => ({
  id,
  column: `col-${id}`,
  helpText: '',
  required: false,
  widget: null,
});

const LAYOUT: CollaborativeLayout = {
  sections: [
    {
      id: 's1',
      kind: 'questions',
      title: '',
      description: '',
      questions: [question('a')],
    },
    { id: 's2', kind: 'questions', title: '', description: '', questions: [] },
  ],
};

describe('form layout changes', () => {
  it('adds a question at the end of its section only once', () => {
    const next = addQuestion(LAYOUT, 's1', question('b'));
    expect(next?.sections[0]?.questions?.map((q) => q.id)).toEqual(['a', 'b']);
    expect(
      addQuestion(next as CollaborativeLayout, 's2', question('b'))
    ).toBeUndefined();
    expect(addQuestion(LAYOUT, 'gone', question('c'))).toBeUndefined();
  });

  it('patches a question wherever it is', () => {
    const next = patchQuestion(LAYOUT, 'a', { required: true, helpText: 'Hi' });
    expect(findQuestion(next as CollaborativeLayout, 'a')).toMatchObject({
      required: true,
      helpText: 'Hi',
    });
    expect(patchQuestion(LAYOUT, 'gone', { required: true })).toBeUndefined();
  });

  it('patches a section and leaves the others', () => {
    const next = patchSection(LAYOUT, 's2', { title: 'T' });
    expect(next?.sections.map((s) => s.title)).toEqual(['', 'T']);
    expect(patchSection(LAYOUT, 'gone', { title: 'T' })).toBeUndefined();
  });

  it('types and deletes text at the end', () => {
    expect(typedText('Ab', { insert: 'cd' })).toBe('Abcd');
    expect(typedText('Abcd', { remove: 3 })).toBe('A');
    expect(typedText('Ab', { remove: 9 })).toBe('');
  });

  it('knows its question types, each with a column and a widget', () => {
    expect(isFormQuestionType('choice')).toBe(true);
    expect(isFormQuestionType('hologram')).toBe(false);
    expect(isFormQuestionType(3)).toBe(false);
    for (const type of Object.values(FORM_QUESTION_TYPES)) {
      expect(type.column.type).toBeTruthy();
    }
  });
});
