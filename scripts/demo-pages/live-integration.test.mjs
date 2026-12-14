import test from 'node:test';
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
// Use synthetic in-memory requests. No browser, sockets or production credentials.
const host=readFileSync(new URL('./live-host.mjs',import.meta.url),'utf8');
const readScript=name=>readFileSync(new URL('../../apps/web/public/demo-live/'+name+'.js',import.meta.url),'utf8');
const simulate=async (host,client,panel,network)=>{
const pick=(code,start,end)=>code.slice(code.indexOf(start),code.indexOf(end));
let seq=0,clock=5;
const make=new Function('randomBytes',pick(host,'function valid','export async function start')+';return room;')(()=>({toString:()=>String(++seq).repeat(32)}));
const {relay,sides}=make(network,()=>clock);
let counter=0,cases=0;
function check(value,msg){if(!value)throw Error(msg);cases++}
function launch(side) {
  const elements={},timers=[],handlers={},id=++counter;
  const root={getElementById:name=>elements[name]??={hidden:false,value:'',dataset:{},style:{},setAttribute(){},getBoundingClientRect:()=>({left:900,right:1000,top:600,bottom:635}),focus(){},select(){},offsetWidth:300,offsetHeight:55},addEventListener(){}};
  const doc={getElementById(){},readyState:'complete',body:{append(){}},createElement:()=>({attachShadow:()=>root})};
  const win={addEventListener:(event,fn)=>{handlers[event]=fn},fetch:async(url,opt)=>{
    const req={method:opt.method,headers:{authorization:opt.headers.Authorization,'x-demo-client':opt.headers['X-Demo-Client']},setEncoding(){},async *[Symbol.asyncIterator](){yield opt.body}};
    const res=await relay(req,(code,body)=>({ok:code===200,status:code,json:async()=>body}),url.split('?')[1]||'');
    return res;
  }};
  win.top=win;
  const loc={search:'?demo-connect='+(!side?'host':'join'),href:'/'};
  const Query=class{get(){return !side?'host':'join'}delete(){}};
  const Url=class{constructor(){this.hash='#pair='+sides[side].token;this.protocol='http:';this.hostname=network==='wlan'?'192.168.3.12':'100.100.1.2';this.searchParams=new Query();this.href='/'}};
  const fn=new Function('window','location','URL','history','crypto','setTimeout','clearTimeout','AbortSignal',client);
  fn(win,loc,Url,{replaceState(){}},{getRandomValues:b=>b.fill(id)},(f)=>timers.push(f),()=>{},{timeout:()=>null});
  new Function('window','document','location','URLSearchParams','innerWidth','innerHeight','setTimeout','clearTimeout','performance',panel)(win,doc,loc,Query,1080,760,()=>0,()=>{},{now:()=>200});
  return {e:elements,w:win,h:handlers,tick:()=>timers.shift()?.()};
}
const wait=async()=>{for(let i=0;i<30;i++)await Promise.resolve()};
const A=launch(0);await wait();
check(A.e.dock.dataset.s==='waiting','host waits');
const B=launch(1);await wait();await A.tick();
check(A.e.dock.dataset.s==='connected'&&B.e.dock.dataset.s==='connected','both connected');
const C=launch(1);await wait();
check(C.e.dock.dataset.s==='error','reject duplicate guest');
for(const [x,y,msg] of [[A,B,'vom Host'],[B,A,'<b>Gast</b>']]) {
  x.e.draft.value=msg;x.e.send.onclick();await wait();await y.tick();await wait();
  check(y.e.current.textContent===msg,'note');
  x.h.pointermove({clientX:540,clientY:100,isPrimary:true});await wait();await y.tick();
  check(y.e.peer.hidden,'pointer disabled');
  x.e.laser.onclick();x.h.pointermove({clientX:540,clientY:100,isPrimary:true});await wait();await y.tick();
  check(y.e.peer.hidden===false&&Math.abs(parseFloat(y.e.peer.style.left)-50)<.002,'peer point');
  x.e.laser.onclick();await wait();await y.tick();
  check(y.e.peer.hidden,'clear');
}
A.e.end.onclick();await wait();
const D=launch(0);await wait();
check(D.e.dock.dataset.s==='error','closed host link cannot be reused');
await B.tick();await wait();
const E=launch(1);await wait();
check(E.e.dock.dataset.s==='error','closed guest link cannot be reused');
check(A.e.dock.dataset.s==='offline'&&B.e.dock.dataset.s==='offline','disconnect');
check(A.e.current.textContent==='Noch keine Notiz'&&B.e.current.textContent==='Noch keine Notiz','cleared');
return cases;
};
for (const network of ['wlan','tailscale']) {
  test('two clients exchange pointers and notes, not an extra guest on '+network,async()=>{
    assert.equal(await simulate(host,readScript('client'),readScript('panel'),network),15);
  });
}
