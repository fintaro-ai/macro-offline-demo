(async function loadOfflineMacro() {
  'use strict';
  const virtual = key => 'macro-offline:/' + key.split('/').map(encodeURIComponent).join('/');
  const suffix = key => '#/'+key.split('/').map(encodeURIComponent).join('/');
  const filePrefix = '/__macro_offline__/';
  const bytes = text => Uint8Array.fromBase64 ? Uint8Array.fromBase64(text) : Uint8Array.from(atob(text), c => c.charCodeAt(0));
  const objectPaths = new Map();
  const object = (part,type,key) => {
    const url = URL.createObjectURL(new Blob([part],{type}))+suffix(key);
    objectPaths.set(url, '/' + key.split('/').map(encodeURIComponent).join('/'));
    return url;
  };
  const payload = document.getElementById('macro-package-code');
  const compressed = bytes(payload.textContent.trim()); payload.remove();
  const unpacked = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
  const pkg = await new Response(unpacked).json();
  const binary = new Map([...document.querySelectorAll('[data-macro-asset]')].map(el=>[decodeURIComponent(el.dataset.macroAsset),el]));
  const imported = new Map(), urls = new Map(), active = new Set();
  function originURL(target,base) {
    let u=base === undefined ? new URL(target) : new URL(target,base);
    let key;
    if(u.protocol==='file:' && u.pathname.startsWith(filePrefix)) key=decodeURIComponent(u.pathname.slice(filePrefix.length));
    if(key && exists(key)) u=new URL(resource(key));
    // Vite selects stylesheet preload links from the original asset pathname.
    // Keep that filename on URL instances while href still points to the Blob.
    if(objectPaths.has(u.href)) Object.defineProperty(u,'pathname',{value:objectPaths.get(u.href)});
    return u;
  }
  globalThis.__macroOfflineURL=originURL;
  function exists(k) {return urls.has(k)||binary.has(k)||Object.hasOwn(pkg.styles,k)||Object.hasOwn(pkg.workers,k)||imported.has(k);}
  // A file next to this page (`new URL('demo-gallery/x.webp', location.href)`):
  // under file:// nothing lies there, but the package holds it.
  const pageDir = new URL('.', location.href);
  function packagedKey(href) {
    let u; try {u=new URL(href,location.href);} catch {return;}
    if(u.protocol!=='file:' || pageDir.protocol!=='file:' || !u.pathname.startsWith(pageDir.pathname)) return;
    const k=decodeURIComponent(u.pathname.slice(pageDir.pathname.length));
    return k && exists(k) ? k : undefined;
  }
  function resource(key) {
    if(urls.has(key)) return urls.get(key);
    if(active.has(key)) throw Error('Cyclic offline worker or stylesheet asset: '+key);
    active.add(key);
    let url;
    try {
      if(binary.has(key)) {
        const node=binary.get(key);
        url=object(bytes(node.textContent.trim()),node.dataset.mime,key);
        node.remove(); binary.delete(key);
      } else if(Object.hasOwn(pkg.styles,key)) {
        const raw=pkg.styles[key].replace(/__MC_ASSET__(.*?)__END__/g,(_,part)=>resource(decodeURIComponent(part)));
        url=object(raw,'text/css',key);
      } else if(Object.hasOwn(pkg.workers,key)) {
        const worker=pkg.workers[key], lookup={};
        // A classic worker under file:// cannot fetch a blob URL either: give it its wasm as a data URL.
        const inline=/(^|\/)(?:psd|ai|fig|pptx|docx|calculation)\.worker[-.]/.test(key);
        for(const ref of worker.refs) if(ref!==key && exists(ref)) {
          const node=inline && ref.endsWith('.wasm') && binary.get(ref);
          lookup[ref]=node ? 'data:application/wasm;base64,'+node.textContent.trim() : resource(ref);
        }
        const boot=';(()=>{const m='+JSON.stringify(lookup)+';globalThis.__macroOfflineURL=(x,b)=>{const u=b===undefined?new URL(x):new URL(x,b);if(u.protocol==="file:"&&u.pathname.startsWith("/__macro_offline__/")){const k=decodeURIComponent(u.pathname.slice(19));if(m[k])return new URL(m[k]);} return u;};})();\n';
        url=object(boot+worker.text,'text/javascript',key);
      } else if(imported.has(key)) return imported.get(key);
      else throw Error('Asset is missing from the offline package: '+key);
      urls.set(key,url); return url;
    } finally {active.delete(key);}
  }
  // fetch() cannot read file: URLs; answer packaged ones (the gallery's
  // manifest, say) from the package before any app module wraps fetch.
  const nativeFetch=globalThis.fetch;
  globalThis.fetch=function(input,init) {
    const href=typeof input==='string'?input:input instanceof URL?input.href:undefined;
    const k=href && packagedKey(href);
    return k ? nativeFetch.call(this,resource(k),init) : nativeFetch.apply(this,arguments);
  };
  const imports={};
  for(const [key,code] of Object.entries(pkg.modules)) {
    const url=object(code,'text/javascript',key);imports[virtual(key)]=url;imported.set(key,url);
  }
  const map=document.createElement('script');map.type='importmap';map.textContent=JSON.stringify({imports});document.head.appendChild(map);
  const pending=[];
  for(const el of document.querySelectorAll('link[data-macro-href]')) {
    const key=decodeURIComponent(el.dataset.macroHref);
    if(el.rel==='stylesheet') pending.push(new Promise((ok,fail)=>{el.addEventListener('load',ok,{once:true});el.addEventListener('error',()=>fail(Error('Offline stylesheet failed: '+key)),{once:true});}));
    el.href=resource(key);delete el.dataset.macroHref;
  }
  // Assets explicitly emitted by Vite occasionally appear as literal DOM paths.
  // Keep navigation paths and external URLs outside the asset lookup.
  function remapElement(node) {
    if(!(node instanceof Element) || !node.matches('img,source,video,audio,track,link[rel="icon"]')) return;
    const attr=node.localName==='link'?'href':'src'; const value=node.getAttribute(attr);
    if(!value) return;
    if(/^file:/i.test(value)) {const k=packagedKey(value); if(k) node.setAttribute(attr,resource(k)); return;}
    if(/^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(value)) return;
    let k=value.split(/[?#]/,1)[0].replace(/^(?:\.\/)+/,'').replace(/^\/(?:app\/)?/,'');
    if(exists(k)) node.setAttribute(attr,resource(k));
  }
  new MutationObserver(records=>{
    for(const r of records) {
      if(r.type==='attributes') remapElement(r.target);
      else for(const el of r.addedNodes) {remapElement(el); if(el.querySelectorAll)for(const nested of el.querySelectorAll('img,source,video,audio,track'))remapElement(nested);}
    }
  }).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['src','href']});
  await Promise.all(pending);
  await import(virtual(pkg.entry));
})().catch(error=>{
  console.error('Macro offline package',error);
  const pane=document.createElement('pre');pane.id='macro-offline-load-error';
  pane.textContent='Macro konnte das lokale Paket nicht starten.\n'+String(error.message||error);
  document.body.appendChild(pane);
});
