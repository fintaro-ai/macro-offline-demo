// Zeichnet die Vorlagen für App-Zeichen und Startbilder als große PNG mit durchsichtigem Grund. Danach macht tools/web/zeichen.py alle Größen daraus.
//   sh tools/pruefen/allein.sh node tools/web/zeichen.js && python3 tools/web/zeichen.py
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), Z = path.join(__dirname, 'zeichen', 'vorlage'), M = path.join(__dirname, '..', '..', 'macro', 'kira');
const SYMBOL = {
  fern: '<rect x="3" y="3.5" width="12.5" height="17" rx="2.6"/><path d="M8 17.500h2.5"/><path d="M18.2 8.300a5.3 5.3 0 0 1 0 7.400M20.7 5.800a8.8 8.8 0 0 1 0 12.4"/>',
  zuschauen: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3.2" fill="#ffae00" stroke="#ffae00"/>',
  nachrichten: '<path d="M4.5 4.500h15A1.5 1.5 0 0 1 21 6v9.500a1.5 1.5 0 0 1-1.5 1.500H11l-4.8 3.700V17H4.500A1.5 1.5 0 0 1 3 15.500V6a1.5 1.5 0 0 1 1.5-1.500z"/><path d="M8 10.800h.01M12 10.800h.01M16 10.800h.01" stroke="#ffae00" stroke-width="2.8"/>',
};
(async () => {
  fs.mkdirSync(Z, { recursive: true }); const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1600, height: 520 } });
  const bild = async (name, inhalt, w, h) => { await p.setContent(`<body style="margin:0;background:none"><div id="x" style="width:${w}px;height:${h}px">${inhalt}</div>`); await p.locator('#x').screenshot({ path: path.join(Z, name + '.png'), omitBackground: true }); };
  for (const [n, f] of [['wort-hell', 'wordmark.svg'], ['wort-dunkel', 'wordmark-dunkel.svg']]) await bild(n, fs.readFileSync(path.join(M, f), 'utf8').replace('<svg ', '<svg style="display:block;width:100%;height:100%" '), 1536, 494);
  for (const [n, s] of Object.entries(SYMBOL)) await bild(n, `<svg style="display:block" width="384" height="384" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${s}</svg>`, 384, 384);
  await b.close(); console.log('Vorlagen fertig');
})();
