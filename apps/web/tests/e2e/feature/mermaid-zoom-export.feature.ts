import { clickVisibly, expect, test } from './feature-video';

/**
 * Demo of the Mermaid diagram viewer: zoom, pan, keyboard, SVG/PNG download,
 * on desktop and then at a phone width. It needs no backend: the dev server
 * serves the viewer component, which the spec mounts over the app shell with a
 * hand-made SVG data URL (the same kind of URL the renderer returns).
 */
const NODES = Array.from({ length: 6 }, (_, i) => i);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1400 600" width="100%" style="max-width:1400px">
${NODES.map(
  (i) =>
    `<rect x="${20 + i * 225}" y="${i % 2 ? 380 : 120}" width="190" height="80" rx="10" fill="#e8eefc" stroke="#3b5bdb"/><text x="${115 + i * 225}" y="${(i % 2 ? 380 : 120) + 48}" text-anchor="middle" font-size="22" font-family="sans-serif">Step ${i + 1}</text>`
).join('')}
</svg>`;
const source =
  'graph LR\n accTitle: Release pipeline\n accDescr: Six steps from build to deploy\n A-->B';

test('Mermaid-Diagramm: Zoom, Verschieben, Export, Tastatur', async ({
  page,
  step,
}) => {
  const viewer = page.getByRole('group', { name: 'Diagram viewer' });

  await step('Diagramm in der Ansicht', async () => {
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');
    await page.evaluate(
      async ({ svgText, src }) => {
        // The app's loading splash would cover the demo.
        const hide = document.createElement('style');
        hide.textContent =
          'body > *:not(#__demo) { display: none !important; }';
        document.head.append(hide);
        const root = document.createElement('div');
        root.id = '__demo';
        root.style.cssText =
          'position:fixed;inset:0;z-index:2000000000;background:#f4f4f5;padding:24px;display:flex';
        const box = document.createElement('div');
        box.style.cssText = 'position:relative;flex:1;height:100%';
        root.append(box);
        document.body.append(root);
        const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
        const base =
          '/src/lib/core/component/LexicalMarkdown/component/accessory';
        // The module URL vite's own imports use, so Solid is loaded once.
        const web = await import(
          /* @vite-ignore */ '/node_modules/.vite/deps/solid-js_web.js'
        );
        const mod = await import(
          /* @vite-ignore */ `${base}/MermaidPreview.tsx`
        );
        web.render(() => mod.MermaidImage({ url, source: src }), box);
      },
      { svgText: svg, src: source }
    );
    await expect(viewer).toBeVisible();
    await expect(
      page.getByRole('img', {
        name: 'Release pipeline: Six steps from build to deploy',
      })
    ).toBeVisible();
  });

  await step('Hineinzoomen mit den Buttons', async () => {
    const zoomIn = page.getByRole('button', { name: 'Zoom in' });
    await clickVisibly(page, zoomIn);
    await zoomIn.click();
    await zoomIn.click();
    await expect(page.getByRole('button', { name: 'Reset zoom' })).toHaveText(
      '195%'
    );
  });

  await step('Mit der Maus verschieben', async () => {
    const box = (await viewer.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      box.x + box.width / 2 - 300,
      box.y + box.height / 2 - 60,
      { steps: 25 }
    );
    await page.mouse.up();
  });

  await step('Per Tastatur zoomen und verschieben', async () => {
    await viewer.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('+');
    await page.keyboard.press('0');
    await expect(page.getByRole('button', { name: 'Reset zoom' })).toHaveText(
      '100%'
    );
  });

  await step('Als SVG und PNG herunterladen', async () => {
    const [svgFile] = await Promise.all([
      page.waitForEvent('download'),
      clickVisibly(page, page.getByRole('button', { name: 'Download as SVG' })),
    ]);
    expect(svgFile.suggestedFilename()).toBe('diagram.svg');
    const [pngFile] = await Promise.all([
      page.waitForEvent('download'),
      clickVisibly(page, page.getByRole('button', { name: 'Download as PNG' })),
    ]);
    expect(pngFile.suggestedFilename()).toBe('diagram.png');
  });

  await step('Handy-Breite: Bedienelemente bleiben erreichbar', async () => {
    await page.setViewportSize({ width: 390, height: 780 });
    await expect(page.getByRole('button', { name: 'Zoom in' })).toBeVisible();
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.getByRole('button', { name: 'Zoom in' }).click();
  });
});
