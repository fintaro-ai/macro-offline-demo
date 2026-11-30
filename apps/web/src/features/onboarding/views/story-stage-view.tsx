import type { JSX } from 'solid-js';
import { StoryStage } from '../components/story-stage';
import type { StoryStep } from '../core/steps';
import { createWorkspaceAccent } from '../primitives/workspace-accent';

/** The opening slides with the persisted accent. */
export function StoryStageView(props: {
  step: StoryStep;
  onNext: (features?: string[]) => void;
  onWorkspaceContinue: (color: string) => void;
  children?: JSX.Element;
}) {
  const workspaceAccent = createWorkspaceAccent();
  return (
    <StoryStage
      step={props.step}
      accent={workspaceAccent.accent()}
      onSelectAccent={workspaceAccent.select}
      onNext={props.onNext}
      onWorkspaceContinue={props.onWorkspaceContinue}
    >
      {props.children}
    </StoryStage>
  );
}
