/**
 * Builds the OpenUI preview as one HTML file with its JavaScript and CSS
 * embedded (`dist-openui/openui-preview.html`, or the path given).
 *
 * Run from apps/web: `bun run demo:openui:file`.
 */
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const destination = resolve(
  process.argv[2] ?? 'dist-openui/openui-preview.html'
);
const build = await Bun.build({
  entrypoints: [resolve(import.meta.dir, '../openui/file-entry.ts')],
  target: 'browser',
  format: 'esm',
  splitting: false,
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
});
if (!build.success)
  throw new AggregateError(build.logs, 'OpenUI preview build failed');
const js = build.outputs.filter((file) => file.path.endsWith('.js'));
const css = build.outputs.filter((file) => file.path.endsWith('.css'));
if (js.length !== 1 || css.length !== 1 || build.outputs.length !== 2) {
  throw new Error(
    'Expected one bundled JS module and one stylesheet; check for unbundled assets.'
  );
}
const moduleURL =
  'data:text/javascript;base64,' +
  Buffer.from(await js[0].arrayBuffer()).toString('base64');
const style = (await css[0].text()).replace(/<\/style/gi, '<\\/style');
await mkdir(dirname(destination), { recursive: true });
await Bun.write(
  destination,
  `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src data:; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; worker-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>Alpenblick · OpenUI</title>
<style>html{color-scheme:light}body{margin:0;font-family:system-ui,sans-serif}main{box-sizing:border-box;max-width:60rem;margin:auto;padding:clamp(1rem,4vw,3rem)}${style}</style></head>
<body><main id="preview"></main><script type="module" src="${moduleURL}"></script></body></html>\n`
);
console.log(destination);
