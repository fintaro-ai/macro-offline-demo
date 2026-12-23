// Läuft vor allem anderen und muss auch in sehr alten Browsern lesbar sein: Fehlen nur die hellen und dunklen Farben, kommt die zweite Stildatei dazu. Fehlt mehr, steht statt einer leeren Seite ein Satz da
(function () {
  var S = window.CSS && CSS.supports, kann = function (a, b) { return !!S && CSS.supports(a, b); }, gut = kann('container-type', 'inline-size') && kann('height', '1dvh') && kann('color', 'color-mix(in srgb,red,blue)');
  try { new RegExp('(?<=a)b'); } catch (e) { gut = false; }
  if (gut) { if (!kann('color', 'light-dark(red,blue)')) document.write('<link rel="stylesheet" href="@@AELTER@@">'); return; }
  document.addEventListener('DOMContentLoaded', function () {
    var d = document.createElement('div'); d.setAttribute('role', 'alert'); d.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:99999;overflow:auto;padding:48px 24px;background:#fff;color:#111;font:20px/1.5 sans-serif';
    d.innerHTML = '<p><b>Dieser Browser ist leider zu alt für KIRA.</b></p><p>Bitte aktualisiere dein Gerät. Auf dem iPhone brauchst du mindestens iOS 16.4. Auf Android oder am Computer reicht ein aktueller Browser.</p>'; document.body.appendChild(d);
  });
})();
