import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
const source=readFileSync(new URL('../../apps/web/public/demo-live/client.js',import.meta.url),'utf8');

function create(href,fetch,rtc) {
  const calls=[],events=[],states=[],timers=[];
  const window={fetch,RTCPeerConnection:rtc,addEventListener(){}};
  window.top=window;
  const history={replaceState(_,__,x){calls.push(x)}};
  vm.runInNewContext(source,{URL,window,history,location:{href},crypto:webcrypto,WebAssembly,
    btoa,atob,AbortSignal,setTimeout:f=>timers.push(f),clearTimeout(){}});
  const api=window.MacroLive;
  api.mount({status:v=>states.push(v),receive:v=>events.push(v)});
  return {calls,events,states,api,timers};
}
const tick=()=>new Promise(r=>setImmediate(r));
test('ordinary startup and public links never start a connection',()=>{
  let count=0;
  for(const href of ['file:///Demo.html','https://example.org/','https://example.org/?demo-connect=host#pair='+'a'.repeat(32)])
    create(href,()=>count++);
  assert.equal(count,0);
});
test('private pair links are consumed before app startup and send only explicit data',async()=>{
  const requests=[];
  const rt=create('http://100.65.1.1:8080/?demo-connect=join#pair='+'a'.repeat(32),async(path,req)=>{
    requests.push([path,req]);
    return {ok:true,json:async()=>({cursor:1,network:'tailscale',peer:true,events:[{type:'note',text:'Hi'},{type:'navigate',url:'https://example.org'}]})};
  });
  await tick();
  assert.equal(rt.calls[0],'http://100.65.1.1:8080/');
  assert.equal(rt.states.at(-1).state,'connected');
  assert.equal(rt.events.length,1);
  rt.api.send({type:'point',x:1.9,y:.6});
  rt.api.send({type:'note',text:'X'.repeat(601)});
  rt.api.send({type:'point',x:.5,y:1,extra:'private'});
  await tick();
  assert.equal(requests.length,2);
  assert.equal(requests[0][0],'/__macro_live?after=0');
  assert.equal(requests[0][1].credentials,'omit');
  assert.deepEqual(JSON.parse(requests[1][1].body),{type:'point',x:32768/65535,y:1});
  rt.api.close();
  assert.equal(rt.states.at(-1).state,'offline');
});
test('WebAssembly quantizes to a 16-bit coordinate',()=>{
  const bytes=new Uint8Array(JSON.parse(source.match(/new Uint8Array\((\[[\d,]+\])\)/)[1]));
  const {unit}=new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
  assert.deepEqual([0,.5,1].map(unit),[0,32768,65535]);
  const fallback=source.slice(source.indexOf('let quantize'),source.indexOf('  try {'));
  const js=vm.runInNewContext(fallback+'\nquantize');
  for(let i=0;i<65535;i++)assert.equal(js((i+.5)/65535),unit((i+.5)/65535));
});
test('direct codes fail closed on invalid input',async()=>{
  const {api}=create('https://example.org/',()=>assert.fail());
  await assert.rejects(api.answer('https://example.org/'));
  const forged={type:'offer',sdp:'m=audio 9 UDP/TLS/RTP/SAVPF 0\r\n'};
  await assert.rejects(api.answer('ML1.'+btoa(JSON.stringify(forged))));
});
