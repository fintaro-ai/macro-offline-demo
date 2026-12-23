// Eigene Uhr für Filmaufnahmen: Zeit, Zeitgeber, Bildtakt und CSS-Bewegungen laufen nur weiter, wenn die Aufnahme es sagt.
// So entsteht jedes Bild in Ruhe, und der Film läuft trotzdem flüssig, auch in 3D auf einem langsamen Rechner.
(() => {
  const P = performance, D = Date, echt = { now: P.now.bind(P), raf: requestAnimationFrame.bind(window), st: setTimeout.bind(window) }, start = D.now();
  let t = 0, nr = 1, frei = true, vor = echt.now(), dran = false; const bild = new Map(), geber = new Map(), lauf = new WeakMap(), kanal = new MessageChannel(), warten = []; kanal.port1.onmessage = () => warten.shift()?.(); const luft = () => new Promise(r => { warten.push(r); kanal.port2.postMessage(0); });
  P.now = () => t; class Datum extends D { constructor(...a) { if (a.length) super(...a); else super(start + t); } static now() { return Math.floor(start + t); } } window.Date = Datum;
  window.requestAnimationFrame = f => { bild.set(nr, f); return nr++; }; window.cancelAnimationFrame = i => bild.delete(i);
  const neu = (f, ms, wieder, a) => { ms = Math.max(wieder ? 4 : 0, +ms || 0); geber.set(nr, { f, um: t + ms, ms, wieder, a }); return nr++; };
  window.setTimeout = (f, ms, ...a) => neu(f, ms, false, a); window.setInterval = (f, ms, ...a) => neu(f, ms, true, a); window.clearTimeout = window.clearInterval = i => { geber.delete(i); }; window.requestIdleCallback = f => neu(() => f({ didTimeout: false, timeRemaining: () => 12 }), 1, false, []); window.cancelIdleCallback = i => geber.delete(i);
  const ruf = (f, ...a) => { try { typeof f === 'function' ? f(...a) : (0, eval)(f); } catch (e) { echt.st(() => { throw e; }); } };
  // CSS: jede Bewegung anhalten und mit unserer Uhr weiterstellen
  const css = d => { for (const a of document.getAnimations()) { let x = lauf.get(a); if (x === undefined) { if (a.playState === 'finished') continue; if (a.playState === 'paused') { lauf.set(a, null); continue; } x = Math.max(0, +a.currentTime || 0); x = Math.min(x, d); a.pause(); lauf.set(a, x); a.currentTime = x; continue; } if (x === null) continue; if (a.playState === 'running') a.pause(); else if (a.playState !== 'paused') continue; x += d * (a.playbackRate || 1); lauf.set(a, x); const ende = a.effect?.getComputedTiming().endTime ?? 0; if (x >= ende && ende !== Infinity) { try { a.finish(); } catch (e) { a.cancel(); } } else a.currentTime = x; } };
  const schritt = async d => {
    const ziel = t + d; for (let i = 0; i < 400; i++) { let n = null, k = 0; for (const [j, g] of geber) if (g.um <= ziel && (!n || g.um < n.um)) { n = g; k = j; } if (!n) break; t = Math.max(t, n.um); if (n.wieder) n.um = t + n.ms; else geber.delete(k); ruf(n.f, ...n.a); await luft(); }
    t = ziel; if (!frei) css(d); const l = [...bild]; bild.clear(); for (const [, f] of l) ruf(f, t); await luft();
  };
  const treiber = async () => { if (!frei) return; const j = echt.now(), d = Math.min(120, j - vor); vor = j; if (!dran) { dran = true; await schritt(d); dran = false; } echt.raf(treiber); }; echt.raf(treiber);
  window.__film = { halt() { frei = false; css(0); }, los() { if (frei) return; frei = true; vor = echt.now(); for (const a of document.getAnimations()) if (lauf.get(a)) { lauf.delete(a); a.play(); } echt.raf(treiber); }, async tick(d) { while (dran) await luft(); await schritt(d); }, async vorspulen(ms, d = 50) { for (let x = 0; x < ms; x += d) { await schritt(d); } await new Promise(r => echt.st(r, 60)); }, get t() { return t; }, warte: ms => new Promise(r => echt.st(r, ms)) };
})();
