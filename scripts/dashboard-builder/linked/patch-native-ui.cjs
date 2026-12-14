const fs=require('node:fs'),path=require('node:path')
const load=require('node:module').createRequire(process.cwd()+'/package.json')
const esbuild=load('esbuild'),babel=load('@babel/core'),solid=load('babel-preset-solid')
const root=path.resolve(process.argv[2])
const read=f=>fs.readFileSync(path.join(root,f),'utf8'), write=(f,s)=>fs.writeFileSync(path.join(root,f),s)
const v='./vendor-1-DtNtgUFG.js'
const aliases={
  '@app/features/calendar-view/open-calendar-event':'export {Zc as openCalendarEventSplit} from "./startup-app-canvasRender-7-D01f-r9n.js"',
  '@components/app/sidebar-next/nav-items':'export {zn as SIDEBAR_NEXT_NAV_ITEMS,Bn as isNavItemAvailable} from "./startup-app-2-D1QBDcJ7.js"',
  '@components/app/sidebar-next/use-nav-item-gates':'export {Dn as useNavItemGates} from "./startup-app-2-D1QBDcJ7.js"',
  '@components/app/app-sidebar/sidebar':'export {Qr as navigateToSidebarView} from "./startup-app-2-D1QBDcJ7.js"',
  '@app/demo/settings/access':'export {vo as demoShows} from "./startup-app-canvasRender-5-D5mP_Mzv.js"',
  '@app/features/agents-view/primitives/open-page':'export {go as openAgentsPage} from "./startup-app-canvasRender-8-BN_Eesht.js"',
  '@app/routes/app-route':'export {sc as paneRoute} from "./startup-app-canvasRender-5-D5mP_Mzv.js"',
  'solid-js':`export {Ht as createEffect, Jt as createSignal, Ut as createMemo, Gt as createResource, kt as For, Mt as Show, an as onMount, in as onCleanup} from "${v}"`,
  'solid-js/web':`export {ct as Portal, Ct as template, ht as insert, vt as setAttribute, Rt as createComponent, Wt as effect, Ut as memo, ft as delegateEvents, bt as spread, tn as mergeProps, dt as className, lt as addEventListener, wt as use} from "${v}"`,
  '@app/components/view-shell':'export {Ii as ViewSidebar} from "./startup-app-canvasRender-10-ZB48GKOU.js"',
  '@app/features/agents-view/primitives/composer-draft':'export { X as createPersistedComposerDraft } from "./startup-app-3-Ocx2BRA2.js"',
  '@app/features/agents-view/primitives/open-composer':'export { Gc as openAgentComposer } from "./startup-app-canvasRender-7-D01f-r9n.js"',
  '@app/lib/i18n':'import {kr as translate} from "./startup-app-canvasRender-1-CmlNd5QA.js";export {translate as t};export const interfaceLanguage=()=>translate("nav.new")==="Neu"?"de":"en"',
  '@components/app/split-layout/layout':'export {$ as useSplitLayout} from "./startup-app-canvasRender-4-DtLNj3V4.js"',
  '@core/context/user':'export {Yi as useUserId} from "./startup-app-canvasRender-4-DtLNj3V4.js"',
  '@core/component/AI/util/chatAttachmentMention':'export { Zs as chatAttachmentMentionToMarkdown } from "./startup-app-canvasRender-13-DCvBqIY_.js"',
  '@ui':'export {It as Button, Ot as Input} from "./startup-app-canvasRender-2-z6kL2AM7.js";export {di as Tabs} from "./startup-app-canvasRender-3-CDlfLTto.js"',
  '@core/component/Toast/Toast':'export {Lr as toast} from "./startup-app-canvasRender-3-CDlfLTto.js"',
  '../runtime/router':'export {xi as handleDemoRequest} from "./startup-app-1-HAxbtWtv.js"',
  '../mode':'export const DEMO_ORIGIN="https://demo.invalid"',
  './state':'export {dashboardPane,setDashboardPane} from "./dashboard-state.js"'
}
function transform(src,file){
 const jsx=esbuild.transformSync(src,{loader:'tsx',jsx:'preserve',target:'esnext'}).code
 return babel.transformSync(jsx,{filename:file,babelrc:false,configFile:false,presets:[[solid,{generate:'dom',hydratable:false}]]}).code
}
const base=process.cwd()+'/src/demo/my-dashboards/'
;(async()=>{
let state=esbuild.transformSync(fs.readFileSync(base+'state.ts','utf8'),{loader:'ts',format:'esm'}).code
write('dashboard-state.js',state.replace(/import .* from "solid-js";/,'import { Jt as createSignal } from "./vendor-1-DtNtgUFG.js";'))
const result=await esbuild.build({stdin:{contents:'export {default as Records} from "./records.tsx"; export {default as Phone} from "./phone.tsx"; export {default as Publish} from "./publish.tsx"; export {default as Sidebar} from "./sidebar.tsx"; export {default as Generator} from "./generator.tsx";',resolveDir:base},bundle:true,format:'esm',target:'esnext',write:false,plugins:[{name:'native',setup(b){
 b.onResolve({filter:/.*/},({path:p})=>{
   if(p in aliases)return {namespace:'link',path:p}
   if(p.startsWith('@icon/'))return {namespace:'icon',path:path.resolve('src/components/icon/'+p.slice(6))}
   if(p.endsWith('.js')&&p.startsWith('./'))return {external:true,path:p}
 })
 b.onLoad({filter:/.*/,namespace:'link'},({path:p})=>({contents:aliases[p]}))
 b.onLoad({filter:/.*/,namespace:'icon'},({path:p})=>({contents:transform('export default (props)=>('+fs.readFileSync(p,'utf8').replace('<svg ','<svg {...props} ')+')',p+'.tsx')}))
 b.onLoad({filter:/\.tsx$/},({path:p})=>({contents:transform(fs.readFileSync(p,'utf8'),p),resolveDir:path.dirname(p)}))
}}]})
write('my-dashboard.js',result.outputFiles[0].text)
const sub=(s,old,val)=>{if(!s.includes(old))throw Error('Missing: '+old);return s.replace(old,()=>val)}
let sidebar='startup-app-2-D1QBDcJ7.js', chat='startup-app-3-Ocx2BRA2.js'
let a=read(sidebar)
let before='j(s,b(al.Nav,{get"aria-label"(){return F(`nav.appNavigation`)}'
a=sub(a,before,'j(s,b(g,{get children(){return b(DashSidebar,{})}}),c),'+before)
write(sidebar,'import {$t as dashboardLazy} from "'+v+'";const DashSidebar=dashboardLazy(()=>import("./my-dashboard.js").then(m=>({default:m.Sidebar})));\n'+a)
let z=read(chat)
z=sub(z,'function nk(e){let t=Ln()','function nk(e){const dbMode=()=>!!e.workspaceId&&dashboardPane()===e.workspaceId;let t=Ln()')
z=sub(z,'get when(){return!e.compact},get fallback(){return et()}', 'get when(){return!e.compact},get fallback(){return Ye()&&!e.homeLayout?v(dashSuspense,{get children(){return v(DashPhone,{get draft(){return ne()},setDraft:z,focus:()=>He?.(),get children(){return et()}})}}):et()}')
z=sub(z,'d=()=>e.mode??u.mode()','d=()=>dbMode()?"chat":(e.mode??u.mode())')
z=sub(z,'}}),O()&&k(void 0)},Re=', '}}),dbMode()&&setDashboardPane(void 0),O()&&k(void 0)},Re=')
z=sub(z,'N(e,Qe,null),N(e,v(h,{get when(){return be()}', 'N(e,()=>dbMode()?null:Qe(),null),N(e,v(h,{get when(){return be()}')
z=sub(z,'N(r,v(hD,{get wireframe()', 'S(()=>{B(t,"data-dashboard-mode",dbMode()?"":void 0);r.className=dbMode()?"native-picker-wrap":"greeting"}),N(r,v(h,{get when(){return dbMode()},get children(){return v(dashSuspense,{get children(){return v(DashGenerator,{get draft(){return ne()},setDraft:z,focus:()=>He?.()})}})},get fallback(){return v(hD,{get wireframe()')
z=sub(z,'`agentComposer.greetingWork`)),t})()})}})),N(n,v(pi,','`agentComposer.greetingWork`)),t})()})}})}})),N(n,v(pi,')
z=sub(z,'N(n,()=>e.belowComposer,null)','N(n,()=>dbMode()?null:[e.workspaceId&&!e.homeLayout&&!be()?v(DButton,{variant:"ghost",size:"sm",class:"self-center text-ink-muted",onClick:()=>setDashboardPane(e.workspaceId),get children(){return W("nav.new")==="Neu"?"Dashboard erstellen":"Create dashboard"}}):null,e.belowComposer],null)')
write(chat,'import {$t as dashLazy,Nt as dashSuspense} from "'+v+'";import {It as DButton} from "./startup-app-canvasRender-2-z6kL2AM7.js";import {dashboardPane,setDashboardPane} from "./dashboard-state.js";const DashPhone=dashLazy(()=>import("./my-dashboard.js").then(m=>({default:m.Phone})));const DashGenerator=dashLazy(()=>import("./my-dashboard.js").then(m=>({default:m.Generator})));\n'+z)
const artifact='artifact-block-Cx4jt2VF.js';
let art=read(artifact)
art=sub(art,'children:e=>r(_,{get children(){return r(je,{get versions()', 'children:vv=>r(_,{get children(){return [r(PubAction,{id:e,get viewed(){return T()??vv().number}}),r(je,{get versions()')
art=sub(art,'return e().number},get viewed(){return T()??e().number},onView:t=>E(t===e().number?void 0:t)})}})','return vv().number},get viewed(){return T()??vv().number},onView:t=>E(t===vv().number?void 0:t)})]}})')
art=sub(art,'o(t,r(Ie,{documentId:e,','o(t,r(n,{get when(){return x()&&k()},children:vv=>r(PubAction,{id:e,compact:true,get viewed(){return T()??vv().number}})}),null),o(t,r(Ie,{documentId:e,')
write(artifact,'import {Publish as PubAction} from "./my-dashboard.js";'+art)
const frameFile='artifact-frame-view-B_Qft5M0.js';
let frame=read(frameFile)
frame=sub(frame,'u=O({url:o,','dashboardElement,u=O({url:o,')
frame=sub(frame,'ref(e){var t=u.setElement;','ref(e){dashboardElement=e;var t=u.setElement;')
frame=sub(frame,'c(f,i(n,{get when(){return s(()=>!t.isError)', 'c(f,i(n,{keyed:true,get when(){return !e.scene&&u.loaded()&&t.isSuccess&&t.data},children:data=>i(DashboardRecords,{get id(){return e.documentId},version:data.version,url:data.url,get frame(){return dashboardElement}})}),null),c(f,i(n,{get when(){return s(()=>!t.isError)')
frame=sub(frame,'let _=()=>{let e=u.height();','const localPage=()=>location.protocol==="file:"&&t.isSuccess&&typeof t.data.demoPage==="string"?t.data.demoPage:void 0;let _=()=>{let e=u.height();')
frame=sub(frame,'c(n,i(D,{get url(){return t()}', 'c(n,i(D,{get demoPage(){return localPage()},get url(){return t()}')
const iframeFile='artifact-CV3f6PEJ.js';
let iframe=read(iframeFile)
iframe=sub(iframe,'i!==n.t&&c(t,`src`,n.t=i)', 'i!==n.t&&(e.demoPage?(t.setAttribute("sandbox","allow-scripts"),t.srcdoc=e.demoPage):(t.removeAttribute("srcdoc"),t.setAttribute("sandbox","allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox")),c(t,`src`,n.t=i))')
write(iframeFile,iframe)
write(frameFile,'import {Records as DashboardRecords} from "./my-dashboard.js";'+frame)
const harness='harness-CdHR1Zi9.js'
let title=read(harness)
const match=fs.readFileSync('src/demo/handlers/ai-agents-routines-search/ai/scripted.ts','utf8').match(/const board = (.*)\.exec\(text\);/)[1];
write(harness,sub(title,'function ht(e,t,n){let r=W(t),','function ht(e,t,n){const dbTitle='+match+'.exec(t);if(dbTitle?.[1])return dbTitle[1].slice(0,100);let r=W(t),'))
const css='assets/startup-app-3-DaejSCQQ.css'
const style=fs.readFileSync('src/features/agents-view/agents-view.css','utf8').split('/* The native chat')[1].split('*/').slice(1).join('*/')
write(css,read(css)+'\n'+style+'\n[data-dashboard-picker] button[aria-pressed=true]{border-color:var(--color-accent,currentColor);color:var(--color-accent,currentColor)} [data-dashboard-picker]>div.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(126px,100%),1fr));gap:8px}.native-picker-wrap{width:100%}')
})().catch(err=>{console.error(err);process.exit(1)})
