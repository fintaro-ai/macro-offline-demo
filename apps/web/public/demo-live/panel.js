(() => {
  'use strict';
  function start() {
    const api = window.MacroLive;
    if (!api || document.getElementById('macro-live-panel')) return;
    const host = document.createElement('div');
    host.id = 'macro-live-panel';
    document.body.append(host);
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        :host{all:initial;color-scheme:light dark}
        *{box-sizing:border-box}
        [hidden]{display:none!important}
        #dock{position:fixed;z-index:2147483645;right:16px;bottom:76px;font:14px/1.45 system-ui,sans-serif;--bg:#fff;--fg:#202127;--muted:#60636d;--line:#e1e3e8;--soft:#f5f6f9;--brand:#5343cb;color:var(--fg)}
        @media(prefers-color-scheme:dark){#dock{--bg:#22232a;--fg:#f6f6f8;--muted:#bcbec9;--line:#42444e;--soft:#2f303a;--brand:#6151da}}
        button,textarea{font:inherit;color:inherit;border:1px solid var(--line);border-radius:10px;background:var(--bg);padding:9px 12px}
        button{cursor:pointer;font-weight:550;min-height:40px}
        button:hover{background:var(--soft)}
        button:disabled{opacity:.55;cursor:wait}
        button:focus-visible,textarea:focus-visible,summary:focus-visible{outline:3px solid #9487ff;outline-offset:2px}
        button.primary,button[aria-pressed=true]{background:var(--brand);border-color:transparent;color:#fff}
        #toggle,#card{box-shadow:0 6px 24px #15172d20,0 1px 3px #15172d0d}
        #toggle{display:flex;align-items:center;gap:7px;touch-action:none;border-radius:26px;padding:10px 15px;cursor:grab}
        #lamp{width:12px;height:12px;border:2px solid #878995;border-radius:50%}
        [data-s=connected] #lamp{background:#08a477;border-color:#08a477;box-shadow:0 0 0 3px #08a47725}
        [data-s=error] #lamp{background:#dd4455;border-color:#dd4455}
        [data-s=waiting] #lamp,[data-s=connecting] #lamp{border-color:#c58713 transparent #c58713 #c58713;animation:turn 1.1s linear infinite}
        @keyframes turn{to{transform:rotate(360deg)}}
        @media(prefers-reduced-motion:reduce){#lamp{animation:none!important}}
        #card{position:fixed;width:min(358px,calc(100vw - 24px));border:1px solid var(--line);padding:17px;border-radius:19px;background:var(--bg);overflow:auto;overscroll-behavior:contain}
        header,.row{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
        h2{font-size:17px;letter-spacing:-.4px;margin:0}
        #hide{padding:0;width:40px;font-size:21px}
        p,small{color:var(--muted);font-size:13px;margin:6px 0 10px}
        summary{cursor:pointer;font-weight:600;padding:11px 0}
        details,#tools{border-top:1px solid var(--line);margin-top:12px}
        label{display:block;font-weight:550;margin-top:12px}
        textarea,code,output{display:block;width:100%;margin:7px 0;background:var(--soft);overflow-wrap:anywhere;white-space:pre-wrap;user-select:text}
        code,output{padding:10px;border-radius:9px}
        textarea{resize:vertical;font-size:16px}
        #status,#error{overflow-wrap:anywhere}
        #error{color:light-dark(#a51a37,#ff9dae)}
        #end{margin-top:14px;width:100%}
        .dot{position:fixed;width:16px;height:16px;transform:translate(-50%,-50%);border:2px solid white;border-radius:50%;background:#fe384f;box-shadow:0 0 0 7px #fe384f30,0 1px 5px #28021466;pointer-events:none;z-index:2147483644}
        #mine{background:#7353ef;box-shadow:0 0 0 7px #7353ef30}
      </style>
      <div class="dot" id="mine" hidden></div><div class="dot" id="peer" hidden></div>
      <div id="dock">
        <button id="toggle" aria-controls="card" aria-expanded="false" title="Live öffnen oder verschieben"><span id="lamp"></span>Live</button>
        <section id="card" aria-labelledby="title" hidden>
          <header><h2 id="title">Zusammen live</h2><button id="hide" aria-label="Panel einklappen">×</button></header>
          <p id="status" role="status"></p><p id="error" role="alert"></p>
          <div id="setup">
            <p>Teilt einen Laserpointer und eine kurze Notiz. Die Ansicht bleibt auf jedem Gerät unabhängig.</p>
            <details><summary>Eigenes WLAN oder Tailscale</summary>
              <p>Im Demo-Ordner auf dem Host starten und PRIVATE_IP durch die eigene WLAN- oder Tailscale-IP ersetzen.</p>
              <code>node scripts/demo-pages/live-host.mjs --root=site --bind=PRIVATE_IP</code>
              <p>Im WLAN zusätzlich --cert=DATEI und --key=DATEI für HTTPS angeben. Den Host-Link behalten. Nur den Gastlink privat weitergeben.</p>
            </details>
            <details id="manual"><summary>Direkt koppeln</summary>
              <p>Codes nur privat austauschen. Eine Person erstellt die Einladung. Die andere fügt sie unten ein und erstellt die Antwort.</p>
              <button id="offer" class="primary">Einladung erstellen</button>
              <div id="result" hidden><label for="out" id="kind"></label><textarea id="out" readonly rows="2"></textarea><button id="copy">Kopieren</button></div>
              <label for="in">Empfangener Code</label>
              <textarea rows="2" id="in" autocomplete="off" spellcheck="false" placeholder="Einladung oder Antwort einfügen"></textarea>
              <div class="row"><button id="answer">Antwort erstellen</button><button id="accept">Antwort annehmen</button></div>
            </details>
          </div>
          <div id="tools" hidden>
            <p>Deine Position wird nur bei aktiviertem Laserpointer geteilt.</p>
            <button id="laser" aria-pressed="false">Laserpointer aus</button>
            <label for="current">Gemeinsame Notiz</label><output id="current">Noch keine Notiz</output>
            <label for="draft">Neue Notiz</label>
            <textarea id="draft" maxlength="600" rows="3" placeholder="Bis zu 600 Zeichen" spellcheck="false"></textarea>
            <div class="row"><small id="count">0 / 600</small><button id="send" class="primary">Notiz senden</button></div>
          </div>
          <button id="end" hidden>Trennen</button>
        </section>
      </div>`;
    const el = id => root.getElementById(id);
    const dock = el('dock'), toggle = el('toggle'), card = el('card');
    let state = 'offline', busy = false, autoOpened = false, laser = false;
    let drag, moved = false, last = -Infinity, epoch = 0;
    const clamp = (n, max) => Math.max(0, Math.min(n, max));
    function move(x, y) {
      dock.style.inset = clamp(y, innerHeight - toggle.offsetHeight) + 'px auto auto ' +
        clamp(x, innerWidth - toggle.offsetWidth) + 'px';
    }
    function layout() {
      const r = toggle.getBoundingClientRect();
      if (dock.style.inset) move(r.left, r.top);
      const b = toggle.getBoundingClientRect();
      const above = b.top > innerHeight - b.bottom;
      card.style.left = Math.max(12, Math.min(b.right - card.offsetWidth, innerWidth - card.offsetWidth - 12)) + 'px';
      card.style.top = above ? 'auto' : b.bottom + 8 + 'px';
      card.style.bottom = above ? innerHeight - b.top + 8 + 'px' : 'auto';
      card.style.maxHeight = Math.max(80, (above ? b.top : innerHeight - b.bottom) - 20) + 'px';
    }
    function open(value, focus = false) {
      card.hidden = !value;
      toggle.setAttribute('aria-expanded', String(value));
      layout();
      if (focus) (value ? el('hide') : toggle).focus();
    }
    toggle.onpointerdown = e => {
      if (!e.isPrimary || e.button !== 0) return;
      const r = toggle.getBoundingClientRect();
      drag = { id:e.pointerId, x:e.clientX, y:e.clientY, left:r.left, top:r.top };
      moved = false;
      toggle.setPointerCapture(e.pointerId);
    };
    toggle.onpointermove = e => {
      if (e.pointerId !== drag?.id) return;
      const x = e.clientX - drag.x, y = e.clientY - drag.y;
      if (Math.hypot(x, y) > 5) moved = true;
      if (moved) { move(drag.left + x, drag.top + y); layout(); }
    };
    toggle.onlostpointercapture = () => { drag = null; };
    toggle.onclick = e => { if (!moved || !e.detail) open(card.hidden, true); };
    el('hide').onclick = () => open(false, true);
    root.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape') open(false, true);
    });
    window.addEventListener('resize', layout);
    function enableLaser(value) {
      laser = value;
      el('laser').textContent = value ? 'Laserpointer an' : 'Laserpointer aus';
      el('laser').setAttribute('aria-pressed', String(value));
      if (!value) el('mine').hidden = true;
    }
    const timers = {};
    function point(id, {x,y}) {
      if (![x,y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) return;
      const dot = el(id);
      dot.style.left = x * 100 + 'vw';
      dot.style.top = y * 100 + 'vh';
      dot.hidden = false;
      clearTimeout(timers[id]);
      timers[id] = setTimeout(() => { dot.hidden = true; }, 2000);
    }
    function receive(event) {
      if (state !== 'connected') return;
      if (event.type === 'point') point('peer', event);
      if (event.type === 'clear') el('peer').hidden = true;
      if (event.type === 'note' && typeof event.text === 'string')
        el('current').textContent = event.text.slice(0,600);
    }
    function error(e) {
      el('error').textContent = e?.message || String(e || 'Verbindung fehlgeschlagen');
      if (card.hidden) open(true);
    }
    function send(event) {
      try {
        if (api.send(event)) return true;
        if (event.type === 'note') error('Übertragung ausgelastet oder getrennt. Bitte erneut senden.');
        return false;
      }
      catch (e) { enableLaser(false); error(e); return false; }
    }
    el('laser').onclick = () => {
      enableLaser(!laser);
      if (!laser) send({type:'clear'});
    };
    window.addEventListener('pointermove', e => {
      if (!laser || state !== 'connected' || e.target === host || !e.isPrimary) return;
      const now = performance.now();
      if (now - last < 1000 / 15) return;
      last = now;
      const event = { type:'point', x:clamp(e.clientX / innerWidth,1), y:clamp(e.clientY / innerHeight,1) };
      if (send(event)) point('mine', event);
    }, { passive:true, capture:true });
    const draft = el('draft');
    draft.oninput = () => { el('count').textContent = draft.value.length + ' / 600'; };
    el('send').onclick = () => {
      const text = draft.value.trim().slice(0,600);
      if (!text) return draft.focus();
      if (send({type:'note',text})) {
        el('current').textContent = text;
        draft.value = '';
        draft.oninput();
      }
    };
    function buttons() {
      for (const id of ['offer','answer','accept']) el(id).disabled = busy || state === 'connecting';
    }
    function status({state:next,network,message}) {
      state = next;
      dock.dataset.s = state;
      const name = {offline:'Offline',connecting:'Verbinde …',waiting:'Warte auf Gegenstelle',connected:'Verbunden',error:'Verbindungsfehler'}[state];
      const route = {direct:'Direkt',host:'Host',wlan:'WLAN',tailscale:'Tailscale'}[network];
      toggle.setAttribute('aria-label','Live · ' + name);
      toggle.title = name + ' · Klicken oder verschieben';
      el('status').textContent = [name,route,message].filter(Boolean).join(' · ');
      el('error').textContent = '';
      const live = state === 'connected';
      el('setup').hidden = live;
      el('tools').hidden = !live;
      el('end').hidden = state === 'offline';
      if (live || state === 'offline' || state === 'error') {
        el('result').hidden = true;
        el('in').value = el('out').value = '';
      }
      if (!live) {
        enableLaser(false);
        el('peer').hidden = true;
        el('current').textContent = 'Noch keine Notiz';
        draft.value = '';
        draft.oninput();
      }
      if (!autoOpened && state !== 'offline' && ['host','wlan','tailscale'].includes(network)) {
        autoOpened = true;
        open(true);
      }
      buttons();
    }
    for (const method of ['offer','answer','accept']) {
      el(method).onclick = async () => {
        const input = el('in').value.trim();
        if (method !== 'offer' && !input) return error('Bitte zuerst den empfangenen Code einfügen.');
        const run = ++epoch;
        busy = true;
        buttons();
        el('error').textContent = '';
        try {
          const code = await (method === 'offer' ? api.offer() : api[method](input));
          if (run !== epoch || state === 'connected') return;
          el('in').value = '';
          if (method !== 'accept') {
            el('result').hidden = false;
            el('kind').textContent = method === 'offer' ? 'Deine Einladung' : 'Deine Antwort';
            el('out').value = code;
            el('copy').textContent = 'Kopieren';
            el('out').select();
          }
        } catch (e) { if (run === epoch) error(e); }
        finally { if (run === epoch) { busy = false; buttons(); } }
      };
    }
    el('copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(el('out').value);
        el('copy').textContent = 'Kopiert';
      } catch {
        el('out').focus();
        el('out').select();
        error('Bitte den markierten Code manuell kopieren.');
      }
    };
    el('end').onclick = () => {
      epoch++;
      busy = false;
      try { api.close(); status({state:'offline'}); } catch (e) { error(e); }
    };
    status({state:'offline'});
    if (new URLSearchParams(location.search).get('demo-connect') === '1') {
      el('manual').open = true;
      open(true);
    }
    try { api.mount({status, receive}); } catch (e) { error(e); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true});
  else start();
})();
