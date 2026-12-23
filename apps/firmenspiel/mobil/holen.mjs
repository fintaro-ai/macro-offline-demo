// Holt die gebaute Web-Fassung nach www/. In der echten App liegt alles schon auf dem Gerät, darum ohne Service Worker und Startbilder
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const hier = path.dirname(fileURLToPath(import.meta.url)), von = path.resolve(process.argv[2] || path.join(hier, '..', '..', 'game-web')), nach = path.join(hier, 'www');
if (!fs.existsSync(path.join(von, 'sw.js'))) { console.error(`Hier liegt keine Web-Fassung: ${von}\nZuerst im Projekt bauen: sh tools/web.sh`); process.exit(1); }
const weg = /^(sw\.js|\.git|\.nojekyll|404\.html|app\/bilder|app\/zeichen\/start-.*)(\/|$)/; fs.rmSync(nach, { recursive: true, force: true });
fs.cpSync(von, nach, { recursive: true, filter: q => !weg.test(path.relative(von, q).split(path.sep).join('/')) }); const n = fs.readdirSync(nach, { recursive: true }).length; console.log(`www/ ist bereit, ${n} Einträge aus ${von}`);
