// Draws the picture on the example day's approval card
// (`seed/kira-day/approval.ts`): what goes into the reply, at four times its
// size. It has the shape of the card's frame, so that nothing is left over
// beside it, and is a sheet on clear ground, so that the frame's own colour
// shows evenly around it. A phone's frame is narrower and draws it at three
// fifths, hence the large type. Run with the repository's Playwright:
//
//   node src/demo/assets/documents-editors/source/freigabe.cjs
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const FONTS = path.join(__dirname, '../../../studio/fonts');
const font = (family, file, weight) =>
  `@font-face{font-family:'${family}';font-weight:${weight};src:url('${
    pathToFileURL(path.join(FONTS, file)).href
  }')}`;

const TEXT = {
  de: {
    title: 'Antwort an Rösterei Steinbauer',
    badge: 'Punkt 3',
    changed: 'Filialen zum Start',
    rows: [
      ['Übrige 5 Filialen', 'danach'],
      ['Unterlagen, Schulung', 'unverändert'],
    ],
  },
  en: {
    title: 'Reply to Rösterei Steinbauer',
    badge: 'Point 3',
    changed: 'Branches at the start',
    rows: [
      ['Other 5 branches', 'after that'],
      ['Documents, training', 'unchanged'],
    ],
  },
};

/** The frame on the approval card, in CSS px, on a desktop window. */
const FRAME = { width: 550, height: 160 };

const page = ({ title, badge, changed, rows }) => `<!doctype html><style>
${font('Instrument Sans', 'instrument-sans/instrument-sans-latin-500-normal.woff2', 500)}
${font('Instrument Sans', 'instrument-sans/instrument-sans-latin-600-normal.woff2', 600)}
${font('Wix Madefor Display', 'wix-madefor-display/wix-madefor-display-latin-700-normal.woff2', 700)}
*{box-sizing:border-box;margin:0}
body{width:${FRAME.width}px;height:${FRAME.height}px;padding:8px;background:transparent}
main{height:100%;background:#fff;border-radius:8px;color:#272f3c;font:500 15px/1 'Instrument Sans';padding:8px 16px 0;display:flex;flex-direction:column}
header{display:flex;justify-content:space-between;align-items:center;font-weight:600}
header b{font-weight:600;font-size:13px;background:#fff1cc;border-radius:99px;padding:5px 10px}
.change{display:flex;justify-content:space-between;align-items:center;background:#fff8e6;border-left:3px solid #ffae00;border-radius:6px;padding:0 14px 0 12px;height:44px;margin:7px 0 2px;font-weight:600;font-size:18px}
.change span{display:flex;align-items:center;gap:10px;font:700 29px/1 'Wix Madefor Display'}
.change s{color:#8b94a3;font-size:23px;text-decoration-thickness:2px}
.change i{font:500 19px/1 'Instrument Sans';color:#8b94a3}
.row{display:flex;justify-content:space-between;padding:6px 14px 6px 15px;color:#55617a}
.row+.row{border-top:1px solid #eceef2}
</style><main><header>${title}<b>${badge}</b></header>
<div class="change">${changed}<span><s>8</s><i>→</i>3</span></div>
${rows.map(([label, value]) => `<div class="row">${label}<span>${value}</span></div>`).join('')}</main>`;

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  const view = await browser.newPage({
    viewport: FRAME,
    deviceScaleFactor: 4,
  });
  // A file: page, so the font files load.
  await view.goto(pathToFileURL(__filename).href);
  for (const [locale, text] of Object.entries(TEXT)) {
    await view.setContent(page(text));
    await view.evaluate(() => document.fonts.ready);
    await view.screenshot({
      path: path.join(__dirname, `../freigabe-steinbauer.${locale}.png`),
      omitBackground: true,
    });
  }
  await browser.close();
})();
