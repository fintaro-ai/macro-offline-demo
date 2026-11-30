import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  EXTERNAL_DIAGRAMS,
  EXTERNAL_HOST,
  HOSTILE_DIAGRAMS,
  SEQUENCE_DIAGRAMS,
  UNSUPPORTED_TYPE_DIAGRAMS,
} from './mermaid-hostile';

declare global {
  interface Window {
    mermaidHandlers: string[];
    cspViolations: string[];
    renderUnguarded: (source: string) => Promise<string>;
  }
}

const DATA_URL = 'data:image/svg+xml';

async function drawnImage(section: Locator) {
  const image = section.getByRole('img', { name: 'Mermaid diagram' });
  await expect(image).toBeVisible();
  const size = await image.evaluate(async (element: HTMLImageElement) => {
    await element.decode();
    return [element.naturalWidth, element.naturalHeight];
  });
  expect(size[0]).toBeGreaterThan(50);
  expect(size[1]).toBeGreaterThan(50);
  expect((await image.getAttribute('src'))?.startsWith(DATA_URL)).toBe(true);
  return image;
}

// The picture is the only trace of the diagram in the page: no SVG, script,
// handler or link of its own is mounted into the app's origin.
async function expectInert(page: Page, section: Locator) {
  await expect(section.locator('svg[id*="mermaid"]')).toHaveCount(0);
  await expect(section.locator('script, iframe, object, embed')).toHaveCount(0);
  await expect(
    section.locator('[onerror], [onload], [onclick], a[href^="javascript:"]')
  ).toHaveCount(0);
  expect(await page.evaluate(() => window.mermaidHandlers)).toEqual([]);
  // The renderer's scratch elements are removed after each drawing.
  await expect(page.locator('body > [id*="mermaid"]')).toHaveCount(0);
}

// No request left for a foreign host, and no <img> or SVG <image> in the page
// (the renderer's scratch SVG included) points at a URL that is not `data:`.
async function expectNothingForeign(page: Page) {
  // Let anything scheduled run before looking.
  await page.waitForTimeout(500);
  expect(foreignRequests).toEqual([]);
  const foreignImages = await page.evaluate(() =>
    [...document.querySelectorAll('img, image')]
      .map(
        (node) =>
          node.getAttribute('src') ??
          node.getAttribute('href') ??
          node.getAttribute('xlink:href') ??
          ''
      )
      .filter((url) => url !== '' && !url.startsWith('data:'))
  );
  expect(foreignImages).toEqual([]);
}

// Every request the page tries to make to a host other than the dev server.
const foreignRequests: string[] = [];

test.beforeEach(async ({ page, context }) => {
  foreignRequests.length = 0;
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === 'localhost') {
      await route.continue();
      return;
    }
    foreignRequests.push(url.href);
    await route.abort();
  });
  await page.goto(PREVIEW_PAGE);
});

test('a flowchart is drawn as a picture and loads nothing', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  const section = page.getByTestId('flowchart');
  await drawnImage(section);
  await expect(section.getByRole('switch', { name: 'Preview' })).toBeChecked();
  await expectInert(page, section);
  // Drawing is done: the allowed path itself made no foreign request.
  await expectNothingForeign(page);

  // The reader can switch a diagram back to its source and to the picture.
  const flowchart = section;
  const toggle = flowchart.getByRole('switch', { name: 'Preview' });
  await toggle.focus();
  await toggle.press('Space');
  await expect(
    flowchart.getByRole('img', { name: 'Mermaid diagram' })
  ).toHaveCount(0);
  await expect(flowchart.locator('pre')).toContainText('A[Start]');
  await toggle.press('Space');
  await drawnImage(flowchart);

  expect(errors).toEqual([]);
});

test('a syntax error shows a readable message and keeps the source', async ({
  page,
}) => {
  const section = page.getByTestId('broken');
  const alert = section.getByRole('alert');
  await expect(alert).toContainText(/^Syntax error/);
  await expect(alert).not.toContainText('Error: ');
  await expect(
    section.getByRole('img', { name: 'Mermaid diagram' })
  ).toHaveCount(0);
  await expect(section.locator('pre')).toContainText('B ??? C');
  await expectInert(page, section);
});

test('scripts, handlers, javascript links, click directives and a loose init do nothing', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const dialogs: string[] = [];
  page.on('dialog', async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.dismiss();
  });

  for (const id of Object.keys(HOSTILE_DIAGRAMS)) {
    const section = page.getByTestId(id);
    // Each one parses, so it must be drawn: the picture is required, an error
    // message is not an acceptable outcome.
    const image = section.getByRole('img', { name: 'Mermaid diagram' });
    await expect(image, id).toBeVisible();
    await expect(section.getByRole('alert'), id).toHaveCount(0);
    await expectInert(page, section);

    // Clicking the picture runs nothing, and it carries no script, handler,
    // foreignObject or javascript: URL.
    await image.click({ force: true });
    const active = await image.evaluate((element: HTMLImageElement) => {
      const markup = decodeURIComponent(
        element.src.slice(element.src.indexOf(',') + 1)
      );
      const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
      const found: string[] = [];
      for (const node of doc.querySelectorAll('*')) {
        const tag = node.localName.toLowerCase();
        if (
          ['script', 'foreignobject', 'iframe', 'animate', 'set'].includes(tag)
        )
          found.push(tag);
        for (const attr of node.attributes) {
          const name = attr.name.toLowerCase();
          if (name.startsWith('on')) found.push(`${tag}@${name}`);
          if (/^\s*javascript:/i.test(attr.value)) found.push(`${tag}@${name}`);
        }
      }
      return found;
    });
    expect(active, id).toEqual([]);
  }

  // Let anything scheduled run before looking.
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.mermaidHandlers)).toEqual([]);
  expect(dialogs).toEqual([]);
  expect(errors).toEqual([]);
  // The click directives name a foreign host: drawn, they must load nothing.
  await expectNothingForeign(page);
});

test('click directives in a flowchart have no effect on the picture', async ({
  page,
}) => {
  const section = page.getByTestId('hostile-click-external');
  const image = await drawnImage(section);
  const markup = await image.evaluate((element: HTMLImageElement) =>
    decodeURIComponent(element.src.slice(element.src.indexOf(',') + 1))
  );
  // `call` is dropped at `securityLevel: strict`; the link variants are plain
  // anchors inside an image, which a browser never follows.
  expect(markup).not.toMatch(/onclick|addEventListener/i);
  expect(markup).not.toMatch(/<image\b/i);
  const url = page.url();
  await image.click({ force: true });
  await page.waitForTimeout(300);
  expect(page.url()).toBe(url);
  expect(page.context().pages()).toHaveLength(1);
  await expectInert(page, section);
  await expectNothingForeign(page);
});

test('an init directive cannot switch labels to HTML', async ({ page }) => {
  for (const id of ['hostile-labels-top', 'hostile-labels-flowchart']) {
    const image = await drawnImage(page.getByTestId(id));
    const markup = await image.evaluate((element: HTMLImageElement) =>
      decodeURIComponent(element.src.slice(element.src.indexOf(',') + 1))
    );
    expect(markup, id).not.toMatch(/foreignobject/i);
    expect(markup, id).toContain('<svg');
  }
});

test('a sequence diagram is drawn as a picture, with icon and details URLs loading nothing', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const dialogs: string[] = [];
  page.on('dialog', async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.dismiss();
  });

  for (const id of Object.keys(SEQUENCE_DIAGRAMS)) {
    const section = page.getByTestId(id);
    const image = await drawnImage(section);
    await expect(section.getByRole('alert'), id).toHaveCount(0);
    await expectInert(page, section);

    // The picture is the drawn sequence diagram, with no image, script,
    // handler or foreign URL; the request log below proves nothing was asked for.
    await image.click({ force: true });
    const markup = await image.evaluate((element: HTMLImageElement) =>
      decodeURIComponent(element.src.slice(element.src.indexOf(',') + 1))
    );
    expect(markup, id).toContain('aria-roledescription="sequence"');
    // The drawn text holds no image or foreign URL (handlers: checked on the parsed picture below): it is
    // also what a saved .svg file opens as a document of its own.
    expect(markup, id).not.toMatch(/<image\b|<foreignObject\b/i);
    expect(markup, id).not.toContain(EXTERNAL_HOST);
    const found = await page.evaluate((svg) => {
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      const active: string[] = [];
      for (const node of doc.querySelectorAll('*')) {
        const tag = node.localName.toLowerCase();
        if (
          ['script', 'foreignobject', 'iframe', 'animate', 'set'].includes(tag)
        )
          active.push(tag);
        for (const attr of node.attributes) {
          const name = attr.name.toLowerCase();
          if (name.startsWith('on')) active.push(`${tag}@${name}`);
          if (
            (name === 'href' || name === 'xlink:href') &&
            !attr.value.startsWith('#')
          )
            active.push(`${tag}@${name}`);
          if (/^\s*javascript:/i.test(attr.value))
            active.push(`${tag}@${name}`);
        }
      }
      return active;
    }, markup);
    expect(found, id).toEqual([]);
  }

  // The positive case: a normal diagram shows its actors and messages.
  const plain = await page
    .getByTestId('sequence-plain')
    .getByRole('img', { name: 'Mermaid diagram' })
    .evaluate((element: HTMLImageElement) =>
      decodeURIComponent(element.src.slice(element.src.indexOf(',') + 1))
    );
  for (const word of ['Alice', 'Bob', 'Hello', 'A note', 'Every minute']) {
    expect(plain).toContain(word);
  }
  const styles = await page.evaluate((svg) => {
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    return Array.from(
      doc.querySelectorAll('style'),
      (node) => node.textContent ?? ''
    ).join('\n');
  }, plain);
  expect(styles).toMatch(/\.actor-line\s*\{[^}]*\bstroke\s*:/);
  expect(styles).toMatch(/\.messageText\s*\{[^}]*\bfill\s*:/);

  // Let anything scheduled run before looking.
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.mermaidHandlers)).toEqual([]);
  expect(dialogs).toEqual([]);
  expect(errors).toEqual([]);
  // The icon and details payloads name a foreign host: nothing reached it.
  expect(foreignRequests.filter((url) => url.includes(EXTERNAL_HOST))).toEqual(
    []
  );
  await expectNothingForeign(page);
});

test('the preview page reports a blocked SVG image load', async ({ page }) => {
  const url = `https://${EXTERNAL_HOST}/csp-test-image.svg`;
  const violation = await page.evaluate((url) => {
    const namespace = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(namespace, 'svg');
    const image = document.createElementNS(namespace, 'image');
    image.setAttribute('href', url);
    image.setAttribute('width', '10');
    image.setAttribute('height', '10');
    svg.append(image);

    return new Promise<string>((resolve) => {
      document.addEventListener(
        'securitypolicyviolation',
        (event) => {
          svg.remove();
          resolve(event.effectiveDirective);
        },
        { once: true }
      );
      document.body.append(svg);
    });
  }, url);
  expect(violation).toBe('img-src');
  expect(await page.evaluate(() => window.cspViolations)).toContain(url);
  expect(foreignRequests).toEqual([]);
});

test('the image policy blocks the sequence actor icon during rendering', async ({
  page,
}) => {
  const blocked = await page.evaluate(async (source) => {
    const violation = new Promise<{ directive: string; url: string }>(
      (resolve) => {
        document.addEventListener(
          'securitypolicyviolation',
          (event) => {
            resolve({
              directive: event.effectiveDirective,
              url: event.blockedURI,
            });
          },
          { once: true }
        );
      }
    );
    const [blocked] = await Promise.all([
      violation,
      window.renderUnguarded(source),
    ]);
    return blocked;
  }, SEQUENCE_DIAGRAMS['sequence-properties-icon'].join('\n'));
  expect(blocked.directive).toBe('img-src');
  expect(new URL(blocked.url).hostname).toBe(EXTERNAL_HOST);
  expect(foreignRequests).toEqual([]);
});

test('a diagram that names an external resource or is not a drawn type is refused and loads nothing', async ({
  page,
}) => {
  for (const id of [
    ...Object.keys(EXTERNAL_DIAGRAMS),
    ...Object.keys(UNSUPPORTED_TYPE_DIAGRAMS),
  ]) {
    const section = page.getByTestId(id);
    await expect(section.getByRole('alert'), id).toContainText(/not supported/);
    await expect(
      section.getByRole('img', { name: 'Mermaid diagram' }),
      id
    ).toHaveCount(0);
    await expect(section.locator('pre'), id).toBeVisible();
  }
  // The refusal happens before drawing; nothing reached a foreign host, and no
  // image of any kind (<img>, SVG <image>) points at one.
  expect(foreignRequests.filter((url) => url.includes(EXTERNAL_HOST))).toEqual(
    []
  );
  await expectNothingForeign(page);
});

// The round-4 payload: a directive hides `@{ img }` from the text filter, the
// parsed node is a flowchart image shape and the renderer loads its URL from
// the app's origin. Both layers refuse it; here the renderer is also called
// directly, so only the page's image policy stands between it and the network.
const ROUND_4_PAYLOAD = [
  'flowchart TD',
  `  A@%%{init: {}}%%{ img: "https://${EXTERNAL_HOST}/payload.png" }`,
].join('\n');
const PREVIEW_PAGE =
  '/src/lib/core/component/LexicalMarkdown/component/core/browser-test/mermaid-preview.html';

test('the image policy covers the renderer scratch SVG: the round-4 payload requests nothing foreign', async ({
  page,
}) => {
  const outcome = await page.evaluate(
    (source) => window.renderUnguarded(source),
    ROUND_4_PAYLOAD
  );
  await page.waitForTimeout(500);
  // The policy blocked the load, so the renderer's own image fails to decode.
  const violations = await page.evaluate(() => window.cspViolations);
  expect(violations.some((url) => url.includes(EXTERNAL_HOST))).toBe(true);
  expect(outcome).not.toBe('drawn');
  expect(foreignRequests).toEqual([]);
  await expectNothingForeign(page);
  await expect(page.locator('body > [id*="mermaid"]')).toHaveCount(0);
});

test('control: without the image policy the same direct call does reach the host', async ({
  page,
}) => {
  await page.goto(`${PREVIEW_PAGE}?nocsp`);
  await page.evaluate(
    (source) => window.renderUnguarded(source),
    ROUND_4_PAYLOAD
  );
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.cspViolations)).toEqual([]);
  expect(foreignRequests.some((url) => url.includes(EXTERNAL_HOST))).toBe(true);
});
