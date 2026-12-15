// Optional, read-only infrastructure view. Files stay in memory in this tab.
(() => {
  'use strict';
  if (window !== window.top) return;
  const query = new URLSearchParams(location.search);
  const openOnLoad = query.get('demo-map') === '1';
  const example = {
    title:'Beispielnetz', version:1,
    nodes:[
      ['Browser','Zugriff','Browser',0,0,'ok',2,2,'Geräte'],
      ['VPN','Zugriff','Privates Netz',0,1,'ok',3,4,'Verbindungen'],
      ['Identity','Zugriff','Anmeldung',0,2,'ok',16,20,'Sitzungen'],
      ['Ingress','Routing','Gateway',1,0,'ok',5,5,'Routen'],
      ['Relay','Routing','Live-Verbindung',1,1,'ok',2,2,'Teilnehmer'],
      ['Session','Routing','Sitzungsdienst',1,2,'warn',4,6,'Worker'],
      ['Workspace','Cluster','Arbeitsbereich',2,0,'ok',9,9,'Pods'],
      ['Agents','Cluster','Agenten',2,1,'warn',5,8,'Worker'],
      ['Metrics','Cluster','Monitoring',2,2,'ok',7,7,'Quellen'],
      ['Index','Speicher','Suche',3,0,'ok',31,64,'GB RAM'],
      ['Store','Speicher','Datenbank',3,1,'ok',126,200,'GB belegt'],
      ['Vault','Speicher','Sicherung',3,2,'unknown',null,null,'']
    ].map(([id,group,label,col,row,state,value,max,unit])=>({id,group,label,col,row,state,value,max,unit})),
    links:[['Browser','Ingress'],['VPN','Relay'],['Identity','Session'],['VPN','Ingress'],['Ingress','Workspace'],['Relay','Agents'],['Session','Agents'],['Session','Metrics'],['Workspace','Index'],['Workspace','Store'],['Agents','Store'],['Metrics','Vault']]
  };
  function validate(d) {
    const fail=()=>{throw Error('Ungültiger Snapshot. Das Muster zeigt alle Felder.')};
    const str=(s,max)=>typeof s==='string' && s.length>0&&s.length<=max;
    if(!d||d.version!==1||!str(d.title,48)||!Array.isArray(d.nodes)||!Array.isArray(d.links)||
       !d.nodes.length||d.nodes.length>80||d.links.length>220)fail();
    const ids=new Set(),positions=new Set();
    for(const n of d.nodes){
      if(!n||!str(n.id,48)||ids.has(n.id)||!str(n.group,30)||!str(n.label,36)||
        !['ok','warn','off','unknown'].includes(n.state)||
        ![n.col,n.row].every(x=>Number.isInteger(x)&&x>=0&&x<20)||
        positions.has(n.col+','+n.row)||typeof n.unit!=='string'||n.unit.length>20||
        (n.value!==null&&(!Number.isFinite(n.value)||n.value<0))||
        (n.max!==null&&(!Number.isFinite(n.max)||n.max<=0)))fail();
      ids.add(n.id);positions.add(n.col+','+n.row);
    }
    for(const pair of d.links)if(!Array.isArray(pair)||pair.length!==2||pair[0]===pair[1]||!pair.every(id=>ids.has(id)))fail();
    if(d!==example && (!str(d.observedAt,35)||!/(Z|[+-]\d\d:\d\d)$/.test(d.observedAt)||!Number.isFinite(Date.parse(d.observedAt))||Date.parse(d.observedAt)>Date.now()))fail();
    if(d===example)return d;
    const nodes=d.nodes.map(({id,group,label,col,row,state,value,max,unit})=>({id,group,label,col,row,state,value,max,unit}));
    return {version:1,title:d.title,observedAt:d.observedAt,source:d.source==='kubectl-query'?'kubectl-query':d.source==='import'?'import':'snapshot',nodes,links:d.links.map(([a,b])=>[a,b])};
  }
  function boot(){
    const host=document.createElement('div');
    document.body.append(host);
    const root=host.attachShadow({mode:'closed'});
    root.innerHTML='<style>'+css+'</style>'+template;
    const one=s=>root.querySelector(s);
    const board=one('.board'),world=one('.world'),svg=one('svg'),panel=one('section'),details=one('aside');
    let map=validate(example),zoom=1,tx=0,ty=0,w=0,h=0,selected='',timer,version=0,watching=false;
    const status={ok:'Bereit',warn:'Prüfen',off:'Ausfall',unknown:'Unbekannt'};
    const colors={ok:'#5ae5ca',warn:'#ffbf73',off:'#ff8198',unknown:'#a2b2c8'};
    const accents=['#86b4ff','#5de4c8','#baa5ff','#fac582'];
    const num=x=>x.toLocaleString('de-AT',{maximumFractionDigits:2});
    const metric=n=>n.value===null?'Keine Messung':num(n.value)+(n.max!==null?' / '+num(n.max):'')+' '+n.unit;
    const px=n=>n.col*332+16,py=n=>n.row*193+24;
    function write(el,s){el.textContent=s}
    function tag(parent,kind,s,cls){
      const el=document.createElement(kind);el.className=cls||'';write(el,s);parent.append(el);return el;
    }
    function sync(){
      world.style.transform='translate('+tx+'px,'+ty+'px) scale('+zoom+')';
      board.style.backgroundPosition=tx+'px '+ty+'px';
      write(one('.scale'),Math.round(zoom*100)+'%');
    }
    function fit(){
      if(panel.hidden)return;
      zoom=Math.min(1.45,(board.clientWidth-38)/w,(board.clientHeight-42)/h);
      zoom=Math.max(.01,zoom);
      tx=(board.clientWidth-w*zoom)/2;ty=(board.clientHeight-h*zoom)/2;sync();
    }
    function change(next,x=board.clientWidth/2,y=board.clientHeight/2){
      next=Math.max(.01,Math.min(3,next));tx=x-(x-tx)*next/zoom;ty=y-(y-ty)*next/zoom;zoom=next;sync();
    }
    function focus(id){
      selected=id;
      const n=map.nodes.find(t=>t.id===id);
      details.hidden=!n;
      const near=new Set([id]);
      for(const path of svg.children){
        const on=path.pair.includes(id);
        if(on)path.pair.forEach(t=>near.add(t));
        path.setAttribute('opacity',n&&!on?'.12':'1');
        path.setAttribute('stroke',n&&on?'#63e5ca':'#435b77');
      }
      for(const el of world.querySelectorAll('button')){
        el.style.opacity=n&&!near.has(el.dataset.id)?'.42':'1';
        el.setAttribute('aria-pressed',String(el.dataset.id===id));
      }
      const body=one('.detail');
      body.querySelectorAll('button').forEach(button=>{button.onclick=null;});
      body.replaceChildren();
      if(!n){selected='';return;}
      tag(body,'small',n.group);tag(body,'h2',n.label);tag(body,'strong',status[n.state]).style.color=colors[n.state];
      tag(body,'p',metric(n));tag(body,'small','Verknüpfungen');
      for(const peer of map.nodes.filter(t=>t.id!==id&&near.has(t.id))){
        const button=tag(body,'button',peer.label,'peer');
        button.onclick=()=>{focus(peer.id);center(peer);};
      }
      if(near.size===1)tag(body,'p','Keine Verbindung eingetragen.');
    }
    function center(n){
      // Center the entire card in the space left by the detail sheet.
      const mobile=window.matchMedia('(max-width:850px)').matches;
      const width=board.clientWidth-(mobile?0:details.offsetWidth+14);
      const height=board.clientHeight-(mobile?details.offsetHeight+6:0);
      zoom=Math.max(.01,Math.min(1.45,Math.max(1,zoom),(width-16)/238,(height-16)/128));
      tx=width/2-(px(n)+119)*zoom;
      ty=height/2-(py(n)+64)*zoom;
      sync();
    }
    function stamp() {
      const t=one('.time');
      if(map===example){write(t,'Beispieldaten');t.style.color='#f5cb91';return;}
      const age=Date.now()-Date.parse(map.observedAt);
      const live=watching&&map.source==='kubectl-query'&&age>=0&&age<30000;
      t.style.color=live?'#5ae5ca':'#f5cb91';
      write(t,(live?'Live · ':map.source==='import'?'Import · ':'Snapshot · ')+new Date(map.observedAt).toLocaleString('de-AT'));
    }
    function draw(reset=true){
      svg.replaceChildren();
      world.querySelectorAll('button').forEach(t=>{t.onclick=null;t.remove();});
      w=Math.max(...map.nodes.map(px))+259;h=Math.max(...map.nodes.map(py))+154;
      world.style.width=w+'px';world.style.height=h+'px';
      svg.setAttribute('width',w);svg.setAttribute('height',h);
      const byId=new Map(map.nodes.map(n=>[n.id,n]));
      for(const pair of map.links){
        const [a,b]=pair.map(k=>byId.get(k));
        const forward=a.col<=b.col;
        const x1=px(a)+(forward?238:0),x2=px(b)+(forward?0:238);
        const y1=py(a)+64,y2=py(b)+64;
        const p=document.createElementNS('http://www.w3.org/2000/svg','path');
        const segment=a.col===b.col?'M'+(px(a)+119)+' '+y1+' V'+y2:
          'M'+x1+' '+y1+' C'+((x1+x2)/2)+' '+y1+' '+((x1+x2)/2)+' '+y2+' '+x2+' '+y2;
        p.setAttribute('d',segment);
        p.pair=pair;svg.append(p);
      }
      for(const n of map.nodes){
        const b=tag(world,'button','','card');
        b.style.left=px(n)+'px';b.style.top=py(n)+'px';b.dataset.id=n.id;b.title=n.label+' · '+status[n.state];
        b.style.setProperty('--color',accents[n.col%4]);
        const head=tag(b,'span','','head');
        tag(head,'small',n.group);tag(head,'i','● '+status[n.state]).style.color=colors[n.state];
        tag(b,'b',n.label);tag(b,'span',metric(n),'value');
        if(n.max!==null&&n.value!==null){const bar=tag(b,'span','','bar');tag(bar,'em','').style.width=Math.min(100,n.value*100/n.max)+'%';}
        b.onclick=()=>focus(n.id===selected?'':n.id);
      }
      write(one('h1'),map.title);stamp();
      write(one('.count'),map.nodes.length+' Systeme   /   '+map.links.length+' Verbindungen');
      const stats=one('.stats');stats.replaceChildren();
      for(const state of Object.keys(status)){
        const n=map.nodes.filter(t=>t.state===state).length;
        if(n)tag(stats,'span',n+' '+status[state]).style.color=colors[state];
      }
      focus(selected);
      if(reset)fit();
    }
    function end(){
      version++;watching=false;clearInterval(timer);stamp();
    }
    async function read(file,seq,reset){
      if(file.size>256000)throw Error('Datei zu groß. Maximum 250 KB.');
      const data=validate(JSON.parse(await file.text()));
      if(seq!==version)return;
      if(reset)selected='';
      map=data;draw(reset);write(one('.notice'),'');
    }
    function error(e){
      end();write(one('.notice'),e instanceof SyntaxError?'JSON konnte nicht gelesen werden.':e.message||'Datei nicht verfügbar.');
    }
    one('input').onchange=async e=>{
      const file=e.target.files[0];e.target.value='';if(!file||panel.hidden)return;end();const seq=version;
      try{await read(file,seq,true);}catch(e){if(seq===version)error(e)}
    };
    one('.load').onclick=async()=>{
      if(!window.showOpenFilePicker){one('input').click();return;}
      let seq=version;
      try{
        const [handle]=await window.showOpenFilePicker({types:[{description:'Snapshot',accept:{'application/json':['.json']}}]});
        if(seq!==version||panel.hidden)return;
        end();seq=version;const file=await handle.getFile();
        if(seq!==version)return;
        await read(file,seq,true);if(seq!==version)return;
        let modified=file.lastModified,busy=false;
        timer=setInterval(async()=>{
          if(busy||document.hidden||panel.hidden||seq!==version)return;
          busy=true;
          try{
            const next=await handle.getFile();
            if(seq!==version)return;
            if(next.lastModified!==modified){
              const prev=map.observedAt;
              await read(next,seq,false);if(seq!==version)return;
              watching=Date.parse(map.observedAt)>Date.parse(prev);modified=next.lastModified;
            }
            stamp();
          }catch(e){if(seq===version)error(e)}finally{busy=false}
        },5000);
      }catch(e){if(seq===version&&e.name!=='AbortError')error(e)}
    };
    one('.sample').onclick=()=>{
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([JSON.stringify({...example,observedAt:new Date().toISOString()},null,2)],{type:'application/json'}));
      link.download='demo-snapshot.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
    };
    const points=new Map();let moved=false;
    board.onpointerdown=e=>{
      if(!points.size)moved=false;
      points.set(e.pointerId,[e.clientX,e.clientY]);
    };
    board.onpointermove=e=>{
      const a=points.get(e.pointerId);if(!a)return;
      const dx=e.clientX-a[0],dy=e.clientY-a[1];
      if(!moved&&Math.hypot(dx,dy)<4)return;
      moved=true;board.setPointerCapture(e.pointerId);
      if(points.size===2){
        const p=[...points.entries()].find(([id])=>id!==e.pointerId)[1];
        const old=Math.hypot(a[0]-p[0],a[1]-p[1]),r=board.getBoundingClientRect();
        if(old>8)change(zoom*Math.hypot(e.clientX-p[0],e.clientY-p[1])/old,p[0]-r.left,p[1]-r.top);
      }else{tx+=dx;ty+=dy;sync();}
      points.set(e.pointerId,[e.clientX,e.clientY]);
    };
    board.onpointerup=board.onpointercancel=board.onlostpointercapture=e=>points.delete(e.pointerId);
    board.addEventListener('click',e=>{if(moved&&e.detail){e.stopPropagation();moved=false;}else if(!e.target.closest('button'))focus('')},true);
    board.addEventListener('wheel',e=>{e.preventDefault();const r=board.getBoundingClientRect();change(zoom*Math.exp(-e.deltaY*.0017),e.clientX-r.left,e.clientY-r.top)},{passive:false});
    one('.plus').onclick=()=>change(zoom*1.25);
    one('.minus').onclick=()=>change(zoom*.8);
    one('.fit').onclick=fit;one('.dismiss').onclick=()=>focus('');
    function show(){
      panel.hidden=false;one('.launch').hidden=true;draw();one('.close').focus();
    }
    function hide(){
      end();points.clear();moved=false;panel.hidden=true;one('.launch').hidden=false;map=example;selected='';draw(false);write(one('.notice'),'');
    }
    one('.close').onclick=hide;one('.launch').onclick=show;
    panel.onkeydown=e=>{
      e.stopPropagation();
      if(e.key==='Escape'){if(selected)focus('');else hide();}
      if(e.key==='+'||e.key==='=')change(zoom*1.25);
      if(e.key==='-')change(zoom*.8);
      if(e.key==='0')fit();
    };
    window.addEventListener('resize',fit);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!panel.hidden)stamp();});
    if(openOnLoad)show();
  }
  const template='<button class="launch" title="Infrastrukturkarte öffnen">◇ &nbsp; Netzplan</button><section hidden aria-label="Infrastrukturkarte"><header><div><h1></h1><div class="count"></div></div><div class="stats"></div><span class="time"></span><button class="close" aria-label="Karte schließen">✕</button></header><main><div class="board"><div class="world"><svg fill="none" stroke-width="2.5"></svg></div></div><aside hidden><button class="dismiss" aria-label="Details schließen">×</button><div class="detail"></div></aside><div role="status" class="notice"></div></main><footer><div><button class="minus" aria-label="Verkleinern">−</button><button class="fit" title="Alles einpassen"><span class="scale"></span> · Einpassen</button><button class="plus" aria-label="Vergrößern">+</button></div><small>Datei bleibt auf diesem Gerät. Aktualisierung je nach Browser alle 5 s.</small><div><button class="sample">Muster</button><button class="load">JSON öffnen</button></div><input hidden type="file" accept=".json,application/json"></footer></section>';
  const css=':host{color-scheme:dark;font:14px/1.35 system-ui;color:#ecf3ff;text-align:left}*{box-sizing:border-box}[hidden]{display:none!important}button{font:inherit;border:1px solid #334964;border-radius:9px;color:inherit;background:#182a42;cursor:pointer;padding:9px 13px}button:hover,button:focus-visible{border-color:#85eadf;outline:none}.launch{position:fixed;left:14px;bottom:68px;z-index:2147482000;box-shadow:0 6px 24px #0003;font-weight:600;font-size:13px}section{display:flex;flex-direction:column;position:fixed;inset:0;background:#0b1524;z-index:2147482500}header,footer,.head,.stats,footer div{display:flex;gap:12px;align-items:center}header,footer{padding:16px 22px;justify-content:space-between;border-bottom:1px solid #253a52}footer{border-top:1px solid #253a52;border-bottom:0}footer div{gap:6px}h1{font-size:21px;line-height:1.2;letter-spacing:-.03em;margin:0 0 3px}.count,small{color:#9db0c9;font-size:12px}.time,.stats{font-size:13px}.stats{margin:auto;gap:20px}.time{max-width:230px}.close{font-size:18px}.load{background:#83ebd4;color:#082524;font-weight:650}main{flex:1;position:relative;overflow:hidden}.board{height:100%;width:100%;touch-action:none;cursor:grab;background:radial-gradient(#253750 1px, transparent 1px) 0 0/22px 22px,radial-gradient(ellipse at 48% 49%,#152a46 0%,#0a1422 78%)}.board:active{cursor:grabbing}.world{transform-origin:0 0;position:relative;user-select:none}.card{width:238px;height:128px;border-radius:14px;text-align:left;position:absolute;display:flex;flex-direction:column;gap:7px;box-shadow:0 8px 26px #050c1966;padding:14px 16px;background:linear-gradient(125deg,#203752,#122138);border-color:#3a506b}.head{width:100%;justify-content:space-between;gap:4px}.head small,.card b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}.head small{color:var(--color);letter-spacing:.07em;text-transform:uppercase;font-size:11px}.head i{white-space:nowrap;font:11px system-ui}.card b{font-size:19px;letter-spacing:-.02em}.bar{height:4px;background:#3a4e69;width:100%;border-radius:8px;overflow:hidden;position:absolute;bottom:13px;width:calc(100% - 32px)}em{display:block;height:4px;background:var(--color)}.card[aria-pressed=true]{border-color:#77efd9;box-shadow:0 0 0 4px #5be3ca25}.value{font-size:13px;color:#bed1e9}aside{background:#14263bf7;position:absolute;top:14px;right:14px;width:min(290px,93%);max-height:90%;overflow:auto;border:1px solid #415a76;box-shadow:0 12px 64px #01081166;border-radius:18px;padding:22px;overflow-wrap:anywhere}.dismiss{float:right;padding:2px 9px;font-size:21px}.peer{width:100%;margin-top:7px;text-align:left}.notice:not(:empty){position:absolute;left:12px;bottom:8px;background:#4b352a;padding:14px;border-radius:8px}.detail h2{margin:10px 0}.detail p{margin:10px 0 22px}@media(max-width:850px){footer small,.stats{display:none}header,footer{padding:10px;gap:7px}footer button{padding:8px 7px;font-size:12px}h1{font-size:16px}.time{font-size:11px;max-width:108px}footer{flex-wrap:wrap}.close{padding:8px}.launch{bottom:108px}aside{top:auto;bottom:6px;max-height:45%}}';
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();