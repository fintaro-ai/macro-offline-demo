// Integrate a Solid view with the exact native modules in the public offline build.
// Pinned to gh-pages 7e9d863c7cebb2f4215040256ba1f912a2232e73, based on e348c65fb8.
const fs = require('node:fs');
const path = require('node:path');
if (!process.argv[2] || !process.argv[3] || !process.env.MACRO_DEPS)
  throw Error('Usage: MACRO_DEPS=/abs/deps node finance-client.cjs CLIENT OUTPUT');
const deps = path.resolve(process.env.MACRO_DEPS);
const load = require('node:module').createRequire(path.join(deps, 'package.json'));
const babel = load('@babel/core');
const esbuild = load('esbuild');
const acorn = load('acorn');
const base = path.resolve(process.argv[2]);
const src = path.join(__dirname, '../../apps/web/src/demo/finance');
const output = path.resolve(process.argv[3]);
const solidNames = {
  createSignal: 'O',
  createMemo: 'k',
  createEffect: 'me',
  createResource: 'ge',
  createComputed: 'fe',
  createRenderEffect: 'pe',
  effect: 'pe',
  on: 'be',
  onCleanup: 'j',
  onMount: 'xe',
  untrack: 'A',
  Show: 'bt',
  For: 'vt',
  Index: 'yt',
  Switch: 'xt',
  Match: 'St',
  batch: 'ye',
  createComponent: 'st',
  createRoot: 'de',
  createContext: 'je',
  useContext: 'Me',
  children: 'Ne',
  getOwner: 'we',
  runWithOwner: 'Te',
  getListener: 'Ce',
  createDeferred: '_e',
  createSelector: 've',
  catchError: 'Se',
  lazy: 'mt',
  createUniqueId: 'gt',
  mapArray: 'rt',
  indexArray: 'it',
  createDynamic: 'xn',
  Dynamic: 'Sn',
  Portal: 'bn',
  ErrorBoundary: 'Tt',
  Suspense: 'Dt',
  render: 'zt',
  insert: 'Qt',
  template: 'Bt',
  className: 'Gt',
  classList: 'qt',
  memo: 'It',
  mergeProps: 'ft',
  splitProps: 'pt',
  delegateEvents: 'Vt',
  setAttribute: 'Ht',
  setAttributeNS: 'Ut',
  setStyleProperty: 'Yt',
  style: 'Jt',
  use: 'Zt',
  spread: 'Xt',
  addEventListener: 'Kt',
  setBoolAttribute: 'Wt',
  assign: '$t',
  isHydrating: 'nn',
  sharedConfig: 'v',
  $PROXY: 'x',
  $TRACK: 're',
};
const read = (file) => fs.readFileSync(file, 'utf8');
const raw = (file) => read(path.join(base, file));
const write = (file, data) => fs.writeFileSync(path.join(output, file), data);
const original = {
  solid: 'vendor-1-DtNtgUFG.js',
  store: 'startup-app-1-HAxbtWtv.js',
  route: 'startup-app-2-D1QBDcJ7.js',
  components: 'startup-app-4-goHWkV2J.js',
  views: 'startup-app-5-B0Yr94om.js',
  ui: 'startup-app-canvasRender-2-z6kL2AM7.js',
  tabs: 'startup-app-canvasRender-3-CDlfLTto.js',
  wallet: 'wallet-CJbr2D-8.js',
  reminders: 'startup-app-canvasRender-10-ZB48GKOU.js',
};
const extra = Object.fromEntries(Object.entries(solidNames).map(([k]) => [k, 'FT_' + k]));
const ext = (file, names) => 'export {' + names + '} from "./' + file + '";';
const adapters = {
  solid:
    ext(
      original.solid,
      Object.entries(extra)
        .map(([k, v]) => v + ' as ' + k)
        .join(',')
    ) +
    'import {FT_isHydrating as isHydrating} from "./' +
    original.solid +
    '";\n' +
    'export ' +
    read(path.join(deps, 'node_modules/solid-js/web/dist/web.js')).match(
      /function setProperty\(node, name, value\) \{[^}]*\}/
    )[0],
  ui:
    ext(original.ui, 'It as Button, Ot as Input, pt as Badge, Lt as buttonClasses') +
    ext(original.tabs, 'di as Tabs'),
  store: ext(original.store, 'ya as getDemoStore, Hi as ids'),
  reminders: ext(original.reminders, 'w as useEmailFollowupQuery,FTFollowup as executeEmailFollowup'),
  tasks:
    ext('tasks-rest-FP9zePST.js', 't as createTask') +
    ext('tasks-BwVE5Zum.js', 'h as tasksTable,m as taskStatus') +
    ext('properties-hRBwePJO.js', 'n as V,h as optionLabel,D as valueOf') +
    ext('model-DDm15Hf3.js', 'n as SYS,r as TPD') +
    ext(original.tabs, 'Z as PROPERTY_OPTION_IDS'),
};
const plugin = {
  name: 'finance-native',
  setup(build) {
    build.onResolve({ namespace: 'native', filter: /^\.\/.*\.js$/ }, (args) => ({
      path: args.path,
      external: true,
    }));
    build.onResolve({ filter: /^solid-js(?:\/web)?$/ }, () => ({
      path: 'solid',
      namespace: 'native',
    }));
    build.onResolve({ filter: /^@queries\/reminders\/email-followup$/ }, () => ({
      path: 'reminders', namespace: 'native',
    }));
    build.onResolve({ filter: /^@ui$/ }, () => ({ path: 'ui', namespace: 'native' }));
    build.onResolve({ filter: /\/store\/(?:ids|current)$/ }, () => ({
      path: 'store',
      namespace: 'native',
    }));
    build.onResolve(
      { filter: /\/handlers\/tasks-projects-databases\/(tasks-rest|tasks|properties|model)$|^@property\/constants$/ },
      () => ({ path: 'tasks', namespace: 'native' })
    );
    build.onLoad({ filter: /.*/, namespace: 'native' }, (args) => ({
      contents: adapters[args.path],
      loader: 'js',
    }));
    build.onLoad({ filter: /\.css$/ }, () => ({ contents: '', loader: 'empty' }));
    build.onLoad({ filter: /\.tsx$/ }, ({ path: file }) => {
      const { code } = babel.transformSync(read(file), {
        filename: file,
        babelrc: false,
        configFile: false,
        sourceMaps: false,
        presets: [
          [load('babel-preset-solid'), { generate: 'dom', hydratable: false }],
          load('@babel/preset-typescript'),
        ],
      });
      return { contents: code, loader: 'js', resolveDir: path.dirname(file) };
    });
  },
};
function change(source, needle, replacement) {
  const idx = source.indexOf(needle);
  if (idx < 0 || idx !== source.lastIndexOf(needle))
    throw Error('Expected exactly one occurrence of: ' + needle);
  return source.slice(0, idx) + replacement + source.slice(idx + needle.length);
}
async function main() {
  const entry = path.join(src, 'view.tsx');
  if (fs.existsSync(output) || output.startsWith(base + path.sep))
    throw Error('Use a new output directory outside CLIENT');
  const result = await esbuild.build({
    entryPoints: [entry],
    write: false,
    bundle: true,
    format: 'esm',
    target: 'esnext',
    platform: 'browser',
    plugins: [plugin],
    legalComments: 'none',
    charset: 'utf8',
    treeShaking: true,
    minify: false,
  });
  const view = result.outputFiles[0].text;
  const changes = {};
  changes[original.reminders] = change(
    raw(original.reminders),
    'async function mT(e,t,n){let r=await on(()=>Cr.reminders.setEmailFollowup(e,t))',
    'export {mT as FTFollowup};async function mT(e,t,n){let r=await on(()=>Cr.reminders.setEmailFollowup(e,t))'
  );
  changes[original.solid] =
    raw(original.solid) +
    '\nexport{' +
    Object.entries(solidNames)
      .map(([k, v]) => v + ' as ' + extra[k])
      .join(',') +
    '};\n';
  let route = 'import FTWallet from "./' + original.wallet + '";\n' + raw(original.route);
  route = change(route, 'id:`start`,ids:[`home`]', 'id:`start`,ids:[`home`,`finance`]');
  route = change(
    route,
    '...Ye?[AS]:[],{id:`for-you`',
    '{id:"finance",label:"Finanzen",href:"/finance",icon:FTWallet,iconActive:FTWallet},...Ye?[AS]:[],{id:`for-you`'
  );
  route = change(
    route,
    'icon:Ps,iconActive:MS},{id:`calendar`',
    'icon:Ps,iconActive:MS},{id:"finance",label:"Finanzen",icon:FTWallet,iconActive:FTWallet},{id:`calendar`'
  );
  route = change(
    route,
    'wE=[`search`,`home`,`calendar`',
    'wE=[`search`,`home`,`finance`,`calendar`'
  );
  route = change(
    route,
    'AO=`booking-simulator`',
    'FTFinanceRoute=Ha({id:"view-finance",path:"finance",claim:()=>({namespace:"component",id:"finance"})}),FTFinanceView=H(()=>import("./fintaro-finance.js"),"FinanceRouteView"),AO=`booking-simulator`'
  );
  changes[original.route] = route + '\nexport {FTFinanceRoute,FTFinanceView};\n';
  const routeImport =
    'import {FTFinanceRoute,FTFinanceView} from "./' + original.route + '";\n';
  const code = 'Z(Bu,()=>x(Uu,{}),()=>X(!0))';
  changes[original.components] =
    routeImport +
    change(
      raw(original.components),
      code,
      'Z("finance",()=>x(FTFinanceView,{}),()=>X(!0)),' + code
    );
  const booking = 'A(()=>_($,{definition:Zt,component:Xt}))';
  changes[original.views] =
    routeImport +
    change(
      raw(original.views),
      booking,
      'A(()=>_($,{definition:FTFinanceRoute,component:FTFinanceView})),' + booking
    );
  changes['fintaro-finance.js'] = view;
  // Keep the domain seeds in sync with the source build. Every replacement
  // must be unambiguous. A different version of the client must fail closed.
  const { checklists } = await import(
    require('node:url').pathToFileURL(path.join(src, 'checklists.ts')).href
  );
  const namespace = '5f9a1d3c-7b2e-4c8a-9d4f-2a6b8e1c0d37';
  const notes = Object.entries(checklists).map(([key, body]) => [
    load('uuid').v5(key, namespace),
    body,
  ]);
  const literal = (
    '{' +
    notes
      .map(([id, text]) => JSON.stringify(id) + ': ' + JSON.stringify(text))
      .join(', ') +
    '}'
  ).replace(
    /[^\x00-\x7f]/g,
    (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')
  );
  const content = 'content-BIfaoom7.js',
    drive = 'storage-drive-projects-BMY6Ifs7.js',
    agents = 'ai-agents-routines-search-UMkaly02.js';
  changes[content] = change(
    raw(content),
    'function ne(e,t){let n=r(e.ownerId);',
    'const ftFinanceNotes=' +
      literal +
      ';function ne(e,t){if(t==="de"&&ftFinanceNotes[e.id])return ftFinanceNotes[e.id];let n=r(e.ownerId);'
  );
  changes[drive] = change(
    raw(drive),
    'de:`Eingangsrechnungen`,en:`Incoming invoices`',
    'de:`Rechnungen`,en:`Invoices`'
  );
  for (const sender of [
    'buchhaltung@rechenzentrum-sued.example',
    'kanzlei@moser-steuerberatung.example',
  ])
    changes[drive] = change(changes[drive], 'attachmentFrom:`' + sender + '`,', '');
  changes[agents] = change(
    raw(agents),
    'user_prompt:t.text(e.prompt)},trigger:e.trigger',
    'user_prompt:t.text(e.prompt),model:"claude-sonnet-4-6"},trigger:e.trigger'
  );
  // Bring the same case into the pinned prebuilt client. Only the module
  // boundaries below depend on the bundle. All business data comes from TS.
  const source = (file) => import(require('node:url').pathToFileURL(path.resolve(src, '..', file)).href);
  const { invoice } = await source('seed/email/invoice.ts');
  const { CUSTOMER_THREADS } = await source('seed/email/threads-customers.ts');
  const { DRIVE_ITEMS } = await source('seed/storage-drive-projects/catalog.ts');
  const { TASKS } = await source('seed/tasks-projects-databases/work.ts');
  const { emailDocument } = await source('assets/email/documents.ts');
  // Use the same mailbox selection as the source build, before loading a world.
  const workspace = esbuild.transformSync(read(path.join(src, 'workspace.ts')), {
    loader: 'ts', target: 'es2022', format: 'iife', globalName: 'FTWorkspace',
  });
  const requestId = load('uuid').v5(`email-message:${invoice.key}:0`, namespace);
  // Mirror the studio's lazy preset registry in the pinned client. The
  // source build discovers the same file with import.meta.glob.
  const fimura = JSON.parse(read(path.resolve(src, '../studio/presets/fimura.json')));
  changes['fimura.js'] = 'export default ' + JSON.stringify(fimura) + ';';
  // The start dialog and demo controls share the short list in brand-select.tsx.
  const shell = 'shell-DXnbqpDm.js';
  changes[shell] = change(
    raw(shell),
    'd_=[`kira`,`fintaro-workspace`]',
    'd_=[`kira`,`fimura`,`fintaro-workspace`]'
  );
  let app = change(
    raw(original.store),
    'brands:[`fintaro-workspace`',
    'brands:[`fimura`,`fintaro-workspace`'
  );
  app = change(app, '"fintaro-workspace":`2026-', 'fimura:' + JSON.stringify(fimura.updatedAt) + ',"fintaro-workspace":`2026-');
  app = change(app, '"./fintaro-workspace.json":',
    '"./fimura.json":()=>import("./fimura.js").then(m=>m.default),"./fintaro-workspace.json":');
  app = change(app, 'jf=new Map([...kf.map',
    'jf=new Map([["fimura",{...Tf,id:"fimura",name:"FIMURA"}],...kf.map');
  // G_ reads the pending brand request, $g reads the stored boot snapshot.
  changes[original.store] = workspace.code + change(
    app,
    'this.persistence=e.persistence??await Ls()',
    `this.persistence=e.persistence??FTWorkspace.invoiceWorkspace(await Ls(),e.version,"${requestId}",G_()??$g()?.kit?.id)`
  );
  // The editor can start before the installer has consumed the brand URL.
  // Match local-drafts.ts, including the preview's existing storage names.
  const drafts = 'startup-app-canvasRender-4-DtLNj3V4.js';
  const draftScope = `it() ? "macro-demo:studio-preview" :
    (new URLSearchParams(location.search).get("demo-brand")?.trim().toLowerCase()
      || ftPending() || ftSnapshot()?.kit?.id) === "fimura" ? "macro-fimura" : void 0`;
  changes[drafts] =
    'import {$n as ftPending,tr as ftSnapshot} from "./' + original.store + '";\n' +
    change(
      raw(drafts),
      'var da=it(),fa=da?`macro-demo:studio-preview:email-working-copies:epoch`:`email-working-copies:epoch`,V=ci(da?`macro-demo-studio-preview-email-working-copies-v1`:void 0,',
      `var da=${draftScope},fa=(da?da+":":"")+"email-working-copies:epoch",V=ci(da?da.replace(":","-")+"-email-working-copies-v1":void 0,`
    );
  const thread = CUSTOMER_THREADS.find((t) => t.key === invoice.key);
  const task = TASKS.find((t) => t.key === invoice.key);
  const name = DRIVE_ITEMS.find((d) => d.key === invoice.document).name;
  const mail = 'email-Dm969xtA.js';
  const tasks = 'tasks-projects-databases-COx3Ig-K.js';
  const routes = 'email-V8Qzr60B.js';
  function between(file, start, end, value) {
    const code = raw(file);
    const from = code.indexOf(start);
    const to = code.indexOf(end, from + start.length);
    if (from < 0 || to < 0 || !value) throw Error('Unsupported client module ' + file);
    return change(code, code.slice(from, to), value);
  }
  changes[mail] = change(
    between(mail, '{key:`' + invoice.key + '`', '},{key:`', JSON.stringify(thread).slice(0, -1)),
    'asset:`pdf:${e.pdf}`',
    'asset:`pdf:${e.pdf}`,documentId:e.driveKey?n.ids.uuid(`doc:${e.driveKey}`):undefined'
  );
  changes[tasks] = between(
    tasks,
    '{key:`' + invoice.key + '`',
    '},{key:`',
    JSON.stringify(task).slice(0, -1)
  );
  for (const locale of ['de', 'en']) {
    changes[drive] = change(changes[drive], name[locale].replace(invoice.number, 'AR-2026-1187'), name[locale]);
    const file = fs.readdirSync(base).find((key) => key.startsWith(invoice.document + '.' + locale + '-') && key.endsWith('.js'));
    if (!file) throw Error('Missing Drive asset for ' + locale);
    const pdf = emailDocument(invoice.attachment, locale);
    changes[file] = 'export default "data:application/pdf;base64,' + Buffer.from(pdf.bytes).toString('base64') + '";';
  }
  // Bind the checked attachment routes to the client's existing store and access check.
  const rest = read(path.resolve(src, '../handlers/email/routes.ts'));
  const fragment = rest.slice(rest.indexOf('  const visibleAttachment ='), rest.lastIndexOf('});'));
  if (!fragment.includes('/document_id')) throw Error('Missing attachment routes');
  const compiled = esbuild.transformSync(
    '((r,emailTables,threadAccess,assetUrl,status)=>{' + fragment + '})(e,v,T,we,n)',
    { loader: 'ts', target: 'es2022' }
  );
  changes[routes] = between(routes, 'e.get(`/email/attachments/:id`', '});function X(', compiled.code.trim().replace(/;$/, ''));
  // The pinned client predates the demo guard in thread-reply-area.ts.
  const threadView = 'EmailThreadLoadGate-BznQa0zj.js';
  changes[threadView] = change(
    raw(threadView),
    'e.isTouch()?n||e.mobileReply.openForMessage(i.db_id):e.bottomReply.setOpen(!0)',
    '!e.isTouch()&&e.bottomReply.setOpen(!0)'
  );
  const exports = new Map();
  function named(file, code) {
    const ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'module' });
    exports.set(
      file,
      new Set(
        ast.body.flatMap((n) =>
          n.type === 'ExportNamedDeclaration'
            ? n.specifiers.map((spec) => spec.exported.name)
            : []
        )
      )
    );
    return ast;
  }
  for (const [file, code] of Object.entries(changes)) named(file, code);
  const ast = named('fintaro-finance.js', view);
  if (!exports.get('fintaro-finance.js').has('FinanceRouteView'))
    throw Error('Missing FinanceRouteView export');
  for (const node of ast.body)
    if (node.type === 'ImportDeclaration') {
      const name = node.source.value.slice(2);
      if (!exports.has(name)) named(name, raw(name));
      for (const spec of node.specifiers)
        if (!exports.get(name).has(spec.imported.name))
          throw Error(name + ' has no ' + spec.imported.name);
    }
  const css = path.join(src, 'finance.css');
  const style = fs.existsSync(css) ? read(css) : '';
  {
    fs.cpSync(base, output, {
      recursive: true,
      mode: fs.constants.COPYFILE_FICLONE,
      filter: (f) =>
        !['.git', 'warmthunder-original', 'web-hosted'].includes(path.relative(base, f)),
    });
  }
  for (const [file, code] of Object.entries(changes)) write(file, code);
  const index = raw('index.html');
  write(
    'index.html',
    change(index, '</head>', '<style id="fintaro-finance">' + style + '</style>\n</head>')
  );
  console.log(
    'Native Macro bundle ready at ' +
      output +
      ' · JS ' +
      view.length +
      ' · CSS ' +
      style.length +
      ' · ' +
      entry
  );
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
