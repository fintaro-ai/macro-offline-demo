import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const source=readFileSync(new URL('../../apps/web/public/demo-live/map.js',import.meta.url),'utf8');
const specimen={version:1,title:"Test",observedAt:"2026-01-01T00:00:00Z",nodes:Array.from({length:10},(_,i)=>({id:String(i),label:'Service '+i,group:'Test',col:i%4,row:Math.floor(i/4),value:1,max:4,unit:'Pods',state:'warn'})),links:Array.from({length:9},(_,i)=>[String(i),String(i+1)])};
test('exercise map lifecycle and reset a local snapshot', async () => {
class El {
  constructor(name){this.n=name;this.children=[];this.style={setProperty(k,v){this[k]=v}};this.dataset={};this.attributes={};this.clientWidth=1280;this.clientHeight=700;}
  append(c){this.children.push(c);c.parent=this}
  attachShadow(){return root}
  querySelector(q){return dict[q]??=new El(q)}
  querySelectorAll(q){return this.children.filter(c=>c.n===q)}
  replaceChildren(){this.children=[]}
  setAttribute(n,v){this.attributes[n]=v}
  addEventListener(){}
  focus(){}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(t=>t!==this)}
}
const dict={},root=new El('shadow'),win={addEventListener(){}};win.top=win;
const doc={readyState:'complete',body:new El('body'),createElement:n=>new El(n),createElementNS:(ns,n)=>new El(n),addEventListener(){}};
let now=Date.now(),tick;
class Time extends Date{static now(){return now}}
new Function('window','document','location','URLSearchParams','clearInterval','setInterval','Date',source)(win,doc,{search:'?demo-map=1'},class{get(k){return k==='demo-map'?'1':null}},()=>{},f=>{tick=f},Time);
const ok=[];
function check(v,k){if(!v)throw Error(k);ok.push(k)}
check(dict['.world'].children.length===12,'cards');
check(dict['svg'].children.length===12,'links');
check(!dict['section'].hidden,'url opens canvas');
check(!root.innerHTML.includes('launch')&&dict['.launch']===undefined,'no floating launch pill');
check(Object.isFrozen(win.MacroNetMap)&&typeof win.MacroNetMap.open==='function','frozen MacroNetMap');
dict['.world'].children[0].onclick();
check(!dict.aside.hidden,'inspect');
dict['.dismiss'].onclick();
check(dict.aside.hidden,'close details');
const old=dict['.world'].style.transform;
dict['.plus'].onclick();check(old!==dict['.world'].style.transform,'zoom');
const file=JSON.stringify(specimen);
await dict.input.onchange({target:{files:[{size:file.length,text:async()=>file}]}});
check(dict.h1.textContent===specimen.title,'snapshot');
check(dict['svg'].children.length===9,'snapshot edges');
check(dict['.time'].textContent.startsWith('Snapshot'),'no false live');
dict['.world'].children[0].onclick();
let finish;
win.showOpenFilePicker=()=>new Promise(resolve=>{finish=resolve});
const pending=dict['.load'].onclick();
dict['.close'].onclick();check(dict.section.hidden&&dict.h1.textContent==='Beispielnetz','reset');
check(dict['.detail'].children.length===0,'clear details');
let called=false;
finish([{getFile(){called=true;throw Error('obsolete')}}]);
await pending;
check(!called&&dict['.notice'].textContent==='','ignore closed file picker');
win.MacroNetMap.open();
let end;
const late=dict.input.onchange({target:{files:[{size:10,text:()=>new Promise((resolve,reject)=>{end=reject})}]}});
dict['.board'].clientWidth=320;
const wide=JSON.parse(file);
wide.nodes[0].col=19;
await dict.input.onchange({target:{files:[{size:file.length,text:async()=>JSON.stringify(wide)}]}});
end(Error('obsolete'));
await late;
check(dict['.notice'].textContent===''&&dict.h1.textContent===wide.title,'ignore stale failed read');
check(parseInt(dict['.scale'].textContent)===60,'phone fit keeps cards legible (60 %)');
dict['.close'].onclick();
win.MacroNetMap.open();
let updated=1000;
let origin='kubectl-query';
const handle={getFile:async()=>({lastModified:updated,size:5000,text:async()=>JSON.stringify({...wide,observedAt:new Date(updated).toISOString(),source:origin})})};
win.showOpenFilePicker=async()=>[handle];
await dict['.load'].onclick();
check(dict['.time'].textContent.startsWith('Snapshot'),'first observation has no live badge');
updated=now=16000;
await tick();
check(dict['.time'].textContent.startsWith('Live'),'live after a fresh sample');
now=46000;
await tick();
check(dict['.time'].textContent.startsWith('Snapshot'),'stale data loses live badge');
updated=now=47000;origin='import';
await tick();
check(dict['.time'].textContent.startsWith('Import'),'refreshing an imported file is not live');
win.MacroNetMap.close();check(dict.section.hidden,'MacroNetMap.close()');
if(ok.length!==21)throw Error('Missing checks');
});
test('phone controls are 44px touch targets', () => {
  const phone = /@media\(max-width:850px\)\{(.*?)\}\}?'/s.exec(source)?.[1] ?? '';
  for (const selector of ['footer button', '.close']) {
    const rule = new RegExp(`(?:^|\\})${selector.replace('.', '\\.')}\\{([^}]*)\\}`).exec(phone)?.[1] ?? '';
    if (!/min-height:44px/.test(rule) || !/min-width:44px/.test(rule)) throw Error(`${selector} is not a 44px target on phones: ${rule}`);
  }
});
