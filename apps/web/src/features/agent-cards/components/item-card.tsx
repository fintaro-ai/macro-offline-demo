import { useFeatureFlag } from '@app/lib/analytics/posthog';
import { useItemPreviewData } from '@core/component/ItemPreview';
import { enableArtifacts } from '@core/constant/featureFlags';
import { lazyNamed } from '@core/util/lazyNamed';
import { isAccessiblePreviewItem } from '@queries/preview/types';
import { Match, Show, Suspense, Switch } from 'solid-js';
import type { CardItem } from '../core/types';
import { EventCard } from './event-card';
import { ReferenceCard } from './reference-card';
import { RoutineCard } from './routine-card';

/** The artifact card's page and frame load only when an artifact is presented. */
const ArtifactCard = lazyNamed(() => import('./artifact-card'), 'ArtifactCard');

/**
 * A document's card: an artifact the viewer can open shows its live page
 * inline; any other document, and an artifact before its preview loads or
 * out of the viewer's reach (no access, deleted, trashed), is an icon tile.
 */
function DocumentCard(props: { id: string; fileType?: string | null }) {
  const artifacts = useFeatureFlag(enableArtifacts);
  const data = useItemPreviewData(() => ({
    id: props.id,
    type: 'document',
  }));
  const isArtifact = () => {
    const item = data.item();
    return (
      artifacts().enabled &&
      isAccessiblePreviewItem(item) &&
      item.type === 'document' &&
      item.fileType?.toLowerCase() === 'artifact'
    );
  };
  const tile = () => (
    <ReferenceCard type="document" id={props.id} fileType={props.fileType} />
  );
  return (
    <Show when={isArtifact()} fallback={tile()}>
      <Suspense fallback={tile()}>
        <ArtifactCard id={props.id} />
      </Suspense>
    </Show>
  );
}

/**
 * The card for a workspace item, by what kind of item it is: a calendar
 * page for an event, a routine with its schedule and controls, an artifact's
 * live page, an icon tile for everything else.
 */
export function ItemCard(props: { item: CardItem }) {
  return (
    <Switch>
      <Match when={props.item.type === 'calendar_event'}>
        <EventCard
          eventId={props.item.id}
          occurrenceKey={props.item.occurrenceKey}
        />
      </Match>
      <Match when={props.item.type === 'routine'}>
        <RoutineCard id={props.item.id} />
      </Match>
      <Match when={props.item.type === 'document'}>
        <DocumentCard id={props.item.id} fileType={props.item.fileType} />
      </Match>
      <Match
        when={
          props.item.type !== 'calendar_event' ? props.item.type : undefined
        }
      >
        {(type) => (
          <ReferenceCard
            type={type()}
            id={props.item.id}
            fileType={props.item.fileType}
          />
        )}
      </Match>
    </Switch>
  );
}
