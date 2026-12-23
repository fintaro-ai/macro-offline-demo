'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const {createRequire} = require('node:module');
const dist = path.resolve(process.argv[2] || '');
const output = path.resolve(process.argv[3] || '');
if (!process.argv[3] || !fs.existsSync(path.join(dist, 'index.html'))) throw Error('Usage: node pack.cjs DIST OUTPUT.html [--dashboard-builder]');
const load = createRequire(path.join(process.env.MACRO_DEPS || path.resolve(dist, '../web-build'), 'package.json'));
const lexer = load('es-module-lexer');
const acorn = load('acorn');
const esbuild = load('esbuild');
const virtual = key => 'macro-offline:/' + key.split('/').map(encodeURIComponent).join('/');
const baseURL = key => 'file:///__macro_offline__/' + key.split('/').map(encodeURIComponent).join('/');
const all = new Map();
const modules = {};
const workers = {};
const styles = {};
const missing = new Set();
function list(dir) {
  for (const ent of fs.readdirSync(dir, {withFileTypes:true})) {
    const f = path.join(dir, ent.name);
    if (ent.isDirectory()) list(f);
    else if (ent.isFile() && !ent.name.endsWith('.map')) all.set(path.relative(dist, f).split(path.sep).join('/'), f);
  }
}
list(dist);
function asset(base, ref) {
  if (!ref || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref)) return null;
  const name = ref.split(/[?#]/, 1)[0];
  const k = path.posix.normalize(name.startsWith('/') ? name.replace(/^\/(?:app\/)?/, '') : path.posix.join(path.posix.dirname(base), name));
  return all.has(k) ? k : null;
}
function literal(n) {
  if(n?.type === 'Literal' && typeof n.value === 'string') return n.value;
  if(n?.type === 'TemplateLiteral' && n.expressions.length === 0) return n.quasis[0].value.cooked;
}
function visit(root, fn) {
  const pending=[root];
  while(pending.length) {
    const n=pending.pop(); if(!n || typeof n!=='object') continue;
    if(n.type) fn(n);
    for(const v of Object.values(n)) {
      if(Array.isArray(v)) {for(const z of v) if(z && typeof z==='object') pending.push(z);}
      else if(v && typeof v==='object' && v.type) pending.push(v);
    }
  }
}
const pdfWorker = key => /(^|\/)(?:pdfjs-worker|(?:psd|ai|fig|pptx|docx|calculation)\.worker)[-.].*\.js$/.test(key);
const innerURL = n => { while(n?.type==='MemberExpression') n=n.object; if(n?.type==='NewExpression' && n.callee?.name==='URL') { const deeper=innerURL(n.arguments[0]); return deeper || n; } return null; };
function transform(key, main, refs) {
  let text = fs.readFileSync(all.get(key), 'utf8').replace(/^\s*\/\/[#@]\s*sourceMappingURL=.*$/gm,'');
  // Under file:// a worker cannot import its engine from a blob URL: bundle it in.
  if(!main && pdfWorker(key)) {
    const glue=text.match(/assets\/\w+_engine-[\w-]+\.js/)?.[0];
    if(glue) {
      const before=text;
      text=text.replace(/import\(\s*\/\*\s*@vite-ignore\s*\*\/\s*(?:new URL\(new URL\(`[^`]+`,import\.meta\.url\)\.href,``\+import\.meta\.url\)\.href|\w+\.href)\)/, 'import('+JSON.stringify('./'+glue)+')');
      if(text===before) throw Error('Engine import not found in '+key);
    }
  }
  const [imports] = lexer.parse(text);
  const edits=[];
  for (const i of imports) {
    if(i.d===-2) {
      if(text.slice(i.e,i.e+4)==='.url') edits.push([i.s,i.e+4,JSON.stringify(baseURL(key))]);
      continue;
    }
    const ref=i.n || (i.d>=0 && /^`\.\.?\/[a-zA-Z0-9._/-]+`$/.test(text.slice(i.s,i.e)) ? text.slice(i.s+1,i.e-1) : null);
    if(!ref || !main) continue;
    const target=asset(key,ref);
    if(!target) {
      if(ref.startsWith('.')) missing.add(key+' -> '+ref);
      continue;
    }
    edits.push([i.s,i.e,i.d===-1 ? virtual(target) : JSON.stringify(virtual(target))]);
  }
  if(/\bnew\s+URL\s*\(/.test(text)) {
    const tree=acorn.parse(text,{ecmaVersion:'latest',sourceType:'module',allowHashBang:true});
    visit(tree,n=>{
      // In a local file, Chromium can reject the module worker at its blob
      // URL. The PDF worker is bundled as a self-contained classic script.
      if(n.type==='NewExpression' && n.callee?.name==='Worker') {
        const [src, options] = n.arguments;
        const url = innerURL(src);
        if(url?.type==='NewExpression' && url.callee?.name==='URL' &&
           pdfWorker(asset(key,literal(url.arguments[0])) || '')) {
          const type = options?.properties?.find(p =>
            (p.key?.name ?? literal(p.key))==='type'
          )?.value;
          if(literal(type)==='module') edits.push([type.start,type.end,'"classic"']);
        }
      }
      if(n.type!=='NewExpression' || n.callee?.type!=='Identifier' || n.callee.name!=='URL') return;
      edits.push([n.start,n.callee.end,'globalThis.__macroOfflineURL']);
      const ref=literal(n.arguments[0]); const target=asset(key,ref);
      if(target) refs.add(target);
      else if(ref && /\bwasm\/.+\.(js|wasm)$/.test(ref)) missing.add(key+' -> '+ref);
    });
  }
  for(const [s,e,v] of edits.sort((a,b)=>b[0]-a[0])) text=text.slice(0,s)+v+text.slice(e);
  return text;
}
const mime = {'.wasm':'application/wasm','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.mp4':'video/mp4','.mp3':'audio/mpeg','.wav':'audio/wav','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.ico':'image/x-icon','.json':'application/json','.html':'text/html'};
(async()=>{
 await lexer.init;
 const workerRefs=new Set();
 for(const [key,file] of all) {
   if(key==='demo-live/client.js') continue;
   if(key.endsWith('.js')) {
     const refs=new Set();
     modules[key]=transform(key,true,refs);
     if(/worker[-.]/i.test(path.posix.basename(key))) workerRefs.add(key);
     for(const ref of refs) if(ref.endsWith('.js')) workerRefs.add(ref);
   } else if(key.endsWith('.css')) {
     const css=fs.readFileSync(file,'utf8').replace(/\/\*# sourceMappingURL=.*?\*\//gs,'');
     styles[key]=css.replace(/url\(\s*(["']?)([^)'"]+)\1\s*\)/g,(orig,q,r)=>{
       const found=asset(key,r.trim());return found?'url("__MC_ASSET__'+encodeURIComponent(found)+'__END__")':orig;
     });
   }
 }
 for (const entry of workerRefs) {
   const refs=new Set();
   const result=await esbuild.build({absWorkingDir:dist,entryPoints:[all.get(entry)],bundle:true,format:pdfWorker(entry)?'iife':'esm',target:'esnext',platform:'browser',write:false,legalComments:'none',minifyWhitespace:true,
     plugins:[{name:'offline-worker-urls',setup(build){build.onLoad({filter:/\.js$/},args=>{
       const key=path.relative(dist,args.path).split(path.sep).join('/');
       if(!all.has(key)) return;
       return {contents:transform(key,false,refs),loader:'js',resolveDir:path.dirname(args.path)};
     });}}]});
   workers[entry]={text:result.outputFiles[0].text,refs:[...refs]};
   for(const r of refs) if(r.endsWith('.js')) workerRefs.add(r);
 }
 let html=fs.readFileSync(all.get('index.html'),'utf8');
 // Only the opt-in Finance package defaults to the branded, signed-in demo.
 if(process.env.MACRO_FINANCE_DEMO==='1'){
   const start=`<script>
   if (!location.hash && !location.search) {
     const next = new URL(location.href);
     next.search = '?demo-preset=minimal&demo-clean&demo-brand=fintaro-workspace';
     next.hash = '/mail/3e3e812f-8166-505a-9041-fb3b167c73ff';
     try { history.replaceState(history.state, '', next.href); }
     catch { location.replace(next.href); }
   }
   </script>`;
   html=html.replace('</head>',start+'\n</head>');
 }
 // Only the optional builder download starts with a draft. Preserve deep links.
 if (process.argv.slice(4).includes('--dashboard-builder')) {
   const query = '?demo-dashboard-builder=1&demo-locale=de&workspace-shell=off&demo-tools&demo-clean&demo-hide=view-tours#/agents';
   const launch = '<script>if(!location.hash&&!location.search){history.replaceState(history.state,"",' + JSON.stringify(query) + ')}<\/script>';
   if (!/<head\b[^>]*>/i.test(html)) throw Error('Builder package needs an HTML head');
   html=html.replace(/<head\b[^>]*>/i, tag=>tag+launch);
 }
 // Load the live transport ahead of the app, as on Pages, without fetching adjacent files.
 html=html.replace(/<script data-demo-live src="\.\/(demo-live\/client\.js)"><\/script>/g,(_,key)=>{
   const source=fs.readFileSync(all.get(key),'utf8').replace(/<\/script/gi,'<\\/script');
   return '<script>'+source+'</script>';
 });
 if(/data-demo-live src=/.test(html)) throw Error('A demo-live script tag was not inlined: '+html.match(/<script data-demo-live[^>]*>/)[0]);
 const entry=html.match(/<script\b(?=[^>]*type=["']module["'])(?=[^>]*src=["']([^"']+)["'])[^>]*>[\s\S]*?<\/script>/i)?.[1];
 if(!entry || !asset('index.html',entry)) throw Error('No actual Vite entry in index.html');
 html=html.replace(/<script\b(?=[^>]*type=["']module["'])(?=[^>]*src=)[^>]*>[\s\S]*?<\/script>/gi,'');
 html=html.replace(/<link\b[^>]*>/gi,tag=>{
   // All resources are in this file. Preloads run before blob URLs exist.
   if(/rel=["'](?:module)?preload["']/i.test(tag)) return '';
   const match=tag.match(/\bhref=(["'])(.*?)\1/i);if(!match) return tag;
   const key=asset('index.html',match[2]);if(!key) return tag;
   return tag.replace(match[0],'data-macro-href="'+encodeURIComponent(key)+'"').replace(/\bcrossorigin(?:=["'][^"']*["'])?/ig,'');
 });
 const runtime=fs.readFileSync(path.join(__dirname,'boot.js'),'utf8');
 const manifest={entry:asset('index.html',entry),modules,workers,styles};
 const gz=zlib.gzipSync(Buffer.from(JSON.stringify(manifest)),{level:6});
 const footer='\n</body></html>\n';
 html=html.replace(/<\/body>[\s\S]*?<\/html>\s*$/i,'');
 const temp=output+'.partial-'+process.pid;const fd=fs.openSync(temp,'wx',0o600);
 const put=s=>fs.writeFileSync(fd,s);
 try{
   put(html);put('<script id="macro-package-code" type="application/octet-stream">'+gz.toString('base64')+'</script>\n');
   for(const [key,file] of all) {
     if(key.endsWith('.js')||key.endsWith('.css')||key==='index.html') continue;
     const m=mime[path.extname(key)]||'application/octet-stream';
     put('<script type="application/octet-stream" data-macro-asset="'+encodeURIComponent(key)+'" data-mime="'+m+'">');
     put(fs.readFileSync(file).toString('base64'));put('</script>\n');
   }
   put('<script>'+runtime.replace(/<\/script/gi,'<\\/script')+'</script>'+footer);
 } finally{fs.closeSync(fd);}
 fs.renameSync(temp,output);
 const report={input:dist,entry:manifest.entry,modules:Object.keys(modules).length,workerEntries:Object.keys(workers).length,styles:Object.keys(styles).length,resources:all.size,bytes:fs.statSync(output).size,unresolved:[...missing].sort()};
 fs.writeFileSync(output+'.report.json',JSON.stringify(report,null,2)+'\n'); console.log(JSON.stringify({...report,unresolved:report.unresolved.length}));
})().catch(e=>{console.error(e.stack);process.exitCode=1;});

