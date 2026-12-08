const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./markdown-loro-BKqEiTpS.js","./markdown-loro-8l71mQ8g.js","./vendor-4-DPoPD9n4.js","./rolldown-runtime-COiEfhsA.js","./vendor-1-DtNtgUFG.js","./vendor-3-BJkUhZY2.js","./vendor-2-Br0_KMpG.js","./assets/vendor-4-RJu9NKN9.css","./src-C2bPUKOO.js","./loro_wasm_bg-CF19iusX.js","./bundler-BJYb5v05.js","./vendor-12-DTVGcq-X.js","./vendor-5-D2kPFNLF.js","./vendor-11-ByihQplR.js","./vendor-10-DtMnFA8v.js","./vendor-7--4qPRzt8.js","./vendor-6-mzH5Gqnd.js","./vendor-8-BJcXrrRM.js","./vendor-9-NmXW6lm3.js","./markdown-golden.1-Dngt8g25.js","./markdown-loro-schema-CSPXJeu1.js","./startup-app-canvasRender-1-4-TPaR8_.js","./api-schemas-1-BfSolIZQ.js","./assets/startup-app-canvasRender-1-Bw-hOYZg.css","./startup-app-1-DxzpZR-R.js","./startup-app-canvasRender-2-DRY9VmAz.js","./startup-app-canvasRender-3-BrgVbeao.js","./assets/startup-app-canvasRender-3-BmaLCxip.css","./startup-app-canvasRender-4-CdLYiApu.js","./api-schemas-2-BdJ5W8dq.js","./api-schemas-3-v1hVGFSk.js","./vendor-13-n3WWn3O_.js","./startup-app-pipedreamConnect-canvasRender-CdNHPF7E.js","./startup-app-canvasRender-5-CiVGr8L_.js","./startup-app-canvasRender-6-D5x3EHIp.js","./assets/startup-app-canvasRender-6-CnnB5LAD.css","./startup-app-canvasRender-13-BN_aroC4.js","./startup-app-canvasRender-7-BbDRnh1-.js","./startup-app-canvasRender-8-D8p9kfu5.js","./assets/startup-app-canvasRender-8-CPpiXFZz.css","./startup-app-canvasRender-9-CDc2Sii7.js","./assets/startup-app-canvasRender-9-DXy48b9Q.css","./startup-app-canvasRender-10-zx8em39i.js","./assets/startup-app-canvasRender-10-D1pvmPix.css","./startup-app-canvasRender-11-qpj73cxD.js","./assets/startup-app-canvasRender-11-DXbCmdRY.css","./startup-app-canvasRender-12-DW_X5y3p.js","./vendor-14-BwKd5hzv.js","./vendor-15-CD1UqPBu.js","./api-schemas-4-p-FU1U8T.js","./assets/startup-app-canvasRender-12-Cnh14lqZ.css"])))=>i.map(i=>d[i]);
import{a as e,c as t,d as n,f as r,i,l as a,m as o,o as s,p as c,r as l,s as u,u as d}from"./content-CNrILvH5.js";import{t as ee}from"./markdown-golden.1-Dngt8g25.js";import{$i as te,Ba as ne,Di as f,Ei as p,Pi as re,Ti as m,Ui as ie,Va as ae,_i as oe,ba as se,ea as ce,gi as le,ia as ue,ki as h,ni as de,ra as fe,wi as pe,za as me}from"./startup-app-1-DxzpZR-R.js";import{n as he}from"./rows-ChYPznlj.js";import{c as ge,g,h as _,l as _e,m as ve,o as v,r as y,s as b,t as x,u as ye}from"./model-CyerWLji.js";import{qo as be}from"./loro_wasm_bg-CF19iusX.js";import{a as xe,i as Se,r as S}from"./rooms-4YmgnRxc.js";import{rt as Ce}from"./vendor-12-DTVGcq-X.js";import{Yl as we}from"./startup-app-canvasRender-1-4-TPaR8_.js";import{Ko as Te,Uo as Ee,Wo as C}from"./api-schemas-3-v1hVGFSk.js";import{X as De,Y as Oe}from"./startup-app-canvasRender-12-DW_X5y3p.js";import"./bundler-BJYb5v05.js";import{n as ke}from"./presence-CAmfcygP.js";var Ae=new Set([`md`,`canvas`,`spreadsheet`]);function je(e){return e.store.table(x.extras)}function w(e,t){return je(e).get(t)??{id:t,history:[],marks:[],skillDescription:null,viewLocation:null,modificationData:null}}function T(e,t,n){je(e).upsert({...w(e,t),...n,id:t})}function E(e){return e.fileType===null||Ae.has(e.fileType)}function D(e,t=e.params.id??``){return b(e,t)}function O(e,t,n={}){let r=e.now().toISOString();v(e.store).update(t,{updatedAt:r,...n})}function Me(e,t){let n=w(e,t.id),r=k(e,t);return{data:{documentMetadata:_(t,{modificationData:n.modificationData??void 0,content:r}),userAccessLevel:y(e,t),viewLocation:n.viewLocation??null},error:!1}}function k(t,n){if(E(n))return{state:`ready`,location:`sync_service`};let r=e(t.store).get(n.id),i=s(r);return{state:!i||i.asset||i.size!==void 0?`ready`:`pending`,location:`object_storage`}}function Ne(n,r){let i=ve(r),a=k(n,r);if(E(r))return{type:`syncServiceContent`,metadata:i,content:a};let o=e(n.store).get(r.id),c=s(o),l=Number(n.query.get(`document_version_id`)),d=l&&o?.versions.some(e=>e.version===l)?l:c?.version??1;return{type:`presignedUrl`,presignedUrl:(r.fileType===`docx`?t(n.store,r.id):void 0)??u(r.id,d),metadata:i,content:a}}function Pe(e){return ce(`openapi-fallback`,e.method,te(e.url.pathname),e.url.href),pe(e.service,e.method,e.path)}function A(e,t){let n=e.ids.fresh(),r=e.now().toISOString(),i=t.subType??null,a={id:n,__typename:`GraphqlSoupDocument`,entityType:`DOCUMENT`,name:t.name,displayName:t.name,ownerId:g(e),ownerType:`USER`,fileType:t.fileType,projectId:t.projectId??null,createdAt:r,updatedAt:r,viewedAt:r,deletedAt:null,subType:ge(i),isFavorited:!1,properties:[],documentSubType:i,documentVersionId:1,sha:null,contentKey:null,createdBy:g(e),teamAccess:`edit`,source:`documents-editors`};return v(e.store).insert(a),a}function j(e,t){let n=b(e,t);if(!n)throw Error(`document ${t} vanished`);return n}function M(e,t,n){return _e(t.id,g(e),n??y(e,t),e.now())}async function N(e,t,n){let r=A(e,{...t,fileType:`md`}),{buildNewMarkdownSnapshot:i}=await Ce(async()=>{let{buildNewMarkdownSnapshot:e}=await import(`./markdown-loro-BKqEiTpS.js`);return{buildNewMarkdownSnapshot:e}},__vite__mapDeps([0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50]),import.meta.url),a=n.trim()?(await i(`doc:${r.id}`,n,g(e),e.now())).snapshot:ee;return Se(e.store,r.id,a,`markdown`),{row:r,doc:j(e,r.id),snapshot:a}}c(`dss`,t=>{t.get(`/documents/:id`,e=>{let t=D(e);return t?Me(e,t):h(404,{error:`not found`})}),t.get(`/documents/:id/:versionId`,async e=>{if(!/^\d+$/.test(e.params.versionId??``))return Pe(e);let t=D(e);return t?Me(e,{...t,documentVersionId:Number(e.params.versionId)}):h(404,{error:`not found`})}),t.post(`/documents/permissions_token/:id`,e=>{let t=D(e);return t?{token:M(e,t)}:{token:_e(e.params.id??``,g(e),`edit`,e.now())}}),t.post(`/documents/permissions_token`,()=>({valid:!0})),t.get(`/documents/:id/location_v3`,e=>{let t=D(e);return t?Ne(e,t):h(404,{error:`not found`})}),t.get(`/documents/:id/location`,e=>D(e)?{presignedUrls:[]}:h(404,{error:`not found`})),t.get(`/documents/:id/cached_snapshot_url`,async e=>{let t=await xe(e.params.id??``,e.store);return!t?.initialized||t.kind!==`markdown`?h(404,{error:`not cached`}):new Response(t.snapshot().slice(),{status:200,headers:{"content-type":`application/octet-stream`}})}),t.get(`/documents/:id/views`,()=>({views:[]})),t.post(`/user_document_view_location/:id`,async e=>{let t=await e.json();return T(e,e.params.id??``,{viewLocation:t?.location??null}),{}}),t.delete(`/user_document_view_location/:id`,e=>(T(e,e.params.id??``,{viewLocation:null}),{})),t.post(`/sync_service/wakeup`,async e=>({dispatched:(await e.json())?.document_ids?.length??0})),t.post(`/documents/create_markdown`,async e=>{let t=await e.json(),{row:n,doc:r}=await N(e,{name:t?.documentName||(e.locale===`de`?`Unbenannt`:`Untitled`),fileType:`md`,projectId:t?.projectId??null},t?.markdown??``);return{documentId:n.id,documentMetadata:_(r),token:M(e,r,`owner`)}}),t.post(`/documents/create_snippet`,async e=>{let t=await e.json(),{row:n}=await N(e,{name:t?.snippetName||`Snippet`,fileType:`md`,projectId:t?.projectId??null,subType:`snippet`},t?.markdown??``);return{documentId:n.id}}),t.post(`/documents/create_skill`,async e=>{let t=await e.json(),{row:n}=await N(e,{name:t?.skillName||`Skill`,fileType:`md`,projectId:t?.projectId??null,subType:`skill`},t?.markdown??``);return T(e,n.id,{skillDescription:t?.description??null}),{documentId:n.id}}),t.post(`/documents/create_canvas`,async e=>{let t=await e.json(),n=A(e,{name:t?.documentName||`Canvas`,fileType:`canvas`,projectId:t?.projectId??null});await S(n.id,e.store);let r=j(e,n.id);return{documentId:n.id,documentMetadata:_(r),token:M(e,r,`owner`)}}),t.post(`/documents`,async e=>{let t=await e.json(),n=t?.fileType??null,r=t?.documentName||`Upload`;if(r.length>255)return h(400,{code:`DOCUMENT_NAME_TOO_LONG`,maxLength:255});let i=A(e,{name:r,fileType:n,projectId:t?.projectId??null});if(v(e.store).update(i.id,{sha:t?.sha??null}),n===`spreadsheet`){await S(i.id,e.store);let t=j(e,i.id);return{data:{documentMetadata:{..._(t),content:{state:`ready`,location:`sync_service`}},contentType:`application/octet-stream`,fileType:n},error:!1}}let o=t?.mimeType||(n?he[n]:void 0)||`application/octet-stream`,{url:s}=a(e.store,i.id,o,e.now().toISOString());t?.jobId&&e.store.kv.set(`documents-editors:job:${i.id}`,t.jobId);let c=j(e,i.id);return{data:{documentMetadata:{..._({...c,sha:t?.sha??null}),content:{state:`pending`,location:`object_storage`}},presignedUrl:s,contentType:o,fileType:n},error:!1}}),t.put(`/documents/:id/simple_save`,async e=>{let t=e.params.id??``,n=D(e);if(!n)return h(404,{error:`not found`});let r=(await e.formData()).get(`file`),i=r instanceof Blob?r:new Blob([String(r??``)]),a=e.now().toISOString(),o=i.type||(n.fileType?he[n.fileType]:void 0)||`application/octet-stream`;O(e,t,{documentVersionId:await d(e.store,t,i,o,a)});let s=j(e,t);return{data:{documentMetadata:{..._(s),createdAt:new Date(s.createdAt).toISOString(),updatedAt:a}},error:!1}}),t.put(`/documents/:id`,async e=>{let t=e.params.id??``;if(!D(e))return h(404,{error:`not found`});let n=await e.json();T(e,t,{modificationData:n?.modificationData??null}),O(e,t);let r=j(e,t);return{data:{documentMetadata:{..._(r),createdAt:new Date(r.createdAt).toISOString(),updatedAt:new Date(r.updatedAt).toISOString(),modificationData:n?.modificationData??null}},error:!1}}),t.patch(`/documents/:id`,async e=>{let t=e.params.id??``,n=await e.json(),r={};return n?.fileType?.set&&(r.fileType=n.fileType.set),n?.documentName&&(r.name=n.documentName,r.displayName=n.documentName),n&&`projectId`in n&&(r.projectId=n.projectId??null),v(e.store).get(t)&&O(e,t,r),{data:{id:t,success:!0}}}),t.delete(`/documents/:id`,e=>{let t=e.params.id??``;return v(e.store).get(t)&&O(e,t,{deletedAt:e.now().toISOString()}),{data:{id:t,success:!0}}}),t.post(`/documents/:id/copy`,async e=>{let t=D(e);if(!t)return h(404,{error:`not found`});let n=await e.json(),r=A(e,{name:n?.documentName||(e.locale===`de`?`Kopie von ${t.name}`:`Copy of ${t.name}`),fileType:t.fileType,projectId:t.projectId,subType:t.subType===`task`?null:t.subType}),a=w(e,t.id).skillDescription;if(a&&T(e,r.id,{skillDescription:a}),E(t)){let i=await S(t.id,e.store),a=n?.versionId?i.doc.forkAt([{peer:n.versionId.peer,counter:n.versionId.counter}]):i.doc.fork();Se(e.store,r.id,a.export({mode:`snapshot`}),i.kind,i.peers)}else{let n=await i(e.store,t.id);n&&await d(e.store,r.id,n,n.type,e.now().toISOString())}let o=j(e,r.id);return{data:{documentMetadata:{..._(o),content:k(e,o)}}}}),t.get(`/documents/:id/export`,t=>{let n=D(t);if(!n)return h(404,{error:`not found`});let r=s(e(t.store).get(n.id));return{presigned_url:u(n.id,r?.version??1)}}),t.patch(`/documents/metadata/modification-data`,()=>({data:{success:!0}})),t.get(`/documents/:id/skill_description`,e=>({description:w(e,e.params.id??``).skillDescription??void 0})),t.put(`/documents/:id/skill_description`,async e=>{let t=await e.json();return T(e,e.params.id??``,{skillDescription:t?.description??null}),{description:t?.description}}),t.get(`/documents/system_skills`,e=>({skills:[{id:`system:summarize`,name:e.locale===`de`?`Zusammenfassen`:`Summarize`},{id:`system:translate`,name:e.locale===`de`?`Übersetzen (DE ↔ EN)`:`Translate (DE ↔ EN)`},{id:`system:minutes`,name:e.locale===`de`?`Protokoll erstellen`:`Write minutes`}]}))});var Fe=`Alpenblick Software GmbH`,Ie={de:`de-DE`,en:`en-US`};function P(e,t,n){return e===`de`?t:n}function F(e){return e.replace(/[&<>"']/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`,"'":`&#39;`})[e]??e)}function Le(e){return JSON.stringify(e).replace(/</g,`\\u003c`).replace(/\u2028/g,`\\u2028`).replace(/\u2029/g,`\\u2029`)}var Re=String.raw`
:root{color-scheme:light;--bg:#f6f6f4;--surface:#ffffff;--ink:#191919;--ink-2:#666666;--line:#e4e4e0;--grid:#ededea;--s1:#257de0;--s2:#f47230;--s3:#00b894;--pos:#257de0;--neg:#ec4647;--good:#0aac23;--warn:#d28e05;--crit:#dc3c3d;--idle:#8a8a8a;--seq1:#84b9f3;--seq2:#519ced;--seq3:#257de0;--seq4:#1b64be;--seq5:#0e3d7e;--chip:#efefec;--tip:#191919;--tip-ink:#ffffff;--focus:#257de0}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--bg:#111111;--surface:#191919;--ink:#efefef;--ink-2:#9c9c9c;--line:#2e2e2e;--grid:#262626;--s1:#338ced;--s2:#e76624;--s3:#00a888;--pos:#338ced;--neg:#eb6263;--good:#0aac23;--warn:#fbb315;--crit:#eb6263;--idle:#7a7a7a;--seq1:#1757ac;--seq2:#1b64be;--seq3:#2370cd;--seq4:#338ced;--seq5:#6aabf1;--chip:#242424;--tip:#efefef;--tip-ink:#191919;--focus:#338ced}}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--ink)}
body{font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
main{max-width:1180px;margin:0 auto;padding:24px 20px 40px}
header{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:12px;margin-bottom:16px}
.kicker{margin:0 0 4px;color:var(--ink-2);font-size:12px;letter-spacing:.02em}
h1{margin:0;font-size:22px;font-weight:650;letter-spacing:-.01em}
.lede{margin:4px 0 0;color:var(--ink-2);font-size:13px}
.stamp{color:var(--ink-2);font-size:12px}
.filters{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 0 12px}
.filters .label{color:var(--ink-2);font-size:12px;margin-right:4px}
.chip{border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:999px;padding:4px 12px;font:inherit;font-size:13px;cursor:pointer}
.chip:hover{background:var(--chip)}
.chip[aria-pressed="true"]{background:var(--ink);border-color:var(--ink);color:var(--surface)}
button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}
.tile,.card{background:var(--surface);border:1px solid var(--line);border-radius:10px}
.tile{padding:14px 16px}
.tile .label{color:var(--ink-2);font-size:12px}
.tile .value{font-size:24px;font-weight:650;font-variant-numeric:tabular-nums;margin-top:2px}
.tile .note{color:var(--ink-2);font-size:12px;margin-top:2px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:12px;margin-top:12px}
.wide{grid-column:1/-1}
.card{padding:16px;min-width:0}
.card h2{font-size:14px;font-weight:600;margin:0}
.card .sub{color:var(--ink-2);font-size:12px;margin:2px 0 10px}
.chart{width:100%;min-height:60px}
.chart svg{display:block;overflow:visible}
.chart text{fill:var(--ink-2);font-size:11px;font-variant-numeric:tabular-nums}
.gridline{stroke:var(--grid);stroke-width:1}
.axis{stroke:var(--line);stroke-width:1}
.ref{stroke:var(--ink-2);stroke-width:1;stroke-dasharray:4 4}
.cross{stroke:var(--ink-2);stroke-width:1}
.legend{display:flex;flex-wrap:wrap;gap:14px;font-size:12px;color:var(--ink-2);margin:0 0 8px}
.sw{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.sw.line{height:2px;border-radius:1px;vertical-align:3px;width:14px}
.sw.dash{height:0;border-top:1px dashed var(--ink-2);background:none;vertical-align:3px;width:14px}
.tablewrap{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:13px}
th{text-align:left;color:var(--ink-2);font-weight:500;border-bottom:1px solid var(--line);padding:6px 8px;white-space:nowrap}
td{padding:7px 8px;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums;vertical-align:top}
tr:last-child td{border-bottom:0}
.num{text-align:right}
.muted{color:var(--ink-2)}
.empty{color:var(--ink-2);padding:16px 8px;text-align:center}
.status{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.status i{font-style:normal;font-size:10px;line-height:1}
.status.good i{color:var(--good)}.status.warn i{color:var(--warn)}.status.crit i{color:var(--crit)}.status.idle i{color:var(--idle)}.status.done i{color:var(--s1)}
.hbars{display:flex;flex-direction:column;gap:2px}
.hrow{display:grid;grid-template-columns:minmax(90px,140px) 1fr minmax(70px,auto);align-items:center;gap:10px;padding:4px 0;border-radius:6px}
.hrow:hover{background:var(--chip)}
.hl{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ht{height:14px}
.hb{display:block;height:100%;border-radius:0 4px 4px 0;min-width:2px}
.hv{text-align:right;font-variant-numeric:tabular-nums;font-size:13px}
.progress{display:flex;align-items:center;gap:8px}
.progress .track{flex:1;height:6px;border-radius:3px;background:var(--chip);min-width:60px}
.progress .fill{display:block;height:100%;border-radius:3px;background:var(--s1)}
.progress span:last-child{font-variant-numeric:tabular-nums;font-size:12px;color:var(--ink-2);min-width:34px;text-align:right}
.controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px 20px}
.control label{display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px}
.control output{font-variant-numeric:tabular-nums;font-weight:600}
input[type=range]{width:100%;accent-color:var(--s1)}
#tip{position:fixed;left:0;top:0;pointer-events:none;background:var(--tip);color:var(--tip-ink);font-size:12px;line-height:1.4;padding:6px 8px;border-radius:6px;opacity:0;transition:opacity .12s;z-index:10;max-width:280px;white-space:pre-line;font-variant-numeric:tabular-nums}
footer{color:var(--ink-2);font-size:12px;margin-top:16px}
@media (max-width:560px){main{padding:16px 12px 32px}h1{font-size:19px}.tile .value{font-size:20px}.grid{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
`,ze=String.raw`
var LOC = DATA.numberLocale;
function nf(o){ return new Intl.NumberFormat(LOC, o); }
function num(v, d){ d = d || 0; return nf({ minimumFractionDigits: d, maximumFractionDigits: d }).format(v); }
function eur(v){ return nf({ style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v); }
function keur(v){ return nf({ style: 'currency', currency: 'EUR', notation: 'compact', maximumFractionDigits: Math.abs(v) >= 1e6 ? 2 : 0 }).format(v); }
function pct(v, d){ return nf({ style: 'percent', minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }).format(v); }
function esc(s){ return String(s).replace(/[&<>"']/g, function(c){ return '&#' + c.charCodeAt(0) + ';'; }); }
function byId(id){ return document.getElementById(id); }
function addDays(days){ var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + days); return d; }
function dateText(d, o){ return new Intl.DateTimeFormat(LOC, o || { day: 'numeric', month: 'short' }).format(d); }

var tip = document.createElement('div');
tip.id = 'tip';
tip.setAttribute('role', 'tooltip');
document.body.appendChild(tip);
function showTip(text, x, y){
  tip.textContent = text;
  tip.style.opacity = '1';
  var w = tip.offsetWidth, h = tip.offsetHeight;
  var left = Math.max(8, Math.min(x + 14, window.innerWidth - w - 8));
  var top = y - h - 12 < 8 ? y + 18 : y - h - 12;
  tip.style.transform = 'translate(' + left + 'px,' + top + 'px)';
}
function hideTip(){ tip.style.opacity = '0'; }
document.addEventListener('pointermove', function(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-tip]') : null;
  if (t) showTip(t.getAttribute('data-tip'), e.clientX, e.clientY);
  else if (!(e.target && e.target.closest && e.target.closest('[data-cross]'))) hideTip();
});
document.addEventListener('pointerleave', hideTip);
window.addEventListener('scroll', hideTip, true);

function chips(host, options, value, onChange){
  function draw(){
    host.querySelectorAll('button').forEach(function(b){ b.setAttribute('aria-pressed', String(b.getAttribute('data-value') === value)); });
  }
  host.innerHTML += options.map(function(o){ return '<button type="button" class="chip" data-value="' + esc(o.value) + '">' + esc(o.label) + '</button>'; }).join('');
  host.addEventListener('click', function(e){
    var b = e.target.closest('button[data-value]');
    if (!b) return;
    value = b.getAttribute('data-value');
    draw();
    onChange(value);
  });
  draw();
}

function niceMax(v){
  if (v <= 0) return 1;
  var p = Math.pow(10, Math.floor(Math.log(v) / Math.LN10));
  var n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
function chartWidth(host){ return Math.max(260, Math.floor(host.clientWidth || 600)); }
function yScale(values, top, height){
  var lo = Math.min(0, Math.min.apply(null, values)), hi = Math.max(0, Math.max.apply(null, values));
  hi = hi > 0 ? niceMax(hi) : 0;
  lo = lo < 0 ? -niceMax(-lo) : 0;
  if (hi === lo) hi = lo + 1;
  return { lo: lo, hi: hi, at: function(v){ return top + height - (v - lo) / (hi - lo) * height; } };
}
function gridLines(s, y, left, right, fmt){
  var out = '';
  for (var g = 0; g <= 4; g++) {
    var v = s.lo + (s.hi - s.lo) * g / 4, py = s.at(v).toFixed(1);
    out += '<line class="gridline" x1="' + left + '" x2="' + right + '" y1="' + py + '" y2="' + py + '"/>';
    out += '<text x="' + (left - 8) + '" y="' + (+py + 4) + '" text-anchor="end">' + esc(fmt(v, true)) + '</text>';
  }
  return out;
}
function xLabels(labels, x, bottom, room){
  var step = Math.max(1, Math.ceil(labels.length / Math.max(2, Math.floor(room / 56)))), out = '';
  labels.forEach(function(l, i){ if (i % step === 0) out += '<text x="' + x(i).toFixed(1) + '" y="' + bottom + '" text-anchor="middle">' + esc(l) + '</text>'; });
  return out;
}

/** o: { label, labels, series: [{ name, values, color, area }], refs: [{ value, name }], fmt, height } */
function lineChart(host, o){
  var w = chartWidth(host), h = o.height || 220, pl = 58, pr = 14, pt = 10, pb = 26;
  var iw = w - pl - pr, ih = h - pt - pb, n = o.labels.length;
  var all = [];
  o.series.forEach(function(s){ all = all.concat(s.values); });
  (o.refs || []).forEach(function(r){ all.push(r.value); });
  var s = yScale(all, pt, ih);
  function x(i){ return pl + (n < 2 ? iw / 2 : i * iw / (n - 1)); }
  var out = '<svg width="' + w + '" height="' + h + '" role="img" aria-label="' + esc(o.label) + '">';
  out += gridLines(s, s.at, pl, w - pr, o.fmt);
  out += xLabels(o.labels, x, h - 6, iw);
  (o.refs || []).forEach(function(r){
    var py = s.at(r.value).toFixed(1);
    out += '<line class="ref" x1="' + pl + '" x2="' + (w - pr) + '" y1="' + py + '" y2="' + py + '"/>';
    out += '<text x="' + (w - pr) + '" y="' + (py - 5) + '" text-anchor="end">' + esc(r.name) + '</text>';
  });
  o.series.forEach(function(sr){
    var pts = sr.values.map(function(v, i){ return x(i).toFixed(1) + ',' + s.at(v).toFixed(1); });
    if (sr.area) out += '<path d="M' + pts.join('L') + 'L' + x(n - 1).toFixed(1) + ',' + s.at(Math.max(s.lo, 0)).toFixed(1) + 'L' + x(0).toFixed(1) + ',' + s.at(Math.max(s.lo, 0)).toFixed(1) + 'Z" fill="' + sr.color + '" fill-opacity=".12"/>';
    out += '<path d="M' + pts.join('L') + '" fill="none" stroke="' + sr.color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
  });
  out += '<line class="cross" y1="' + pt + '" y2="' + (pt + ih) + '" visibility="hidden"/>';
  o.series.forEach(function(sr){ out += '<circle class="dot" r="4" fill="' + sr.color + '" stroke="var(--surface)" stroke-width="2" visibility="hidden"/>'; });
  out += '<rect data-cross="1" x="' + pl + '" y="' + pt + '" width="' + iw + '" height="' + ih + '" fill="transparent"/></svg>';
  host.innerHTML = out;
  var svg = host.firstChild, cross = svg.querySelector('.cross'), dots = svg.querySelectorAll('.dot'), over = svg.querySelector('[data-cross]');
  function hide(){ cross.setAttribute('visibility', 'hidden'); dots.forEach(function(d){ d.setAttribute('visibility', 'hidden'); }); hideTip(); }
  over.addEventListener('pointermove', function(e){
    var r = svg.getBoundingClientRect();
    var i = n < 2 ? 0 : Math.round((e.clientX - r.left - pl) / (iw / (n - 1)));
    i = Math.max(0, Math.min(n - 1, i));
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
    o.series.forEach(function(sr, k){ dots[k].setAttribute('cx', x(i)); dots[k].setAttribute('cy', s.at(sr.values[i])); dots[k].setAttribute('visibility', 'visible'); });
    showTip(o.labels[i] + '\n' + o.series.map(function(sr){ return sr.name + ': ' + o.fmt(sr.values[i]); }).join('\n'), e.clientX, e.clientY);
  });
  over.addEventListener('pointerleave', hide);
}

function columnPath(x, w, y0, y1, r){
  if (y1 <= y0) return 'M' + x + ',' + y0 + 'V' + (y1 + r) + 'Q' + x + ',' + y1 + ' ' + (x + r) + ',' + y1 + 'H' + (x + w - r) + 'Q' + (x + w) + ',' + y1 + ' ' + (x + w) + ',' + (y1 + r) + 'V' + y0 + 'Z';
  return 'M' + x + ',' + y0 + 'V' + (y1 - r) + 'Q' + x + ',' + y1 + ' ' + (x + r) + ',' + y1 + 'H' + (x + w - r) + 'Q' + (x + w) + ',' + y1 + ' ' + (x + w) + ',' + (y1 - r) + 'V' + y0 + 'Z';
}

/** o: { label, labels, values, color(v, i), tip(i), fmt, height } */
function columnChart(host, o){
  var w = chartWidth(host), h = o.height || 220, pl = 58, pr = 14, pt = 10, pb = 26;
  var iw = w - pl - pr, ih = h - pt - pb, n = o.values.length, band = iw / n;
  var bw = Math.max(4, Math.min(34, band - 2 - band * 0.3));
  var s = yScale(o.values, pt, ih);
  function x(i){ return pl + i * band + band / 2; }
  var out = '<svg width="' + w + '" height="' + h + '" role="img" aria-label="' + esc(o.label) + '">';
  out += gridLines(s, s.at, pl, w - pr, o.fmt);
  out += xLabels(o.labels, x, h - 6, iw);
  var y0 = s.at(0);
  o.values.forEach(function(v, i){
    var y1 = s.at(v), r = Math.min(4, bw / 2, Math.abs(y1 - y0));
    var left = x(i) - bw / 2;
    out += '<path d="' + columnPath(+left.toFixed(1), +bw.toFixed(1), +y0.toFixed(1), +y1.toFixed(1), r) + '" fill="' + o.color(v, i) + '"/>';
  });
  out += '<line class="axis" x1="' + pl + '" x2="' + (w - pr) + '" y1="' + y0.toFixed(1) + '" y2="' + y0.toFixed(1) + '"/>';
  o.values.forEach(function(v, i){
    out += '<rect x="' + (pl + i * band).toFixed(1) + '" y="' + pt + '" width="' + band.toFixed(1) + '" height="' + ih + '" fill="transparent" data-tip="' + esc(o.tip ? o.tip(i) : o.labels[i] + ': ' + o.fmt(v)) + '"/>';
  });
  host.innerHTML = out + '</svg>';
}

/** rows: [{ label, value, color, tip }] */
function hbars(host, rows, fmt){
  var max = Math.max.apply(null, rows.map(function(r){ return r.value; }).concat([1]));
  host.innerHTML = '<div class="hbars">' + rows.map(function(r){
    return '<div class="hrow" data-tip="' + esc(r.tip || (r.label + ': ' + fmt(r.value))) + '"><span class="hl">' + esc(r.label) + '</span><span class="ht"><span class="hb" style="width:' + (r.value / max * 100).toFixed(1) + '%;background:' + r.color + '"></span></span><span class="hv">' + esc(fmt(r.value)) + '</span></div>';
  }).join('') + '</div>';
}

function onResize(fn){
  var timer;
  window.addEventListener('resize', function(){ clearTimeout(timer); timer = setTimeout(fn, 80); });
}
`;function I(e){let t={...e.data,numberLocale:Ie[e.locale]};return`<!doctype html>
<html lang="${e.locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${F(e.title)}</title>
<style>${Re}</style>
</head>
<body>
<main>
<header>
<div>
<p class="kicker">${F(Fe)} · ${F(e.kicker)}</p>
<h1>${F(e.title)}</h1>
<p class="lede">${F(e.lede)}</p>
</div>
<p class="stamp" id="stamp"></p>
</header>
${e.body}
<footer>${F(e.footer)}</footer>
</main>
<script>
var DATA = ${Le(t)};
${ze}
byId('stamp').textContent = DATA.stampLabel ? DATA.stampLabel + ' ' + dateText(new Date(), { day: 'numeric', month: 'long', year: 'numeric' }) : '';
${e.script}
<\/script>
</body>
</html>
`}var Be=124e4,Ve=4e5,He={subscriptions:[236e3,240700,245500,250400,255400,260500,265700,271e3,276400,281900,287500,293200],oneOff:[18e4,18e3,24e3,0,12e3,3e4,0,15e3,0,22e3,0,4e4],payroll:[168e3,168e3,171e3,171e3,171e3,342e3,174e3,174e3,174e3,174e3,348e3,174e3],rentAndOffice:[14e3,14e3,14e3,14e3,14e3,14e3,14e3,14e3,14e3,14e3,14e3,14e3],cloud:[21e3,21400,21800,22300,22700,23200,23600,24100,24600,25100,25600,26100],marketing:[18e3,53e3,53e3,18e3,18e3,22e3,18e3,18e3,26e3,18e3,18e3,18e3],taxes:[0,45e3,0,0,45e3,0,0,45e3,0,0,45e3,0],expansion:[0,0,24e3,84e3,26e3,26e3,26e3,26e3,26e3,26e3,52e3,26e3]},Ue=String.raw`
var T = DATA.t, P = DATA.plan;
function months(){
  var out = [], d = new Date();
  d.setDate(1);
  for (var i = 0; i < 12; i++) { d.setMonth(d.getMonth() + 1); out.push(new Date(d)); }
  return out;
}
function compute(){
  var change = +byId('scenario').value / 100, expansion = byId('expansion').checked;
  var balance = DATA.opening, rows = [];
  for (var i = 0; i < 12; i++) {
    var inflow = Math.round(P.subscriptions[i] * (1 + change)) + P.oneOff[i];
    var outflow = P.payroll[i] + P.rentAndOffice[i] + P.cloud[i] + P.marketing[i] + P.taxes[i] + (expansion ? P.expansion[i] : 0);
    balance += inflow - outflow;
    rows.push({ inflow: inflow, outflow: outflow, net: inflow - outflow, balance: balance });
  }
  return rows;
}
function render(){
  var rows = compute(), ms = months();
  var labels = ms.map(function(d){ return dateText(d, { month: 'short' }); });
  var full = ms.map(function(d){ return dateText(d, { month: 'long', year: 'numeric' }); });
  var change = +byId('scenario').value;
  byId('scenario-out').textContent = (change > 0 ? '+' : '') + pct(change / 100);
  var low = rows.reduce(function(m, r, i){ return r.balance < rows[m].balance ? i : m; }, 0);
  var avgNet = rows.reduce(function(s, r){ return s + r.net; }, 0) / 12;
  byId('t-now').textContent = eur(DATA.opening);
  byId('t-end').textContent = eur(rows[11].balance);
  byId('t-low').textContent = eur(rows[low].balance);
  byId('t-low-note').textContent = full[low];
  byId('t-net').textContent = eur(Math.round(avgNet));
  var below = rows.filter(function(r){ return r.balance < DATA.minimum; }).length;
  byId('t-alert').innerHTML = below
    ? '<span class="status crit"><i aria-hidden="true">■</i>' + esc(T.below.replace('{n}', num(below))) + '</span>'
    : '<span class="status good"><i aria-hidden="true">●</i>' + esc(T.above) + '</span>';
  lineChart(byId('balance'), {
    label: T.balance, labels: labels, fmt: keur,
    series: [{ name: T.balance, values: rows.map(function(r){ return r.balance; }), color: 'var(--s1)', area: true }],
    refs: [{ value: DATA.minimum, name: T.minimum }]
  });
  columnChart(byId('net'), {
    label: T.net, labels: labels, values: rows.map(function(r){ return r.net; }), fmt: keur,
    color: function(v){ return v < 0 ? 'var(--neg)' : 'var(--pos)'; },
    tip: function(i){ return full[i] + '\n' + T.inflow + ': ' + eur(rows[i].inflow) + '\n' + T.outflow + ': ' + eur(rows[i].outflow) + '\n' + T.net + ': ' + eur(rows[i].net); }
  });
  byId('rows').innerHTML = rows.map(function(r, i){
    return '<tr><td>' + esc(full[i]) + '</td><td class="num">' + eur(r.inflow) + '</td><td class="num">' + eur(r.outflow) + '</td><td class="num">' + eur(r.net) + '</td><td class="num">' + eur(r.balance) + '</td></tr>';
  }).join('');
}
byId('scenario').addEventListener('input', render);
byId('expansion').addEventListener('change', render);
render();
onResize(render);
`;function We(e){let t=(t,n)=>P(e,t,n);return I({locale:e,title:t(`Liquiditätsplanung 12 Monate`,`12-month cash flow plan`),kicker:t(`Finanzen`,`Finance`),lede:t(`Kontostand, Ein- und Auszahlungen mit Szenario für Umsatz und Expansion`,`Bank balance, receipts and payments with a revenue and expansion scenario`),footer:t(`Planwerte in Euro. Gehälter mit Urlaubs- und Weihnachtsgeld (14 Gehälter), Steuern quartalsweise. Mindestliquidität laut Finanzierungsvereinbarung.`,`Plan values in euros. Payroll includes holiday and Christmas bonuses (14 salaries), taxes quarterly. Minimum liquidity per the financing agreement.`),body:`
<section class="card" style="margin-bottom:12px">
  <div class="controls">
    <div class="control"><label for="scenario"><span>${t(`Umsatzszenario (Abos)`,`Revenue scenario (subscriptions)`)}</span><output id="scenario-out"></output></label><input id="scenario" type="range" min="-20" max="20" step="5" value="0"></div>
    <div class="control"><label for="expansion"><span>${t(`Expansion Deutschland einplanen`,`Include Germany expansion`)}</span></label><label style="justify-content:flex-start;gap:8px"><input id="expansion" type="checkbox" checked> <span class="muted">${t(`Drei Stellen und Büro München`,`Three hires and Munich office`)}</span></label></div>
  </div>
</section>
<section class="tiles">
  <div class="tile"><div class="label">${t(`Kontostand heute`,`Balance today`)}</div><div class="value" id="t-now"></div></div>
  <div class="tile"><div class="label">${t(`In 12 Monaten`,`In 12 months`)}</div><div class="value" id="t-end"></div></div>
  <div class="tile"><div class="label">${t(`Tiefster Stand`,`Lowest balance`)}</div><div class="value" id="t-low"></div><div class="note" id="t-low-note"></div></div>
  <div class="tile"><div class="label">${t(`Ø Netto pro Monat`,`Avg. net per month`)}</div><div class="value" id="t-net"></div></div>
  <div class="tile"><div class="label">${t(`Mindestliquidität`,`Minimum liquidity`)}</div><div class="value" style="font-size:16px;margin-top:8px" id="t-alert"></div></div>
</section>
<section class="grid">
  <div class="card"><h2>${t(`Kontostand`,`Bank balance`)}</h2><p class="sub">${t(`Monatsende, gestrichelt: Mindestliquidität`,`Month end, dashed: minimum liquidity`)}</p><div class="chart" id="balance"></div></div>
  <div class="card"><h2>${t(`Netto-Cashflow`,`Net cash flow`)}</h2><p class="sub">${t(`Einzahlungen minus Auszahlungen`,`Receipts minus payments`)}</p>
    <div class="legend"><span><span class="sw" style="background:var(--pos)"></span>${t(`Überschuss`,`Surplus`)}</span><span><span class="sw" style="background:var(--neg)"></span>${t(`Abfluss`,`Outflow`)}</span></div>
    <div class="chart" id="net"></div></div>
  <div class="card wide"><h2>${t(`Monatsübersicht`,`Monthly overview`)}</h2>
    <div class="tablewrap"><table><thead><tr><th>${t(`Monat`,`Month`)}</th><th class="num">${t(`Einzahlungen`,`Receipts`)}</th><th class="num">${t(`Auszahlungen`,`Payments`)}</th><th class="num">${t(`Netto`,`Net`)}</th><th class="num">${t(`Kontostand`,`Balance`)}</th></tr></thead><tbody id="rows"></tbody></table></div>
  </div>
</section>`,data:{stampLabel:t(`Stand`,`As of`),opening:Be,minimum:Ve,plan:He,t:{balance:t(`Kontostand`,`Balance`),minimum:t(`Mindestliquidität`,`Minimum liquidity`),net:t(`Netto`,`Net`),inflow:t(`Einzahlungen`,`Receipts`),outflow:t(`Auszahlungen`,`Payments`),below:t(`{n} Monate darunter`,`{n} months below`),above:t(`Immer eingehalten`,`Always met`)}},script:Ue})}var Ge=[{key:`sophie`,name:`Sophie Wagner`},{key:`jonas`,name:`Jonas Berger`},{key:`clara`,name:`Clara Neumann`},{key:`tobias`,name:`Tobias Schmid`}],Ke=[{key:`lead`,de:`Lead`,en:`Lead`},{key:`qualified`,de:`Qualifiziert`,en:`Qualified`},{key:`proposal`,de:`Angebot`,en:`Proposal`},{key:`negotiation`,de:`Verhandlung`,en:`Negotiation`},{key:`upgrade`,de:`Upgrade`,en:`Upgrade`}],qe=[{company:`Donautal Logistik AG`,city:`Regensburg`,stage:`proposal`,value:113760,probability:.6,owner:`sophie`,next:{de:`Rückfragen zum SLA klären`,en:`Clarify SLA questions`}},{company:`Stadtwerke Feldkirch`,city:`Feldkirch`,stage:`negotiation`,value:84e3,probability:.45,owner:`sophie`,next:{de:`Angebot bis 18.12. abgeben`,en:`Submit bid by 18 Dec`}},{company:`Hofmann Maschinenbau GmbH`,city:`Stuttgart`,stage:`qualified`,value:66e3,probability:.35,owner:`sophie`,next:{de:`Pilot mit zwei Kunden planen`,en:`Plan pilot with two customers`}},{company:`Rechenzentrum Süd GmbH`,city:`Nürnberg`,stage:`qualified`,value:42e3,probability:.3,owner:`sophie`,next:{de:`Sicherheitsfragebogen beantworten`,en:`Answer security questionnaire`}},{company:`Nordlicht Energie GmbH`,city:`Hamburg`,stage:`lead`,value:3e4,probability:.15,owner:`clara`,next:{de:`Erstgespräch vereinbaren`,en:`Book first call`}},{company:`Bergwerk Outdoor GmbH`,city:`Innsbruck`,stage:`qualified`,value:18960,probability:.4,owner:`jonas`,next:{de:`Demo Filial-App`,en:`Store app demo`}},{company:`Zirbenholz Möbelmanufaktur`,city:`Schwaz`,stage:`proposal`,value:14220,probability:.55,owner:`jonas`,next:{de:`Angebot nachfassen`,en:`Follow up on proposal`}},{company:`Kanzlei Pichler & Partner`,city:`Wien`,stage:`negotiation`,value:11400,probability:.7,owner:`clara`,next:{de:`Vertragsentwurf an Kanzlei`,en:`Send draft contract`}},{company:`Bäckerei Steinbauer GmbH`,city:`Linz`,stage:`upgrade`,value:9480,probability:.8,owner:`jonas`,next:{de:`Upgrade-Angebot nachfassen`,en:`Follow up on upgrade offer`}},{company:`Moser Steuerberatung`,city:`Wien`,stage:`lead`,value:6840,probability:.25,owner:`clara`,next:{de:`Bedarf im Team klären`,en:`Scope needs with the team`}},{company:`Praxisgemeinschaft Dr. Weber`,city:`Graz`,stage:`lead`,value:5400,probability:.2,owner:`tobias`,next:{de:`DSGVO-Unterlagen schicken`,en:`Send GDPR documents`}}],Je={sophie:[24e3,0,38400,12e3,0,52800,18e3,0,31200,0,45600,21600],jonas:[4740,9480,0,7110,5400,0,12640,4740,0,9480,6320,0],clara:[0,0,0,0,0,0,0,0,0,5400,0,6840],tobias:[2160,0,3240,0,0,2700,0,1620,0,0,2160,0]},Ye=String.raw`
var T = DATA.t, state = 'all';
var STAGE_COLORS = ['var(--seq1)', 'var(--seq2)', 'var(--seq3)', 'var(--seq4)', 'var(--seq5)'];
function stageName(key){ for (var i = 0; i < DATA.stages.length; i++) if (DATA.stages[i].key === key) return DATA.stages[i].name; return key; }
function ownerName(key){ for (var i = 0; i < DATA.owners.length; i++) if (DATA.owners[i].key === key) return DATA.owners[i].name; return key; }
function deals(){ return DATA.deals.filter(function(d){ return state === 'all' || d.owner === state; }); }
function monthLabels(){
  var out = [], d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 11);
  for (var i = 0; i < 12; i++) { out.push(dateText(d, { month: 'short' })); d.setMonth(d.getMonth() + 1); }
  return out;
}
function won(){
  var keys = state === 'all' ? DATA.owners.map(function(o){ return o.key; }) : [state];
  return DATA.won[keys[0]].map(function(_, i){ return keys.reduce(function(s, k){ return s + DATA.won[k][i]; }, 0); });
}
function render(){
  var list = deals();
  var total = list.reduce(function(s, d){ return s + d.value; }, 0);
  var weighted = list.reduce(function(s, d){ return s + d.value * d.probability; }, 0);
  var wonValues = won(), wonTotal = wonValues.reduce(function(s, v){ return s + v; }, 0);
  byId('t-total').textContent = eur(total);
  byId('t-weighted').textContent = eur(Math.round(weighted));
  byId('t-open').textContent = num(list.length);
  byId('t-prob').textContent = list.length ? pct(weighted / total) : '–';
  byId('t-won').textContent = eur(wonTotal);
  hbars(byId('funnel'), DATA.stages.map(function(s, i){
    var inStage = list.filter(function(d){ return d.stage === s.key; });
    var value = inStage.reduce(function(sum, d){ return sum + d.value; }, 0);
    return { label: s.name, value: value, color: STAGE_COLORS[i], tip: s.name + '\n' + eur(value) + ' · ' + inStage.length + ' ' + T.deals };
  }), keur);
  var labels = monthLabels();
  columnChart(byId('won'), {
    label: T.wonTitle, labels: labels, values: wonValues, fmt: keur,
    color: function(){ return 'var(--s1)'; },
    tip: function(i){ return labels[i] + ': ' + eur(wonValues[i]); }
  });
  var rows = list.slice().sort(function(a, b){ return b.value * b.probability - a.value * a.probability; });
  byId('deals').innerHTML = rows.length ? rows.map(function(d){
    return '<tr><td>' + esc(d.company) + '<div class="muted">' + esc(d.city) + '</div></td><td>' + esc(stageName(d.stage)) + '</td><td class="num">' + eur(d.value) + '</td><td class="num">' + pct(d.probability) + '</td><td class="num">' + eur(Math.round(d.value * d.probability)) + '</td><td>' + esc(d.next) + '</td><td>' + esc(ownerName(d.owner)) + '</td></tr>';
  }).join('') : '<tr><td colspan="7" class="empty">' + esc(T.none) + '</td></tr>';
}
chips(byId('owner'), [{ value: 'all', label: T.all }].concat(DATA.owners.map(function(o){ return { value: o.key, label: o.name }; })), state, function(v){ state = v; render(); });
render();
onResize(render);
`;function L(e){let t=(t,n)=>P(e,t,n);return I({locale:e,title:t(`Vertriebs-Pipeline Q4`,`Sales pipeline Q4`),kicker:t(`Vertrieb DACH`,`Sales DACH`),lede:t(`Offene Chancen, gewichteter Wert und Abschlüsse der letzten zwölf Monate`,`Open opportunities, weighted value and deals won over the last twelve months`),footer:t(`Quelle: CRM-Pipeline „Neukunden DACH“, Werte in Euro pro Jahr. Gewichtet = Wert × Wahrscheinlichkeit.`,`Source: CRM pipeline “New customers DACH”, values in euros per year. Weighted = value × probability.`),body:`
<div class="filters" id="owner"><span class="label">${t(`Verantwortlich`,`Owner`)}</span></div>
<section class="tiles">
  <div class="tile"><div class="label">${t(`Pipeline gesamt`,`Total pipeline`)}</div><div class="value" id="t-total"></div><div class="note">${t(`Jahreswert offener Deals`,`Annual value of open deals`)}</div></div>
  <div class="tile"><div class="label">${t(`Gewichtet`,`Weighted`)}</div><div class="value" id="t-weighted"></div><div class="note">${t(`nach Abschlusswahrscheinlichkeit`,`by win probability`)}</div></div>
  <div class="tile"><div class="label">${t(`Offene Deals`,`Open deals`)}</div><div class="value" id="t-open"></div></div>
  <div class="tile"><div class="label">${t(`Ø Wahrscheinlichkeit`,`Avg. probability`)}</div><div class="value" id="t-prob"></div><div class="note">${t(`wertgewichtet`,`value-weighted`)}</div></div>
  <div class="tile"><div class="label">${t(`Gewonnen (12 Monate)`,`Won (12 months)`)}</div><div class="value" id="t-won"></div></div>
</section>
<section class="grid">
  <div class="card"><h2>${t(`Pipeline nach Phase`,`Pipeline by stage`)}</h2><p class="sub">${t(`Summe der Jahreswerte je Phase`,`Sum of annual values per stage`)}</p><div class="chart" id="funnel"></div></div>
  <div class="card"><h2>${t(`Gewonnen pro Monat`,`Won per month`)}</h2><p class="sub">${t(`Neuer Jahresvertragswert`,`New annual contract value`)}</p><div class="chart" id="won"></div></div>
  <div class="card wide"><h2>${t(`Offene Deals`,`Open deals`)}</h2><p class="sub">${t(`Sortiert nach gewichtetem Wert`,`Sorted by weighted value`)}</p>
    <div class="tablewrap"><table><thead><tr><th>${t(`Firma`,`Company`)}</th><th>${t(`Phase`,`Stage`)}</th><th class="num">${t(`Wert p. a.`,`Value p.a.`)}</th><th class="num">${t(`Wahrsch.`,`Prob.`)}</th><th class="num">${t(`Gewichtet`,`Weighted`)}</th><th>${t(`Nächster Schritt`,`Next step`)}</th><th>${t(`Verantwortlich`,`Owner`)}</th></tr></thead><tbody id="deals"></tbody></table></div>
  </div>
</section>`,data:{stampLabel:t(`Stand`,`As of`),owners:Ge,stages:Ke.map(t=>({key:t.key,name:t[e]})),deals:qe.map(t=>({...t,next:t.next[e]})),won:Je,t:{all:t(`Alle`,`All`),deals:t(`Deals`,`deals`),none:t(`Keine offenen Deals`,`No open deals`),wonTitle:t(`Gewonnen pro Monat`,`Won per month`)}},script:Ye})}var Xe=[{name:{de:`Release 4.3 „Gletscher“`,en:`Release 4.3 “Glacier”`},lead:`Maximilian Gruber`,status:`atRisk`,progress:.68,budget:.74,start:-40,due:47,note:{de:`Konfliktauflösung im Offline-Modus aufwendiger als geplant`,en:`Offline conflict resolution harder than planned`},milestones:[{day:10,name:{de:`Feature Freeze`,en:`Feature freeze`}},{day:30,name:{de:`QA-Runde abgeschlossen`,en:`QA round done`}},{day:47,name:{de:`Release & Release Notes`,en:`Release & release notes`}}]},{name:{de:`ISO/IEC 27001 & NIS2`,en:`ISO/IEC 27001 & NIS2`},lead:`Lena Hofer`,status:`critical`,progress:.52,budget:.81,start:-60,due:60,note:{de:`Lieferantenbewertung offen, Auditor-Termin fix`,en:`Supplier assessment open, audit date fixed`},milestones:[{day:17,name:{de:`Stage-1-Audit`,en:`Stage 1 audit`}},{day:60,name:{de:`Zertifizierungsaudit`,en:`Certification audit`}}]},{name:{de:`Kundenportal Relaunch`,en:`Customer Portal Relaunch`},lead:`Lukas Mayer`,status:`onTrack`,progress:.45,budget:.4,start:-45,due:90,note:{de:`Designsystem abgenommen, API-Anbindung läuft`,en:`Design system approved, API work in progress`},milestones:[{day:24,name:{de:`Beta für Pilotkunden`,en:`Beta for pilot customers`}},{day:90,name:{de:`Go-live`,en:`Go-live`}}]},{name:{de:`Expansion Deutschland 2027`,en:`Germany Expansion 2027`},lead:`Sophie Wagner`,status:`onTrack`,progress:.3,budget:.22,start:-30,due:130,note:{de:`Zwei von drei Stellen besetzt`,en:`Two of three roles hired`},milestones:[{day:38,name:{de:`Partnerprogramm startet`,en:`Partner program launch`}},{day:56,name:{de:`Büro München eröffnet`,en:`Munich office opens`}}]},{name:{de:`Jahresabschluss 2026`,en:`Annual Accounts 2026`},lead:`Anna Steiner`,status:`onTrack`,progress:.15,budget:.1,start:-5,due:88,note:{de:`Inventur geplant, Belege zu 80 % gebucht`,en:`Stocktake scheduled, 80% of receipts booked`},milestones:[{day:24,name:{de:`Inventur`,en:`Stocktake`}},{day:88,name:{de:`Übergabe an Steuerberatung`,en:`Handover to tax advisor`}}]},{name:{de:`Kampagne Q1 2027`,en:`Q1 2027 Campaign`},lead:`Katharina Huber`,status:`planned`,progress:.05,budget:.08,start:10,due:100,note:{de:`Start nach Freigabe des Budgets`,en:`Starts once the budget is approved`},milestones:[{day:31,name:{de:`Messe-Landingpage live`,en:`Trade fair landing page live`}}]},{name:{de:`Onboarding Brauerei Kaltenbach`,en:`Kaltenbach Brewery Onboarding`},lead:`Jonas Berger`,status:`done`,progress:1,budget:.92,start:-48,due:-14,note:{de:`Abnahme unterschrieben`,en:`Acceptance signed`},milestones:[{day:-14,name:{de:`Abnahme`,en:`Acceptance`}}]}],Ze={onTrack:{de:`Im Plan`,en:`On track`},atRisk:{de:`Gefährdet`,en:`At risk`},critical:{de:`Kritisch`,en:`Critical`},planned:{de:`Geplant`,en:`Planned`},done:{de:`Abgeschlossen`,en:`Done`}},Qe=String.raw`
var T = DATA.t, filter = 'all';
var STATUS = {
  onTrack: { cls: 'good', icon: '●', color: 'var(--good)' },
  atRisk: { cls: 'warn', icon: '▲', color: 'var(--warn)' },
  critical: { cls: 'crit', icon: '■', color: 'var(--crit)' },
  planned: { cls: 'idle', icon: '○', color: 'var(--idle)' },
  done: { cls: 'done', icon: '✓', color: 'var(--s1)' }
};
function statusChip(s){ return '<span class="status ' + STATUS[s].cls + '"><i aria-hidden="true">' + STATUS[s].icon + '</i>' + esc(DATA.statusNames[s]) + '</span>'; }
function nextMilestone(p){ for (var i = 0; i < p.milestones.length; i++) if (p.milestones[i].day >= 0) return p.milestones[i]; return p.milestones[p.milestones.length - 1]; }
function shown(){ return DATA.projects.filter(function(p){ return filter === 'all' || p.status === filter; }); }
function count(s){ return DATA.projects.filter(function(p){ return p.status === s; }).length; }
byId('t-active').textContent = num(DATA.projects.filter(function(p){ return p.status !== 'done'; }).length);
byId('t-track').textContent = num(count('onTrack'));
byId('t-risk').textContent = num(count('atRisk') + count('critical'));
var upcoming = [];
DATA.projects.forEach(function(p){ p.milestones.forEach(function(m){ if (m.day >= 0 && m.day <= 30) upcoming.push(m); }); });
byId('t-miles').textContent = num(upcoming.length);
function renderTable(){
  var rows = shown();
  byId('rows').innerHTML = rows.length ? rows.map(function(p){
    var m = nextMilestone(p), over = p.budget > p.progress + 0.15 && p.status !== 'done';
    return '<tr><td>' + esc(p.name) + '<div class="muted">' + esc(p.note) + '</div></td><td>' + statusChip(p.status) + '</td><td><div class="progress"><span class="track"><span class="fill" style="width:' + Math.round(p.progress * 100) + '%"></span></span><span>' + pct(p.progress) + '</span></div></td><td class="num">' + pct(p.budget) + (over ? ' <span class="status warn"><i aria-hidden="true">▲</i></span>' : '') + '</td><td>' + esc(m.name) + '<div class="muted">' + dateText(addDays(m.day)) + '</div></td><td>' + esc(p.lead) + '</td></tr>';
  }).join('') : '<tr><td colspan="6" class="empty">' + esc(T.none) + '</td></tr>';
}
function renderTimeline(){
  var host = byId('timeline'), rows = shown();
  var w = chartWidth(host), label = Math.min(200, Math.max(110, w * 0.26)), pr = 14, rowH = 30, top = 22;
  var from = -30, to = 120, iw = w - label - pr, h = top + rows.length * rowH + 6;
  function x(day){ return label + (Math.max(from, Math.min(to, day)) - from) / (to - from) * iw; }
  var out = '<svg width="' + w + '" height="' + h + '" role="img" aria-label="' + esc(T.timeline) + '">';
  var d = addDays(from); d.setDate(1); d.setMonth(d.getMonth() + 1);
  while (d <= addDays(to)) {
    var day = Math.round((d - addDays(0)) / 864e5), px = x(day).toFixed(1);
    out += '<line class="gridline" x1="' + px + '" x2="' + px + '" y1="' + (top - 6) + '" y2="' + h + '"/><text x="' + (+px + 4) + '" y="12">' + esc(dateText(d, { month: 'short' })) + '</text>';
    d.setMonth(d.getMonth() + 1);
  }
  rows.forEach(function(p, i){
    var y = top + i * rowH, x0 = x(p.start), x1 = x(p.due), bw = Math.max(2, x1 - x0);
    var name = p.name.length > 30 ? p.name.slice(0, 29) + '…' : p.name;
    out += '<text x="0" y="' + (y + 18) + '" style="fill:var(--ink)">' + esc(name) + '</text>';
    out += '<rect x="' + x0.toFixed(1) + '" y="' + (y + 8) + '" width="' + bw.toFixed(1) + '" height="12" rx="4" fill="var(--chip)" data-tip="' + esc(p.name + '\n' + dateText(addDays(p.start)) + ' – ' + dateText(addDays(p.due)) + '\n' + DATA.statusNames[p.status] + ' · ' + pct(p.progress)) + '"/>';
    out += '<rect x="' + x0.toFixed(1) + '" y="' + (y + 8) + '" width="' + (bw * p.progress).toFixed(1) + '" height="12" rx="4" fill="' + STATUS[p.status].color + '" pointer-events="none"/>';
    p.milestones.forEach(function(m){
      if (m.day < from || m.day > to) return;
      var mx = x(m.day), my = y + 14;
      out += '<path d="M' + mx.toFixed(1) + ',' + (my - 7) + 'l7,7l-7,7l-7,-7z" fill="var(--ink)" stroke="var(--surface)" stroke-width="2" data-tip="' + esc(m.name + '\n' + dateText(addDays(m.day), { weekday: 'short', day: 'numeric', month: 'long' })) + '"/>';
    });
  });
  var tx = x(0).toFixed(1);
  out += '<line class="ref" x1="' + tx + '" x2="' + tx + '" y1="' + (top - 6) + '" y2="' + h + '"/><text x="' + tx + '" y="' + (top - 8) + '" text-anchor="middle" style="fill:var(--ink)">' + esc(T.today) + '</text>';
  host.innerHTML = out + '</svg>';
}
function render(){ renderTable(); renderTimeline(); }
chips(byId('status'), [{ value: 'all', label: T.all }].concat(['onTrack', 'atRisk', 'critical', 'planned', 'done'].map(function(s){ return { value: s, label: DATA.statusNames[s] }; })), filter, function(v){ filter = v; render(); });
render();
onResize(renderTimeline);
`;function R(e){let t=(t,n)=>P(e,t,n);return I({locale:e,title:t(`Projektstatus Portfolio`,`Project portfolio status`),kicker:t(`Produkt & Geschäftsführung`,`Product & management`),lede:t(`Fortschritt, Budget und Meilensteine aller laufenden Projekte`,`Progress, budget and milestones of every running project`),footer:t(`Quelle: Projekte in Macro, Budget als Anteil des freigegebenen Budgets. ▲ beim Budget: Verbrauch liegt über dem Fortschritt.`,`Source: projects in Macro, budget as a share of the approved budget. ▲ next to budget: spend is ahead of progress.`),body:`
<div class="filters" id="status"><span class="label">${t(`Status`,`Status`)}</span></div>
<section class="tiles">
  <div class="tile"><div class="label">${t(`Aktive Projekte`,`Active projects`)}</div><div class="value" id="t-active"></div></div>
  <div class="tile"><div class="label">${t(`Im Plan`,`On track`)}</div><div class="value" id="t-track"></div></div>
  <div class="tile"><div class="label">${t(`Gefährdet oder kritisch`,`At risk or critical`)}</div><div class="value" id="t-risk"></div></div>
  <div class="tile"><div class="label">${t(`Meilensteine in 30 Tagen`,`Milestones in 30 days`)}</div><div class="value" id="t-miles"></div></div>
</section>
<section class="grid">
  <div class="card wide"><h2>${t(`Zeitplan`,`Timeline`)}</h2><p class="sub">${t(`Laufzeit, Fortschritt (gefüllt) und Meilensteine (◆)`,`Duration, progress (filled) and milestones (◆)`)}</p><div class="chart" id="timeline"></div></div>
  <div class="card wide"><h2>${t(`Projekte`,`Projects`)}</h2>
    <div class="tablewrap"><table><thead><tr><th>${t(`Projekt`,`Project`)}</th><th>${t(`Status`,`Status`)}</th><th>${t(`Fortschritt`,`Progress`)}</th><th class="num">${t(`Budget`,`Budget`)}</th><th>${t(`Nächster Meilenstein`,`Next milestone`)}</th><th>${t(`Leitung`,`Lead`)}</th></tr></thead><tbody id="rows"></tbody></table></div>
  </div>
</section>`,data:{stampLabel:t(`Stand`,`As of`),projects:Xe.map(t=>({...t,name:t.name[e],note:t.note[e],milestones:t.milestones.map(t=>({day:t.day,name:t.name[e]}))})),statusNames:Object.fromEntries(Object.entries(Ze).map(([t,n])=>[t,n[e]])),t:{all:t(`Alle`,`All`),today:t(`Heute`,`Today`),timeline:t(`Zeitplan`,`Timeline`),none:t(`Keine Projekte mit diesem Status`,`No projects with this status`)}},script:Qe})}var $e={de:[`Login/SSO`,`Mobile App`,`Plantafel`,`Schnittstellen`,`Abrechnung`],en:[`Login/SSO`,`Mobile app`,`Planning board`,`Integrations`,`Billing`]};function et(){let e=[];for(let t=1;t<=30;t+=1){let n=(t+6)%7;if(n===0||n===6)continue;let r=14+t*7%11;e.push({day:t,created:r,resolved:r-2+t*3%5,response:Number((2+t*13%23/10).toFixed(1)),category:t%5})}return e}var tt=[{id:2841,company:`Donautal Logistik AG`,subject:{de:`SSO-Anmeldung schlägt für Disponenten fehl`,en:`SSO sign-in fails for dispatchers`},priority:`P1`,overdueHours:3.5,assignee:`Tobias Schmid`},{id:2829,company:`Hofmann Maschinenbau GmbH`,subject:{de:`Entra-ID-Gruppen werden nicht synchronisiert`,en:`Entra ID groups do not sync`},priority:`P1`,overdueHours:1.5,assignee:`David Novak`},{id:2836,company:`Stadtwerke Feldkirch`,subject:{de:`Plantafel lädt langsam ab 200 Aufträgen`,en:`Planning board slow above 200 jobs`},priority:`P2`,overdueHours:6,assignee:`David Novak`},{id:2817,company:`Bergwerk Outdoor GmbH`,subject:{de:`Push-Benachrichtigungen fehlen auf Android`,en:`Push notifications missing on Android`},priority:`P2`,overdueHours:9,assignee:`Tobias Schmid`},{id:2822,company:`Bäckerei Steinbauer GmbH`,subject:{de:`Rechnungsadresse ändern`,en:`Change billing address`},priority:`P3`,overdueHours:20,assignee:`Jonas Berger`},{id:2810,company:`Praxisgemeinschaft Dr. Weber`,subject:{de:`DSGVO-Auskunft: Export der Einsatzdaten`,en:`GDPR request: export of job data`},priority:`P3`,overdueHours:30,assignee:`Tobias Schmid`}],nt=String.raw`
var T = DATA.t, prio = 'all';
var created = DATA.days.map(function(d){ return d.created; });
var resolved = DATA.days.map(function(d){ return d.resolved; });
function sum(a){ return a.reduce(function(s, v){ return s + v; }, 0); }
function dayLabel(d){ return dateText(new Date(2026, 10, d.day, 12), { day: 'numeric', month: 'short' }); }
byId('t-new').textContent = num(sum(created));
byId('t-resolved').textContent = num(sum(resolved));
byId('t-backlog').textContent = num(DATA.openAtStart + sum(created) - sum(resolved));
byId('t-response').textContent = num(sum(DATA.days.map(function(d){ return d.response; })) / DATA.days.length, 1) + ' h';
byId('t-sla').textContent = pct(DATA.slaRate, 1);
byId('t-csat').textContent = num(DATA.csat, 1) + ' / 5';
var counts = DATA.categories.map(function(){ return 0; });
DATA.days.forEach(function(d){ counts[d.category] += d.created; });
function renderCharts(){
  var labels = DATA.days.map(dayLabel);
  lineChart(byId('trend'), {
    label: T.trend, labels: labels, fmt: function(v){ return num(v); },
    series: [
      { name: T.created, values: created, color: 'var(--s1)' },
      { name: T.resolved, values: resolved, color: 'var(--s2)' }
    ]
  });
  hbars(byId('cats'), DATA.categories.map(function(c, i){ return { label: c, value: counts[i], color: 'var(--s1)', tip: c + ': ' + num(counts[i]) + ' ' + T.tickets }; })
    .sort(function(a, b){ return b.value - a.value; }), function(v){ return num(v); });
}
function renderBreaches(){
  var rows = DATA.breaches.filter(function(b){ return prio === 'all' || b.priority === prio; });
  byId('breaches').innerHTML = rows.length ? rows.map(function(b){
    var cls = b.priority === 'P1' ? 'crit' : b.priority === 'P2' ? 'warn' : 'idle';
    var icon = b.priority === 'P1' ? '■' : b.priority === 'P2' ? '▲' : '●';
    return '<tr><td class="muted">#' + b.id + '</td><td>' + esc(b.subject) + '<div class="muted">' + esc(b.company) + '</div></td><td><span class="status ' + cls + '"><i aria-hidden="true">' + icon + '</i>' + esc(b.priority) + '</span></td><td class="num">' + num(b.overdueHours, b.overdueHours % 1 ? 1 : 0) + ' h</td><td>' + esc(b.assignee) + '</td></tr>';
  }).join('') : '<tr><td colspan="5" class="empty">' + esc(T.none) + '</td></tr>';
}
chips(byId('prio'), [{ value: 'all', label: T.all }, { value: 'P1', label: 'P1' }, { value: 'P2', label: 'P2' }, { value: 'P3', label: 'P3' }], prio, function(v){ prio = v; renderBreaches(); });
renderCharts();
renderBreaches();
onResize(renderCharts);
`;function rt(e){let t=(t,n)=>P(e,t,n);return I({locale:e,title:t(`Support-KPIs November 2026`,`Support KPIs November 2026`),kicker:t(`Customer Success · Support`,`Customer Success · Support`),lede:t(`Ticketeingang, Erstreaktion und SLA-Verletzungen im Überblick`,`Ticket intake, first response and SLA breaches at a glance`),footer:t(`Quelle: Helpdesk-Export „Ticket-Statistik November“, nur Arbeitstage. SLA-Ziele: P1 1 h, P2 4 h, P3 8 h Erstreaktion.`,`Source: helpdesk export “Ticket statistics November”, working days only. SLA targets: P1 1 h, P2 4 h, P3 8 h first response.`),body:`
<section class="tiles">
  <div class="tile"><div class="label">${t(`Neue Tickets`,`New tickets`)}</div><div class="value" id="t-new"></div></div>
  <div class="tile"><div class="label">${t(`Gelöst`,`Resolved`)}</div><div class="value" id="t-resolved"></div></div>
  <div class="tile"><div class="label">${t(`Offen am Monatsende`,`Open at month end`)}</div><div class="value" id="t-backlog"></div></div>
  <div class="tile"><div class="label">${t(`Ø Erstreaktion`,`Avg. first response`)}</div><div class="value" id="t-response"></div></div>
  <div class="tile"><div class="label">${t(`SLA eingehalten`,`SLA met`)}</div><div class="value" id="t-sla"></div><div class="note">${t(`Ziel 95 %`,`Target 95%`)}</div></div>
  <div class="tile"><div class="label">${t(`Zufriedenheit (CSAT)`,`Satisfaction (CSAT)`)}</div><div class="value" id="t-csat"></div></div>
</section>
<section class="grid">
  <div class="card"><h2>${t(`Eingang und Lösungen`,`Created and resolved`)}</h2><p class="sub">${t(`Tickets pro Arbeitstag`,`Tickets per working day`)}</p>
    <div class="legend"><span><span class="sw line" style="background:var(--s1)"></span>${t(`Neu`,`Created`)}</span><span><span class="sw line" style="background:var(--s2)"></span>${t(`Gelöst`,`Resolved`)}</span></div>
    <div class="chart" id="trend"></div></div>
  <div class="card"><h2>${t(`Tickets nach Kategorie`,`Tickets by category`)}</h2><p class="sub">${t(`Häufigste Kategorie je Tag, nach Eingang gewichtet`,`Top category per day, weighted by intake`)}</p><div class="chart" id="cats"></div></div>
  <div class="card wide"><h2>${t(`Offene SLA-Verletzungen`,`Open SLA breaches`)}</h2><p class="sub">${t(`Erstreaktion überfällig`,`First response overdue`)}</p>
    <div class="filters" id="prio"><span class="label">${t(`Priorität`,`Priority`)}</span></div>
    <div class="tablewrap"><table><thead><tr><th>${t(`Ticket`,`Ticket`)}</th><th>${t(`Betreff`,`Subject`)}</th><th>${t(`Priorität`,`Priority`)}</th><th class="num">${t(`Überfällig`,`Overdue`)}</th><th>${t(`Zuständig`,`Assignee`)}</th></tr></thead><tbody id="breaches"></tbody></table></div>
  </div>
</section>`,data:{days:et(),categories:$e[e],openAtStart:38,slaRate:.941,csat:4.6,breaches:tt.map(t=>({...t,subject:t.subject[e]})),t:{all:t(`Alle`,`All`),created:t(`Neu`,`Created`),resolved:t(`Gelöst`,`Resolved`),tickets:t(`Tickets`,`tickets`),trend:t(`Eingang und Lösungen`,`Created and resolved`),none:t(`Keine überfälligen Tickets`,`No overdue tickets`)}},script:nt})}var it={id:`pipeline`,path:`pipeline.html`,title:{de:`Pipeline`,en:`Pipeline`}},at={"management-cockpit":[{published:9,message:{de:`Erste Fassung: Projektportfolio und Pipeline`,en:`First draft: project portfolio and pipeline`},files:{"index.html":R,"pipeline.html":L},scenes:[it]},{published:2,message:{de:`Support-KPIs und Liquidität ergänzt`,en:`Added support KPIs and cash flow`},files:{"index.html":R,"pipeline.html":L,"support.html":rt,"liquiditaet.html":We},scenes:[it,{id:`support`,path:`support.html`,title:{de:`Support`,en:`Support`}},{id:`liquiditaet`,path:`liquiditaet.html`,title:{de:`Liquidität`,en:`Cash flow`}}]}]},ot=`documents-editors:artifact-restores:`;function st(e){return Object.keys(at).find(t=>ie.uuid(`doc:${t}`)===e)}function z(e,t){let n=st(t),r=b(e,t);if(!n||!r||r.deletedAt)return;let i=at[n]??[],a=e.now().getTime(),o=i.map((t,n)=>({number:n+1,seed:t,createdAt:new Date(a-t.published*864e5).toISOString(),createdBy:r.ownerId,message:t.message?.[e.locale]??null})),s=e.store.kv.get(`documents-editors:artifact-restores:${t}`)??[];for(let e of s){let t=o[e.from-1];t&&o.push({number:o.length+1,seed:t.seed,createdAt:e.at,createdBy:e.by,message:t.message})}return o}var ct=new TextEncoder;async function lt(e){let t=await crypto.subtle.digest(`SHA-256`,ct.encode(e));return[...new Uint8Array(t)].map(e=>e.toString(16).padStart(2,`0`)).join(``)}async function ut(e,t){return Promise.all(Object.entries(e.seed.files).map(async([e,n])=>{let r=n(t);return{path:e,content_type:`text/html`,sha256:await lt(r),size:ct.encode(r).length}}))}async function B(e,t){return{number:e.number,created_at:e.createdAt,created_by:e.createdBy,message:e.message,files:await ut(e,t),scenes:e.seed.scenes.map(e=>({id:e.id,path:e.path,title:e.title[t]}))}}async function dt(e,t){let n=await ut(e,t);return{number:e.number,created_at:e.createdAt,created_by:e.createdBy,message:e.message,file_count:n.length,total_size:n.reduce((e,t)=>e+t.size,0)}}var ft=new Map;function pt(e,t,n){let r=`${t}:${e.name}:${n}`,i=ft.get(r);return i||(i=URL.createObjectURL(new Blob([e(n)],{type:`text/html`})),ft.set(r,i)),i}function mt(){let e=globalThis.location?.origin;return e&&e!==`null`?e:`*`}var V=()=>h(404,{error:`artifact not found`});function ht(e){return Number(e.params.number)}c(`dss`,e=>{e.get(`/artifacts/:id`,async e=>{let t=e.params.id??``,n=z(e,t),r=b(e,t);if(!n||!r)return V();let i=n.at(-1);return p({document_id:t,name:r.name,owner:r.ownerId,current:i?await B(i,e.locale):null})}),e.get(`/artifacts/:id/versions`,async e=>{let t=z(e,e.params.id??``);return t?p({versions:await Promise.all([...t].reverse().map(t=>dt(t,e.locale)))}):V()}),e.get(`/artifacts/:id/versions/:number`,async e=>{let t=z(e,e.params.id??``)?.[ht(e)-1];return t?p(await B(t,e.locale)):V()}),e.post(`/artifacts/:id/versions/:number/restore`,async e=>{let t=e.params.id??``,n=z(e,t),r=ht(e);if(!n?.[r-1])return V();let i=`${ot}${t}`,a=e.store.kv.get(i)??[];e.store.kv.set(i,[...a,{from:r,at:e.now().toISOString(),by:e.store.session.userId??n[0].createdBy}]);let o=z(e,t).at(-1);return p(await B(o,e.locale))}),e.post(`/artifacts/:id/view_url`,async e=>{let t=z(e,e.params.id??``);if(!t?.length)return V();let n=await e.json().catch(()=>({})),r=n.version?t[n.version-1]:t.at(-1);if(!r)return V();let i=r.seed.scenes.find(e=>e.id===n.scene)?.path??`index.html`,a=r.seed.files[i];return a?p({url:pt(a,i,e.locale),origin:mt(),version:r.number,expires_at:new Date(e.now().getTime()+36e5).toISOString()}):V()})});var gt=50;function H(e){return e.table(x.messages)}function U(e){return e.table(x.threads)}function W(e){let{documentId:t,...n}=e;return n}function G(e){let{id:t,documentId:n,...r}=e;return r}function _t(e,t){return e.created_at.localeCompare(t.created_at)||e.id.localeCompare(t.id)}function K(e,t){return H(e).list(e=>e.thread_id===t&&!e.deleted_at).map(W).sort(_t)}function vt(e,t,n){let r=U(e).get(t.id);return r?G(r):{root_id:t.id,user_id:t.sender_id,created_at:t.created_at,updated_at:t.updated_at,resolved:!1,anchor:null}}function yt(e,t){let n=K(e,t.id);return{...W(t),state:vt(e,W(t),t.documentId),thread:{reply_count:n.length,preview:n.slice(-3),latest_reply_at:n.at(-1)?.created_at??null}}}function bt(e){try{return JSON.parse(e.query.get(`selection`)??`{}`)}catch{return{}}}function xt(e,t,n){let r=n.ids?new Set(n.ids):void 0;return H(e.store).list(e=>e.documentId===t&&!e.thread_id&&(!r||r.has(e.id))).filter(t=>{let r=U(e.store).get(t.id);return r?.deleted_at&&!n.include_deleted_threads?!1:t.deleted_at&&!K(e.store,t.id).length?!!n.include_deleted_threads:n.anchored===!0?!!r?.anchor:n.anchored!==!1||!r?.anchor}).sort((e,t)=>_t(t,e))}function St(e,t){let n=Math.min(100,Math.max(1,t.limit??gt)),r=t.cursor&&Number(atob(t.cursor))||0,i=e.slice(r,r+n),a=r+n<e.length?btoa(String(r+n)):void 0;return a?{items:i,next_cursor:a}:{items:i}}function Ct(e){return{type:`document`,id:e}}function q(e,t,n,r){le({type:`message_update`,data:JSON.stringify({actor:t,parent:Ct(e),...r?{nonce:r}:{},change:n})})}function wt(e){let t=[];for(let n of e.matchAll(/"userId":"([^"]+)"/g))n[1]&&t.push({entity_id:n[1],entity_type:`user`});return t}function Tt(e,t){let n=t.at??new Date().toISOString(),r={id:t.id,documentId:t.documentId,parent:Ct(t.documentId),sender_id:t.senderId,content:t.content,mentions:wt(t.content),attachments:t.attachments??[],reactions:[],created_at:n,updated_at:n,kind:`message`,visibility:{type:`public`},...t.threadId?{thread_id:t.threadId}:{}};H(e).upsert(r),t.threadId?U(e).update(t.threadId,{updated_at:n}):U(e).upsert({id:r.id,documentId:t.documentId,root_id:r.id,user_id:t.senderId,created_at:n,updated_at:n,resolved:!1,anchor:t.anchor??null,visibility:{type:`public`}});let i=W(r);return q(t.documentId,t.senderId,{type:`posted`,message:i,mentions:r.mentions,notification_policy:`Default`},t.nonce),i}var Et={de:[`Danke für den Hinweis, ich schaue mir das bis morgen an.`,`Guter Punkt – ich passe den Abschnitt entsprechend an.`,`Einverstanden. Können wir das im Jour fixe kurz besprechen?`,`Habe ich ergänzt, bitte noch einmal drüberschauen.`],en:[`Thanks for flagging this, I will look at it by tomorrow.`,`Good point – I will adjust the section accordingly.`,`Agreed. Can we briefly discuss it in the jour fixe?`,`Added it, please have another look.`]};function Dt(e,t,n,r,i){let a=r===i?re.find(e=>e.userId!==i&&e.key===`max`)?.userId??re[1].userId:r,o=Et[e.locale],s=o[n.charCodeAt(n.length-1)%o.length];ae(2500,()=>{q(t,a,{type:`typing`,active:!0,thread_id:n,agent:null})}),ae(6500,()=>{U(e).get(n)&&!U(e).get(n)?.deleted_at&&(q(t,a,{type:`typing`,active:!1,thread_id:n,agent:null}),Tt(e,{documentId:t,senderId:a,content:s,id:crypto.randomUUID(),threadId:n}))})}c(`dss`,e=>{e.get(`/messages/document/:id`,e=>{let t=e.params.id??``,n=bt(e),r=St(xt(e,t,n),n);return{items:r.items.map(t=>yt(e.store,t)),...r.next_cursor?{next_cursor:r.next_cursor}:{}}}),e.get(`/messages/document/:id/timeline`,e=>{let t=e.params.id??``,n=bt(e),r=xt(e,t,n);if(n.direction===`newer`&&n.cursor)return{entries:[]};let i=St(r,n);return{entries:i.items.map(t=>({type:`message`,message:yt(e.store,t)})),...i.next_cursor?{next_cursor:i.next_cursor}:{}}}),e.get(`/messages/document/:id/items/:messageId`,e=>{let t=H(e.store).get(e.params.messageId??``);return!t||t.documentId!==e.params.id?h(404,{error:`not found`}):W(t)}),e.get(`/messages/document/:id/threads/:rootId`,e=>{let t=H(e.store).get(e.params.rootId??``);return t?{root:W(t),replies:K(e.store,t.id),state:vt(e.store,W(t),t.documentId)}:h(404,{error:`not found`})}),e.post(`/messages/document/:id`,async e=>{let t=e.params.id??``,n=await e.json(),r=n?.id??crypto.randomUUID();if(H(e.store).get(r))return h(409,{error:`duplicate message id`});let i=e.now().toISOString(),a=g(e),o=Tt(e.store,{documentId:t,senderId:a,content:n?.content??``,id:r,threadId:n?.thread_id??null,anchor:n?.anchor??null,nonce:n?.nonce,attachments:(n?.attachments??[]).map(e=>({id:crypto.randomUUID(),entity_type:e.entity_type,entity_id:e.entity_id,created_at:i})),at:i});if(!n?.thread_id){let n=b(e,t);Dt(e.store,t,r,n?.ownerId??a,a)}return o}),e.patch(`/messages/document/:id/items/:messageId`,async e=>{let t=H(e.store).get(e.params.messageId??``);if(!t)return h(404,{error:`not found`});let n=await e.json(),r=e.now().toISOString(),i=n?.content??t.content,a=H(e.store).update(t.id,{content:i,mentions:wt(i),edited_at:r,updated_at:r});if(!a)return h(404,{error:`not found`});let o=W(a);return q(t.documentId,g(e),{type:`edited`,message:o,mentions:o.mentions,notification_policy:`Default`,previous_attachments:[]},n?.nonce),o}),e.delete(`/messages/document/:id/items/:messageId`,e=>{let t=H(e.store).get(e.params.messageId??``);if(!t)return h(404,{error:`not found`});let n=e.now().toISOString(),r=H(e.store).update(t.id,{deleted_at:n,updated_at:n,content:``});!t.thread_id&&!K(e.store,t.id).length&&U(e.store).update(t.id,{deleted_at:n,updated_at:n});let i=W(r??t);return q(t.documentId,g(e),{type:`message_deleted`,message:i},e.query.get(`nonce`)??void 0),i}),e.post(`/messages/document/:id/items/:messageId/reactions`,async e=>{let t=H(e.store).get(e.params.messageId??``);if(!t)return h(404,{error:`not found`});let n=await e.json(),r=g(e),i=t.reactions.map(e=>e.emoji===n.emoji?{...e,users:n.add?[...new Set([...e.users,r])]:e.users.filter(e=>e!==r)}:e).filter(e=>e.users.length>0);n.add&&!i.some(e=>e.emoji===n.emoji)&&i.push({emoji:n.emoji,users:[r]});let a=W(H(e.store).update(t.id,{reactions:i})??t);return q(t.documentId,r,{type:`reaction_changed`,added:n.add,emoji:n.emoji,message:a},n.nonce),a}),e.delete(`/messages/document/:id/items/:messageId/link_previews`,e=>{let t=H(e.store).get(e.params.messageId??``);return t?W(t):h(404,{error:`not found`})}),e.patch(`/messages/document/:id/threads/:rootId`,async e=>{let t=e.params.rootId??``,n=U(e.store).get(t);if(!n)return h(404,{error:`not found`});let r=await e.json(),i=G(U(e.store).update(t,{...r?.resolved===void 0?{}:{resolved:r.resolved},...r?.detach_anchor?{anchor:null}:{},updated_at:e.now().toISOString()})??n);return q(n.documentId,g(e),{type:`thread_updated`,state:i},r?.nonce),i}),e.delete(`/messages/document/:id/threads/:rootId`,e=>{let t=e.params.rootId??``,n=U(e.store).get(t);if(!n)return h(404,{error:`not found`});let r=e.now().toISOString(),i=G(U(e.store).update(t,{deleted_at:r,updated_at:r})??n);return q(n.documentId,g(e),{type:`thread_updated`,state:i}),i}),e.post(`/messages/document/:id/typing`,()=>({})),e.get(`/messages/document/:id/legacy/:number`,()=>h(404,{error:`not found`}))});function J(e){return e.table(x.pdfAnchors)}function Y(e){return{...e.anchor,uuid:e.id,documentId:e.documentId,anchorType:e.anchorType}}function X(e,t,n,r){le({type:`comment`,data:JSON.stringify({updateType:n,payload:{documentId:e,sender:t,response:r}})})}var Ot=JSON.stringify({overlays:[]});c(`dss`,e=>{e.get(`/documents/:id/processing`,()=>({data:{result:Ot},error:!1})),e.get(`/documents/:id/processing/:jobId`,()=>({data:{result:Ot},error:!1})),e.get(`/annotations/anchors/document/:id`,e=>({data:J(e.store).list(t=>t.documentId===e.params.id&&!t.deletedAt).map(Y)})),e.post(`/annotations/anchors/document/:id`,async e=>{let t=e.params.id??``,{anchorType:n,fileType:r,uuid:i,...a}=await e.json()??{},o=typeof i==`string`&&i?i:crypto.randomUUID(),s=e.now().toISOString(),c={id:o,documentId:t,anchorType:n===`placeable`?`placeable`:`highlight`,anchor:{...a,owner:g(e),createdAt:s,updatedAt:s}};J(e.store).upsert(c);let l={...Y(c),documentId:t};return X(t,g(e),`create-anchor`,l),l}),e.patch(`/annotations/anchors`,async e=>{let t=await e.json()??{},n=String(t.uuid??``),r=J(e.store).get(n);if(!r)return h(404,{error:`not found`});let{anchorType:i,fileType:a,uuid:o,...s}=t,c={...Y(J(e.store).update(n,{anchor:{...r.anchor,...s,updatedAt:e.now().toISOString()}})??r),documentId:r.documentId};return X(r.documentId,g(e),`edit-anchor`,c),c}),e.delete(`/annotations/anchors`,async e=>{let t=await e.json()??{},n=String(t.uuid??``),r=J(e.store).get(n);if(!r)return h(404,{error:`not found`});J(e.store).update(n,{deletedAt:e.now().toISOString()});let i={uuid:n,anchorType:r.anchorType,fileType:`pdf`,documentId:r.documentId,rootId:r.anchor.rootId??null};return X(r.documentId,g(e),`delete-anchor`,i),i})}),o(`dss`,e=>{e.get(`/documents/:id/permissions`,e=>{let t=b(e,e.params.id??``);return t?{documentPermissions:{id:t.id,owner:t.ownerId,linkShare:null,linkShareAccessLevel:null,teamShareAccessLevel:t.teamAccess,channelSharePermissions:[]}}:h(404,{error:`not found`})}),e.get(`/entities/document/:id/access-requests`,e=>{let t=b(e,e.params.id??``),n=t?y(e,t):`view`;return{canReview:n===`owner`||n===`edit`,entityName:t?.name??``,pendingCount:0,requests:[],supportedLevels:[`view`,`comment`,`edit`],owner:t?.ownerId,accessLevel:n}}),e.get(`/entities/document/:id/direct-access`,()=>[]),e.post(`/documents/preview`,async e=>({previews:((await e.json())?.document_ids??[]).map(t=>{let n=b(e,t);return n?{type:`access`,document_id:n.id,document_name:n.name,file_type:n.fileType??void 0,owner:n.ownerId,sub_type:n.subType?{type:n.subType}:null,updated_at:n.updatedAt}:{type:`does_not_exist`,document_id:t}})})),e.post(`/history/:type/:id`,e=>{let t=e.params.id??``;return v(e.store).get(t)&&v(e.store).update(t,{viewedAt:e.now().toISOString()}),{data:{id:t,success:!0}}}),e.delete(`/history/:type/:id`,e=>({data:{id:e.params.id??``,success:!0}})),e.get(`/documents/:id/team_share`,e=>({shareWithTeam:b(e,e.params.id??``)?.ownerId!==g(e)})),e.put(`/documents/:id/team_share`,async e=>({shareWithTeam:(await e.json())?.shareWithTeam??!0})),e.post(`/channels/mentions`,()=>({id:crypto.randomUUID()})),e.delete(`/channels/mentions/:mentionId`,()=>({success:!0}))});function Z(e){return e.table(x.staticFiles)}var kt=`${we}/static-file`;function At(e){return{id:e.id,file_name:e.fileName,content_type:e.contentType,content_length:e.size,owner_id:e.owner,created_at:e.createdAt}}async function jt(e,t){if(t.blobKey)return l.get(t.blobKey);if(t.asset)return n(t.asset,e.locale,t.contentType)}o(`static-file`,e=>{e.put(`/api/file`,async e=>{let t=await e.json(),n=e.ids.fresh();return Z(e.store).insert({id:n,fileName:t?.file_name??`upload`,contentType:t?.content_type??`application/octet-stream`,size:t?.content_length??0,owner:g(e),createdAt:e.now().toISOString()}),{id:n,upload_url:`${kt}/upload/${n}`,file_location:`${kt}/file/${n}`}}),e.put(`/upload/:id`,async e=>{let t=e.params.id??``,n=Z(e.store).get(t);if(!n)return h(404,{error:`unknown upload`});let r=e.headers.get(`content-type`)||n.contentType,i=new Blob([await e.arrayBuffer()],{type:r});return await l.put(`static/${t}`,i),Z(e.store).update(t,{blobKey:`static/${t}`,size:i.size,contentType:r}),f()}),e.get(`/file/:id`,async e=>{let t=Z(e.store).get(e.params.id??``);if(!t)return h(404,{error:`not found`});let n=await jt(e.store,t);return n?m(n,t.contentType||n.type||`application/octet-stream`):h(404,{error:`not uploaded`})}),e.get(`/api/file/metadata/:id`,e=>{let t=Z(e.store).get(e.params.id??``);return t?At(t):h(404,{error:`not found`})}),e.delete(`/api/file/:id`,async e=>{let t=e.params.id??``,n=Z(e.store).get(t);return n?.blobKey&&await l.remove(n.blobKey),Z(e.store).remove(t),f()}),e.post(`/api/file/bulk-delete`,async e=>{let t=await e.json();for(let n of t?.ids??t?.file_ids??[])Z(e.store).remove(n);return f()})});var Mt={"alpenblick.example":{de:{title:`Alpenblick Cloud – Einsatzplanung für Mittelstand und Stadtwerke`,description:`Plantafel, Techniker-App und Kundenportal. Hosting in Deutschland.`},en:{title:`Alpenblick Cloud – field scheduling for mid-sized companies and utilities`,description:`Planning board, technician app and customer portal. Hosted in Germany.`}},"donautal-logistik.example":{de:{title:`Donautal Logistik AG – Ihr Logistikpartner an der Donau`,description:`Kontraktlogistik und Transporte ab Regensburg, Straubing und Passau.`},en:{title:`Donautal Logistik AG – your logistics partner on the Danube`,description:`Contract logistics and transport from Regensburg, Straubing and Passau.`}},"stadtwerke-feldkirch.example":{de:{title:`Stadtwerke Feldkirch – Ausschreibungen`,description:`Aktuelle Vergabeverfahren der Stadtwerke Feldkirch.`},en:{title:`Stadtwerke Feldkirch – tenders`,description:`Current procurement procedures of Stadtwerke Feldkirch.`}}};function Nt(e,t){let n;try{n=new URL(e)}catch{return null}let r=n.hostname.replace(/^www\./,``),i=Mt[r]?.[t],a=n.pathname.split(`/`).filter(Boolean).pop()??``,o=decodeURIComponent(a).replace(/[-_]+/g,` `).replace(/\.[a-z0-9]+$/i,``).trim();return{url:e,title:i?.title??(o?`${o.charAt(0).toUpperCase()}${o.slice(1)} – ${r}`:r),description:i?.description??(t===`de`?`Vorschau von ${r}`:`Preview of ${r}`),image_url:null,favicon_url:`https://demo.invalid/unfurl/proxy?url=${encodeURIComponent(`${n.origin}/favicon.ico`)}`,embed_type:`None`,embed_url:null}}function Pt(e,t,n){return`<svg xmlns="http://www.w3.org/2000/svg" width="${t}" height="${t}" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="hsl(${ne(e)%360} 55% 45%)"/><text x="32" y="42" font-family="sans-serif" font-size="28" font-weight="700" text-anchor="middle" fill="#fff">${n}</text></svg>`}function Ft(e){try{return new URL(e??``).hostname.replace(/^www\./,``).charAt(0).toUpperCase()||`?`}catch{return`?`}}function It(e,t){let n=ne(e??``)%360,r=t===`de`?`Externes Bild (offline)`:`External image (offline)`;return`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${n} 45% 88%)"/><stop offset="1" stop-color="hsl(${(n+40)%360} 45% 75%)"/></linearGradient></defs><rect width="800" height="450" fill="url(#g)"/><path d="M0 360 L180 220 L300 320 L460 160 L800 400 L800 450 L0 450 Z" fill="hsl(${n} 30% 45%)" opacity=".55"/><text x="400" y="230" font-family="sans-serif" font-size="26" text-anchor="middle" fill="#1f2937">${r}</text></svg>`}o(`unfurl`,e=>{e.get(`/unfurl`,e=>Nt(e.query.get(`url`)??``,e.locale)??h(400,{error:`invalid url`})),e.post(`/unfurl/bulk`,async e=>({responses:((await e.json())?.url_list??[]).map(t=>Nt(t,e.locale))})),e.get(`/proxy`,e=>{let t=e.query.get(`url`);return m(Pt(t??``,32,Ft(t)),`image/svg+xml`)})}),o(`image-proxy`,e=>{e.get(`/proxy`,e=>m(It(e.query.get(`url`),e.locale),`image/svg+xml`))});var Lt=String.raw`
var T = DATA.t;
var FIELDS = ['techs', 'dispatchers', 'minutes', 'hours', 'rate'];
function value(id){ return +byId(id).value; }
function plan(){ var p = byId('plan').value; for (var i = 0; i < DATA.plans.length; i++) if (DATA.plans[i].key === p) return DATA.plans[i]; return DATA.plans[0]; }
function render(){
  var techs = value('techs'), disp = value('dispatchers'), minutes = value('minutes'), hours = value('hours'), rate = value('rate');
  byId('techs-out').textContent = num(techs);
  byId('dispatchers-out').textContent = num(disp);
  byId('minutes-out').textContent = num(minutes) + ' min';
  byId('hours-out').textContent = num(hours) + ' h';
  byId('rate-out').textContent = eur(rate);
  var p = plan(), users = techs + disp;
  var licence = users * p.price * 12, setup = p.setup;
  var savedHours = techs * minutes / 60 * DATA.workDays + disp * hours * DATA.workWeeks;
  var savings = savedHours * rate;
  var firstYear = licence + setup;
  var roi = (savings - firstYear) / firstYear;
  var monthlyNet = (savings - licence) / 12;
  byId('r-licence').textContent = eur(licence);
  byId('r-licence-note').textContent = T.users.replace('{n}', num(users)) + ' · ' + eur(p.price) + ' ' + T.perUser + (setup ? ' · ' + T.setup + ' ' + eur(setup) : '');
  byId('r-hours').textContent = num(Math.round(savedHours)) + ' h';
  byId('r-savings').textContent = eur(Math.round(savings));
  byId('r-roi').textContent = pct(roi);
  var cumulative = [], labels = [], total = -setup;
  for (var m = 1; m <= 24; m++) { total += monthlyNet; cumulative.push(Math.round(total)); labels.push(T.monthShort + ' ' + m); }
  var first = -1;
  for (var k = 0; k < cumulative.length; k++) if (cumulative[k] >= 0) { first = k; break; }
  byId('r-payback').textContent = first >= 0 ? num(first + 1) + ' ' + (first === 0 ? T.monthOne : T.months) : T.never;
  columnChart(byId('cumulative'), {
    label: T.cumulative, labels: labels, values: cumulative, fmt: keur,
    color: function(v){ return v < 0 ? 'var(--neg)' : 'var(--pos)'; },
    tip: function(i){ return T.month + ' ' + (i + 1) + '\n' + T.cumulative + ': ' + eur(cumulative[i]); }
  });
}
FIELDS.forEach(function(id){ byId(id).addEventListener('input', render); });
byId('plan').addEventListener('change', render);
render();
onResize(render);
`;function Q(e,t,n,r,i,a){return`<div class="control"><label for="${e}"><span>${t}</span><output id="${e}-out"></output></label><input id="${e}" type="range" min="${n}" max="${r}" step="${i}" value="${a}"></div>`}function Rt(e){let t=(t,n)=>P(e,t,n);return I({locale:e,title:t(`ROI-Rechner Einsatzplanung`,`Field scheduling ROI calculator`),kicker:t(`Vertrieb · Angebote`,`Sales · Proposals`),lede:t(`Was Alpenblick Cloud einem Kunden pro Jahr spart, zum Mitrechnen im Termin`,`What Alpenblick Cloud saves a customer per year, to work through in the meeting`),footer:t(`Annahmen: 220 Arbeitstage und 46 Arbeitswochen pro Jahr, Preise netto pro Nutzer und Monat bei jährlicher Zahlung. Eine Schätzung, kein Angebot.`,`Assumptions: 220 working days and 46 working weeks per year, prices net per user and month, billed annually. An estimate, not a quote.`),body:`
<section class="card" style="margin-bottom:12px">
  <h2>${t(`Eingaben`,`Inputs`)}</h2><p class="sub">${t(`Werte des Kunden`,`The customer’s figures`)}</p>
  <div class="controls">
    ${Q(`techs`,t(`Techniker im Außendienst`,`Field technicians`),5,300,5,40)}
    ${Q(`dispatchers`,t(`Disponent:innen`,`Dispatchers`),1,30,1,4)}
    ${Q(`minutes`,t(`Ersparnis je Techniker und Tag`,`Saved per technician per day`),5,60,5,15)}
    ${Q(`hours`,t(`Ersparnis je Disponent:in und Woche`,`Saved per dispatcher per week`),0,20,1,6)}
    ${Q(`rate`,t(`Interner Stundensatz`,`Internal hourly cost`),30,120,2,58)}
    <div class="control"><label for="plan"><span>${t(`Tarif`,`Plan`)}</span></label><select id="plan" style="width:100%;font:inherit;padding:6px 8px;border-radius:8px;border:1px solid var(--line);background:var(--surface);color:var(--ink)"><option value="business" selected>Business</option><option value="starter">Starter</option></select></div>
  </div>
</section>
<section class="tiles">
  <div class="tile"><div class="label">${t(`Lizenzkosten pro Jahr`,`Licence cost per year`)}</div><div class="value" id="r-licence"></div><div class="note" id="r-licence-note"></div></div>
  <div class="tile"><div class="label">${t(`Gesparte Stunden pro Jahr`,`Hours saved per year`)}</div><div class="value" id="r-hours"></div></div>
  <div class="tile"><div class="label">${t(`Einsparung pro Jahr`,`Savings per year`)}</div><div class="value" id="r-savings"></div></div>
  <div class="tile"><div class="label">${t(`ROI im ersten Jahr`,`First-year ROI`)}</div><div class="value" id="r-roi"></div><div class="note">${t(`inkl. Einrichtung`,`incl. setup`)}</div></div>
  <div class="tile"><div class="label">${t(`Amortisiert nach`,`Pays back after`)}</div><div class="value" id="r-payback"></div></div>
</section>
<section class="grid">
  <div class="card wide"><h2>${t(`Kumulierter Nutzen`,`Cumulative benefit`)}</h2><p class="sub">${t(`Einsparung minus Lizenz und Einrichtung, 24 Monate`,`Savings minus licence and setup, 24 months`)}</p>
    <div class="legend"><span><span class="sw" style="background:var(--neg)"></span>${t(`noch nicht amortisiert`,`not yet paid back`)}</span><span><span class="sw" style="background:var(--pos)"></span>${t(`Gewinn`,`Gain`)}</span></div>
    <div class="chart" id="cumulative"></div></div>
</section>`,data:{plans:[{key:`starter`,price:29,setup:4900},{key:`business`,price:79,setup:14900}],workDays:220,workWeeks:46,t:{users:t(`{n} Nutzer`,`{n} users`),perUser:t(`pro Nutzer/Monat`,`per user/month`),setup:t(`Einrichtung`,`setup`),monthOne:t(`Monat`,`month`),months:t(`Monaten`,`months`),never:t(`nicht absehbar`,`not in sight`),month:t(`Monat`,`Month`),monthShort:t(`M`,`M`),cumulative:t(`Kumulierter Nutzen`,`Cumulative benefit`)}},script:Lt})}var zt={"artefakt-pipeline":L,"artefakt-support-kpis":rt,"artefakt-projektstatus":R,"artefakt-liquiditaet":We,"artefakt-roi-rechner":Rt};for(let[e,t]of Object.entries(zt))r(e,e=>new Blob([t(e)],{type:`text/html`}));function $(e,t){return new Blob([e],{type:t})}var Bt={de:`Firma;Ort;Phase;Wert_EUR_pa;Wahrscheinlichkeit;Nächster_Schritt;Verantwortlich
Donautal Logistik AG;Regensburg;Angebot;113760;60%;Rückfragen zum SLA klären;Sophie Wagner
Stadtwerke Feldkirch;Feldkirch;Verhandlung;84000;45%;Angebot bis 18.12. abgeben;Sophie Wagner
Hofmann Maschinenbau GmbH;Stuttgart;Qualifiziert;66000;35%;Pilot mit zwei Kunden planen;Sophie Wagner
Nordlicht Energie GmbH;Hamburg;Lead;30000;15%;Erstgespräch vereinbaren;Clara Neumann
Bergwerk Outdoor GmbH;Innsbruck;Qualifiziert;18960;40%;Demo Filial-App;Jonas Berger
Bäckerei Steinbauer GmbH;Linz;Upgrade;9480;80%;Upgrade-Angebot nachfassen;Jonas Berger
Praxisgemeinschaft Dr. Weber;Graz;Lead;5400;20%;DSGVO-Unterlagen schicken;Tobias Schmid
`,en:`Company,City,Stage,Value_EUR_pa,Probability,Next_step,Owner
Donautal Logistik AG,Regensburg,Proposal,113760,60%,Clarify SLA questions,Sophie Wagner
Stadtwerke Feldkirch,Feldkirch,Negotiation,84000,45%,Submit bid by 18 Dec,Sophie Wagner
Hofmann Maschinenbau GmbH,Stuttgart,Qualified,66000,35%,Plan pilot with two customers,Sophie Wagner
Nordlicht Energie GmbH,Hamburg,Lead,30000,15%,Book first call,Clara Neumann
Bergwerk Outdoor GmbH,Innsbruck,Qualified,18960,40%,Store app demo,Jonas Berger
Bäckerei Steinbauer GmbH,Linz,Upgrade,9480,80%,Follow up on upgrade offer,Jonas Berger
Praxisgemeinschaft Dr. Weber,Graz,Lead,5400,20%,Send GDPR documents,Tobias Schmid
`};function Vt(e){let t=e===`de`?`Datum;Neu;Gelöst;Erstreaktion_h;Kategorie_häufigste`:`Date,New,Resolved,First_response_h,Top_category`,n=e===`de`?[`Login/SSO`,`Mobile App`,`Plantafel`,`Schnittstellen`,`Abrechnung`]:[`Login/SSO`,`Mobile app`,`Planning board`,`Integrations`,`Billing`],r=e===`de`?`;`:`,`,i=[t];for(let t=1;t<=30;t+=1){let a=(t+6)%7;if(a===0||a===6)continue;let o=14+t*7%11,s=o-2+t*3%5,c=(2+t*13%23/10).toFixed(1),l=e===`de`?`${String(t).padStart(2,`0`)}.11.2026`:`2026-11-${String(t).padStart(2,`0`)}`;i.push([l,o,s,e===`de`?c.replace(`.`,`,`):c,n[t%n.length]].join(r))}return`${i.join(`
`)}\n`}var Ht={de:`"""Auswertung der Support-Tickets (monatlich).

Liest den Export aus dem Support-Tool und berechnet Erstreaktionszeiten
je Kategorie. Autor: Felix Brandstätter, Werkstudent Data.
"""

import csv
from collections import defaultdict
from statistics import mean

ZIEL_ERSTREAKTION_H = 2.0


def lade_tickets(pfad: str) -> list[dict]:
    with open(pfad, encoding="utf-8") as datei:
        return list(csv.DictReader(datei, delimiter=";"))


def auswerten(tickets: list[dict]) -> dict[str, float]:
    je_kategorie: dict[str, list[float]] = defaultdict(list)
    for ticket in tickets:
        stunden = float(ticket["Erstreaktion_h"].replace(",", "."))
        je_kategorie[ticket["Kategorie_häufigste"]].append(stunden)
    return {kategorie: round(mean(werte), 1) for kategorie, werte in je_kategorie.items()}


if __name__ == "__main__":
    ergebnis = auswerten(lade_tickets("Ticket-Statistik_November.csv"))
    for kategorie, stunden in sorted(ergebnis.items(), key=lambda item: item[1], reverse=True):
        status = "OK" if stunden <= ZIEL_ERSTREAKTION_H else "über Ziel"
        print(f"{kategorie:<16} {stunden:>4} h  {status}")
`,en:`"""Support ticket analysis (monthly).

Reads the export from the support tool and computes first response times
per category. Author: Felix Brandstätter, working student data.
"""

import csv
from collections import defaultdict
from statistics import mean

TARGET_FIRST_RESPONSE_H = 2.0


def load_tickets(path: str) -> list[dict]:
    with open(path, encoding="utf-8") as handle:
        return list(csv.DictReader(handle))


def analyse(tickets: list[dict]) -> dict[str, float]:
    per_category: dict[str, list[float]] = defaultdict(list)
    for ticket in tickets:
        per_category[ticket["Top_category"]].append(float(ticket["First_response_h"]))
    return {category: round(mean(values), 1) for category, values in per_category.items()}


if __name__ == "__main__":
    result = analyse(load_tickets("Ticket_statistics_November.csv"))
    for category, hours in sorted(result.items(), key=lambda item: item[1], reverse=True):
        status = "OK" if hours <= TARGET_FIRST_RESPONSE_H else "above target"
        print(f"{category:<16} {hours:>4} h  {status}")
`},Ut=`/**
 * Offline sync for the technician app (release 4.3 "Gletscher").
 * Jobs edited without a connection are queued and replayed in order;
 * conflicts on the same field are resolved by the most recent edit, except
 * for status changes, which only move forward.
 */
export type JobStatus = 'planned' | 'on_the_way' | 'on_site' | 'done';

const STATUS_ORDER: readonly JobStatus[] = ['planned', 'on_the_way', 'on_site', 'done'];

export type JobEdit = {
  jobId: string;
  field: 'status' | 'notes' | 'parts' | 'signature';
  value: unknown;
  editedAt: number;
  deviceId: string;
};

export function mergeEdits(server: JobEdit, local: JobEdit): JobEdit {
  if (server.field === 'status' && local.field === 'status') {
    const serverRank = STATUS_ORDER.indexOf(server.value as JobStatus);
    const localRank = STATUS_ORDER.indexOf(local.value as JobStatus);
    return localRank > serverRank ? local : server;
  }
  return local.editedAt >= server.editedAt ? local : server;
}

export class OfflineQueue {
  private readonly pending: JobEdit[] = [];

  push(edit: JobEdit): void {
    this.pending.push(edit);
  }

  async flush(send: (edits: JobEdit[]) => Promise<void>): Promise<number> {
    const batch = this.pending.splice(0, 50);
    if (batch.length === 0) return 0;
    try {
      await send(batch);
      return batch.length;
    } catch (error) {
      this.pending.unshift(...batch);
      throw error;
    }
  }
}
`;function Wt(e){let t=e===`de`;return`${JSON.stringify({openapi:`3.1.0`,info:{title:t?`Alpenblick Kundenportal API`:`Alpenblick customer portal API`,version:`4.3.0`,description:t?`Schnittstelle für Störungsmeldungen und Auftragsstatus im Kundenportal.`:`API for fault reports and job status in the customer portal.`},servers:[{url:`https://api.alpenblick.example/portal/v4`}],paths:{"/meldungen":{post:{summary:t?`Störung melden`:`Report a fault`,requestBody:{content:{"application/json":{schema:{$ref:`#/components/schemas/Meldung`}}}},responses:{201:{description:t?`Angelegt`:`Created`}}}},"/auftraege/{id}":{get:{summary:t?`Auftragsstatus abrufen`:`Get job status`,parameters:[{name:`id`,in:`path`,required:!0,schema:{type:`string`}}],responses:{200:{description:`OK`}}}}},components:{schemas:{Meldung:{type:`object`,required:[`anlageId`,`beschreibung`],properties:{anlageId:{type:`string`,example:`TRAFO-FK-0815`},beschreibung:{type:`string`,example:t?`Kühlung fällt sporadisch aus`:`Cooling fails intermittently`},prioritaet:{type:`string`,enum:[`P1`,`P2`,`P3`,`P4`]}}}}}},null,2)}\n`}r(`pipeline-export`,e=>$(Bt[e],`text/csv`)),r(`ticket-statistik`,e=>$(Vt(e),`text/csv`)),r(`auswertung-tickets`,e=>$(Ht[e],`text/x-python`)),r(`offline-sync`,()=>$(Ut,`text/typescript`)),r(`openapi-kundenportal`,e=>$(Wt(e),`application/json`));var Gt=!1;de(()=>{Gt||ue(`DOCUMENT`)||(Gt=!0,fe(`DOCUMENT`,{filterKey:`documentFilter`,list:e=>v(e.store).list().flatMap(t=>{let n=ye(t,!0,e.now.toISOString());return n?[{...t,__typename:`GraphqlSoupDocument`,entityType:`DOCUMENT`,id:n.id,name:n.name,ownerId:n.ownerId,ownerType:`USER`,fileType:n.fileType,projectId:n.projectId,createdAt:n.createdAt,updatedAt:n.updatedAt,deletedAt:n.deletedAt,subType:ge(n.subType),metadata:{ownerId:n.ownerId,ownerType:`USER`,createdAt:n.createdAt,updatedAt:n.updatedAt,viewedAt:t.viewedAt??null,deletedAt:n.deletedAt}}]:[]}),literals:{fileType:(e,t)=>e.fileType===t}},{owner:`documents-editors`}))});function Kt(e){let t=(e.headers.get(`authorization`)??``).replace(/^Bearer\s+/i,``).split(`.`)[1];if(t)try{let e=JSON.parse(atob(t.replace(/-/g,`+`).replace(/_/g,`/`)));if(e.user_id)return e.user_id}catch{}return e.store.session.userId??void 0}c(`sync`,e=>{e.get(`/document/:id/exists`,async e=>(await S(e.params.id??``,e.store)).initialized?p({}):h(404,{error:`not found`})),e.post(`/document/:id/initialize`,async e=>{let t=await S(e.params.id??``,e.store);if(t.initialized)return h(409,{error:`already initialized`});let n=new Uint8Array(await e.arrayBuffer()),r;try{r=Te.decode(n).snapshot.slice()}catch{return h(400,{error:`invalid snapshot`})}return t.initialize(r,Kt(e)),f()}),e.get(`/document/:id/snapshot`,async e=>{let t=await S(e.params.id??``,e.store);return t.initialized?m(new Uint8Array(t.snapshot()),`application/octet-stream`):h(404,{error:`not found`})}),e.get(`/document/:id/metadata`,async e=>{let t=e.params.id??``,n=await S(t,e.store),r=n.doc.frontiers();return{id:t,peers:Object.entries(n.peers).map(([e,t])=>({peer_id:e,user_id:t,actor:null})),version_id:r.map(e=>`${e.counter}@${e.peer}`).join(`|`)}}),e.get(`/document/:id/blame/:nodeId`,async e=>{let t=await xe(e.params.id??``,e.store),n=t?.blame?.[e.params.nodeId??``];return!t||!n?h(404,{error:`not found`}):{peer_id:Object.entries(t.peers).find(([,e])=>e===n.userId)?.[0]??`0`,user_id:n.userId,actor:null,timestamp_ms:Date.parse(n.at)}}),e.get(`/document/:id/raw`,async e=>{let t=await S(e.params.id??``,e.store);return t.initialized?t.doc.toJSON():h(404,{error:`not found`})}),e.get(`/document/:id/wakeup`,()=>({}))});var qt=`/sync/document/`;function Jt(e){let t=/^\/sync\/document\/([^/]+)\/connect/.exec(e.path);return t?.[1]?decodeURIComponent(t[1]):void 0}function Yt(e){let t=e.url.searchParams.get(`token`)?.split(`.`)[1];if(t)try{return JSON.parse(atob(t.replace(/-/g,`+`).replace(/_/g,`/`))).user_id}catch{return}}async function Xt(e){if(typeof e!=`string`)return e instanceof ArrayBuffer?new Uint8Array(e.slice(0)):ArrayBuffer.isView(e)?new Uint8Array(e.buffer.slice(e.byteOffset,e.byteOffset+e.byteLength)):new Uint8Array(await e.arrayBuffer())}function Zt(e){let t=t=>{if(e.isOpen)for(let n of De(C.encode(t)))e.send(n)};return{send:t,sendInitialSync:(e,n)=>t(C.fromRemoteInitialSync({snapshot:e,awareness:n})),sendUpdate:e=>t(C.fromRemoteUpdate({update:e})),sendAwareness:e=>t(C.fromRemoteAwareness({awareness:e}))}}function Qt(e,t,n,r){if(n.isPeerUpdate()||n.isPeerCommentUpdate()){let i=n.value.updates.map(e=>e.slice());if(!e.applyUpdates(i,r))return;t.send(C.fromRemoteUpdateAck({id:n.value.id})),e.broadcastUpdates(t,i)}else if(n.isPeerRequestSince()){let r=n.value.vv.slice(),i;try{i=e.doc.export({mode:`update`,from:be.decode(r)})}catch{i=e.doc.export({mode:`update`})}t.send(C.fromRemoteUpdateSince({update:i,vv:r}))}else if(n.isPeerRequestSnapshot())t.send(C.fromRemoteSnapshot({snapshot:e.snapshot()}));else if(n.isPeerAwareness()){try{e.awareness.apply(n.value.awareness.slice())}catch{return}e.broadcastAwareness(t)}else n.isPeerRegisterId()&&r&&e.registerPeer(n.value.peerid,r)}async function $t(e){let t=Jt(e);if(!t){e.close(4404,`unknown document`);return}let n=se(),r=Yt(e)??n.session.userId??void 0,i=Zt(e),a=new Oe,o=[],s,c=async t=>{if(t===`ping`){e.send(`pong`);return}let n=await Xt(t);if(!n||!s)return;let o=a.push(n);if(!o)return;let c;try{c=Ee.decode(o)}catch(e){console.warn(`[demo] sync: undecodable frame`,e);return}Qt(s,i,c,r)},l=Promise.resolve();e.onMessage(t=>{t===`ping`?e.send(`pong`):s?l=l.then(()=>c(t)).catch(()=>void 0):o.push(t)}),s=await S(t,n);let u=s;u.connections.add(i),e.onClose(()=>{u.connections.delete(i),u.waiting.delete(i)});for(let e of o.splice(0))l=l.then(()=>c(e)).catch(()=>void 0);u.initialized?i.sendInitialSync(u.snapshot(),u.awareness.encodeAll()):u.waiting.add(i),ke(t,u)}oe(qt,e=>{me($t(e),`sync socket`)});