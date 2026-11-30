/**
 * Link previews (`/unfurl`), favicons (`/unfurl/proxy`) and the image
 * proxy for external images in documents. Nothing is fetched: known demo
 * pages get prepared cards, any other link a card built from its address,
 * favicons and images are drawn as SVG. Shared routes: a domain with its
 * own unfurl service replaces them.
 */
import { bytes, status } from '../../../runtime/reply';
import { hashString } from '../../../runtime/timing';
import type { DemoLocale } from '../../../store/types';
import { sharedRoutes } from '../routes';

type Card = { title: string; description: string };

const KNOWN: Record<string, { de: Card; en: Card }> = {
  'alpenblick.example': {
    de: { title: 'Alpenblick Cloud – Einsatzplanung für Mittelstand und Stadtwerke', description: 'Plantafel, Techniker-App und Kundenportal. Hosting in Deutschland.' },
    en: { title: 'Alpenblick Cloud – field scheduling for mid-sized companies and utilities', description: 'Planning board, technician app and customer portal. Hosted in Germany.' },
  },
  'donautal-logistik.example': {
    de: { title: 'Donautal Logistik AG – Ihr Logistikpartner an der Donau', description: 'Kontraktlogistik und Transporte ab Regensburg, Straubing und Passau.' },
    en: { title: 'Donautal Logistik AG – your logistics partner on the Danube', description: 'Contract logistics and transport from Regensburg, Straubing and Passau.' },
  },
  'stadtwerke-feldkirch.example': {
    de: { title: 'Stadtwerke Feldkirch – Ausschreibungen', description: 'Aktuelle Vergabeverfahren der Stadtwerke Feldkirch.' },
    en: { title: 'Stadtwerke Feldkirch – tenders', description: 'Current procurement procedures of Stadtwerke Feldkirch.' },
  },
};

function cardFor(raw: string, locale: DemoLocale) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\./, '');
  const known = KNOWN[host]?.[locale];
  const path = url.pathname.split('/').filter(Boolean).pop() ?? '';
  const readable = decodeURIComponent(path)
    .replace(/[-_]+/g, ' ')
    .replace(/\.[a-z0-9]+$/i, '')
    .trim();
  const title =
    known?.title ??
    (readable ? `${readable.charAt(0).toUpperCase()}${readable.slice(1)} – ${host}` : host);
  return {
    url: raw,
    title,
    description:
      known?.description ??
      (locale === 'de' ? `Vorschau von ${host}` : `Preview of ${host}`),
    image_url: null,
    favicon_url: `https://demo.invalid/unfurl/proxy?url=${encodeURIComponent(`${url.origin}/favicon.ico`)}`,
    embed_type: 'None',
    embed_url: null,
  };
}

function initialsSvg(seed: string, size: number, label: string): string {
  const hue = hashString(seed) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="hsl(${hue} 55% 45%)"/><text x="32" y="42" font-family="sans-serif" font-size="28" font-weight="700" text-anchor="middle" fill="#fff">${label}</text></svg>`;
}

function hostLabel(raw: string | null): string {
  try {
    return new URL(raw ?? '').hostname.replace(/^www\./, '').charAt(0).toUpperCase() || '?';
  } catch {
    return '?';
  }
}

function placeholderImage(raw: string | null, locale: DemoLocale): string {
  const hue = hashString(raw ?? '') % 360;
  const label = locale === 'de' ? 'Externes Bild (offline)' : 'External image (offline)';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 45% 88%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 45% 75%)"/></linearGradient></defs><rect width="800" height="450" fill="url(#g)"/><path d="M0 360 L180 220 L300 320 L460 160 L800 400 L800 450 L0 450 Z" fill="hsl(${hue} 30% 45%)" opacity=".55"/><text x="400" y="230" font-family="sans-serif" font-size="26" text-anchor="middle" fill="#1f2937">${label}</text></svg>`;
}

sharedRoutes('unfurl', (r) => {
  r.get('/unfurl', (ctx) => {
    const card = cardFor(ctx.query.get('url') ?? '', ctx.locale);
    return card ?? status(400, { error: 'invalid url' });
  });

  r.post('/unfurl/bulk', async (ctx) => {
    const body = await ctx.json<{ url_list?: string[] }>();
    return {
      responses: (body?.url_list ?? []).map((url) => cardFor(url, ctx.locale)),
    };
  });

  r.get('/proxy', (ctx) => {
    const url = ctx.query.get('url');
    return bytes(initialsSvg(url ?? '', 32, hostLabel(url)), 'image/svg+xml');
  });
});

sharedRoutes('image-proxy', (r) => {
  r.get('/proxy', (ctx) =>
    bytes(placeholderImage(ctx.query.get('url'), ctx.locale), 'image/svg+xml')
  );
});
