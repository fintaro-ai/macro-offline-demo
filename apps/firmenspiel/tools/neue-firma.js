// Legt eine neue Firma aus der Vorlage an: node tools/neue-firma.js <kürzel> "<Name>"
const fs = require('fs'), path = require('path'), [id, name] = process.argv.slice(2), dir = path.join(__dirname, '..', 'firmen'), ziel = path.join(dir, `${id}.js`);
if (!/^[a-z]{3,20}$/.test(id || '') || !name) { console.log('So geht es: node tools/neue-firma.js baeckerei "Bäckerei"\nDas Kürzel hat 3 bis 20 kleine Buchstaben.'); process.exit(1); }
if (id === 'start' || fs.existsSync(ziel)) { console.log(`Das Kürzel „${id}“ ist schon vergeben.`); process.exit(1); }
fs.writeFileSync(ziel, fs.readFileSync(path.join(dir, '_vorlage.js'), 'utf8').replaceAll('@@ID@@', id).replaceAll('@@NAME@@', name.replace(/['\\]/g, '')));
console.log(`firmen/${id}.js ist angelegt. Jetzt Texte anpassen, dann:\n  node tools/firmen.js ${id}\n  python3 tools/seite.py\nAnsehen mit ?firma=${id}`);
