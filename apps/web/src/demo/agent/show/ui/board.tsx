// The overview to choose from (`../practice/overview.ts`): every case as a
// tile with its picture and what the visitor can do afterwards. The figure
// has the last place in the grid to itself.
import { t } from '@app/lib/i18n';
import CheckIcon from '@icon/system/regular/check.svg';
import {
  children,
  createSignal,
  For,
  type JSX,
  Match,
  Show,
  Switch,
} from 'solid-js';
import { useLiveAgent } from '../../ui/context';
import { createElementSize } from '../layout-size';
import { boardState, type OverviewCase } from '../practice/overview';
import { showState } from '../state';
import { StatusChip } from './act-card';
import { MarkedWords } from './marked-words';

/** Pictures differ in shape: each gets as large as its place allows. */
const LARGEST_PICTURE = 1.9;
const PICTURE_FILLS = 0.94;

function TilePicture(props: { picture: JSX.Element }) {
  const [place, setPlace] = createSignal<HTMLElement>();
  const picture = children(() => props.picture);
  const drawn = () => {
    const [element] = picture.toArray();
    return element instanceof HTMLElement ? element : undefined;
  };
  const room = createElementSize(place);
  const size = createElementSize(drawn);
  const scale = () => {
    if (!room.width || !room.height || !size.width || !size.height) return 1;
    const fits = Math.min(room.width / size.width, room.height / size.height);
    return Math.min(fits * PICTURE_FILLS, LARGEST_PICTURE);
  };
  return (
    <span
      ref={setPlace}
      class="demo-board-picture"
      aria-hidden="true"
      style={{ '--picture-scale': scale() }}
    >
      {picture()}
    </span>
  );
}

function CaseTile(props: { entry: OverviewCase; at: number }) {
  const agent = useLiveAgent();
  const { info } = props.entry;
  const tried = () => boardState.tried[info.id] !== undefined;
  return (
    <button
      type="button"
      data-demo-case={info.id}
      class="demo-board-tile"
      style={{ 'animation-delay': `${props.at * 55}ms` }}
      onClick={() => agent.goToScene(props.entry.sceneId)}
    >
      <TilePicture picture={info.picture?.()} />
      <span class="demo-board-title">{info.cardTitle}</span>
      <span class="demo-board-can">
        <MarkedWords text={props.entry.can.text} />
      </span>
      <span class="demo-board-marks">
        <Show when={info.status}>
          {(status) => <StatusChip status={status()} />}
        </Show>
        <Switch>
          <Match when={tried()}>
            <span class="demo-board-tried">
              <CheckIcon class="size-[1em] shrink-0" />
              {t('demo.learnTried')}
            </span>
          </Match>
          <Match when={!props.entry.practice}>
            <span>{t('demo.learnWatchOnly')}</span>
          </Match>
          <Match when={props.entry.suggested}>
            <span class="demo-board-first">{t('demo.learnStartHere')}</span>
          </Match>
        </Switch>
      </span>
    </button>
  );
}

export function Board() {
  return (
    <Show when={boardState.cases.length > 0}>
      <section class="demo-board" aria-label={boardState.heading}>
        <h2 class="demo-board-heading">{boardState.heading}</h2>
        <p class="demo-board-line">
          <MarkedWords text={showState.line?.text ?? ''} />
        </p>
        <div class="demo-board-tiles">
          <For each={boardState.cases}>
            {(entry, at) => <CaseTile entry={entry} at={at()} />}
          </For>
        </div>
      </section>
    </Show>
  );
}
