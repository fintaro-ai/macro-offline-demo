import type { Property, PropertyApiValues } from '@property/types';
import { createSignal } from 'solid-js';
import type {
  ProjectCreationInput,
  ProjectPropertyDraft,
  ProjectsContext,
  ProjectTagDraft,
} from '../context/projects-context';
import type { ProjectDetail } from '../core/project';

export type ProjectComposerDraft = ProjectCreationInput & { error?: string };

/** What the composer hands its host: it closes, and the host owns the outcome. */
export type ProjectComposerSubmission = {
  draft: ProjectComposerDraft;
  result: Promise<ProjectDetail>;
};

/** Reopens a failed submission with its draft and the server's reason. */
export function failedProjectDraft(
  draft: ProjectComposerDraft,
  error: unknown
): ProjectComposerDraft {
  return {
    ...draft,
    error:
      error instanceof Error && error.message
        ? error.message
        : 'Could not create project.',
  };
}

export function createProjectComposer(
  commands: ReturnType<ProjectsContext['createCommands']>,
  initial?: ProjectComposerDraft
) {
  const [name, setName] = createSignal(initial?.name ?? '');
  const [description, setDescription] = createSignal(
    initial?.description ?? ''
  );
  const [shareWithTeam, setShareWithTeam] = createSignal(
    initial?.shareWithTeam ?? true
  );
  // Tag option ids drafted per tag set; a project creates with them.
  const [tags, setTags] = createSignal<readonly ProjectTagDraft[]>(
    initial?.tags ?? []
  );
  const [drafts, setDrafts] = createSignal(
    new Map<string, ProjectPropertyDraft>(
      initial?.properties.map((draft) => [
        draft.property.propertyDefinitionId,
        draft,
      ])
    )
  );
  // A submitted composer is finished; its host closes it.
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal(initial?.error);
  const snapshot = (): ProjectComposerDraft => ({
    name: name(),
    description: description(),
    shareWithTeam: shareWithTeam(),
    properties: [...drafts().values()],
    tags: [...tags()],
    error: error(),
  });
  return {
    name,
    setName,
    description,
    setDescription,
    shareWithTeam,
    setShareWithTeam,
    drafts,
    tags,
    /** The tag options drafted for one tag set. */
    tagOptionIds: (propertyDefinitionId: string) =>
      tags().find((tag) => tag.propertyDefinitionId === propertyDefinitionId)
        ?.optionIds ?? [],
    setTagOptionIds(propertyDefinitionId: string, optionIds: string[]) {
      setTags((previous) => [
        ...previous.filter(
          (tag) => tag.propertyDefinitionId !== propertyDefinitionId
        ),
        ...(optionIds.length ? [{ propertyDefinitionId, optionIds }] : []),
      ]);
    },
    pending,
    error,
    snapshot,
    clear() {
      if (pending()) return;
      setName('');
      setDescription('');
      setShareWithTeam(true);
      setDrafts(new Map());
      setTags([]);
      setError(undefined);
    },
    saveDraft: (property: Property, value: PropertyApiValues) =>
      setDrafts((previous) =>
        new Map(previous).set(property.propertyDefinitionId, {
          property,
          value,
        })
      ),
    /** Starts creation once, or returns nothing when there is nothing to submit. */
    submit(): ProjectComposerSubmission | undefined {
      if (pending() || !name().trim()) return;
      setPending(true);
      const { error: _stale, ...draft } = snapshot();
      return {
        draft,
        result: commands.create({ ...draft, name: draft.name.trim() }),
      };
    },
  };
}
