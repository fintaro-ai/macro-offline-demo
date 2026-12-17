import { interfaceLanguage } from '@app/lib/i18n';
import { useSplitLayout } from '@components/app/split-layout/layout';
import { useUserId } from '@core/context/user';
import Restore from '@icon/system/regular/arrow-counter-clockwise.svg';
import Tab from '@icon/system/regular/arrow-square-out.svg';
import Refresh from '@icon/system/regular/arrows-clockwise.svg';
import History from '@icon/system/regular/clock-counter-clockwise.svg';
import Copy from '@icon/system/regular/copy.svg';
import Dots from '@icon/system/regular/dots-three.svg';
import Download from '@icon/system/regular/download-simple.svg';
import Diff from '@icon/system/regular/git-diff.svg';
import Globe from '@icon/system/regular/globe.svg';
import Pin from '@icon/system/regular/push-pin.svg';
import Close from '@icon/system/regular/x.svg';
import { Badge, type BadgeVariant, Button, RadioGroup } from '@ui';
import {
  createResource,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import { moduleBlock } from '../handlers/documents-editors/generate/artifacts/dashboard-catalog';
import { DEMO_ORIGIN } from '../mode';
import { handleDemoRequest } from '../runtime/router';
import Catalog from './catalog';
import type { Dashboard, DashboardAudience, DashboardRelease } from './state';
import VersionReview, { type Revision, revisionTime } from './version-review';

type Details = Dashboard & {
  versions: Revision[];
  releases: DashboardRelease[];
};
const tr = (de: string, en: string) => (interfaceLanguage() === 'de' ? de : en);

const AUDIENCES = [
  'private',
  'team',
  'signed-in',
] as const satisfies readonly DashboardAudience[];

const audienceLabel = (audience: DashboardAudience) =>
  audience === 'private'
    ? tr('Nur ich', 'Only me')
    : audience === 'team'
      ? tr('Mein Team', 'My team')
      : tr('Mit Anmeldung', 'Signed-in users');

const audienceHint = (audience: DashboardAudience) =>
  audience === 'private'
    ? tr(
        'Standard. Nur Sie können die Seite öffnen.',
        'Default. Only you can open the page.'
      )
    : audience === 'team'
      ? tr(
          'Ihr Team sieht die freigegebene Version.',
          'Your team sees the shared version.'
        )
      : tr(
          'Alle mit Anmeldung sehen die freigegebene Version.',
          'Everyone who signs in sees the shared version.'
        );

/** The visibility badge: an unpublished dashboard is private too. */
export const audienceBadge = (audience: DashboardAudience) =>
  audience === 'private'
    ? tr('Privat', 'Private')
    : audience === 'team'
      ? tr('Team', 'Team')
      : tr('Mit Anmeldung', 'Sign-in');

const badgeVariant = (audience: DashboardAudience): BadgeVariant =>
  audience === 'private' ? 'outline' : 'secondary';

const releaseAction = (version: number, audience: DashboardAudience) =>
  audience === 'private'
    ? tr(
        'Version ' + version + ' privat veröffentlichen',
        'Publish version ' + version + ' privately'
      )
    : audience === 'team'
      ? tr(
          'Version ' + version + ' für Mein Team freigeben',
          'Share version ' + version + ' with my team'
        )
      : tr(
          'Version ' + version + ' mit Anmeldung freigeben',
          'Share version ' + version + ' with signed-in users'
        );
const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 63)
    .replace(/^-|-$/g, '') || 'dashboard';

type PanelProps = {
  id: string;
  title?: string;
  viewed?: number;
  compact?: boolean;
};
export default function DashboardPublish(props: PanelProps) {
  const user = useUserId();
  // Dispose both preview URLs and the dialog on account or document changes.
  return (
    <Show keyed when={user() && JSON.stringify([user(), props.id])}>
      {(_key) => <Panel {...props} />}
    </Show>
  );
}
function Panel(props: PanelProps) {
  const layout = useSplitLayout();
  let copyInput: HTMLInputElement | undefined;
  let generation = 0;
  const [mode, setMode] = createSignal<'view' | 'copy' | 'restore' | 'publish'>(
    'view'
  );
  const [audience, setAudience] = createSignal<DashboardAudience>('private');
  const [reference, compare] = createSignal(0);
  const [copyTitle, setCopyTitle] = createSignal('');

  const viewer = useUserId();
  const [detail, setDetail] = createSignal<Details>();
  const [selected, select] = createSignal(0);
  const selectedVersion = () =>
    detail()?.versions.find((v) => v.number === selected());
  const [slug, setSlug] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  const [message, setMessage] = createSignal('');
  const [error, setError] = createSignal('');
  const [active, setActive] = createSignal(false);
  let dialog!: HTMLDialogElement;
  let liveUrl = '';
  let revisionUrl = '';
  const url = () => DEMO_ORIGIN + '/dss/my-dashboards/' + props.id;
  // Owned dashboards show the dialog button and, in the artifact header,
  // who can see the published page.
  const [owned, { refetch }] = createResource(
    () => !props.title && viewer() && props.id,
    async (
      id
    ): Promise<
      { audience: DashboardAudience; version: number } | undefined
    > => {
      const r = await handleDemoRequest(
        new Request(DEMO_ORIGIN + '/dss/my-dashboards/' + id)
      );
      if (!r.ok) return undefined;
      const data: Details = await r.json();
      return {
        audience: data.published?.audience ?? 'private',
        version: data.version,
      };
    }
  );
  const clean = () => {
    if (revisionUrl) URL.revokeObjectURL(revisionUrl);
    revisionUrl = '';
  };
  function cleanLive() {
    if (liveUrl) URL.revokeObjectURL(liveUrl);
    liveUrl = '';
  }
  onCleanup(() => {
    generation++;
    setActive(false);
  });
  onCleanup(cleanLive);
  onCleanup(clean);
  const [publishedFile] = createResource(
    () => active() && viewer() && detail()?.published?.version,
    async (n) => {
      const who = viewer();
      const res = await handleDemoRequest(
        new Request(url() + '/revisions/' + n)
      );
      if (!res.ok) return;
      const data = await res.json();
      if (!active() || who !== viewer() || detail()?.published?.version !== n)
        return;
      cleanLive();
      liveUrl = URL.createObjectURL(
        new Blob([data.html], { type: 'text/html;charset=utf-8' })
      );
      return liveUrl;
    }
  );
  onMount(() => {
    const refresh = () => {
      if (!props.title) void refetch();
    };
    window.addEventListener('macro-demo:dashboards-changed', refresh);
    onCleanup(() =>
      window.removeEventListener('macro-demo:dashboards-changed', refresh)
    );
  });
  const [file] = createResource(
    () => active() && viewer() && selected(),
    async (n) => {
      const who = viewer();
      const res = await handleDemoRequest(
        new Request(url() + '/revisions/' + n)
      );
      if (!res.ok) return;
      const data = await res.json();
      if (!active() || who !== viewer() || n !== selected()) return;
      clean();
      revisionUrl = URL.createObjectURL(
        new Blob([data.html], { type: 'text/html;charset=utf-8' })
      );
      return revisionUrl;
    }
  );
  async function load(initial = false) {
    const who = viewer(),
      run = generation;
    const r = await handleDemoRequest(new Request(url()));
    if (!r.ok || who !== viewer()) throw Error();
    const data: Details = await r.json();
    if (who !== viewer() || run !== generation || data.id !== props.id)
      throw Error();
    setDetail(data);
    if (initial) {
      setSlug(data.published?.slug ?? slugify(data.title));
      setAudience(data.published?.audience ?? 'private');
      choose(props.viewed ?? data.version);
    }
  }
  /** Open the versions view comparing the shown version with the one before. */
  async function showChanges() {
    await show();
    if (active() && selected() > 1) compare(selected() - 1);
  }
  async function show() {
    const run = ++generation;
    setMessage('');
    setError('');
    setBusy(true);
    try {
      await load(true);
      setActive(true);
      dialog.showModal();
    } catch {
      if (run !== generation) return;
      setError(tr('Dashboard ist nicht verfügbar.', 'Dashboard unavailable.'));
      dialog?.showModal();
    } finally {
      setBusy(false);
    }
  }
  const valid = () => /^(?!-)[a-z0-9-]{1,63}(?<!-)$/.test(slug());
  const live = () => detail()?.published;
  const same = () =>
    live()?.version === selected() &&
    live()?.slug === slug() &&
    live()?.audience === audience();
  function pickAudience(value: string) {
    const picked = AUDIENCES.find((option) => option === value);
    if (!picked) return;
    setAudience(picked);
    setMessage('');
    setError('');
  }
  function startPublish() {
    setMode('publish');
    setMessage('');
    setError('');
  }
  function choose(n: number) {
    select(n);
    compare(0);
    setMode('view');
    setMessage('');
    setError('');
  }
  function startCopy() {
    const initial = selectedVersion()?.title ?? detail()?.title ?? '';
    const suffix = tr(' · Kopie', ' · Copy');
    setCopyTitle(initial.slice(0, 120 - suffix.length) + suffix);
    setMode('copy');
    setMessage('');
    setError('');
    queueMicrotask(() => {
      copyInput?.focus();
      copyInput?.select();
    });
  }
  function closePanel() {
    if (dialog?.open) return;
    ++generation;
    // A save still in flight no longer resets busy (its run is stale), so
    // release the buttons here or the reopened dialog stays disabled.
    setBusy(false);
    setActive(false);
    clean();
    cleanLive();
    setDetail(undefined);
    choose(0);
    setCopyTitle('');
  }
  async function save(
    op: 'publish' | 'unpublish' | 'pin' | 'restore' | 'copy'
  ) {
    const d = detail(),
      who = viewer(),
      version = selected();
    if (!d || !who || !active() || !selectedVersion() || busy()) return;
    if (op === 'copy' && !copyTitle().trim()) return;
    const run = generation;
    const current = () =>
      run === generation && active() && viewer() === who && props.id === d.id;
    setBusy(true);
    setError('');
    setMessage('');
    const params = { version, expectedVersion: d.version };
    const settings = {
      expectedVersion: d.version,
      expectedSettings: { published: d.published, pinned: d.pinned },
    };
    let endpoint = url() + '/settings';
    let body: object;
    switch (op) {
      case 'copy':
        endpoint = url() + '/copy';
        body = { ...params, title: copyTitle().trim() };
        break;
      case 'restore':
        endpoint = url() + '/restore';
        body = params;
        break;
      case 'pin':
        body = { ...settings, pinned: !d.pinned };
        break;
      case 'unpublish':
        body = { ...settings, published: null };
        break;
      case 'publish':
        body = {
          ...settings,
          published: { slug: slug(), version, audience: audience() },
        };
        break;
    }
    try {
      const response = await handleDemoRequest(
        new Request(endpoint, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-dashboard-viewer': who,
          },
          body: JSON.stringify(body),
        })
      );
      const info = await response.json().catch(() => ({}));
      if (!current()) return;
      if (response.status === 409) {
        if (info.error === 'slug_taken') {
          setError(
            tr(
              'Diese Adresse ist bereits vergeben.',
              'This address is already in use.'
            )
          );
          return;
        }
        await load();
        if (!current()) return;
        const latest = detail();
        if (!latest) return;
        setSlug(latest.published?.slug ?? slugify(latest.title));
        setAudience(latest.published?.audience ?? 'private');
        choose(latest.version);
        setError(
          tr(
            'Der Stand hat sich geändert. Prüfen Sie die aktualisierte Auswahl.',
            'The dashboard has changed. Check the refreshed selection.'
          )
        );
        return;
      }
      if (!response.ok) throw Error();
      if (op === 'copy') {
        if (!info.id || info.id === d.id) throw Error();
        const result = layout.openWithSplit(
          { type: 'artifact', id: info.id },
          { preferNewSplit: false, activate: true, mergeHistory: false }
        );
        if (result.status === 'unavailable') {
          setMode('view');
          setMessage(
            tr(
              'Privat gespeichert. Öffnen Sie die Kopie in „Meine Dashboards“.',
              'Saved privately. Open the copy in My dashboards.'
            )
          );
        } else dialog.close();
        return;
      }
      await load();
      if (!current()) return;
      if (op === 'restore') choose(detail()?.version ?? version);
      setMessage(
        op === 'restore'
          ? tr(
              'Als neue Version wiederhergestellt.',
              'Restored as a new version.'
            )
          : op === 'pin'
            ? detail()?.pinned
              ? tr('Tab in der Seitenleiste angeheftet.', 'Pinned to sidebar.')
              : tr('Tab entfernt.', 'Tab removed.')
            : op === 'unpublish'
              ? tr('Veröffentlichung zurückgenommen.', 'Unpublished.')
              : tr(
                  'Version ' + version + ' veröffentlicht · ',
                  'Version ' + version + ' published · '
                ) + audienceBadge(audience())
      );
      // Publishing or unpublishing settles an open confirmation.
      if (op === 'publish' || op === 'unpublish') setMode('view');
    } catch {
      if (current())
        setError(
          tr(
            'Aktion fehlgeschlagen. Prüfen Sie Ihre Zugriffe und öffnen Sie das Dashboard erneut.',
            'Action failed. Check your access and reopen the dashboard.'
          )
        );
    } finally {
      if (run === generation) setBusy(false);
    }
  }
  async function revise(blocks: string[]) {
    const d = detail();
    const owner = viewer();
    if (
      !d ||
      !owner ||
      !active() ||
      busy() ||
      selected() !== d.version ||
      !blocks.length
    )
      return;
    // Like save(): a closed dialog or another account drops a late answer.
    const run = generation;
    const current = () =>
      run === generation && active() && viewer() === owner && props.id === d.id;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const r = await handleDemoRequest(
        new Request(DEMO_ORIGIN + '/dss/my-dashboards', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-dashboard-viewer': owner,
          },
          body: JSON.stringify({
            id: d.id,
            expectedVersion: d.version,
            title: d.title,
            blocks,
          }),
        })
      );
      if (!current()) return;
      if (r.status === 409) {
        await load();
        if (!current()) return;
        setError(
          tr(
            'Neue Version verfügbar. Prüfen Sie Ihre Auswahl.',
            'New version available. Review your selection.'
          )
        );
        return;
      }
      if (!r.ok) throw Error();
      await load();
      if (!current()) return;
      choose(detail()?.version ?? d.version);
      setMessage(tr('Neue Version gespeichert.', 'New version saved.'));
    } catch {
      if (current())
        setError(
          tr(
            'Aktualisierung fehlgeschlagen. Prüfen Sie Ihre Zugriffe.',
            'Could not update. Check your access.'
          )
        );
    } finally {
      if (run === generation) setBusy(false);
    }
  }
  const name = () =>
    props.compact
      ? tr('Versionen und Freigabe', 'Versions and sharing')
      : props.title
        ? tr('Dashboard verwalten · ', 'Manage dashboard · ') + props.title
        : tr('Veröffentlichen', 'Publish');
  return (
    <Show when={props.title || owned()}>
      <Show when={!props.title && !props.compact && owned()}>
        {(shown) => (
          <>
            <Badge size="xs" variant={badgeVariant(shown().audience)}>
              {audienceBadge(shown().audience)}
            </Badge>
            <Show when={(props.viewed ?? shown().version) > 1}>
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={busy()}
                aria-label={tr('Änderungen', 'Changes')}
                tooltip={{
                  content: tr(
                    'Änderungen zur Vorversion',
                    'Changes since the previous version'
                  ),
                }}
                onClick={showChanges}
              >
                <Diff class="size-4" />
              </Button>
            </Show>
          </>
        )}
      </Show>
      <Button
        class={props.compact ? 'db-mobile-action' : undefined}
        variant="ghost"
        size={props.title ? 'icon-sm' : 'sm'}
        aria-label={name()}
        disabled={busy()}
        tooltip={{ content: name() }}
        onClick={show}
      >
        <Show
          when={props.compact}
          fallback={
            <Show
              when={props.title}
              fallback={
                <>
                  <Globe class="size-4" />
                  <span class="db-publish-caption">{name()}</span>
                </>
              }
            >
              <Dots class="size-4" />
            </Show>
          }
        >
          <History class="size-4" />
          {name()} · V{props.viewed}
        </Show>
      </Button>
      <Portal>
        <dialog
          aria-label={tr('Dashboard verwalten', 'Manage dashboard')}
          class="macro-db-publish db-manager elevated-surface"
          ref={dialog}
          onClose={closePanel}
        >
          <div class="db-head">
            <div class="min-w-0">
              <span class="text-xs text-ink-muted">
                {tr('Meine Dashboards', 'My dashboards')}
              </span>
              <h2 class="truncate text-lg font-medium">{detail()?.title}</h2>
            </div>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={tr('Schließen', 'Close')}
              onClick={() => dialog.close()}
            >
              <Close class="size-4" />
            </Button>
          </div>
          <Show when={detail()}>
            {(d) => (
              <>
                <div class="db-v-layout">
                  <aside class="db-v-side">
                    <div class="db-head">
                      <strong>{tr('Versionen', 'Versions')}</strong>
                      <span class="db-v-muted">{d().version}</span>
                    </div>
                    <div
                      class="db-versions"
                      aria-label={tr('Version auswählen', 'Choose version')}
                    >
                      <For each={d().versions}>
                        {(row) => (
                          <button
                            type="button"
                            aria-pressed={selected() === row.number}
                            disabled={busy()}
                            onClick={() => choose(row.number)}
                          >
                            <span>
                              <strong>V{row.number}</strong>{' '}
                              {row.number === d().version
                                ? tr('· Aktuell', '· Latest')
                                : ''}
                            </span>
                            <span class="db-v-date">
                              {revisionTime(row.createdAt)}
                            </span>
                            <Show when={live()?.version === row.number}>
                              <span class="db-v-release">
                                <Globe class="size-3.5" />
                                {tr('Veröffentlicht', 'Published')}
                              </span>
                            </Show>
                          </button>
                        )}
                      </For>
                    </div>
                  </aside>
                  <div class="db-v-main">
                    <Show when={selectedVersion()}>
                      {(rev) => (
                        <>
                          <div class="db-head">
                            <h3 class="db-v-title">
                              {tr('Version', 'Version')} {rev().number}
                            </h3>
                            <span class="db-v-muted">
                              <Show
                                when={
                                  rev().number === live()?.version && live()
                                }
                                fallback={tr('Privat', 'Private')}
                              >
                                {(pub) =>
                                  tr('Veröffentlicht · ', 'Published · ') +
                                  audienceBadge(pub().audience)
                                }
                              </Show>
                            </span>
                          </div>
                          <Show when={rev().title && rev().title !== d().title}>
                            <span class="db-v-muted">{rev().title}</span>
                          </Show>
                          <VersionReview
                            versions={d().versions}
                            revision={rev()}
                            reference={reference()}
                            published={live()?.version}
                            onReference={compare}
                          />
                          <div class="db-links db-v-actions">
                            <Show
                              when={selected() === d().version}
                              fallback={
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={busy()}
                                  onClick={() => {
                                    setMode('restore');
                                    setError('');
                                    setMessage('');
                                  }}
                                >
                                  <Restore class="size-4" />
                                  {tr('Wiederherstellen', 'Restore')}
                                </Button>
                              }
                            >
                              <Catalog
                                editing
                                disabled={busy()}
                                ids={rev().blocks}
                                change={revise}
                                beforeOpenModule={() => dialog.close()}
                              />
                              <Show when={rev().blocks.some(moduleBlock)}>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={busy()}
                                  onClick={() => revise(rev().blocks)}
                                >
                                  <Refresh class="size-4" />
                                  {tr('Werte aktualisieren', 'Refresh values')}
                                </Button>
                              </Show>
                            </Show>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy()}
                              onClick={startCopy}
                            >
                              <Copy class="size-4" />
                              {tr('Als Vorlage nutzen', 'Use as template')}
                            </Button>
                          </div>
                          <Show when={mode() === 'copy'}>
                            <form
                              class="db-v-confirm"
                              onSubmit={(e) => {
                                e.preventDefault();
                                return save('copy');
                              }}
                            >
                              <strong>
                                {tr(
                                  'Privates Dashboard aus V',
                                  'Private dashboard from V'
                                )}
                                {rev().number}
                              </strong>
                              <p>
                                {tr(
                                  'Die Kopie übernimmt die Reihenfolge, lädt Ihre aktuellen Werte und startet ohne Freigabe und eigenen Tab.',
                                  'The copy preserves block order and loads your current data. It starts without sharing or a pinned tab.'
                                )}
                              </p>
                              <input
                                ref={copyInput}
                                aria-label={tr('Name der Kopie', 'Copy name')}
                                placeholder={tr('Name der Kopie', 'Copy name')}
                                required
                                maxlength="120"
                                value={copyTitle()}
                                onInput={(e) =>
                                  setCopyTitle(e.currentTarget.value)
                                }
                              />
                              <div class="db-links">
                                <Button
                                  type="submit"
                                  size="sm"
                                  disabled={
                                    busy() ||
                                    !copyTitle().trim() ||
                                    copyTitle().trim() === d().title
                                  }
                                >
                                  {tr('Kopie erstellen', 'Create copy')}
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={busy()}
                                  onClick={() => setMode('view')}
                                >
                                  {tr('Abbrechen', 'Cancel')}
                                </Button>
                              </div>
                              <Show when={copyTitle().trim() === d().title}>
                                <span>
                                  {tr(
                                    'Wählen Sie einen anderen Namen als das Original.',
                                    'Choose a different name from the original.'
                                  )}
                                </span>
                              </Show>
                            </form>
                          </Show>
                          <Show when={mode() === 'restore'}>
                            <div class="db-v-confirm">
                              <strong>
                                {tr(
                                  'Gespeicherten Stand übernehmen?',
                                  'Restore this snapshot?'
                                )}
                              </strong>
                              <p>
                                {tr(
                                  'Sie übernehmen die damaligen Werte. Alle Versionen und die Freigabe bleiben erhalten.',
                                  'This restores the saved values. All versions and the published view are preserved.'
                                )}
                              </p>
                              <div class="db-links">
                                <Button
                                  size="sm"
                                  disabled={busy()}
                                  onClick={() => save('restore')}
                                >
                                  {tr(
                                    'V' +
                                      rev().number +
                                      ' als V' +
                                      (d().version + 1) +
                                      ' speichern',
                                    'Save V' +
                                      rev().number +
                                      ' as V' +
                                      (d().version + 1)
                                  )}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={busy()}
                                  onClick={() => setMode('view')}
                                >
                                  {tr('Abbrechen', 'Cancel')}
                                </Button>
                              </div>
                            </div>
                          </Show>
                          <div class="db-links db-v-files">
                            <Show
                              when={!file.loading && file()}
                              fallback={
                                <span class="db-v-muted">
                                  {file.loading
                                    ? tr('Lädt …', 'Loading…')
                                    : tr('Keine Vorschau', 'No preview')}
                                </span>
                              }
                            >
                              <a
                                href={file()}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <Tab class="size-4" />
                                {tr('In neuem Tab öffnen', 'Open in new tab')}
                              </a>
                              <a
                                href={file()}
                                download={
                                  slugify(rev().title ?? d().title) +
                                  '-v' +
                                  selected() +
                                  '.html'
                                }
                              >
                                <Download class="size-4" />
                                {tr('HTML herunterladen', 'Download HTML')}
                              </a>
                            </Show>
                          </div>
                        </>
                      )}
                    </Show>
                  </div>
                </div>
                <div class="db-section">
                  <div class="db-head">
                    <strong>{tr('Veröffentlichen', 'Publish')}</strong>
                    <Badge
                      size="xs"
                      variant={badgeVariant(live()?.audience ?? 'private')}
                    >
                      {audienceBadge(live()?.audience ?? 'private')}
                    </Badge>
                  </div>
                  <RadioGroup
                    value={audience()}
                    onChange={pickAudience}
                    disabled={busy()}
                    aria-label={tr('Wer sieht die Seite?', 'Who can see it?')}
                    class="text-sm"
                  >
                    <For each={AUDIENCES}>
                      {(option) => (
                        <RadioGroup.Item value={option}>
                          <RadioGroup.ItemControl />
                          <div class="flex min-w-0 flex-col">
                            <RadioGroup.ItemLabel class="text-ink">
                              {audienceLabel(option)}
                            </RadioGroup.ItemLabel>
                            <RadioGroup.ItemDescription class="text-xs text-ink-muted">
                              {audienceHint(option)}
                            </RadioGroup.ItemDescription>
                          </div>
                        </RadioGroup.Item>
                      )}
                    </For>
                  </RadioGroup>
                  <label class="db-address">
                    <input
                      aria-label="Subdomain"
                      value={slug()}
                      maxlength="63"
                      placeholder="mein-dashboard"
                      onInput={(e) => {
                        setSlug(e.currentTarget.value.toLowerCase());
                        setError('');
                        setMessage('');
                      }}
                    />
                    <span>.dashboards.example</span>
                  </label>
                  <Show when={!valid()}>
                    <div class="text-xs">
                      {tr(
                        'Verwenden Sie a–z, 0–9 und Bindestriche innerhalb des Namens.',
                        'Use a–z, 0–9 and interior hyphens.'
                      )}
                    </div>
                  </Show>
                  <div class="text-xs text-ink-muted">
                    {tr(
                      'Die Freigabe bleibt auf der gewählten Version. Spätere Versionen bleiben privat, bis Sie sie freigeben.',
                      'Sharing stays on the chosen version. Later versions stay private until you share them.'
                    )}
                  </div>
                  <Show when={live()}>
                    {(pub) => (
                      <a
                        class="text-xs db-current"
                        href={
                          publishedFile.loading ? undefined : publishedFile()
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        title={tr(
                          'Veröffentlichte Version öffnen',
                          'Open published version'
                        )}
                      >
                        <Globe class="size-3.5" /> {pub().slug}
                        .dashboards.example · V{pub().version} ·{' '}
                        {audienceBadge(pub().audience)}
                        <Tab class="size-3.5" />
                      </a>
                    )}
                  </Show>
                  <div class="db-links">
                    <Button
                      size="sm"
                      disabled={
                        busy() || !valid() || same() || mode() !== 'view'
                      }
                      onClick={startPublish}
                    >
                      {same()
                        ? tr('Veröffentlicht', 'Published')
                        : tr(
                            'V' + selected() + ' veröffentlichen',
                            'Publish V' + selected()
                          )}
                    </Button>
                    <Show when={live()}>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy()}
                        onClick={() => save('unpublish')}
                      >
                        {tr('Zurücknehmen', 'Unpublish')}
                      </Button>
                    </Show>
                  </div>
                  <Show when={mode() === 'publish'}>
                    <div class="db-v-confirm">
                      <strong>
                        {tr('Freigabe bestätigen', 'Confirm sharing')}
                      </strong>
                      <p>
                        {audienceHint(audience())}{' '}
                        {tr('Adresse: ', 'Address: ')}
                        {slug()}.dashboards.example
                      </p>
                      <div class="db-links">
                        <Button
                          size="sm"
                          disabled={busy() || !valid() || same()}
                          onClick={() => save('publish')}
                        >
                          {releaseAction(selected(), audience())}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy()}
                          onClick={() => setMode('view')}
                        >
                          {tr('Abbrechen', 'Cancel')}
                        </Button>
                      </div>
                    </div>
                  </Show>
                  <Show when={d().releases.length}>
                    <div class="flex flex-col gap-1">
                      <strong class="text-xs">
                        {tr('Freigabe-Verlauf', 'Sharing history')}
                      </strong>
                      <ul class="flex flex-col gap-0.5 text-xs text-ink-muted">
                        <For each={d().releases}>
                          {(release) => (
                            <li>
                              {release.version && release.audience
                                ? 'V' +
                                  release.version +
                                  ' · ' +
                                  audienceBadge(release.audience)
                                : tr('Zurückgenommen', 'Unpublished')}
                              {' · '}
                              {release.by === viewer()
                                ? tr('Sie', 'You')
                                : tr('Teammitglied', 'Team member')}
                              {' · '}
                              {revisionTime(release.at)}
                            </li>
                          )}
                        </For>
                      </ul>
                    </div>
                  </Show>
                </div>
                <div class="db-section db-head">
                  <div>
                    <strong>{tr('Eigener Tab', 'Dedicated tab')}</strong>
                    <p class="text-xs text-ink-muted">
                      {tr(
                        'Direkt in der Seitenleiste',
                        'Directly in the sidebar'
                      )}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy()}
                    onClick={() => save('pin')}
                  >
                    <Pin class="size-4" />
                    {d().pinned
                      ? tr('Tab entfernen', 'Remove tab')
                      : tr('Tab anheften', 'Pin tab')}
                  </Button>
                </div>
              </>
            )}
          </Show>
          <Show when={message()}>
            <p role="status" class="text-xs text-accent">
              {message()}
            </p>
          </Show>
          <Show when={error()}>
            <p role="alert" class="text-sm">
              {error()}
            </p>
          </Show>
        </dialog>
      </Portal>
    </Show>
  );
}
