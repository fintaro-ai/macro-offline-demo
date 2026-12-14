import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { LEASE_MS } from './live-host.mjs';
const source=readFileSync(new URL('../../apps/web/public/demo-live/client.js',import.meta.url),'utf8');
const english=readFileSync(new URL('../../apps/web/src/lib/i18n/locales/en/demo-live-together.ts',import.meta.url),'utf8');

function create(href,fetch=()=>assert.fail('no request expected'),rtc,clock=Date,extra={}) {
  const calls=[],events=[],states=[],timers=[];
  const window={fetch,RTCPeerConnection:rtc,addEventListener(){}};
  window.top=window;
  const history={replaceState(_,__,x){calls.push(x)}};
  vm.runInNewContext(source,{URL,window,history,location:{href},crypto:webcrypto,WebAssembly,
    btoa,atob,AbortSignal,setTimeout:(f,ms)=>timers.push(Object.assign(()=>f(),{ms})),clearTimeout(){},Date:clock,...extra});
  const api=window.MacroLive;
  api.mount({status:v=>states.push(v),receive:v=>events.push(v)});
  return {calls,events,states,api,timers};
}
const tick=async()=>{for(let i=0;i<5;i++)await new Promise(r=>setImmediate(r));};
const json=(status,body)=>({ok:status===200,status,json:async()=>body});
const A='a'.repeat(32),B='b'.repeat(32);

test('ordinary startup and public links never start a connection',()=>{
  let count=0;
  for(const href of ['file:///Demo.html','https://example.org/','https://example.org/?demo-connect=host#pair='+A]) {
    const rt=create(href,()=>count++);
    assert.ok(Object.isFrozen(rt.api));
  }
  assert.equal(count,0);
  const plain=create('https://example.org/');
  assert.equal(plain.api.boot,null);
  assert.equal(plain.api.status().state,'offline');
  assert.equal(plain.calls.length,0);
  const pub=create('https://example.org/?demo-connect=host#pair='+A);
  assert.equal(pub.states.at(-1).state,'error');
  assert.equal(pub.states.at(-1).reason,'not-private');
});

test('boot intents are stripped before the app routes and never connect',()=>{
  const open=create('http://192.168.1.4/app/?demo-connect=1&x=1');
  assert.equal(open.calls[0],'http://192.168.1.4/app/?x=1');
  assert.deepEqual({...open.api.boot},{kind:'open'});
  assert.ok(Object.isFrozen(open.api.boot));
  assert.equal(open.api.status().state,'offline');
  let rtc=0;
  const invite='ML2.op~abcd~'+'p'.repeat(22)+'~'+'A'.repeat(43)+'~m'+'B'.repeat(22)+'!1a2b';
  const scan=create('http://192.168.1.4/?demo-connect=join#offer='+invite,undefined,class{constructor(){rtc++}});
  assert.equal(scan.calls[0],'http://192.168.1.4/');
  assert.deepEqual({...scan.api.boot},{kind:'offer'});
  assert.equal(JSON.stringify(scan.api.boot).includes(invite.slice(4)),false);
  assert.equal(rtc,0);
  assert.equal(scan.api.status().state,'offline');
});

test('host links derive the guest invite; old one-token links still work',async()=>{
  const requests=[];
  const fetch=async(path,req)=>{requests.push([path,req]);return json(200,{cursor:0,network:'local',peer:false,events:[]});};
  const host=create('http://127.0.0.1:8787/?demo-connect=host#pair='+A+'.'+B,fetch);
  assert.equal(host.calls[0],'http://127.0.0.1:8787/');
  assert.deepEqual({...host.api.boot},{kind:'host',legacy:false});
  assert.equal(JSON.stringify(host.api.boot).includes(A)||JSON.stringify(host.api.boot).includes(B),false);
  await tick();
  const waiting=host.states.at(-1);
  assert.equal(waiting.state,'waiting');
  assert.equal(waiting.route,'host');
  assert.equal(waiting.role,'a');
  assert.equal(waiting.network,'local');
  assert.equal(waiting.invite,'http://127.0.0.1:8787/?demo-connect=join#pair='+B);
  assert.equal(requests[0][1].headers.Authorization,'Bearer '+A);
  const old=create('http://192.168.1.4:8787/?demo-connect=host#pair='+A,fetch);
  assert.deepEqual({...old.api.boot},{kind:'host',legacy:true});
  await tick();
  assert.equal(old.states.at(-1).state,'waiting');
  assert.equal(old.states.at(-1).invite,null);
});

test('private pair links send only explicit data',async()=>{
  const requests=[];
  const rt=create('http://100.65.1.1:8080/?demo-connect=join#pair='+A,async(path,req)=>{
    requests.push([path,req]);
    return json(200,{cursor:1,network:'tailscale',peer:true,events:[{type:'note',text:'Hi'},{type:'navigate',url:'https://example.org'}]});
  });
  await tick();
  assert.equal(rt.calls[0],'http://100.65.1.1:8080/');
  assert.equal(rt.states.at(-1).state,'connected');
  assert.equal(rt.states.at(-1).role,'b');
  assert.equal(rt.states.at(-1).network,'tailscale');
  assert.equal(JSON.stringify(rt.events),JSON.stringify([{type:'note',text:'Hi'}]));
  rt.api.send({type:'point',x:1.9,y:.6});
  rt.api.send({type:'note',text:'X'.repeat(601)});
  rt.api.send({type:'navigate',url:'https://example.org'});
  rt.api.send({type:'point',x:.5,y:1,extra:'private'});
  await tick();
  const posts=requests.filter(([,req])=>req.method==='POST');
  assert.equal(posts.length,1);
  assert.equal(requests[0][0],'/__macro_live?after=0');
  assert.equal(requests[0][1].credentials,'omit');
  assert.deepEqual(JSON.parse(posts[0][1].body),{type:'point',x:32768/65535,y:1});
  rt.api.close();
  const ended=rt.states.at(-1);
  assert.equal(ended.state,'ended');
  assert.equal(ended.reason,'self');
  assert.equal(ended.route,'host');
  // Closing says goodbye once with keepalive.
  const bye=requests.filter(([,req])=>req.keepalive);
  assert.equal(bye.length,1);
  assert.deepEqual(JSON.parse(bye[0][1].body),{type:'bye'});
});

test('host endings are told apart: peer-left, lost, over, in-use, invalid, unreachable',async()=>{
  const run=async(answers,href='http://192.168.1.4/?demo-connect=join#pair='+A)=>{
    const queue=[...answers];
    const rt=create(href,async()=>{const next=queue.shift();if(next instanceof Error)throw next;return next;});
    await tick();
    while(rt.timers.length){rt.timers.shift()();await tick();}
    return rt.states.at(-1);
  };
  const live=json(200,{cursor:0,network:'wlan',peer:true,events:[]});
  assert.deepEqual(pick(await run([live,json(410,{reason:'bye'})])),['ended','peer-left','host']);
  assert.deepEqual(pick(await run([live,json(410,{reason:'lease'})])),['ended','lost','host']);
  assert.deepEqual(pick(await run([live,Error('offline')])),['ended','lost','host']);
  assert.deepEqual(pick(await run([json(410,{reason:'bye'})])),['error','over','host']);
  assert.deepEqual(pick(await run([json(409,{})])),['error','in-use','host']);
  assert.deepEqual(pick(await run([json(401,{})])),['error','invalid','host']);
  assert.deepEqual(pick(await run([Error('offline')])),['error','unreachable','host']);
  assert.deepEqual(pick(await run([json(200,{cursor:0,network:'internet',peer:true,events:[]})])),['error','unreachable','host']);
  // A peer's goodbye in the event stream ends the session as peer-left too.
  assert.deepEqual(pick(await run([json(200,{cursor:1,network:'wlan',peer:true,events:[{type:'bye'}]})])),['ended','peer-left','host']);
});
const pick=s=>[s.state,s.reason,s.route];

test('a dropped poll or note is retried with the same number instead of ending the session',async()=>{
  const polls=[json(200,{cursor:0,network:'wlan',peer:false,events:[]}),Error('blip'),json(502,{}),
    json(200,{cursor:0,network:'wlan',peer:true,events:[]})];
  const posts=[];
  const rt=create('http://192.168.1.4/?demo-connect=join#pair='+A,async(path,req)=>{
    if(req.method==='POST'){posts.push(req.headers['X-Demo-Seq']);if(posts.length===1)throw Error('timeout');return json(200,{ok:true});}
    const next=polls.shift();if(next instanceof Error)throw next;return next;
  });
  await tick();
  for(let i=0;i<3;i++){rt.timers.shift()();await tick();}
  assert.equal(rt.states.at(-1).state,'connected');
  assert.equal(rt.states.some(s=>s.state==='error'),false);
  rt.api.send({type:'note',text:'Hi'});
  await tick();
  rt.timers.pop()();await tick();
  rt.api.send({type:'note',text:'Two'});
  await tick();
  assert.deepEqual(posts,['1','1','2']);
  assert.equal(rt.states.at(-1).state,'connected');
});

test('every reason the client can report has an English string',()=>{
  const keys=new Set([...english.matchAll(/^\s+(reason[A-Za-z]+):/gm)].map(m=>m[1]));
  const codes=new Set();
  for(const [,args] of source.matchAll(/\b(?:stop|fail)\(([^;{}]*?)\)/g))
    for(const [,code] of args.replace(/===\s*'[a-z-]+'/g,'').matchAll(/'([a-z-]+)'/g)) codes.add(code);
  // Error() is built only by fail(code): no language reaches the UI.
  assert.deepEqual([...source.matchAll(/\bError\(/g)].length,1);
  assert.ok(/const fail = code => Object\.assign\(new Error\(code\), \{code\}\);/.test(source));
  assert.ok(codes.size>=12,'codes: '+[...codes]);
  for(const code of codes){
    const key='reason'+code.replace(/(^|-)([a-z])/g,(_,__,c)=>c.toUpperCase());
    assert.ok(keys.has(key),code+' → '+key);
  }
  for(const code of ['peer-left','lost','self','expired','in-use','invalid','over','unreachable','not-private','no-path','no-webrtc','interrupted','bad-code','not-reply','not-invite'])
    assert.ok(codes.has(code),code);
  assert.doesNotMatch(source,/[äöüß]|Bitte|Verbindung/);
});

test('WebAssembly quantizes to a 16-bit coordinate',()=>{
  const bytes=new Uint8Array(JSON.parse(source.match(/new Uint8Array\((\[[\d,]+\])\)/)[1]));
  const {unit}=new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
  assert.deepEqual([0,.5,1].map(unit),[0,32768,65535]);
  const fallback=source.slice(source.indexOf('let quantize'),source.indexOf('  try {'));
  const js=vm.runInNewContext(fallback+'\nquantize');
  for(let i=0;i<65535;i++)assert.equal(js((i+.5)/65535),unit((i+.5)/65535));
});

test('direct codes fail closed with reason codes',async()=>{
  const {api}=create('https://example.org/');
  await assert.rejects(api.answer('https://example.org/'),{code:'bad-code'});
  const forged={type:'offer',sdp:'m=audio 9 UDP/TLS/RTP/SAVPF 0\r\n'};
  await assert.rejects(api.answer('ML1.'+btoa(JSON.stringify(forged))),{code:'bad-code'});
  await assert.rejects(api.answer(),{code:'bad-code'});
  await assert.rejects(api.accept(codec.compact('offer',FIXTURES.chromeMdnsOffer)),{code:'not-reply'});
  // A reply with no invite waiting has nothing left to connect.
  await assert.rejects(api.accept(codec.compact('answer',FIXTURES.chromeMdnsAnswer)),{code:'over'});
  const none=create('https://example.org/');
  await assert.rejects(none.api.offer(),{code:'no-webrtc'});
  assert.equal(none.states.at(-1).state,'offline');
});

// ---- ML2 compact codes ----
const codec=vm.runInNewContext([
  source.slice(source.indexOf('  const fail = '),source.indexOf('\n',source.indexOf('  const fail = '))),
  source.slice(source.indexOf('  function privateIP'),source.indexOf('  function link')),
  source.slice(source.indexOf('  // codec:start'),source.indexOf('  // codec:end')),
  '({localSDP,compact,expand,encode,decode})',
].join('\n'),{btoa,atob,Error,Object,Number,Array,Uint8Array,String,RegExp,JSON,Set,parseInt});
const fp='E1:5B:28:9C:0D:77:A4:3F:91:B2:6C:08:F4:1A:EE:53:2D:90:7C:46:B1:03:58:CA:9F:E6:21:7D:44:BA:16:0F';
const sdp=(type,{ufrag,pwd,setup,mid='0',candidates,extra=[]})=>[
  'v=0','o=- 4611731400430051336 2 IN IP4 127.0.0.1','s=-','t=0 0','a=group:BUNDLE '+mid,'a=extmap-allow-mixed','a=msid-semantic: WMS',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 0.0.0.0',...candidates,
  'a=ice-ufrag:'+ufrag,'a=ice-pwd:'+pwd,'a=ice-options:trickle','a=fingerprint:sha-256 '+fp,'a=setup:'+setup,
  'a=mid:'+mid,'a=sctp-port:5000','a=max-message-size:262144',...extra,
].join('\r\n')+'\r\n';
const FIXTURES={
  chromeMdnsOffer:sdp('offer',{ufrag:'Yq8z',pwd:'eL3n1n+9x/0uV8bR2kHqZ1aD',setup:'actpass',candidates:[
    'a=candidate:3471623853 1 udp 2122260223 8d2a51f6-3c0e-4b7a-9a43-1f6c2e5d9b10.local 54321 typ host generation 0 network-id 1',
    'a=candidate:1871206413 1 udp 2122129151 4b9f7a22-8e15-4c0b-b2d6-7a3e91f0c844.local 61002 typ host generation 0 network-id 2',
    'a=candidate:2999745851 1 tcp 1518280447 8d2a51f6-3c0e-4b7a-9a43-1f6c2e5d9b10.local 9 typ host tcptype active generation 0',
  ]}),
  chromeMdnsAnswer:sdp('answer',{ufrag:'k2Lp',pwd:'Gz7bH0p+QwE2r/5yT1mN8sV4',setup:'active',candidates:[
    'a=candidate:1 1 udp 2122260223 0f6e1c2d-77a8-4b3e-9c55-d2e4a1b0c9f8.local 50123 typ host generation 0',
  ]}),
  chromeIpv4Answer:sdp('answer',{ufrag:'Ab3D',pwd:'9fJkLmN0pQrStUvWxYz12345',setup:'active',candidates:[
    'a=candidate:842163049 1 udp 2122260223 192.168.178.23 58210 typ host generation 0',
    'a=candidate:842163050 1 udp 1686052607 203.0.113.9 58210 typ srflx raddr 192.168.178.23 rport 58210',
  ]}),
  firefoxOffer:sdp('offer',{ufrag:'2f9c1a7e',pwd:'0d4e6b1f3a2c9e8d7b6a5f4e3d2c1b0a',setup:'actpass',candidates:[
    'a=candidate:0 1 UDP 2122187007 10.0.4.12 49817 typ host',
    'a=candidate:1 1 UDP 2122252543 fd7a:115c:a1e0::5 52931 typ host',
    'a=candidate:2 1 TCP 2105458943 10.0.4.12 9 typ host tcptype active',
  ],extra:['a=end-of-candidates'] }),
  safariAnswer:sdp('answer',{ufrag:'+hB/',pwd:'W5u7Yx/9Q+1t3R6p8L0n2KjH',setup:'active',candidates:[
    'a=candidate:2512301289 1 udp 2113937151 c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f.local 63221 typ host generation 0 network-cost 999',
  ]}),
};
const essential=s=>{
  const get=n=>s.match(new RegExp('^a='+n+':(.+)$','m'))?.[1]?.trim();
  const cands=[...s.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host/gim)].map(m=>m[1]+':'+m[2]).sort();
  return {ufrag:get('ice-ufrag'),pwd:get('ice-pwd'),fingerprint:get('fingerprint').toUpperCase(),setup:get('setup'),mid:get('mid'),cands};
};
for(const [name,raw] of Object.entries(FIXTURES)) {
  test('ML2 round trip: '+name,()=>{
    const type=name.includes('Offer')?'offer':'answer';
    const filtered=codec.localSDP(raw);
    const code=codec.encode({type,sdp:raw});
    assert.match(code,/^ML2\./);
    assert.ok(code.length<=200,code.length+' chars');
    const invite='http://192.168.178.23:8787/app/?demo-connect=join#offer='+code;
    assert.ok(invite.length<=300,invite.length+' chars');
    const back=codec.decode(code,type);
    assert.equal(back.type,type);
    // The rebuilt SDP passes the same filter and keeps everything ICE and DTLS need.
    assert.equal(codec.localSDP(back.sdp),back.sdp);
    assert.deepEqual(essential(back.sdp),essential(filtered));
    // A whole link pasted works too; the wrong kind of code says which it is.
    assert.equal(codec.decode(invite,type).sdp,back.sdp);
    assert.throws(()=>codec.decode(code,type==='offer'?'answer':'offer'),{code:type==='offer'?'not-reply':'not-invite'});
  });
}
test('ML1 stays accepted and is the fallback when a code cannot be compacted',()=>{
  const raw=FIXTURES.chromeMdnsOffer.replace(/a=fingerprint:sha-256/,'a=fingerprint:sha-384');
  const code=codec.encode({type:'offer',sdp:raw});
  assert.match(code,/^ML1\./);
  assert.equal(codec.decode(code,'offer').sdp,codec.localSDP(raw));
  for(const bad of ['ML2.','ML2.op~a~b','ML2.zz~a~b~c~d','ML2.op~Yq8z~x~'+'A'.repeat(43)+'~10.0.0.1!zzzzzz','ML2.op~Yq8z~x~'+'A'.repeat(43)+'~8.8.8.8!1a'])
    assert.throws(()=>codec.decode(bad,'offer'),e=>['bad-code','no-path'].includes(e.code),bad);
});

test('a dropped host link retries only as long as the host lease, then ends with the host',async()=>{
  const clock={t:0,now(){return this.t;}};
  let requests=0;
  const rt=create('http://192.168.1.4/?demo-connect=join#pair='+A,async()=>{
    requests++;
    if(requests===1) return json(200,{cursor:0,network:'wlan',peer:true,events:[]});
    throw Error('offline');
  },undefined,clock);
  await tick();
  assert.equal(rt.states.at(-1).state,'connected');
  // The next poll is due after 320 ms; from there every request fails.
  while(rt.timers.length){const next=rt.timers.shift();clock.t+=next.ms;next();await tick();}
  assert.deepEqual(pick(rt.states.at(-1)),['ended','lost','host']);
  // live-host.mjs ends the room 10 s after the last answer; this side ends then too.
  assert.equal(Number(source.match(/const LEASE_MS = (\d+);/)[1]),LEASE_MS);
  assert.equal(LEASE_MS,10000);
  assert.ok(clock.t<=10000+320,'ended at '+clock.t);
  assert.ok(clock.t>=9000,'ended at '+clock.t);
});

test('a page busy booting keeps its host lease through a worker; a silent page loses it',async()=>{
  const workers=[];
  let source='';
  class FakeBlob{constructor(parts){source=parts.join('');}}
  class TestURL extends URL{static createObjectURL(){return 'blob:keeper';} static revokeObjectURL(){}}
  class FakeWorker{constructor(){this.source=source;this.sent=[];workers.push(this);} postMessage(m){this.sent.push(m);} terminate(){this.ended=true;}}
  const rt=create('http://192.168.1.4/?demo-connect=join#pair='+A,async()=>json(200,{cursor:3,network:'wlan',peer:false,events:[]}),
    undefined,Date,{Worker:FakeWorker,Blob:FakeBlob,URL:TestURL});
  await tick();
  const [keeper]=workers;
  assert.equal(rt.states.at(-1).state,'waiting');
  // Each answered poll tells the worker how far the page has read.
  assert.deepEqual(keeper.sent,[3]);
  // The worker's own code, on a clock of its own.
  const clock={t:0},fetched=[];
  let every,answers=0;
  const scope={Date:{now:()=>clock.t},setInterval(f,ms){every=f;assert.equal(ms,2000);},
    fetch:async(url,init)=>{fetched.push({url,init});return {ok:true};},postMessage(){answers++;}};
  vm.runInNewContext(keeper.source,scope);
  const step=async()=>{clock.t+=2000;every();await tick();};
  // While the page polls itself, the worker stays quiet.
  scope.onmessage({data:3});
  await step();
  assert.equal(fetched.length,0);
  // The page goes quiet (its main thread busy): the worker answers the host for it,
  // from the page's cursor, as the same client.
  await step();
  assert.equal(fetched.length,1);
  assert.equal(fetched[0].url,'http://192.168.1.4/__macro_live?after=3');
  assert.equal(fetched[0].init.headers.Authorization,'Bearer '+A);
  assert.equal(answers,1);
  keeper.onmessage();
  // A page silent for longer than BUSY_MS is gone or frozen: the worker lets the lease run out.
  while(clock.t<=30000) await step();
  const sent=fetched.length;
  await step();
  await step();
  assert.equal(fetched.length,sent);
  rt.api.close();
  assert.equal(keeper.ended,true);
});

// A stand-in RTCPeerConnection: enough of the signaling states for invites and replies.
function fakeRtc(offerSdp=FIXTURES.chromeMdnsOffer) {
  const made=[];
  class FakePC {
    constructor(){made.push(this);this.signalingState='stable';this.iceGatheringState='complete';this.connectionState='new';this.remotes=[];}
    createDataChannel(label){return this.channel={label,readyState:'connecting',close(){},send(){}};}
    async createOffer(){return {type:'offer',sdp:offerSdp};}
    async createAnswer(){return {type:'answer',sdp:FIXTURES.chromeMdnsAnswer};}
    async setLocalDescription(d){this.localDescription=d;this.signalingState=d.type==='offer'?'have-local-offer':'stable';}
    async setRemoteDescription(d){this.remotes.push(d);this.signalingState=d.type==='offer'?'have-remote-offer':'stable';}
    close(){this.connectionState='closed';}
  }
  return {FakePC,made};
}

test('a reply names its invite: a reply to an older invite is refused and the right one still connects',async()=>{
  const {FakePC,made}=fakeRtc();
  const rt=create('https://example.org/',undefined,FakePC);
  const invite=await rt.api.offer();
  assert.match(invite,/^ML2\.op~Yq8z~/);
  // B answers: its reply carries the invite's tag.
  const b=create('https://example.org/',undefined,fakeRtc().FakePC);
  const reply=await b.api.answer(invite);
  assert.match(reply,/^ML2\.aaYq8z~/);
  const old=codec.compact('answer',FIXTURES.chromeMdnsAnswer,'Zz99');
  await assert.rejects(rt.api.accept(old),{code:'stale-reply'});
  assert.equal(made[0].signalingState,'have-local-offer');
  assert.equal(rt.states.at(-1).state,'waiting');
  await rt.api.accept(reply);
  assert.equal(made[0].remotes.length,1);
  assert.equal(rt.states.at(-1).state,'waiting');
  // The same reply again changes nothing; a different one cannot replace it.
  await rt.api.accept(reply);
  assert.equal(made[0].remotes.length,1);
  await assert.rejects(rt.api.accept(codec.compact('answer',FIXTURES.safariAnswer,'Yq8z')),{code:'stale-reply'});
  // An invite pasted as a reply says so, whatever state the invite is in.
  await assert.rejects(rt.api.accept(invite),{code:'not-reply'});
});

test('an untagged reply that never connects ends the invite as no-path, not after three minutes',async()=>{
  const {FakePC}=fakeRtc();
  const rt=create('https://example.org/',undefined,FakePC);
  await rt.api.offer();
  await rt.api.accept(codec.compact('answer',FIXTURES.chromeMdnsAnswer));
  const connect=rt.timers.find(f=>f.ms===20000);
  assert.ok(connect,'a connect deadline after the reply');
  connect();
  assert.deepEqual(pick(rt.states.at(-1)),['error','no-path','direct']);
  assert.equal(rt.states.at(-1).expiresAt,null);
});

test('ML2 tags: only replies carry one, of at most 8 characters',()=>{
  const offer=codec.compact('offer',FIXTURES.chromeMdnsOffer,'Yq8z');
  assert.match(offer,/^ML2\.op~/);
  const tagged=codec.compact('answer',FIXTURES.safariAnswer,'+hB/');
  assert.equal(codec.decode(tagged,'answer').tag,'+hB/');
  assert.equal(codec.decode(codec.compact('answer',FIXTURES.safariAnswer),'answer').tag,'');
  assert.throws(()=>codec.decode(offer.replace('ML2.op','ML2.opAB'),'offer'),{code:'bad-code'});
  assert.throws(()=>codec.decode(tagged.replace('ML2.aa','ML2.aa123456789'),'answer'),{code:'bad-code'});
});
