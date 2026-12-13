// Standalone demo add-on. Never reads the app store or connects on ordinary startup.
(() => {
  'use strict';
  if (window.MacroLive || window.top !== window) return;
  const nativeFetch = window.fetch.bind(window);
  const RTC = window.RTCPeerConnection;
  const url = new URL(location.href);
  const mode = url.searchParams.get('demo-connect');
  const paired = mode === 'host' || mode === 'join';
  const token = paired ? /^#pair=([a-f0-9]{32})$/.exec(url.hash)?.[1] : null;
  if (paired) {
    // Drop the link secret before app routing, logs and local state initialization.
    url.hash = '';
    url.searchParams.delete('demo-connect');
    history.replaceState(history.state, '', url.href);
  }
  // scripts/demo-pages/unit.wat, embedded so the same code also runs from file://.
  const bytes = new Uint8Array([0,97,115,109,1,0,0,0,1,6,1,96,1,124,1,127,3,2,1,0,7,8,1,4,117,110,105,116,0,0,10,18,1,16,0,32,0,68,0,0,0,0,224,255,239,64,162,158,171,11]);
  let quantize = x => {
    const n=x*65535, lower=Math.floor(n);
    return n-lower===0.5 ? lower+(lower%2) : Math.round(n);
  };
  try {
    quantize = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports.unit;
  } catch { /* Optional when the browser disallows WebAssembly. */ }
  const clean = data => {
    if (!data || typeof data !== 'object') return;
    if (data.type === 'note' && typeof data.text === 'string' && data.text.length <= 600)
      return {type:'note', text:data.text};
    if (data.type === 'clear' || data.type === 'bye') return {type:data.type};
    if (data.type === 'point' && [data.x,data.y].every(x => Number.isFinite(x) && x >= 0 && x <= 1))
      return {type:'point',x:quantize(data.x)/65535,y:quantize(data.y)/65535};
  };
  let ui, session, mounted = false;
  function report(state, message = '') {
    ui?.status({state, message, network:session?.network ?? 'direct'});
  }
  function stop(message = '') {
    const s = session;
    session = undefined;
    if (s) {
      clearTimeout(s.timeout);
      clearTimeout(s.poll);
      if (s.shutdown) s.shutdown();
      s.channel?.close();
      s.pc?.close();
    }
    report(message ? 'error' : 'offline', message);
  }
  function handle(s, data) {
    if (s !== session) return;
    const event = clean(data);
    if (event?.type === 'bye') { s.shutdown = undefined; return stop(); }
    if (event) ui.receive(event);
  }

  // Local links are valid only on the private same-origin demo server.
  function privateIP(host) {
    const octets = host.split('.');
    if (octets.length !== 4 || octets.some(t=>!/^\d{1,3}$/.test(t) || +t>255)) return false;
    const [a,b] = octets.map(Number);
    return a===10 || (a===192 && b===168) || (a===172 && b>=16 && b<=31) ||
      (a===100 && b>=64 && b<=127) || host==='127.0.0.1';
  }
  function link() {
    if (!token || !privateIP(url.hostname) || !/^https?:$/.test(url.protocol))
      return stop('Den vollständigen privaten Link auf dem Demo-Host öffnen.');
    const key = Array.from(crypto.getRandomValues(new Uint8Array(12)), n=>n.toString(16).padStart(2,'0')).join('');
    const headers = {Authorization:'Bearer '+token,'X-Demo-Client':key,'Content-Type':'application/json'};
    const s = session = {network:'host'};
    const request = (after, body, closing=false) => nativeFetch('/__macro_live'+after,{
      method:body?'POST':'GET',headers,body:body && JSON.stringify(body),credentials:'omit',
      redirect:'error',mode:'same-origin',referrerPolicy:'no-referrer',cache:'no-store',
      signal:closing?undefined:AbortSignal.timeout(6000),keepalive:closing
    });
    let cursor = 0, peer = false, started = false, sending = false;
    const queue = [];
    function failed(res) {
      if (s !== session) return;
      const code = res?.status;
      if (code===410) {
        s.shutdown=undefined;
        if(started) return stop();
        return stop('Sitzung beendet. Bitte neue Links vom Host anfordern.');
      }
      stop(code===409?'Dieser Link wird bereits verwendet. Nur einen Tab je Gerät öffnen.':
        code===403 || code===401?'Link ungültig. Neuen Link vom Host anfordern.':
        'Privater Host nicht erreichbar. Netzwerk und Link prüfen.');
    }
    async function flush() {
      if (sending) return;
      sending=true;
      try {
        while (session===s && queue.length) {
          const res = await request('',queue.shift());
          if (!res.ok) return failed(res);
        }
      } catch { failed(); } finally {sending=false;}
    }
    s.send = ev => {
      if(!peer) return false;
      if(queue.length>16){
        return false;
      }
      if(ev.type==='point' && queue.at(-1)?.type==='point') queue.pop();
      queue.push(ev);
      void flush();
      return true;
    };
    s.shutdown = () => {
      if (started) request('',{type:'bye'},true).catch(()=>{});
    };
    async function poll() {
      try {
        const res = await request('?after='+cursor);
        if (!res.ok) return failed(res);
        const data = await res.json();
        if (session!==s) return;
        if(!Array.isArray(data.events)||!Number.isSafeInteger(data.cursor)||data.cursor<cursor||
           !['wlan','tailscale'].includes(data.network)||typeof data.peer!=='boolean') return failed();
        cursor=data.cursor;
        s.network=data.network;
        if (!started || peer!==data.peer) report(data.peer?'connected':'waiting');
        started=true;
        peer=data.peer;
        for (const ev of data.events) handle(s,ev);
        if (s===session) s.poll=setTimeout(poll,peer?320:1000);
      } catch { failed(); }
    }
    report('connecting');
    void poll();
  }

  // Copy/paste signaling, no STUN, TURN, media, app actions or third-party rendezvous.
  function localSDP(sdp) {
    if(typeof sdp!=='string'||sdp.length>24576) throw Error('Ungültiger Verbindungscode.');
    const lines=sdp.trim().split(/\r?\n/);
    const media=lines.filter(x=>x.startsWith('m='));
    if(media.length!==1||!/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel$/.test(media[0]))
      throw Error('Nur direkte Datenverbindungen sind möglich.');
    const kept=lines.filter(l=>{
      if (!l.startsWith('a=candidate:')) {
        // Never allow a remote endpoint to inject alternative ICE or media targets.
        return !/^a=(?:remote-candidates|ice-server|candidate\s):/i.test(l);
      }
      const fields=l.split(/\s+/);
      return fields[6]==='typ' && fields[7]==='host' && fields[2].toLowerCase()==='udp' &&
        (privateIP(fields[4]) || /^[a-z0-9-]+\.local$/i.test(fields[4]) || /^fd[0-9a-f]{2}:[a-f0-9:]+$/i.test(fields[4]));
    });
    if(!kept.some(l=>l.startsWith('a=candidate:'))) throw Error('Kein lokaler Netzwerkpfad. Privaten Host-Link verwenden.');
    return kept.map(l=>l.startsWith('c=IN ')?'c=IN IP4 0.0.0.0':l).join('\r\n')+'\r\n';
  }
  function decode(code,type) {
    const text=String(code).trim();
    if (text.length>36000 || !text.startsWith('ML1.')) throw Error('Der Code muss mit ML1. beginnen.');
    let data;
    try {data=JSON.parse(atob(text.slice(4)));} catch {throw Error('Code unvollständig. Bitte ganz kopieren.');}
    if (data?.type!==type) throw Error(type==='offer'?'Bitte eine Einladung einfügen.':'Bitte die Antwort einfügen.');
    return {type,sdp:localSDP(data.sdp)};
  }
  function direct() {
    stop();
    if(!RTC) throw Error('WebRTC nicht verfügbar. Privaten Host-Link verwenden.');
    const s=session={network:'direct',pc:new RTC({iceServers:[],iceCandidatePoolSize:0})};
    report('connecting');
    s.timeout=setTimeout(()=>{if(session===s)stop('Code abgelaufen. Bitte erneut koppeln.');},180000);
    s.pc.onconnectionstatechange=()=>{
      if(s===session&&['failed','closed'].includes(s.pc.connectionState)) stop('Kein direkter Pfad. Privaten Host-Link verwenden.');
    };
    return s;
  }
  function bind(s,c) {
    if(session!==s || s.channel || c.label!=='macro-live-v1') return c.close();
    s.channel=c;
    c.onopen=()=>{if(s===session){clearTimeout(s.timeout);report('connected');}};
    c.onclose=()=>{if(s===session)stop();};
    c.onerror=()=>{if(s===session)stop('Verbindung unterbrochen.');};
    c.onmessage=({data})=>{
      if(typeof data!=='string'||data.length>4200) return;
      try {handle(s,JSON.parse(data));} catch { /* Ignore malformed frames. */ }
    };
    s.send=ev=>{
      if(c.readyState!=='open'||c.bufferedAmount>=65536)return false;
      c.send(JSON.stringify(ev));
      return true;
    };
  }
  async function local(s,description) {
    const pc=s.pc;
    await pc.setLocalDescription(description);
    if(pc.iceGatheringState!=='complete') await new Promise(resolve=>{
      const end=()=>{clearTimeout(timer);pc.onicegatheringstatechange=null;resolve();};
      const timer=setTimeout(end,4500);
      pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')end();};
    });
    if(session!==s)throw Error('Verbindung beendet.');
    const data={type:pc.localDescription.type,sdp:localSDP(pc.localDescription.sdp)};
    if(s.channel?.readyState!=='open')report('waiting');
    return 'ML1.'+btoa(JSON.stringify(data));
  }
  async function pair(code) {
    const remote=code===undefined?null:decode(code,'offer');
    const s=direct();
    try {
      if(!remote){bind(s,s.pc.createDataChannel('macro-live-v1'));return await local(s,await s.pc.createOffer());}
      s.pc.ondatachannel=e=>bind(s,e.channel);
      await s.pc.setRemoteDescription(remote);
      return await local(s,await s.pc.createAnswer());
    } catch (e) {if(s===session)stop();throw e;}
  }
  window.MacroLive=Object.freeze({
    mount(handlers){if(mounted)return;mounted=true;ui=handlers;if(paired)link();else report('offline');},
    offer:()=>pair(),answer:code=>pair(String(code)),
    async accept(code){
      const s=session;
      if(s?.pc?.signalingState!=='have-local-offer')throw Error('Zuerst eine eigene Einladung erstellen.');
      await s.pc.setRemoteDescription(decode(code,'answer'));
      if(s===session && s.channel?.readyState!=='open')report('waiting');
    },
    send(data){const event=clean(data);return !!(event && event.type!=='bye' && session?.send?.(event));},
    close:()=>stop()
  });
  window.addEventListener('pagehide',()=>{if(session)stop();});
})();
