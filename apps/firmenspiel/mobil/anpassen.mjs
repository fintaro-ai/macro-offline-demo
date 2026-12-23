// Trägt nach dem Anlegen der Projekte ein, was das Spiel vom Gerät braucht: Mikrofon und Spracherkennung mit verständlicher Begründung, alle Lagen, App-Zeichen
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const hier = path.dirname(fileURLToPath(import.meta.url)), da = f => fs.existsSync(path.join(hier, f)), lies = f => fs.readFileSync(path.join(hier, f), 'utf8'), schreib = (f, t) => fs.writeFileSync(path.join(hier, f), t);
const plist = 'ios/App/App/Info.plist', mani = 'android/app/src/main/AndroidManifest.xml', zeichen = path.join(hier, '..', 'tools', 'web', 'zeichen');
if (da(plist)) {
  let t = lies(plist); const neu = { NSMicrophoneUsageDescription: 'Damit du mit den KI-Kollegen im Spiel sprechen kannst.', NSSpeechRecognitionUsageDescription: 'Damit aus dem, was du sagst, Text für das Spiel wird.' };
  for (const [k, w] of Object.entries(neu)) if (!t.includes(k)) t = t.replace(/<\/dict>\s*<\/plist>/, `\t<key>${k}</key>\n\t<string>${w}</string>\n</dict>\n</plist>`); schreib(plist, t.replace(/(CFBundleDevelopmentRegion<\/key>\s*<string>)en</, '$1de<'));
  const ziel = path.join(hier, 'ios/App/App/Assets.xcassets/AppIcon.appiconset'); if (fs.existsSync(ziel)) for (const f of fs.readdirSync(ziel).filter(f => f.endsWith('.png'))) fs.copyFileSync(path.join(zeichen, 'laden-1024.png'), path.join(ziel, f)); console.log('iOS: Begründungen für das Mikrofon und App-Zeichen eingetragen');
}
if (da(mani)) {
  let t = lies(mani); for (const r of ['RECORD_AUDIO', 'MODIFY_AUDIO_SETTINGS']) if (!t.includes(r)) t = t.replace('</manifest>', `    <uses-permission android:name="android.permission.${r}" />\n</manifest>`); schreib(mani, t);
  const res = path.join(hier, 'android/app/src/main/res'); for (const d of fs.readdirSync(res).filter(d => /^mipmap-.*dpi$/.test(d) && !/anydpi/.test(d))) { for (const f of ['ic_launcher.png', 'ic_launcher_round.png']) fs.copyFileSync(path.join(zeichen, 'zeichen-192.png'), path.join(res, d, f)); fs.copyFileSync(path.join(zeichen, 'maske-512.png'), path.join(res, d, 'ic_launcher_foreground.png')); } const grund = path.join(res, 'values', 'ic_launcher_background.xml'); if (fs.existsSync(grund)) fs.writeFileSync(grund, fs.readFileSync(grund, 'utf8').replace(/#[0-9A-Fa-f]{6,8}/, '#1B212C')); console.log('Android: Mikrofon und App-Zeichen eingetragen');
}
