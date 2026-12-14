'use strict';
// Run from macro/apps/web. The caller owns the target tree; this replaces
// only its documents-editors chunk. Pinned to gh-pages 7e9d863c (e348c65f).
const path = require('node:path');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { createRequire } = require('node:module');
const cwd = process.cwd();
const web = createRequire(path.join(cwd, 'package.json'));
const esbuild = web('esbuild');
const acorn = web('acorn');
const published = fs.realpathSync(process.env.MACRO_DEMO_FRONTEND);
const chunk = 'documents-editors-Cdu2Z7oy.js';
const drive = 'model-BmI0pEGr.js';
const entry = 'src/demo/handlers/documents-editors/dss/artifacts.ts';
function readPinned(name, sha) {
  const bytes = fs.readFileSync(path.join(published,name));
  if (createHash('sha256').update(bytes).digest('hex') !== sha)
    throw Error('Unsupported published chunk: '+name);
  return bytes.toString('utf8');
}
const original = readPinned(chunk,'951bf14389086b240d7dbcea1f86fa67fdef493fe1b2ec3710912fed972acc77');
readPinned(drive,'69c8506b6c33ea210e14100e90c561b3c6d3e1f54aff426e7141298965224210');
if (!process.argv[2]) throw Error('Pass the staging directory as argv[2].');
fs.mkdirSync(process.argv[2],{recursive:true});
const target = fs.realpathSync(process.argv[2]);
for (const protectedTree of [published,path.resolve(cwd,'../..')]) {
  if (target === protectedTree || target.startsWith(protectedTree+path.sep))
    throw Error('Destination must be outside published and macro');
}
const filename = path.join(target,chunk);
const start = original.indexOf('var it={id:`pipeline`,path:`pipeline.html`,');
const end = original.indexOf('var gt=50;function H(e){return e.table(x.messages)}',start);
if (start < 0 || end <= start || (original.slice(start,end).match(/\/artifacts\/:id/g)||[]).length !== 5)
  throw Error('Missing native DSS handler boundary');
const bindings = new Map([
  ['../../../runtime/reply',['json','status']],
  ['../../../runtime/ws/gateway',['emitGateway']],
  ['../../../store/ids',['ids']],
  ['../../storage-drive-projects/model',['documentsTable','NO_SHARING']],
  ['../model',['findDocument']],
  ['../routes',['docRoutes']],
]);
const runtime = '__macroDssRuntime2487';
async function build() {
  const result = await esbuild.build({
    absWorkingDir: cwd,
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    legalComments:'inline',
    metafile: true,
    plugins:[{
      name:'existing-demo-runtime',
      setup(build) {
        build.onResolve({filter: /^\./}, args => {
          if (path.basename(args.resolveDir) !== 'dss' || !bindings.has(args.path)) return;
          return {path:args.path,namespace:'demo-runtime'};
        });
        build.onLoad({filter:/.*/,namespace:'demo-runtime'},args=>({
          contents:bindings.get(args.path).map(k=>'export const '+k+' = '+runtime+'.'+k+';').join('\n')
        }));
      }
    }]
  });
  const js = result.outputFiles[0].text;
  if (!js.includes('/my-dashboards') || !js.includes('artifact_published') || !js.includes('/artifacts/:id/view_url'))
    throw Error('DSS handlers missing in bundle');
  // c = docRoutes from content, b = findDocument from model-uLVLLWN6.
  // Existing startup-app-1 imports provide json/status/ids/gateway.
  const wrapper = [
    ';import{l as __driveTable2487,n as __noSharing2487}from"./'+drive+'";',
    '{const '+runtime+'={docRoutes:c,findDocument:b,ids:ie,json:m,status:p,emitGateway:le,documentsTable:__driveTable2487,NO_SHARING:__noSharing2487};',
    js,
    '}\n',
  ].join('\n');
  const patched = original.slice(0,start)+wrapper+original.slice(end);
  acorn.parse(patched,{ecmaVersion:'latest',sourceType:'module'});
  // Rename rather than write through a possible staging-tree hard link.
  const temporary = filename+'.'+process.pid+'.tmp';
  fs.writeFileSync(temporary, patched, {flag:'wx'});
  fs.renameSync(temporary,filename);
  console.log(JSON.stringify({
    filename, bytes:Buffer.byteLength(patched),
    sha256:createHash('sha256').update(patched).digest('hex'),
    inputs:Object.keys(result.metafile.inputs).filter(k=>k.startsWith('src/'))
  }));
}
build().catch(e=>{console.error(e.message);process.exitCode=1;});
