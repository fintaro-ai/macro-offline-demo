import type { ShapeViewProps } from '@macro-inc/graphics/solid';
import { ArtifactFrame } from './artifact-frame';

export function CanvasArtifactView(
  props: ShapeViewProps<'artifact'> & {
    active: boolean;
    onEnter: () => void;
    onExit: () => void;
  }
) {
  const title = () => props.item.geometry.title || 'Artifact';

  return (
    <div
      data-canvas-artifact={props.item.id}
      data-canvas-embed-active={props.active ? props.item.id : undefined}
      class="relative size-full overflow-hidden bg-panel"
      onDblClick={(event) => {
        if (props.active) return;
        event.stopPropagation();
        props.onEnter();
      }}
      style={{
        opacity: props.item.appearance.opacity ?? 1,
        'border-radius': `${props.item.appearance.cornerRadius ?? 0}px`,
        border: `${props.item.appearance.strokeWidth ?? 0}px solid ${props.item.appearance.stroke}`,
        'box-sizing': 'border-box',
      }}
    >
      <ArtifactFrame
        html={props.item.geometry.html}
        title={title()}
        designWidth={props.item.geometry.designWidth}
        designHeight={props.item.geometry.designHeight}
        interactive={props.active}
        onKey={(key) => {
          if (key === 'Escape' && props.active) props.onExit();
        }}
      />
    </div>
  );
}
