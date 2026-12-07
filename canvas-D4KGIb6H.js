import{t as e}from"./collaboration-CvoSBQzL.js";import{t}from"./migrate-legacy-DK_i-RYB.js";import{a as n}from"./startup-canvasRender-DEmTRXZ4.js";import{_i as r}from"./startup-app-1-3MC8Hb7a.js";import{a as i}from"./model-COOZs48I.js";var a=`bG9ybwAAAAAAAAAAAAAAAHO+ZFkAA7gAAABMT1JPAAADAAMBEAEAAAAAAAAAAAEBAAAAAAAFAQAAAQAGAQQBAAAGHgZmb3JtYXQEZmlsZQZyb290SWQKY2FudmFzTWV0YQAQAQQCBgAEAQAEAgIGCwIGAQAeAwEFDXsidmVyc2lvbiI6Mn0FC2NhbnZhcy1yb290AAIAZnIBAAQAAgB2dgEABgAAdAB8AAMAjBciugEAAAAFAAAADAAAAAAAAAAAAAAAAAAAAgB2dhhvwQeVAAAAnAAAAExPUk8AAAEAAwRmaWxlBA17InZlcnNpb24iOjJ9BmZvcm1hdAMCBnJvb3RJZAQLY2FudmFzLXJvb3QAAQAAAAAAAAAAAAEAAAACAAcAgwVzY2VuZQMBAAAEAgAABQAAAAABAAUBAgABAAAAAEUAAgDW6vtqAQAAAAUAAAAMAIAKY2FudmFzTWV0YQAHAIMFc2NlbmX1kAJ1dAAAAAAAAAA=`,o=`#dbeafe`,s=`#dcfce7`,c=`#fef3c7`,l=`#ffe4e6`,u=`#e2e8f0`,d={systemarchitektur:{boxes:[{id:`app`,x:60,y:120,label:{de:`Techniker-App
(iOS/Android, offline)`,en:`Technician app
(iOS/Android, offline)`},fill:o},{id:`web`,x:60,y:300,label:{de:`Web-App Disposition`,en:`Dispatch web app`},fill:o},{id:`portal`,x:60,y:480,label:{de:`Kundenportal`,en:`Customer portal`},fill:o},{id:`gateway`,x:380,y:300,label:`API-Gateway
(OAuth2, Rate Limits)`,fill:u},{id:`planning`,x:700,y:120,label:{de:`Planungsdienst
(Touren, Qualifikationen)`,en:`Planning service
(routes, skills)`},fill:s},{id:`sync`,x:700,y:300,label:{de:`Sync-Dienst
(Offline-Konflikte)`,en:`Sync service
(offline conflicts)`},fill:s},{id:`maintenance`,x:700,y:480,label:{de:`Wartung & Fristen`,en:`Maintenance & deadlines`},fill:s},{id:`db`,x:1020,y:210,label:`PostgreSQL
(RZ Süd, Nürnberg)`,fill:c,shape:`ellipse`},{id:`events`,x:1020,y:400,label:{de:`Event-Bus
(Audit-Log)`,en:`Event bus
(audit log)`},fill:c},{id:`sso`,x:380,y:100,label:`Entra ID / SSO`,fill:l},{id:`sap`,x:1020,y:580,label:`SAP PM / ERP`,fill:l}],arrows:[[`app`,`gateway`,`right`,`left`],[`web`,`gateway`,`right`,`left`],[`portal`,`gateway`,`right`,`left`],[`sso`,`gateway`,`bottom`,`top`],[`gateway`,`planning`,`right`,`left`],[`gateway`,`sync`,`right`,`left`],[`gateway`,`maintenance`,`right`,`left`],[`planning`,`db`,`right`,`left`],[`sync`,`db`,`right`,`left`],[`sync`,`events`,`right`,`left`],[`maintenance`,`events`,`right`,`left`],[`events`,`sap`,`bottom`,`top`]],notes:[{id:`title`,x:60,y:10,w:900,size:30,text:{de:`Alpenblick Cloud – Systemarchitektur (Release 4.3)`,en:`Alpenblick Cloud – system architecture (release 4.3)`}},{id:`hosting`,x:1020,y:60,w:300,size:16,text:{de:`Hosting ausschließlich in Deutschland, ISO/IEC 27001`,en:`Hosted only in Germany, ISO/IEC 27001`}},{id:`todo`,x:380,y:520,w:280,size:16,text:{de:`Offen: Rate Limits pro Mandant (Max)`,en:`Open: per-tenant rate limits (Max)`}}]},"org-chart":{boxes:[{id:`lena`,x:520,y:80,label:{de:`Lena Hofer
Geschäftsführerin`,en:`Lena Hofer
Managing Director`},fill:o},{id:`max`,x:120,y:260,label:`Maximilian Gruber
CTO`,fill:s},{id:`sophie`,x:420,y:260,label:{de:`Sophie Wagner
Vertrieb DACH`,en:`Sophie Wagner
Sales DACH`},fill:s},{id:`anna`,x:720,y:260,label:{de:`Anna Steiner
Finanzen`,en:`Anna Steiner
Finance`},fill:s},{id:`katharina`,x:1020,y:260,label:`Katharina Huber
Marketing`,fill:s},{id:`lukas`,x:20,y:440,label:{de:`Lukas Mayer
Produkt`,en:`Lukas Mayer
Product`},fill:c},{id:`david`,x:220,y:440,label:`David Novak
Senior Dev`,fill:c},{id:`elif`,x:20,y:600,label:`Elif Yılmaz
UX`,fill:c},{id:`felix`,x:220,y:600,label:{de:`Felix Brandstätter
Data`,en:`Felix Brandstätter
Data`},fill:c},{id:`jonas`,x:420,y:440,label:`Jonas Berger
Customer Success`,fill:c},{id:`tobias`,x:420,y:600,label:{de:`Tobias Schmid
Support (Graz)`,en:`Tobias Schmid
Support (Graz)`},fill:c},{id:`miriam`,x:720,y:440,label:`Miriam Kovač
People`,fill:c}],arrows:[[`lena`,`max`,`bottom`,`top`],[`lena`,`sophie`,`bottom`,`top`],[`lena`,`anna`,`bottom`,`top`],[`lena`,`katharina`,`bottom`,`top`],[`max`,`lukas`,`bottom`,`top`],[`max`,`david`,`bottom`,`top`],[`sophie`,`jonas`,`bottom`,`top`],[`jonas`,`tobias`,`bottom`,`top`],[`anna`,`miriam`,`bottom`,`top`]],notes:[{id:`title`,x:20,y:0,w:900,size:30,text:{de:`Organigramm 2027 – Alpenblick Software GmbH`,en:`Org chart 2027 – Alpenblick Software GmbH`}},{id:`open`,x:720,y:600,w:420,size:16,text:{de:`Neu 2027: 2 × Senior Backend (Wien), 1 × Vertrieb München`,en:`New in 2027: 2 × senior backend (Vienna), 1 × sales Munich`}}]},datenmodell:{boxes:[{id:`kunde`,x:80,y:120,label:{de:`Kunde
id, name, vertrag`,en:`Customer
id, name, contract`},fill:o},{id:`standort`,x:80,y:320,label:{de:`Standort
adresse, geo`,en:`Site
address, geo`},fill:o},{id:`anlage`,x:400,y:320,label:{de:`Anlage
typ, seriennr.`,en:`Asset
type, serial no.`},fill:s},{id:`auftrag`,x:720,y:220,label:{de:`Einsatz
status, termin`,en:`Job
status, slot`},fill:c},{id:`techniker`,x:1040,y:120,label:{de:`Techniker:in
qualifikationen`,en:`Technician
skills`},fill:l},{id:`wartung`,x:720,y:420,label:{de:`Wartungsplan
intervall, frist`,en:`Maintenance plan
interval, deadline`},fill:s},{id:`bericht`,x:1040,y:320,label:{de:`Einsatzbericht
fotos, unterschrift`,en:`Job report
photos, signature`},fill:u}],arrows:[[`kunde`,`standort`,`bottom`,`top`],[`standort`,`anlage`,`right`,`left`],[`anlage`,`auftrag`,`right`,`left`],[`anlage`,`wartung`,`right`,`left`],[`techniker`,`auftrag`,`left`,`right`],[`auftrag`,`bericht`,`right`,`left`]],notes:[{id:`title`,x:80,y:10,w:900,size:30,text:{de:`Datenmodell Einsatzplanung (vereinfacht)`,en:`Field scheduling data model (simplified)`}}]}};function f(e,t){return typeof e==`string`?e:e[t]}function p(e,t){return{nodes:[...e.boxes.map((e,n)=>({id:e.id,type:`shape`,shape:e.shape??`rectangle`,x:e.x,y:e.y,width:e.w??240,height:e.h??96,label:f(e.label,t),sortOrder:n,style:{fillColor:e.fill??u,strokeColor:`#334155`,strokeWidth:2,cornerRadius:12,textSize:16}})),...e.notes.map((n,r)=>({id:n.id,type:`text`,text:f(n.text,t),x:n.x,y:n.y,width:n.w,height:(n.size??18)*1.6,sortOrder:e.boxes.length+r,style:{textSize:n.size??18,strokeColor:`#0f172a`}}))],edges:e.arrows.map(([e,t,n,r],i)=>({id:`edge-${i}-${e}-${t}`,from:{type:`connected`,node:e,side:n??`right`},to:{type:`connected`,node:t,side:r??`left`},style:{toEndStyle:`arrow`,connectionStyle:`smooth`,strokeColor:`#475569`}})),groups:[]}}function m(e){for(let[t,n]of Object.entries(d))if(r.uuid(`doc:${t}`)===e)return n}function h(r,o,s){let c=(s?d[s]:void 0)??m(r);if(!c)return i(a);let l=p(c,o),u=t(l,e=>n(e));return e(u,r)}export{h as canvasSnapshot};