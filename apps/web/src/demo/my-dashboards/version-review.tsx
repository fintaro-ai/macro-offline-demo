import { interfaceLanguage } from '@app/lib/i18n';
import { createMemo, For, Show } from 'solid-js';
import {
  DASHBOARD_BLOCKS,
  moduleBlock,
} from '../handlers/documents-editors/generate/artifacts/dashboard-catalog';
import { compareVersions, type VersionState } from './version-diff';

const tr = (de: string, en: string) => (interfaceLanguage() === 'de' ? de : en);
export const blockTitle = (id: string) =>
  DASHBOARD_BLOCKS.find((k) => k.id === id)?.label[
    interfaceLanguage() === 'de' ? 'de' : 'en'
  ] ?? id;
export type Revision = VersionState & { createdAt: string };
export function revisionTime(iso: string) {
  const date = new Date(iso);
  return date.toLocaleString(tr('de-AT', 'en-GB'), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Vienna',
  });
}

export default function VersionReview(props: {
  versions: Revision[];
  revision: Revision;
  reference: number;
  published?: number;
  onReference: (value: number) => void;
}) {
  const choices = () =>
    props.versions.filter((v) => v.number !== props.revision.number);
  const reference = createMemo(
    () =>
      choices().find((v) => v.number === props.reference) ??
      choices().find((v) => v.number === props.published) ??
      choices().find((v) => v.number > props.revision.number) ??
      choices().find((v) => v.number === props.revision.number - 1) ??
      choices()[0]
  );
  const changes = createMemo(() => {
    const from = reference();
    return from ? compareVersions(from, props.revision) : undefined;
  });
  const unchanged = () => {
    const c = changes();
    return (
      c &&
      !c.renamed &&
      !c.reordered &&
      !c.added.length &&
      !c.removed.length &&
      !c.values.length &&
      !c.unknown.length
    );
  };
  return (
    <div class="db-review" data-version-review="">
      <div class="db-head">
        <strong>
          {tr('Bausteine', 'Blocks')} · {props.revision.blocks.length}
        </strong>
        <Show when={reference()}>
          {(from) => (
            <label class="db-v-compare">
              {tr('Vergleich', 'Compare')}
              <select
                aria-label={tr('Vergleichen mit', 'Compare against')}
                value={String(from().number)}
                onChange={(e) =>
                  props.onReference(Number(e.currentTarget.value))
                }
              >
                <For each={choices()}>
                  {(v) => (
                    <option
                      value={v.number}
                      selected={v.number === from().number}
                    >
                      V{v.number}
                      {v.number === props.published
                        ? tr(' · Freigabe', ' · Published')
                        : ''}
                    </option>
                  )}
                </For>
              </select>
              <span>→ V{props.revision.number}</span>
            </label>
          )}
        </Show>
      </div>
      <div class="db-review-rows">
        <For each={props.revision.blocks}>
          {(id) => {
            const updated = () => changes()?.values.find((v) => v.id === id);
            const added = () => changes()?.added.includes(id);
            const unknown = () => changes()?.unknown.includes(id);
            const value = () => props.revision.metrics?.[id]?.value;
            return (
              <div class="db-v-line" data-review-block={id}>
                <div class="db-head">
                  <span>{blockTitle(id)}</span>
                  <span class="db-v-numbers">
                    <Show when={added()}>
                      <span class="db-v-plus">{tr('Neu', 'Added')}</span>
                    </Show>
                    <Show when={!moduleBlock(id)}>
                      <small>{tr('Beispiel', 'Sample')}</small>
                    </Show>
                    <Show when={updated()}>
                      {(change) => (
                        <Show when={change().before !== change().after}>
                          <small>{change().before} →</small>
                        </Show>
                      )}
                    </Show>
                    <Show when={value()}>
                      <strong>{value()}</strong>
                    </Show>
                  </span>
                </div>
                <Show when={unknown()}>
                  <small>
                    {tr('Keine vergleichbaren Werte', 'No comparable values')}
                  </small>
                </Show>
                <Show when={updated()}>
                  {(delta) => (
                    <div class="db-v-categories">
                      <Show when={delta().periodChanged}>
                        {tr('Anderer Zeitraum', 'Different date range')}
                      </Show>
                      <For each={delta().changes}>
                        {(row) => (
                          <span>
                            {row.label} {row.before} → {row.after}
                          </span>
                        )}
                      </For>
                    </div>
                  )}
                </Show>
              </div>
            );
          }}
        </For>
        <For each={changes()?.removed}>
          {(id) => (
            <div class="db-v-line db-head" data-removed={id}>
              <span>{blockTitle(id)}</span>
              <small>{tr('Entfernt', 'Removed')}</small>
            </div>
          )}
        </For>
        <Show when={changes()?.renamed}>
          <div class="db-v-line">
            {tr('Name geändert', 'Name changed')} · {reference()?.title} →{' '}
            {props.revision.title}
          </div>
        </Show>
        <Show when={changes()?.reordered}>
          <div class="db-v-line">
            {tr('Reihenfolge geändert', 'Block order changed')}
          </div>
        </Show>
      </div>
      <Show when={unchanged()}>
        <p class="db-v-muted">
          {tr(
            'Bausteine und gespeicherte Kennzahlen sind gleich.',
            'Blocks and saved metrics are the same.'
          )}
        </p>
      </Show>
    </div>
  );
}
