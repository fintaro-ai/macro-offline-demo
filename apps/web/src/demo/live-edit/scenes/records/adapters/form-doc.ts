/**
 * What a form agent changes in the form's layout, as pure functions over the
 * layout the builder shares (`@macro-inc/collaboration/forms/layout`): add a
 * question, change one, change a section's text. The adapter reads the shared
 * layout, applies one of these and writes the difference back through the
 * layout's own `applyLayout`, so the builder merges it like an editor's edit.
 */
import type {
  CollaborativeLayout,
  CollaborativeQuestion,
  CollaborativeSection,
} from '@macro-inc/collaboration/forms/layout';

/** The question types a scene can ask for: how the column is stored and how it is asked. */
export const FORM_QUESTION_TYPES = {
  short: { column: { type: 'text' }, widget: 'short' },
  paragraph: { column: { type: 'text' }, widget: 'paragraph' },
  choice: { column: { type: 'select', multi: false }, widget: 'choice' },
  checkboxes: { column: { type: 'select', multi: true }, widget: 'checkboxes' },
  dropdown: { column: { type: 'select', multi: false }, widget: 'dropdown' },
  number: { column: { type: 'number' }, widget: null },
  date: { column: { type: 'date' }, widget: 'date' },
} as const;

export type FormQuestionType = keyof typeof FORM_QUESTION_TYPES;

export function isFormQuestionType(value: unknown): value is FormQuestionType {
  return typeof value === 'string' && value in FORM_QUESTION_TYPES;
}

function mapSection(
  layout: CollaborativeLayout,
  sectionId: string,
  change: (section: CollaborativeSection) => CollaborativeSection
): CollaborativeLayout | undefined {
  if (!layout.sections.some((section) => section.id === sectionId)) {
    return undefined;
  }
  return {
    sections: layout.sections.map((section) =>
      section.id === sectionId ? change(section) : section
    ),
  };
}

/** The question with this id, wherever it is. */
export function findQuestion(
  layout: CollaborativeLayout,
  questionId: string
): CollaborativeQuestion | undefined {
  for (const section of layout.sections) {
    const found = section.questions?.find((each) => each.id === questionId);
    if (found) return found;
  }
  return undefined;
}

/** Adds the question at the end of the section; nothing when it is there or the section is gone. */
export function addQuestion(
  layout: CollaborativeLayout,
  sectionId: string,
  question: CollaborativeQuestion
): CollaborativeLayout | undefined {
  if (findQuestion(layout, question.id)) return undefined;
  return mapSection(layout, sectionId, (section) => ({
    ...section,
    questions: [...(section.questions ?? []), question],
  }));
}

export type QuestionPatch = Partial<
  Pick<CollaborativeQuestion, 'helpText' | 'required' | 'widget'>
>;

/** Changes the question; nothing when the visitor removed it. */
export function patchQuestion(
  layout: CollaborativeLayout,
  questionId: string,
  patch: QuestionPatch
): CollaborativeLayout | undefined {
  if (!findQuestion(layout, questionId)) return undefined;
  return {
    sections: layout.sections.map((section) => ({
      ...section,
      ...(section.questions
        ? {
            questions: section.questions.map((question) =>
              question.id === questionId ? { ...question, ...patch } : question
            ),
          }
        : {}),
    })),
  };
}

export type SectionPatch = { title?: string; description?: string };

/** Changes the section's title or description. */
export function patchSection(
  layout: CollaborativeLayout,
  sectionId: string,
  patch: SectionPatch
): CollaborativeLayout | undefined {
  return mapSection(layout, sectionId, (section) => ({ ...section, ...patch }));
}

/** The text of `current` after one typed `insert` or `delete`. */
export function typedText(
  current: string,
  change: { insert: string } | { remove: number }
): string {
  if ('insert' in change) return current + change.insert;
  return current.slice(0, Math.max(0, current.length - change.remove));
}
