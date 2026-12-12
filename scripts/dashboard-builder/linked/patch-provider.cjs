'use strict';
// Run from macro/apps/web. Only the two relevant assets are written to the
// copy. Existing edits outside our marked provider and the allowlist survive.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const cwd = process.cwd();
const esbuild = require('node:module').createRequire(path.join(cwd, 'package.json'))('esbuild');
const published = fs.realpathSync(process.env.MACRO_DEMO_FRONTEND);
const source = fs.realpathSync(path.resolve(cwd,'../..'));
const ai = 'ai-agents-routines-search-D-4vR0zQ.js';
const routes = 'startup-app-3-Ocx2BRA2.js';
const runtime = 'startup-app-1-HAxbtWtv.js';
const target = process.argv[2] && path.resolve(process.argv[2]);
assert(target, 'Usage: node patch-provider.cjs <copy-dir>');
function checkTarget(dir) {
  for (const root of [source,published])
    assert(dir!==root && !dir.startsWith(root+path.sep), 'Refusing source paths: '+dir);
}
checkTarget(target);
const read = f => fs.readFileSync(f,'utf8');
const readAsset = name => read(fs.existsSync(path.join(target,name)) ? path.join(target,name) : path.join(published,name));
const start = '/* macro-dashboard-provider:start */';
const end = '/* macro-dashboard-provider:end */';
const routeSource = read('src/routes/routes.ts');
assert(/const LEGACY_TYPES_OPEN_TO_AGENTS = \[\s*\.\.\.\(DEMO_MODE \? \['artifact'\] : \[\]\)/.test(routeSource),'Source does not opt in to artifact navigation');
const host = readAsset(runtime);
const exportsList = host.slice(host.lastIndexOf('export{'));
assert(host.includes('function Es(){if(!Ts)throw Error(') && exportsList.includes('Es as ya,'),'getDemoStore export mismatch');
assert(host.includes('async function hu(e){let t=new URL(e.url)') && exportsList.includes('hu as xi,'),'handleDemoRequest export mismatch');
const aiBody = readAsset(ai);
assert(aiBody.includes('globalThis.__MACRO_DEMO_AI__={registerAiProvider:t,') && aiBody.includes('n as t,u as n}from"./provider-L5FSjrLO.js"'),'No matching provider registry');
const routerBody = readAsset(routes);
const q = String.fromCharCode(96);
const prefix = 'navigableByAgent:!0},PC='+q;
const oldList = prefix+'md.pdf.code.image.canvas.spreadsheet.';
const newList = prefix+'artifact.md.pdf.code.image.canvas.spreadsheet.';
assert(routerBody.includes('navigableByAgent:{params:{type:PC}}'),'Missing agent type gate');
const routerPatched = routerBody.replace(oldList,newList);
assert.equal(routerPatched.split(newList).length,2,'Ambiguous or missing route list');
const replaceAsset = (name, data) => {
  const dst = path.join(target,name);
  if (fs.existsSync(dst) && read(dst) === data) return;
  const tmp = dst+'.provider-'+process.pid;
  fs.writeFileSync(tmp,data,{flag:'wx'});
  fs.renameSync(tmp,dst);
};
async function main(){
  const result = await esbuild.build({
    absWorkingDir:cwd, bundle:true, write:false, platform:'browser',format:'iife',
    minify:true,target:'es2022',define:{'import.meta.env.VITE_DEMO_MODE':'"true"'},
    stdin:{contents:"import { DASHBOARD_PROVIDER } from './src/demo/handlers/ai-agents-routines-search/ai/dashboard.ts';globalThis.__MACRO_DEMO_AI__.registerAiProvider(DASHBOARD_PROVIDER);",resolveDir:cwd,loader:'ts'},
    plugins:[{name:'native-demo-runtime',setup(build){
      build.onResolve({filter:/^\.\.\/\.\.\/\.\.\/(runtime\/router|store\/current)$/},args=>({path:args.path,namespace:'host'}));
      build.onLoad({filter:/.*/,namespace:'host'},args=>({contents:args.path.endsWith('/router')
         ? 'export const handleDemoRequest=__dashboardNativeRequest;'
         : 'export const getDemoStore=__dashboardNativeStore;'}));
    }}]
  });
  const provider = result.outputFiles[0].text;
  assert(provider.includes('__dashboardNativeRequest') && provider.includes('__dashboardNativeStore'),'Native host bridges unresolved');
  // Exercise the generated provider in memory without loading any application
  // code or reaching out to a server. Real routes are supplied by the DSS asset.
  let registered, current;
  const store = {session:{signedIn:true,userId:'viewer'}};
  const calls = [];
  const request = async r => {
    assert.equal(r.url,'https://demo.invalid/dss/my-dashboards');
    assert.equal(r.headers.get('x-dashboard-viewer'),'viewer');
    calls.push(r.method);
    if(r.method==='GET') return Response.json({dashboards:current?[current]:[]});
    const body=await r.json();
    if(current) assert.equal(body.expectedVersion,current.version);
    current={...body,id:'12345678-1234-4567-89ab-000000000001',version:(current?.version||0)+1};
    return Response.json(current);
  };
  vm.runInNewContext(provider,{Request,Response,URL,TextEncoder,TextDecoder,console,
    __dashboardNativeStore:()=>store,__dashboardNativeRequest:request,
    __MACRO_DEMO_AI__:{registerAiProvider:p=>{registered=p;}}});
  assert.equal(registered.id,'dashboard-artifacts');
  assert(registered.priority>10);
  const answer=(prompt,history=[])=>registered.answer({prompt,text:prompt,locale:'de',mentions:[],history,store,viewerId:'viewer',signal:new AbortController().signal});
  const first=await answer('Erstelle das Dashboard „Standortvergleich“ mit Stornos pro Monat, Montagsvergleich.');
  assert.equal(first[0].path,'/artifact/'+current?.id);
  assert.deepEqual(current.blocks,['stornos','montage']);
  const history=[{role:'assistant',text:first[1].text}];
  await answer('Ergänze Cashflow',history);
  assert.deepEqual(current.blocks,['stornos','montage','cashflow']);
  assert.equal(current.version,2);
  assert.equal(await answer('Kannst du Cashflow entfernen?',history),undefined);
  assert.deepEqual(calls,['GET','POST','GET','POST']);
  const injection = start+'\nimport {ya as __dashboardNativeStore,xi as __dashboardNativeRequest} from "./'+runtime+'";\n'+provider+end;
  const hasPatch=aiBody.includes(start);
  assert.equal(hasPatch,aiBody.includes(end),'Corrupt patch markers');
  const patchedAI = hasPatch ? aiBody.slice(0,aiBody.indexOf(start))+injection+aiBody.slice(aiBody.indexOf(end)+end.length) : aiBody+'\n'+injection+'\n';
  assert.equal(patchedAI.split(start).length,2);
  await esbuild.transform(patchedAI,{loader:'js',format:'esm',target:'esnext'});
  if(!process.env.PATCH_PROVIDER_CHECK){
    fs.mkdirSync(target,{recursive:true});
    checkTarget(fs.realpathSync(target));
    replaceAsset(routes,routerPatched);
    replaceAsset(ai,patchedAI);
  }
  console.log(JSON.stringify({target,checkOnly:!!process.env.PATCH_PROVIDER_CHECK,providerBytes:Buffer.byteLength(provider),id:registered.id,priority:registered.priority,smoke:'mocked store + mocked DSS: create / update / question OK',assets:[ai,routes]}));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
