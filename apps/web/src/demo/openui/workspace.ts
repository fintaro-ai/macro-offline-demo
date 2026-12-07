import type { DemoLocale } from '../store/types';
import { mountDemoOpenUI } from './preview';
import {
  readArtifact,
  saveArtifact,
  workshop,
  workshopArtifact,
} from './workshop';
import './workshop.css';

type View = 'overview' | 'chat' | 'draft' | 'saved' | 'artifact';

export function mountDemoWorkspace(
  host: HTMLElement,
  locale: DemoLocale,
  fileNavigation = false
) {
  const de = locale === 'de';
  const t = (german: string, english: string) => (de ? german : english);
  const sample = workshop[locale];
  const fixture = workshopArtifact(locale);
  const artifactHash = '#/demo-artifact/' + fixture.id + '/v1';
  const shell = document.createElement('div');
  shell.className = 'demo-openui-shell';
  const nav = document.createElement('nav');
  nav.className = 'demo-openui-nav';
  nav.setAttribute('aria-label', t('Demo-Navigation', 'Demo navigation'));
  const panel = document.createElement('section');
  shell.append(nav, panel);
  host.replaceChildren(shell);

  let mounted: ReturnType<typeof mountDemoOpenUI> | undefined;
  let ready: Promise<void> = Promise.resolve();
  let current: View = 'overview';

  function button(label: string, onClick: () => void) {
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'demo-action';
    action.textContent = label;
    action.addEventListener('click', onClick);
    return action;
  }

  function paragraph(content: string, className = '') {
    const el = document.createElement('p');
    el.className = className;
    el.textContent = content;
    return el;
  }

  function heading(title: string, context: string) {
    const el = document.createElement('h1');
    el.textContent = title;
    panel.append(el, paragraph(context, 'demo-meta'));
  }

  function renderDefinition(source?: string, identity?: string) {
    const container = document.createElement('div');
    panel.append(container);
    mounted = mountDemoOpenUI(container, locale, source, identity);
    ready = mounted.ready;
  }

  function navigate(view: View) {
    if (fileNavigation) {
      const hash = view === 'artifact' ? artifactHash : '#/' + view;
      if (location.hash !== hash) {
        location.hash = hash;
        return;
      }
    }
    show(view);
  }

  function fromLocation(): View {
    if (!fileNavigation) return 'overview';
    if (location.hash === artifactHash) return 'artifact';
    if (location.hash.startsWith('#/demo-artifact/')) return 'saved';
    if (location.hash === '#/chat') return 'chat';
    if (location.hash === '#/draft') return 'draft';
    if (location.hash === '#/saved') return 'saved';
    return 'overview';
  }

  const navItems = [
    {
      view: 'overview' as const,
      label: t('Projektübersicht', 'Project overview'),
    },
    { view: 'chat' as const, label: t('Werkstattchat', 'Workshop chat') },
    {
      view: 'saved' as const,
      label: t('Gespeicherte Artefakte', 'Saved artifacts'),
    },
  ];
  const navButtons = navItems.map(({ view, label }) => {
    const el = button(label, () => navigate(view));
    nav.append(el);
    return el;
  });

  const storageError = t(
    'Lokaler Speicher nicht lesbar oder die Datei ist beschädigt.',
    'Local storage is unavailable or the record is damaged.'
  );

  function show(view: View) {
    current = view;
    mounted?.dispose();
    mounted = undefined;
    panel.replaceChildren();
    const active =
      view === 'draft' ? 'chat' : view === 'artifact' ? 'saved' : view;
    navButtons.forEach((el, index) =>
      el.setAttribute('aria-pressed', String(navItems[index].view === active))
    );

    if (view === 'overview') {
      return renderDefinition();
    }
    if (view === 'chat') {
      heading(
        t('Werkstatt Kieselprobe', 'Kieselprobe workshop'),
        t(
          'Kira Security · KO-PILOT-01 · Synthetisches Beispielgespräch',
          'Kira Security · KO-PILOT-01 · Synthetic example conversation, translated from German'
        )
      );
      const list = document.createElement('ol');
      list.className = 'demo-turns';
      const roles = [0, 1, 0, 0, 1, 0];
      sample.lines.forEach((line, index) => {
        const item = document.createElement('li');
        const speaker = document.createElement('strong');
        speaker.textContent =
          'S' + (index + 1) + ' · ' + sample.roles[roles[index]];
        item.append(speaker, paragraph(line));
        list.append(item);
      });
      panel.append(
        list,
        button(
          t(
            'Angebotsentwurf aus Gespräch öffnen',
            'Open proposal draft from conversation'
          ),
          () => navigate('draft')
        )
      );
    } else if (view === 'draft') {
      heading(
        sample.title,
        t(
          'Vorbereiteter Musterentwurf aus KO-PILOT-01 · S1–S6',
          'Prepared sample draft from KO-PILOT-01 · S1–S6'
        )
      );
      const actions = document.createElement('div');
      actions.className = 'demo-openui-actions';
      const status = paragraph('', 'demo-status');
      status.setAttribute('role', 'status');
      const open = button(
        t('Gespeichertes Artefakt öffnen', 'Open saved artifact'),
        () => navigate('artifact')
      );
      open.hidden = true;
      const save = button(
        t('Artefakt lokal speichern', 'Save artifact locally'),
        () => {
          try {
            const saved = saveArtifact(locale);
            status.textContent =
              t('Lokal gespeichert', 'Saved locally') +
              ' · ' +
              saved.id +
              ' · Version ' +
              saved.version;
            open.hidden = false;
          } catch {
            status.textContent = t(
              'Speichern fehlgeschlagen. Bitte lokalen Browserspeicher prüfen.',
              'Save failed. Please check local browser storage.'
            );
            open.hidden = true;
          }
        }
      );
      actions.append(save, open);
      panel.append(actions, status);
      return renderDefinition(fixture.source, fixture.id + ':draft');
    } else {
      heading(
        view === 'saved'
          ? t('Gespeicherte Artefakte', 'Saved artifacts')
          : sample.title,
        t(
          'Lokaler Demospeicher · Kira Security',
          'Local demo storage · Kira Security'
        )
      );
      try {
        const stored = readArtifact(locale);
        if (!stored) {
          panel.append(
            paragraph(
              t(
                'Hier ist noch kein Artefakt gespeichert.',
                'No artifact has been saved here yet.'
              )
            )
          );
        } else if (view === 'saved') {
          panel.append(
            button(sample.title + ' · Version ' + stored.version, () =>
              navigate('artifact')
            )
          );
        } else {
          const identity = paragraph(
            'ID ' +
              stored.id +
              ' · Version ' +
              stored.version +
              ' · ' +
              stored.library,
            'demo-meta'
          );
          panel.append(identity);
          return renderDefinition(
            stored.source,
            stored.id + ':v' + stored.version
          );
        }
      } catch {
        panel.append(paragraph(storageError));
      }
    }
  }

  const onLocation = () => show(fromLocation());
  const onStorage = () => {
    if (current === 'saved' || current === 'artifact') show(current);
  };
  if (fileNavigation) window.addEventListener('hashchange', onLocation);
  window.addEventListener('storage', onStorage);
  show(fromLocation());
  return {
    ready,
    dispose() {
      window.removeEventListener('hashchange', onLocation);
      window.removeEventListener('storage', onStorage);
      mounted?.dispose();
    },
  };
}
