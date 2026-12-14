import test from 'node:test';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { strict as assert } from 'node:assert';
import { LEASE_MS } from './live-host.mjs';
// Two client.js instances against the real relay room(), through synthetic in-memory
// requests. No browser, sockets or production credentials.
const host=readFileSync(new URL('./live-host.mjs',import.meta.url),'utf8');
const client=readFileSync(new URL('../../apps/web/public/demo-live/client.js',import.meta.url),'utf8');
const pick=(code,start,end)=>code.slice(code.indexOf(start),code.indexOf(end));

function world(network) {
  let seq=0;
  const clock={now:5};
  const make=new Function('randomBytes',pick(host,'function valid','export async function start')+';return room;')(()=>({toString:()=>String(++seq).repeat(32)}));
  const {relay,sides}=make(network,()=>clock.now);
  const ip=network==='tailscale'?'100.100.1.2':'192.168.3.12';
  const links=[
    `http://${ip}:8787/?demo-connect=host#pair=${sides[0].token}.${sides[1].token}`,
    `http://${ip}:8787/?demo-connect=join#pair=${sides[1].token}`,
  ];
  function open(href) {
    const timers=[],states=[],events=[],handlers={};
    const window={addEventListener:(name,fn)=>{handlers[name]=fn},fetch:async(url,opt)=>{
      const req={method:opt.method,headers:{authorization:opt.headers.Authorization,'x-demo-client':opt.headers['X-Demo-Client'],'x-demo-seq':opt.headers['X-Demo-Seq']},
        setEncoding(){},async *[Symbol.asyncIterator](){if(opt.body)yield opt.body}};
      return await relay(req,(status,body)=>({ok:status===200,status,json:async()=>body}),url.split('?')[1]||'');
    }};
    window.top=window;
    vm.runInNewContext(client,{URL,window,history:{replaceState(){}},location:{href},crypto:webcrypto,WebAssembly,
      btoa,atob,AbortSignal:{timeout:()=>undefined},setTimeout:f=>timers.push(f),clearTimeout(){},Date});
    const api=window.MacroLive;
    api.mount({status:s=>states.push(s),receive:e=>events.push(JSON.parse(JSON.stringify(e)))});
    return {api,states,events,handlers,last:()=>states.at(-1),
      async tick(){const due=timers.splice(0);for(const f of due)f();await settle();}};
  }
  return {clock,links,open};
}
const settle=async()=>{for(let i=0;i<20;i++)await new Promise(r=>setImmediate(r));};

for (const network of ['wlan','tailscale']) {
  test('two clients pair, exchange notes and points, and keep out a third tab on '+network,async()=>{
    const w=world(network);
    const A=w.open(w.links[0]);await settle();
    assert.equal(A.last().state,'waiting');
    assert.equal(A.last().invite,w.links[1]);
    assert.equal(A.last().network,network);
    const B=w.open(w.links[1]);await settle();await A.tick();
    for(const side of [A,B]){assert.equal(side.last().state,'connected');assert.equal(side.last().route,'host');}
    assert.equal(A.last().role,'a');assert.equal(B.last().role,'b');
    const C=w.open(w.links[1]);await settle();
    assert.deepEqual([C.last().state,C.last().reason],['error','in-use']);
    assert.equal(B.last().state,'connected','the original guest keeps its session');
    for(const [x,y,text] of [[A,B,'vom Host'],[B,A,'<b>Gast</b>']]){
      assert.equal(x.api.send({type:'note',text}),true);
      assert.equal(x.api.send({type:'navigate',url:'https://example.org'}),false);
      x.api.send({type:'point',x:.5,y:.25});
      x.api.send({type:'point',x:.75,y:.5});
      x.api.send({type:'clear'});
      await settle();await y.tick();
      assert.deepEqual(y.events.splice(0),[{type:'note',text},{type:'point',x:Math.round(.75*65535)/65535,y:32768/65535},{type:'clear'}]);
    }
    A.api.close();await settle();
    assert.deepEqual([A.last().state,A.last().reason],['ended','self']);
    await B.tick();
    assert.deepEqual([B.last().state,B.last().reason,B.last().route],['ended','peer-left','host']);
    // Both links are dead for good.
    const D=w.open(w.links[0]);await settle();
    assert.deepEqual([D.last().state,D.last().reason],['error','over']);
    const E=w.open(w.links[1]);await settle();
    assert.deepEqual([E.last().state,E.last().reason],['error','over']);
  });
}

test('a lapsed lease ends the room as lost for the side still there',async()=>{
  const w=world('wlan');
  const A=w.open(w.links[0]);await settle();
  const B=w.open(w.links[1]);await settle();await A.tick();
  assert.equal(B.last().state,'connected');
  // B's tab goes to the background for longer than its lease.
  w.clock.now+=LEASE_MS+1;
  await A.tick();
  assert.deepEqual([A.last().state,A.last().reason],['ended','lost']);
  await B.tick();
  assert.deepEqual([B.last().state,B.last().reason],['ended','lost']);
});

test('pagehide says goodbye, so the other side sees peer-left',async()=>{
  const w=world('tailscale');
  const A=w.open(w.links[0]);await settle();
  const B=w.open(w.links[1]);await settle();await A.tick();
  B.handlers.pagehide();await settle();
  await A.tick();
  assert.deepEqual([A.last().state,A.last().reason],['ended','peer-left']);
});
