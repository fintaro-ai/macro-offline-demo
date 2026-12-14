// Standalone demo add-on (docs/demo/LIVE.md). Never reads the app store or connects on
// ordinary startup. The UI lives in the app bundle (src/demo/live-together); this file
// is the only code that touches RTCPeerConnection or /__macro_live, and it speaks only
// in language-free reason codes.
(() => {
  'use strict';
  if (window.MacroLive || window.top !== window) return;
  const nativeFetch = window.fetch.bind(window);
  const RTC = window.RTCPeerConnection;
  const url = new URL(location.href);
  const mode = url.searchParams.get('demo-connect');
  const paired = mode === 'host' || mode === 'join';
  const hash = url.hash;
  // #pair=<own token>[.<guest token>] (host links carry both), #offer=ML2.… (a scanned invite).
  const pairMatch = paired ? /^#pair=([a-f0-9]{32})(?:\.([a-f0-9]{32}))?$/.exec(hash) : null;
  const offerMatch = mode === 'join' ? /^#offer=(ML[12]\.[A-Za-z0-9+/=~!.:_-]{8,36000})$/.exec(hash) : null;
  const token = pairMatch?.[1] ?? null;
  let pendingOffer = offerMatch?.[1] ?? null;
  let boot = null;
  if (mode) {
    // Drop the link secret before app routing, logs and local state initialization.
    url.hash = '';
    url.searchParams.delete('demo-connect');
    history.replaceState(history.state, '', url.href);
    if (mode === '1') boot = {kind:'open'};
    else if (pendingOffer) boot = {kind:'offer'};
    else if (paired) boot = {kind: mode==='host' ? 'host' : 'join', legacy: mode==='host' && !pairMatch?.[2]};
    else if (mode === 'join') boot = {kind:'open'};
  }
  const pageBase = url.origin + url.pathname;
  const guestInvite = mode === 'host' && pairMatch?.[2] ? pageBase + '?demo-connect=join#pair=' + pairMatch[2] : null;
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
  // Every failure the UI can show is one of these codes (src/demo/live-together maps them).
  const fail = code => Object.assign(new Error(code), {code});
  // The private host's lease (scripts/demo-pages/live-host.mjs): a side silent this long has gone.
  const LEASE_MS = 10000;
  // Booting the app can keep this page's main thread busy for longer than the lease. A
  // worker answers the host meanwhile, only while the page itself polled within BUSY_MS
  // and not in the last few seconds: a closed or frozen page still loses its lease.
  const BUSY_MS = 30000;
  function keeper(address, headers, onHeard) {
    let worker;
    try {
      const source = 'let c=0,t=Date.now();onmessage=e=>{c=e.data;t=Date.now();};' +
        'setInterval(()=>{const q=Date.now()-t;if(q<2500||q>' + BUSY_MS + ')return;' +
        'fetch(' + JSON.stringify(address) + '+"?after="+c,{headers:' + JSON.stringify(headers) +
        ',credentials:"omit",cache:"no-store",redirect:"error",mode:"same-origin"})' +
        '.then(r=>{if(r.ok)postMessage(0);},()=>{});},2000);';
      const blob = URL.createObjectURL(new Blob([source], {type:'text/javascript'}));
      try { worker = new Worker(blob); } finally { URL.revokeObjectURL(blob); }
    } catch { return null; /* Without workers only the page itself polls, as before. */ }
    worker.onmessage = onHeard;
    return worker;
  }
  // A direct pairing whose reply has been pasted connects within this, or has no path.
  const CONNECT_MS = 20000;
  let ui, session, mounted = false;
  let current = Object.freeze({state:'offline', role:null, route:null, network:null, invite:null, expiresAt:null, reason:null});
  function report(s, state, reason = null) {
    current = Object.freeze({
      state, reason, role:s?.role ?? null, route:s?.route ?? null, network:s?.network ?? null,
      invite:state==='waiting'||state==='connecting' ? s?.invite ?? null : null,
      expiresAt:state==='waiting'||state==='connecting' ? s?.expiresAt ?? null : null,
    });
    ui?.status(current);
  }
  // Ends the session. `reason` says why; the state says whether it had connected.
  function stop(reason = null) {
    const s = session;
    session = undefined;
    if (!s) return report(null, 'offline');
    clearTimeout(s.timeout);
    clearTimeout(s.poll);
    clearTimeout(s.retry);
    clearTimeout(s.connect);
    s.keeper?.terminate();
    if (s.shutdown) s.shutdown();
    s.channel?.close();
    s.pc?.close();
    if (s.connected) return report(s, 'ended', reason ?? 'lost');
    if (reason && reason !== 'self') return report(s, 'error', reason);
    report(s, 'offline');
  }
  function handle(s, data) {
    if (s !== session) return;
    const event = clean(data);
    if (event?.type === 'bye') { s.shutdown = undefined; return stop('peer-left'); }
    if (event) ui?.receive(event);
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
    const s = session = {route:'host', network:null, role:mode==='host'?'a':'b', invite:guestInvite};
    if (!token) return stop('invalid');
    if (!privateIP(url.hostname) || !/^https?:$/.test(url.protocol)) return stop('not-private');
    const key = Array.from(crypto.getRandomValues(new Uint8Array(12)), n=>n.toString(16).padStart(2,'0')).join('');
    const headers = {Authorization:'Bearer '+token,'X-Demo-Client':key,'Content-Type':'application/json'};
    let cursor = 0, peer = false, started = false, sending = false, misses = 0, seq = 0;
    // The last answer from the host: the lease runs from there, on both ends.
    let heard = Date.now();
    const leaseLeft = () => heard + LEASE_MS - Date.now();
    s.keeper = keeper(new URL('/__macro_live', location.href).href, headers, () => {
      if (s === session) heard = Date.now();
    });
    const request = (after, body, closing=false, seq) => nativeFetch('/__macro_live'+after,{
      method:body?'POST':'GET',headers:seq?{...headers,'X-Demo-Seq':String(seq)}:headers,
      body:body && JSON.stringify(body),credentials:'omit',
      redirect:'error',mode:'same-origin',referrerPolicy:'no-referrer',cache:'no-store',
      // A request never outlasts the lease: past it the host has ended the room anyway.
      signal:closing?undefined:AbortSignal.timeout(Math.max(1000,Math.min(6000,leaseLeft()))),keepalive:closing
    });
    const queue = [];
    // `again` retries a dropped request (Wi-Fi hiccup, a busy phone) until the host's lease
    // would have run out; then this side ends as the host does, at the same time.
    async function failed(res, again) {
      if (s !== session) return;
      const code = res?.status;
      const left = leaseLeft();
      if (again && (!res || code>=500 || code===429) && ++misses<=5 && left>0) {
        s[again===poll?'poll':'retry']=setTimeout(again,Math.min(4000,250*2**misses,left));
        return;
      }
      if (code===410) {
        s.shutdown=undefined;
        let why;
        try { why = (await res.json())?.reason; } catch { /* An old host sends no reason. */ }
        if (s !== session) return;
        if (!s.connected) return stop('over');
        return stop(why==='bye' ? 'peer-left' : 'lost');
      }
      if (code===409) return stop('in-use');
      if (code===403 || code===401) return stop('invalid');
      stop(s.connected ? 'lost' : 'unreachable');
    }
    async function flush() {
      if (sending) return;
      sending=true;
      let item;
      try {
        while (session===s && queue.length) {
          item = queue.shift();
          // A resent event keeps its number, so the host drops it if the first try arrived.
          item.seq ??= ++seq;
          const res = await request('',item.event,false,item.seq);
          if (!res.ok) { queue.unshift(item); return await failed(res, flush); }
          item = undefined;
          misses = 0;
          heard = Date.now();
        }
      } catch { if (item) queue.unshift(item); await failed(undefined, flush); } finally {sending=false;}
    }
    s.send = ev => {
      if(!peer) return false;
      if(queue.length>16){
        return false;
      }
      if(ev.type==='point' && queue.at(-1)?.event.type==='point' && !queue.at(-1).seq) queue.pop();
      queue.push({event:ev});
      void flush();
      return true;
    };
    s.shutdown = () => {
      if (started) request('',{type:'bye'},true).catch(()=>{});
    };
    async function poll() {
      try {
        const res = await request('?after='+cursor);
        if (!res.ok) return await failed(res, poll);
        const data = await res.json();
        if (session!==s) return;
        if(!Array.isArray(data.events)||!Number.isSafeInteger(data.cursor)||data.cursor<cursor||
           !['wlan','tailscale','local'].includes(data.network)||typeof data.peer!=='boolean') return await failed();
        misses=0;
        heard=Date.now();
        cursor=data.cursor;
        s.keeper?.postMessage(cursor);
        s.network=data.network;
        if (data.peer) s.connected=true;
        if (!started || peer!==data.peer) report(s, data.peer?'connected':'waiting');
        started=true;
        peer=data.peer;
        for (const ev of data.events) handle(s,ev);
        if (s===session) s.poll=setTimeout(poll,peer?320:1000);
      } catch { await failed(undefined, poll); }
    }
    report(s, 'connecting');
    void poll();
  }

  // codec:start: copy/paste signaling. No STUN, TURN, media, app actions or third-party rendezvous.
  function localSDP(sdp) {
    if(typeof sdp!=='string'||sdp.length>24576) throw fail('bad-code');
    const lines=sdp.trim().split(/\r?\n/);
    const media=lines.filter(x=>x.startsWith('m='));
    if(media.length!==1||!/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel$/.test(media[0]))
      throw fail('bad-code');
    const kept=lines.filter(l=>{
      if (!l.startsWith('a=candidate:')) {
        // Never allow a remote endpoint to inject alternative ICE or media targets.
        return !/^a=(?:remote-candidates|ice-server|candidate\s):/i.test(l);
      }
      const fields=l.split(/\s+/);
      return fields[6]==='typ' && fields[7]==='host' && fields[2].toLowerCase()==='udp' &&
        (privateIP(fields[4]) || /^[a-z0-9-]+\.local$/i.test(fields[4]) || /^fd[0-9a-f]{2}:[a-f0-9:]+$/i.test(fields[4]));
    });
    if(!kept.some(l=>l.startsWith('a=candidate:'))) throw fail('no-path');
    return kept.map(l=>l.startsWith('c=IN ')?'c=IN IP4 0.0.0.0':l).join('\r\n')+'\r\n';
  }
  const b64u = {
    from: bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),
    to: text => Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')), c=>c.charCodeAt(0)),
  };
  const SETUP = {actpass:'p', active:'a', passive:'s'};
  const UUID = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/i;
  // ML2: the few fields a data channel needs, ~110-200 characters, so the invite fits a QR code.
  // ML2.<type><setup>[<invite tag>]~<ufrag>~<pwd>~<sha-256 fingerprint>~<address!port36,…>[~<mid>]
  // A reply carries its invite's tag (the invite's ICE ufrag, cut to 8), so device A can tell
  // a reply to an older invite from the one it waits for.
  const tagOf = sdp => /^a=ice-ufrag:([A-Za-z0-9+/]{1,256})\s*$/m.exec(sdp)?.[1].slice(0,8) ?? '';
  function compact(type, sdp, tag = '') {
    const get = name => sdp.match(new RegExp('^a='+name+':(.+)$','m'))?.[1]?.trim();
    const ufrag = get('ice-ufrag'), pwd = get('ice-pwd'), setup = SETUP[get('setup')];
    const fp = /^sha-256 ((?:[0-9A-F]{2}:){31}[0-9A-F]{2})$/i.exec(get('fingerprint') ?? '')?.[1];
    const mid = get('mid') ?? '0';
    if (!ufrag || !pwd || !setup || !fp || ![ufrag,pwd,mid].every(x=>/^[A-Za-z0-9+/]{1,256}$/.test(x))) return null;
    const candidates = [...sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host/gim)].map(([,address,port])=>{
      const uuid = UUID.exec(address);
      const host = uuid ? 'm'+b64u.from(uuid.slice(1).join('').match(/../g).map(h=>parseInt(h,16))) : address;
      return host+'!'+Number(port).toString(36);
    });
    if (!candidates.length || candidates.some(c=>!/^[A-Za-z0-9_.:-]+![a-z0-9]+$/.test(c))) return null;
    const fingerprint = b64u.from(fp.split(':').map(h=>parseInt(h,16)));
    return 'ML2.'+(type==='offer'?'o':'a')+setup+(type==='answer'?tag:'')+'~'+[ufrag,pwd,fingerprint,[...new Set(candidates)].join(','),...(mid==='0'?[]:[mid])].join('~');
  }
  function expand(text) {
    const [head,ufrag,pwd,fp,list,mid='0',...rest] = text.slice(4).split('~');
    const type = {o:'offer',a:'answer'}[head?.[0]];
    const setup = Object.keys(SETUP).find(k=>SETUP[k]===head?.[1]);
    const tag = head?.slice(2) ?? '';
    if (rest.length || !head || !type || !setup || !/^[A-Za-z0-9+/]{0,8}$/.test(tag) || (type==='offer' && tag) || ![ufrag,pwd,mid].every(x=>/^[A-Za-z0-9+/]{1,256}$/.test(x ?? ''))) throw fail('bad-code');
    let digest;
    try { digest = b64u.to(fp ?? ''); } catch { throw fail('bad-code'); }
    if (digest.length!==32) throw fail('bad-code');
    const candidates = (list ?? '').split(',').map((c,i)=>{
      const [host,port36,...more] = c.split('!');
      const port = parseInt(port36 ?? '',36);
      if (more.length || !host || !/^[a-z0-9]+$/.test(port36) || !(port>0 && port<65536)) throw fail('bad-code');
      let address = host;
      if (host.startsWith('m')) {
        let id;
        try { id = Array.from(b64u.to(host.slice(1)), n=>n.toString(16).padStart(2,'0')).join(''); } catch { throw fail('bad-code'); }
        if (id.length!==32) throw fail('bad-code');
        address = [id.slice(0,8),id.slice(8,12),id.slice(12,16),id.slice(16,20),id.slice(20)].join('-')+'.local';
      }
      return 'a=candidate:'+(i+1)+' 1 udp '+(2122260223-i)+' '+address+' '+port+' typ host generation 0';
    });
    const fingerprint = Array.from(digest, n=>n.toString(16).padStart(2,'0').toUpperCase()).join(':');
    return {type, tag, sdp:localSDP([
      'v=0','o=- 1 2 IN IP4 127.0.0.1','s=-','t=0 0','a=group:BUNDLE '+mid,'a=msid-semantic: WMS',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 0.0.0.0',...candidates,
      'a=ice-ufrag:'+ufrag,'a=ice-pwd:'+pwd,'a=ice-options:trickle','a=fingerprint:sha-256 '+fingerprint,
      'a=setup:'+setup,'a=mid:'+mid,'a=sctp-port:5000','a=max-message-size:262144',
    ].join('\r\n'))};
  }
  function encode(description, tag) {
    const sdp = localSDP(description.sdp);
    return compact(description.type, sdp, tag) ?? 'ML1.'+btoa(JSON.stringify({type:description.type,sdp}));
  }
  function decode(code,type) {
    const text=String(code).trim().replace(/^.*#offer=/s,'');
    if (text.length>36000 || !/^ML[12]\./.test(text)) throw fail('bad-code');
    let data;
    if (text.startsWith('ML2.')) data=expand(text);
    else {
      try {data=JSON.parse(atob(text.slice(4)));} catch {throw fail('bad-code');}
      if (!data || !['offer','answer'].includes(data.type)) throw fail('bad-code');
    }
    if (data.type!==type) throw fail(type==='offer'?'not-invite':'not-reply');
    return {type,sdp:localSDP(data.sdp),tag:data.tag ?? ''};
  }
  // codec:end
  function direct(role) {
    stop();
    if(!RTC) throw fail('no-webrtc');
    const s=session={route:'direct',network:'direct',role,pc:new RTC({iceServers:[],iceCandidatePoolSize:0}),expiresAt:Date.now()+180000};
    report(s, 'connecting');
    s.timeout=setTimeout(()=>{if(session===s)stop('expired');},180000);
    s.pc.onconnectionstatechange=()=>{
      if(s===session&&['failed','closed'].includes(s.pc.connectionState)) stop(s.connected?'lost':'no-path');
    };
    return s;
  }
  function bind(s,c) {
    if(session!==s || s.channel || c.label!=='macro-live-v1') return c.close();
    s.channel=c;
    c.onopen=()=>{if(s===session){clearTimeout(s.timeout);s.connected=true;report(s, 'connected');}};
    c.onclose=()=>{if(s===session)stop('lost');};
    c.onerror=()=>{if(s===session)stop('interrupted');};
    c.onmessage=({data})=>{
      if(typeof data!=='string'||data.length>4200) return;
      try {handle(s,JSON.parse(data));} catch { /* Ignore malformed frames. */ }
    };
    s.send=ev=>{
      if(c.readyState!=='open'||c.bufferedAmount>=65536)return false;
      c.send(JSON.stringify(ev));
      return true;
    };
    s.shutdown=()=>{if(c.readyState==='open')try{c.send('{"type":"bye"}');}catch{/* Closing anyway. */}};
  }
  async function local(s,description) {
    const pc=s.pc;
    await pc.setLocalDescription(description);
    if(pc.iceGatheringState!=='complete') await new Promise(resolve=>{
      const end=()=>{clearTimeout(timer);pc.onicegatheringstatechange=null;resolve();};
      const timer=setTimeout(end,4500);
      pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')end();};
    });
    if(session!==s)throw fail('interrupted');
    const code=encode(pc.localDescription,s.tag);
    if(s.channel?.readyState!=='open')report(s, 'waiting');
    return code;
  }
  async function pair(code) {
    const remote=code===undefined?null:decode(code,'offer');
    const s=direct(remote?'b':'a');
    try {
      if(!remote){
        bind(s,s.pc.createDataChannel('macro-live-v1'));
        const code=await local(s,await s.pc.createOffer());
        s.tag=tagOf(s.pc.localDescription.sdp);
        return code;
      }
      s.pc.ondatachannel=e=>bind(s,e.channel);
      // The reply names the invite it answers.
      s.tag=tagOf(remote.sdp);
      await s.pc.setRemoteDescription({type:remote.type,sdp:remote.sdp});
      return await local(s,await s.pc.createAnswer());
    } catch (e) {
      const code=typeof e?.code==='string'?e.code:'no-path';
      if(s===session)stop(code);
      throw fail(code);
    }
  }
  window.MacroLive=Object.freeze({
    boot: boot && Object.freeze(boot),
    mount(handlers){if(mounted)return;mounted=true;ui=handlers;if(paired&&!pendingOffer)link();else report(null, 'offline');},
    offer:()=>pair(),
    // Without a code, answers the invite a scanned link brought (never on its own).
    answer:code=>{
      const text=code===undefined?pendingOffer:String(code);
      if(text==null) return Promise.reject(fail('bad-code'));
      pendingOffer=null;
      return pair(text);
    },
    // Pastes device B's reply on device A. What is wrong with the text comes first
    // (bad-code, not-reply), then whether it fits the invite that is waiting.
    async accept(code){
      const reply=decode(code,'answer');
      const s=session;
      if(s?.route!=='direct' || s.role!=='a' || !s.pc) throw fail('over');
      if(s.answered) {
        // The same reply twice is still the one connecting; another cannot replace it.
        if(s.answered===reply.sdp) return;
        throw fail('stale-reply');
      }
      if(s.pc.signalingState!=='have-local-offer') throw fail('over');
      if(reply.tag && s.tag && reply.tag!==s.tag) throw fail('stale-reply');
      s.answered=reply.sdp;
      // A reply the browser refuses leaves the invite waiting for a good one.
      try { await s.pc.setRemoteDescription({type:'answer',sdp:reply.sdp}); }
      catch { if(s.answered===reply.sdp) s.answered=undefined; throw fail('bad-code'); }
      if(s!==session || s.channel?.readyState==='open') return;
      // A reply from an older build carries no tag: if it was the wrong one, nothing ever
      // answers, and the invite says so instead of waiting out its three minutes.
      s.connect=setTimeout(()=>{if(session===s&&!s.connected)stop('no-path');},CONNECT_MS);
      report(s, 'waiting');
    },
    send(data){const event=clean(data);return !!(event && event.type!=='bye' && session?.send?.(event));},
    close:()=>stop('self'),
    status:()=>current,
  });
  window.addEventListener('pagehide',()=>{if(session)stop('self');});
})();
