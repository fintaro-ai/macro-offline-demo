import{_ as e,b as t,c as n,o as r,t as i}from"./model--rjL_ZMz.js";import{oi as a,ri as o,ui as s}from"./startup-app-1-C7Ld_eUF.js";import{i as c,n as l,t as u}from"./images-BqcMNxBp.js";var d={de:`Alpenblick Software GmbH · Mariahilfer Straße 47 · 1060 Wien`,en:`Alpenblick Software GmbH · Mariahilfer Straße 47 · 1060 Vienna, Austria`},f={donautal:`Hafenstraße 12 · 93055 Regensburg`,feldkirch:`Leusbündtweg 49 · 6800 Feldkirch`,kaltenbach:`Brauhausgasse 3 · 5020 Salzburg`,hofmann:`Siemensstraße 140 · 70469 Stuttgart`,steinbauer:`Landstraße 88 · 4020 Linz`,nordlicht:`Am Sandtorkai 41 · 20457 Hamburg`,zirbenholz:`Innsbrucker Straße 7 · 6130 Schwaz`,weber:`Herrengasse 16 · 8010 Graz`,bergwerk:`Maria-Theresien-Straße 22 · 6020 Innsbruck`,pichler:`Schottenring 14 · 1010 Wien`,moser:`Josefstädter Straße 21 · 1080 Wien`,rzsued:`Am Tullnaupark 8 · 90402 Nürnberg`},p={donautal:`logo-donautal`,feldkirch:`logo-feldkirch`,kaltenbach:`logo-kaltenbach`,hofmann:`logo-hofmann`,rzsued:`logo-rzsued`},m={vertrieb:{name:`Alpenblick Vertrieb`,email:`vertrieb@alpenblick.example`},rechnung:{name:`Alpenblick Buchhaltung`,email:`rechnung@alpenblick.example`},"news.logistik":{name:`Logistik Digital`,email:`redaktion@logistik-digital.example`},"news.saas":{name:`SaaS-Monitor DACH`,email:`newsletter@saas-monitor.example`},"news.security":{name:`IT-Sicherheit kompakt`,email:`briefing@it-sicherheit-kompakt.example`},"news.moser":{name:`Moser Steuerberatung`,email:`newsletter@moser-steuerberatung.example`},messe:{name:`Digital Business Wien`,email:`aussteller@digital-business-wien.example`},"rzsued.billing":{name:`Rechenzentrum Süd – Buchhaltung`,email:`rechnung@rechenzentrum-sued.example`},"rzsued.noc":{name:`RZ Süd Network Operations`,email:`noc@rechenzentrum-sued.example`},monitoring:{name:`Alpenblick Cloud Monitoring`,email:`monitoring@status.alpenblick.example`},buero:{name:`Bürobedarf Alpen`,email:`bestellung@buerobedarf-alpen.example`},bahn:{name:`Alpenbahn Reisen`,email:`tickets@alpenbahn.example`},hotel:{name:`Hotel Isarblick München`,email:`reservierung@hotel-isarblick.example`},bank:{name:`Bergland Bank`,email:`service@bergland-bank.example`},alpenhost:{name:`AlpenHost Domains`,email:`billing@alpenhost.example`},druck:{name:`Druckerei Wienerwald`,email:`auftrag@druckerei-wienerwald.example`},paket:{name:`Paketdienst Express`,email:`benachrichtigung@paketdienst-express.example`},webinar:{name:`Field Service Forum`,email:`events@fieldservice-forum.example`},netzwerk:{name:`Branchentreff Mittelstand`,email:`digest@branchentreff-mittelstand.example`},spesen:{name:`Spesen-Tool`,email:`noreply@spesen.alpenblick.example`},karriere:{name:`Alpenblick Karriereportal`,email:`noreply@karriere.alpenblick.example`},poelzl:{name:`Gerhard Pölzl`,email:`g.poelzl@poelzl-haustechnik.example`,signature:{de:`Geschäftsführer
Pölzl Haustechnik GmbH · Conrad-von-Hötzendorf-Straße 120 · 8010 Graz
Tel. +43 316 555 7812`,en:`Managing Director
Pölzl Haustechnik GmbH · Conrad-von-Hötzendorf-Straße 120 · 8010 Graz, Austria
Phone +43 316 555 7812`}},wimmer:{name:`Klaus Wimmer`,email:`klaus.wimmer@wimmer-elektro.example`,signature:{de:`Wimmer Elektrotechnik GmbH
Wiener Straße 210 · 4020 Linz
Tel. +43 732 555 3390`,en:`Wimmer Elektrotechnik GmbH
Wiener Straße 210 · 4020 Linz, Austria
Phone +43 732 555 3390`}},traunsee:{name:`Andrea Eder`,email:`a.eder@traunsee-it.example`,signature:{de:`Partnermanagement
Traunsee IT Solutions GmbH · Gmunden
Tel. +43 7612 555 401`,en:`Partner Management
Traunsee IT Solutions GmbH · Gmunden, Austria
Phone +43 7612 555 401`}},bludenz:{name:`Elisabeth Fritz`,email:`e.fritz@gemeindewerke-bludenz.example`,signature:{de:`Leiterin Technik
Gemeindewerke Bludenz
Tel. +43 5552 555 260`,en:`Head of Engineering
Gemeindewerke Bludenz
Phone +43 5552 555 260`}},frigotec:{name:`Martina Lang`,email:`m.lang@frigotec.example`,signature:{de:`Serviceleitung
Frigotec Kältetechnik GmbH · Wels
Tel. +43 7242 555 118`,en:`Head of Service
Frigotec Kältetechnik GmbH · Wels, Austria
Phone +43 7242 555 118`}},"spam.gewinn":{name:`Gewinnbenachrichtigung`,email:`gewinn@gluecksrad-24.example`},"spam.postfach":{name:`Postfach-Service`,email:`admin@mailbox-sicherheit.example`},"spam.krypto":{name:`Krypto Chance`,email:`info@krypto-chance.example`},"spam.seo":{name:`Top Ranking Agentur`,email:`office@top-ranking-agentur.example`},"spam.job":{name:`Remote Jobs Now`,email:`hr@remote-jobs-now.example`}};function h(e){let t=a.find(t=>t.key===e);if(t)return{name:t.name,email:t.email,photoUrl:t.avatarUrl,signature:{de:`${t.role.de}\n${d.de}\nT ${t.phone}`,en:`${t.role.en}\n${d.en}\nT ${t.phone}`},logo:`logo-alpenblick`}}function g(e){let[t,n]=e.split(`.`),r=o.find(e=>e.key===t),i=r?.contacts.find(e=>e.key===n);if(!r||!i)return;let a=f[r.key]??r.city;return{name:i.name,email:i.email,photoUrl:null,company:r.name,signature:{de:`${i.role.de}\n${r.name} · ${a}\nTel. ${i.phone}`,en:`${i.role.en}\n${r.name} · ${a}\nPhone ${i.phone}`},logo:p[r.key]}}function _(e){let t=h(e)??g(e)??(m[e]?{...m[e],photoUrl:null}:void 0);if(!t)throw Error(`[demo] unknown mail party ${e}`);return t}function v(e){let t=_(e),n=t.name.replace(/^(Dr\.|Mag\.|DI)\s+/u,``);return{email:t.email,name:n,photoUrl:t.photoUrl}}var y=60;function b(e,t){let n=new Date(e.getTime()+y*6e4);return Date.UTC(n.getUTCFullYear(),n.getUTCMonth(),n.getUTCDate()-t)-y*6e4}function x(e){let[t=`9`,n=`0`]=e.split(`:`);return(Number(t)*60+Number(n))*6e4}function S(e){let t=0;return{now:e,past(n){if(`ago`in n)return new Date(e.getTime()-n.ago*6e4).toISOString();let r=b(e,n.d)+x(n.t);return r<e.getTime()-6e4?new Date(r).toISOString():(t+=1,new Date(e.getTime()-(40-Math.min(t,35))*6e4).toISOString())},future(t,n){let r=b(e,-t)+x(n),i=e.getTime()+18e5;return new Date(Math.max(r,i)).toISOString()},day(t){return new Date(b(e,-t)+432e5).toISOString().slice(0,10)}}}function C(e){return e.trim().split(/\n{2,}/).map(e=>{let t=e.split(`
`);return t.every(e=>e.startsWith(`- `))?`<ul>${t.map(e=>`<li>${r(e.slice(2))}</li>`).join(``)}</ul>`:`<p>${t.map(r).join(`<br>`)}</p>`}).join(`
`)}function w(e,t){if(!e.signature)return``;let n=e.signature[t].split(`
`).map(r),i=e.logo&&u[e.logo]?`<br><img src="${l(e.logo)}" width="150" height="36" alt="${r(e.company??`Alpenblick`)}">`:``;return`<div class="signature" style="margin-top:16px;color:#5f6b7a;font-size:12px;line-height:1.5">--<br><b>${r(e.name)}</b><br>${n.join(`<br>`)}${i}</div>`}function T(e,t){return e.signature?`\n\n--\n${e.name}\n${e.signature[t]}`:``}function E(e,t){let n=`${e.name} &lt;${r(e.email)}&gt;`;return t===`de`?`${n} schrieb:`:`${n} wrote:`}function D(e,n,r,i,a){return e.map((e,o)=>{let s=r.ids.uuid(`email-attachment:${n}:${o}`),l={id:s,providerId:`att-${s.slice(0,8)}`,contentId:null,dataUrl:null,createdAt:i};if(`pdf`in e)return{...l,filename:c(e.pdf,r.locale)??`${e.pdf}.pdf`,mimeType:`application/pdf`,sizeBytes:38e3+o*7919%9e4,asset:`pdf:${e.pdf}`};if(`image`in e){let t=`${e.image}-${r.locale}`in u?`${e.image}-${r.locale}`:e.image;return{...l,filename:r.text(e.name),mimeType:`image/png`,sizeBytes:Math.round((u[t]?.length??4e3)*3/4),asset:`png:${t}`}}return`ics`in e?{...l,filename:e.name??`invite.ics`,mimeType:`text/calendar`,dataUrl:a?`data:text/calendar;base64,`+t(a):null,sizeBytes:a?.byteLength??0,asset:`ics:${n}`}:{...l,filename:r.text(e.file),mimeType:e.mime,sizeBytes:e.size,asset:`file:${n}:${o}`}})}function O(e,t){return`day`in e?{kind:`date`,value:t.day(e.day)}:{kind:`zoned`,value:t.future(e.d,e.t),time_zone:`Europe/Vienna`}}function k(e,t,n){let r=_(e.organizer);return{id:t.ids.uuid(`email-invitation:${e.key}:${e.method}`),uid:`${e.key}@alpenblick.example`,method:e.method,sequence:e.sequence??0,status:e.method===`cancel`?`CANCELLED`:null,title:t.text(e.title),organizer:{email:r.email,name:r.name},attendees:e.attendees.map(e=>{let t=_(e.party);return{email:t.email,name:t.name,participation_status:e.status??null}}),comment:e.comment?t.text(e.comment):null,location:e.location?t.text(e.location):null,description:e.description?t.text(e.description):null,start:O(e.start,n),end:O(e.end,n),recurrence:e.recurrence??[],conference_url:null}}function A(e,t){let n=new TextEncoder,r=e=>new Date(e).toISOString().replace(/[-:]/g,``).replace(/\.\d{3}/,``),i=e=>e.replace(/\\/g,`\\\\`).replace(/\r\n|\r|\n/g,`\\n`).replace(/([,;])/g,`\\$1`),a=(e,t)=>t.kind===`date`?e+`;VALUE=DATE:`+t.value.replace(/-/g,``):e+`:`+r(t.value),o=[`BEGIN:VCALENDAR`,`VERSION:2.0`,`PRODID:-//Alpenblick//Demo//DE`,`METHOD:`+e.method.toUpperCase(),`BEGIN:VEVENT`,`UID:`+e.uid,`DTSTAMP:`+r(t),a(`DTSTART`,e.start),a(`DTEND`,e.end),`SEQUENCE:`+e.sequence,`SUMMARY:`+i(e.title),`ORGANIZER:mailto:`+e.organizer.email,...e.attendees.map(e=>`ATTENDEE`+(e.participation_status?`;PARTSTAT=`+e.participation_status:``)+`:mailto:`+e.email),...e.description?[`DESCRIPTION:`+i(e.description)]:[],...e.location?[`LOCATION:`+i(e.location)]:[],...e.comment?[`COMMENT:`+i(e.comment)]:[],...e.status?[`STATUS:`+e.status]:[],...e.recurrence,`END:VEVENT`,`END:VCALENDAR`],s=[];for(let e of o){let t=``,r=0;for(let i of e){let e=n.encode(i).length;r+e>75&&(s.push(t),t=` `,r=1),t+=i,r+=e}s.push(t)}return n.encode(s.join(`\r
`)+`\r
`)}function j(e,t,n){return t===`reply`?`${n===`de`?`AW`:`Re`}: ${e}`:t===`forward`?`${n===`de`?`WG`:`Fwd`}: ${e}`:e}function M(t,r,i,a,o,s){let c=r.locale,l=r.ids.uuid(`email-thread:${t.key}`),u=r.text(t.subject),d=a.address.toLowerCase(),f=[],p=t.unread===!0?1:typeof t.unread==`number`?t.unread:0,m=t.messages.map((e,t)=>({message:e,index:t})).filter(({message:e})=>_(e.from).email.toLowerCase()!==d&&!e.draft).map(({index:e})=>e),h=new Set(m.slice(-p||void 0));p||h.clear();let g;t.messages.forEach((p,m)=>{let y=`${t.key}:${m}`,b=r.ids.uuid(`email-message:${y}`),x=_(p.from),S=x.email.toLowerCase()===d,O=!!p.draft,M=i.past(p.at),N=p.prefix??(m===0?`none`:`reply`),P=p.subject?r.text(p.subject):j(u,N,c),F,I;if(p.html)F=r.text(p.html),I=n(F);else{let e=p.body?r.text(p.body):``,t=S?s(p.from):null,i=p.noSignature?``:t??w(x,c);F=`<div dir="ltr">${C(e)}${i?`\n${i}`:``}</div>`,I=`${e.trim()}${p.noSignature?``:t?`\n\n${n(t)}`:T(x,c)}`}let L=g&&!p.noQuote&&!p.html?`\n<div class="gmail_quote"><div dir="ltr" class="gmail_attr">${E(g.party,c)}<br></div><blockquote class="gmail_quote" style="margin:0px 0px 0px 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex">${g.html}</blockquote></div>`:``,R=L&&g?`\n\n${g.party.name} <${g.party.email}> ${c===`de`?`schrieb`:`wrote`}:\n${g.text.split(`
`).map(e=>`> ${e}`).join(`
`)}`:``,z=p.invitation?k(p.invitation,r,i):null,B=D([...p.attachments??[],...p.invitation?[{ics:!0}]:[]],y,r,M,z?A(z,M):void 0),V=[...new Set([...t.labels??[],...p.labels??[]].map(o).filter(e=>!!e))],H=O?[`DRAFT`]:S?[`SENT`]:[`INBOX`,p.primary??!t.noise?`CATEGORY_PERSONAL`:`CATEGORY_UPDATES`],U=p.scheduled?`inDays`in p.scheduled?i.future(p.scheduled.inDays,p.scheduled.t):i.past(p.scheduled):null;f.push({id:b,threadId:l,linkId:a.linkId,providerId:`msg-${b.slice(0,13)}`,subject:P,snippet:e(I),from:v(p.from),to:p.to.map(v),cc:(p.cc??[]).map(v),bcc:[],internalDateTs:O?null:M,sentAt:S&&!O?M:null,isRead:O||S?!0:p.read??!h.has(m),isStarred:!!p.starred,isSent:S&&!O,isDraft:O,draftGeneration:+!!O,providerIsPrimary:p.primary??!t.noise,inJunk:!!t.junk,inTrash:!!t.trash,labelIds:[...H,...V],bodyHtml:`${F}${L}`,bodyText:`${I}${R}`,bodyReplyless:F,bodyMacro:null,attachments:B,attachmentsDraft:[],attachmentsForwarded:[],calendarInvitations:z?[z]:[],scheduledSendTime:U,scheduledSendStatus:U?`PENDING`:null,replyingToId:m>0&&f[m-1]?f[m-1].id:null,macroDraft:O,readReceipt:p.opens!==void 0&&S&&!O?{openCount:p.opens,firstOpenedAt:p.opens?new Date(Date.parse(M)+252e4).toISOString():null,lastOpenedAt:p.opens?new Date(Date.parse(M)+18e6).toISOString():null}:null,createdAt:M,updatedAt:M}),g={party:x,html:F,text:I}});let y=f.map(e=>e.createdAt).sort(),b=y[0]??i.past({ago:60}),x=y.at(-1)??b,S=f.some(e=>!e.isSent&&!e.isDraft),O=t.reminder?t.reminder.returnedAgo===void 0?{remindAt:i.future(t.reminder.inDays??1,t.reminder.t??`08:00`),returnedAt:null}:{remindAt:i.past({ago:t.reminder.returnedAgo}),returnedAt:i.past({ago:t.reminder.returnedAgo})}:void 0;return{thread:{id:l,linkId:a.linkId,ownerId:a.ownerId,providerId:`thr-${l.slice(0,13)}`,projectId:null,inboxVisible:S&&!t.done&&!(O&&!O.returnedAt),reminderReturnedAt:O?.returnedAt??null,viewedAt:f.every(e=>e.isRead)?x:null,favorited:!!t.favorite,focus:t.focus?{isFocus:!0,category:t.focus.category,importance:t.focus.importance,needsReply:t.focus.needsReply,needsFollowUp:t.focus.needsFollowUp,importanceTrend:t.focus.importanceTrend,classifiedAt:x,dueOn:t.focus.dueInDays===void 0?null:i.day(t.focus.dueInDays)}:null,createdAt:b,updatedAt:x},messages:f,share:t.shareAccess?{access:t.shareAccess,by:t.mailbox}:void 0,reminder:O}}var N=[{key:`donautal-angebot`,mailbox:`lena`,subject:{de:`Angebot AB-2026-118: Flottenmodul für 120 Lizenzen`,en:`Proposal AB-2026-118: fleet module for 120 licences`},labels:[`kunden-donautal`,`angebote`],unread:!0,favorite:!0,focus:{category:`CUSTOMER`,importance:94,needsReply:!0,needsFollowUp:!1,importanceTrend:`UP`,dueInDays:1},messages:[{from:`lena`,to:[`donautal.ebner`],cc:[`sophie`],at:{d:9,t:`16:40`},opens:4,attachments:[{pdf:`angebot-donautal`}],body:{de:`Sehr geehrter Herr Ebner,

vielen Dank für das gute Gespräch in Regensburg. Wie besprochen erhalten Sie anbei unser Angebot für das Flottenmodul von Alpenblick Cloud für 120 Nutzerinnen und Nutzer – inklusive Einrichtung, Datenübernahme aus Ihrer bisherigen Tourenplanung und zwei Schulungstagen für die Disposition.

Die wichtigsten Eckdaten:
- 120 Business-Lizenzen à 79 € pro Monat (113.760 € pro Jahr)
- Einrichtung und Datenübernahme pauschal 6.500 €
- Hosting in Deutschland (Rechenzentrum Süd, Nürnberg), AVV inklusive

Das Angebot gilt bis 31.12.2026. Für Rückfragen stehe ich Ihnen jederzeit gerne zur Verfügung.

Mit freundlichen Grüßen
Lena Hofer`,en:`Dear Mr Ebner,

thank you for the productive meeting in Regensburg. As discussed, please find attached our proposal for the Alpenblick Cloud fleet module for 120 users – including setup, migration from your current route planning and two training days for your dispatchers.

The key points:
- 120 Business licences at €79 per month (€113,760 per year)
- Setup and data migration as a flat fee of €6,500
- Hosting in Germany (Rechenzentrum Süd, Nuremberg), DPA included

The proposal is valid until 31 December 2026. Please do not hesitate to contact me with any questions.

Kind regards
Lena Hofer`}},{from:`donautal.ebner`,to:[`lena`],cc:[`donautal.reiter`],at:{d:3,t:`09:18`},body:{de:`Sehr geehrte Frau Hofer,

vielen Dank für das ausführliche Angebot. Wir haben es intern mit der Disposition und der IT besprochen und sind grundsätzlich sehr angetan. Drei Punkte möchten wir noch klären:

- Lassen sich die Lizenzen flexibel auf unsere Standorte Regensburg, Passau und Linz aufteilen?
- Gibt es eine fertige Anbindung an unser Telematiksystem, oder ist die Schnittstelle eine Eigenentwicklung?
- Wir planen 2027 eine Erweiterung auf rund 140 Fahrzeuge. Wie würde sich der Preis entwickeln?

Gerne würden wir die Punkte in einem kurzen Video-Call besprechen. Frau Reiter aus dem Einkauf ist in Kopie.

Mit freundlichen Grüßen
Markus Ebner`,en:`Dear Ms Hofer,

thank you for the detailed proposal. We have discussed it internally with dispatch and IT and are very positive overall. There are three points we would like to clarify:

- Can the licences be split flexibly across our sites in Regensburg, Passau and Linz?
- Is there a ready-made connector for our telematics system, or is the interface a custom development?
- We plan to grow to around 140 vehicles in 2027. How would the price change?

We would be happy to go through these points in a short video call. Ms Reiter from procurement is copied.

Kind regards
Markus Ebner`}},{from:`lena`,to:[`donautal.ebner`],cc:[`donautal.reiter`,`sophie`],at:{d:2,t:`11:05`},opens:3,body:{de:`Sehr geehrter Herr Ebner,

gerne beantworte ich Ihre Fragen vorab:

- Die Lizenzen sind nicht an Standorte gebunden. Sie können Nutzerinnen und Nutzer jederzeit zwischen Regensburg, Passau und Linz verschieben.
- Für Ihr Telematiksystem gibt es eine Standard-Schnittstelle (REST). Die Anbindung ist in Position 4 des Angebots bereits enthalten.
- Ab 100 Lizenzen gilt unser Mengenrabatt von 8 %. Bei 140 Lizenzen würden wir den Rabatt auf 10 % erhöhen.

Für den Video-Call schlage ich Donnerstag um 10:00 Uhr vor. Passt Ihnen das?

Mit freundlichen Grüßen
Lena Hofer`,en:`Dear Mr Ebner,

I am happy to answer your questions in advance:

- Licences are not tied to sites. You can move users between Regensburg, Passau and Linz at any time.
- There is a standard interface (REST) for your telematics system. The connection is already included in item 4 of the proposal.
- Our volume discount of 8% applies from 100 licences. For 140 licences we would increase it to 10%.

For the video call I suggest Thursday at 10:00. Would that suit you?

Kind regards
Lena Hofer`}},{from:`donautal.reiter`,to:[`lena`],cc:[`donautal.ebner`],at:{d:0,t:`08:47`},body:{de:`Sehr geehrte Frau Hofer,

vielen Dank für die schnelle Rückmeldung. Aus Sicht des Einkaufs hätten wir noch zwei Anliegen, bevor wir das Angebot unserem Vorstand am 10.12. vorlegen:

- Statt der jährlichen Vorauszahlung wünschen wir uns eine quartalsweise Abrechnung der Lizenzen.
- Wir benötigen einen Rahmenvertrag über drei Jahre inklusive Preisgleitklausel sowie den unterschriebenen AVV.

Könnten Sie uns ein angepasstes Angebot bis Ende nächster Woche zukommen lassen?

Freundliche Grüße
Claudia Reiter`,en:`Dear Ms Hofer,

thank you for the quick reply. From a procurement perspective we have two further requests before we present the proposal to our board on 10 December:

- Instead of annual prepayment, we would like the licences to be billed quarterly.
- We need a three-year framework agreement including a price adjustment clause, as well as the signed DPA.

Could you send us an updated proposal by the end of next week?

Best regards
Claudia Reiter`}},{from:`lena`,to:[`donautal.reiter`],cc:[`donautal.ebner`],at:{ago:12},draft:!0,noQuote:!0,body:{de:`Sehr geehrte Frau Reiter,

vielen Dank für Ihre Nachricht. Eine quartalsweise Abrechnung ist für uns kein Problem. Den Rahmenvertrag über drei Jahre bereiten wir gemeinsam mit unserer Kanzlei vor; den AVV erhalten Sie mit dem angepassten Angebot bis Freitag.`,en:`Dear Ms Reiter,

thank you for your message. Quarterly billing is no problem for us. We are preparing the three-year framework agreement together with our law firm; you will receive the DPA with the updated proposal by Friday.`}}]},{key:`feldkirch-ausschreibung`,mailbox:`lena`,subject:{de:`Ausschreibung SWF-2026-031 Einsatzplanung – Unterlagen und Fristen`,en:`Tender SWF-2026-031 field scheduling – documents and deadlines`},labels:[`kunden-feldkirch`,`angebote`],unread:!0,focus:{category:`CUSTOMER`,importance:88,needsReply:!0,needsFollowUp:!1,importanceTrend:`UP`,dueInDays:4},messages:[{from:`feldkirch.moosbrugger`,to:[`lena`],cc:[`sophie`],at:{d:6,t:`14:20`},attachments:[{pdf:`leistungsverzeichnis-feldkirch`}],body:{de:`Sehr geehrte Damen und Herren,

die Stadtwerke Feldkirch schreiben die Beschaffung einer cloudbasierten Lösung für die Einsatz- und Wartungsplanung aus. Anbei erhalten Sie das Leistungsverzeichnis zum Verfahren SWF-2026-031.

Bitte beachten Sie die Fristen:
- Ende der Fragefrist: 08.12.2026
- Angebotsabgabe: 18.12.2026, 12:00 Uhr, ausschließlich über das Vergabeportal

Wir freuen uns auf Ihr Angebot.

Mit freundlichen Grüßen
Sabine Moosbrugger`,en:`Dear Sir or Madam,

Stadtwerke Feldkirch is tendering a cloud solution for field and maintenance scheduling. Please find attached the specification for procedure SWF-2026-031.

Please note the deadlines:
- Questions until: 8 December 2026
- Bids due: 18 December 2026, 12:00, via the tender portal only

We look forward to your bid.

Kind regards
Sabine Moosbrugger`}},{from:`lena`,to:[`feldkirch.moosbrugger`],cc:[`sophie`,`feldkirch.fink`],at:{d:5,t:`09:02`},body:{de:`Sehr geehrte Frau Moosbrugger,

vielen Dank für die Unterlagen. Wir nehmen gerne an dem Verfahren teil und haben zwei Fragen vorab:

- Genügt es, die Liste der Unterauftragsverarbeiter als Anlage zum AVV einzureichen?
- Wie viele Referenzprojekte von Versorgungsunternehmen erwarten Sie?

Die Fragen stellen wir selbstverständlich auch formal über das Vergabeportal.

Mit freundlichen Grüßen
Lena Hofer`,en:`Dear Ms Moosbrugger,

thank you for the documents. We are pleased to take part in the procedure and have two questions in advance:

- Is it sufficient to submit the list of sub-processors as an annex to the DPA?
- How many reference projects from utilities do you expect?

We will of course also submit the questions formally via the tender portal.

Kind regards
Lena Hofer`}},{from:`feldkirch.moosbrugger`,to:[`lena`],cc:[`sophie`],at:{d:1,t:`15:37`},body:{de:`Sehr geehrte Frau Hofer,

zu Ihren Fragen:

- Ja, die Liste als Anlage zum AVV ist ausreichend.
- Wir erwarten mindestens zwei Referenzen von Energie- oder Wasserversorgern aus dem DACH-Raum.

Die Präsentation für die Bestgereihten ist für den 14.01.2027 in Feldkirch vorgesehen. Die Antworten werden zusätzlich allen Bietern über das Portal zur Verfügung gestellt.

Mit freundlichen Grüßen
Sabine Moosbrugger
Vergabestelle`,en:`Dear Ms Hofer,

regarding your questions:

- Yes, the list as an annex to the DPA is sufficient.
- We expect at least two references from energy or water utilities in the DACH region.

The presentation for the highest-ranked bidders is planned for 14 January 2027 in Feldkirch. The answers will also be shared with all bidders via the portal.

Kind regards
Sabine Moosbrugger
Tender office`}}]},{key:`kaltenbach-rechnung`,mailbox:`lena`,subject:{de:`Rechnung 2026-1187 und Erweiterung auf 52 Nutzer`,en:`Invoice 2026-1187 and expanding to 52 users`},labels:[`kunden-kaltenbach`,`rechnungen`],focus:{category:`CUSTOMER`,importance:71,needsReply:!0,needsFollowUp:!1,importanceTrend:`FLAT`},messages:[{from:`kaltenbach.aigner`,to:[`lena`],cc:[`anna`],at:{d:4,t:`10:30`},attachments:[{pdf:`rechnung-kaltenbach`}],body:{de:`Sehr geehrte Frau Hofer,

anbei Ihre Rechnung 2026-1187 zur Information. Die Rechnung lautet auf 45 Nutzer – wir arbeiten inzwischen mit 52 Personen in Disposition und Außendienst mit Alpenblick Cloud.

Könnten Sie die Rechnung bitte entsprechend anpassen und unsere Bestellnummer PO-4410 ergänzen? Ohne Bestellnummer kann unsere Buchhaltung die Zahlung leider nicht freigeben.

Freundliche Grüße aus Salzburg
Theresa Aigner`,en:`Dear Ms Hofer,

please find your invoice 2026-1187 attached for reference. The invoice is for 45 users – we now have 52 people in dispatch and field service working with Alpenblick Cloud.

Could you please adjust the invoice accordingly and add our purchase order number PO-4410? Without the PO number our accounts department cannot release the payment.

Best regards from Salzburg
Theresa Aigner`}},{from:`lena`,to:[`kaltenbach.aigner`],cc:[`anna`],at:{d:4,t:`13:12`},body:{de:`Sehr geehrte Frau Aigner,

vielen Dank für den Hinweis – und schön zu hören, dass Ihr Team wächst. Frau Steiner aus unserer Buchhaltung stellt Ihnen bis morgen eine korrigierte Rechnung über 52 Nutzer mit der Bestellnummer PO-4410 aus. Die zusätzlichen sieben Lizenzen berechnen wir anteilig ab Dezember.

Mit freundlichen Grüßen
Lena Hofer`,en:`Dear Ms Aigner,

thank you for letting us know – and great to hear that your team is growing. Ms Steiner from our accounts team will send you a corrected invoice for 52 users with purchase order PO-4410 by tomorrow. We will charge the seven additional licences pro rata from December.

Kind regards
Lena Hofer`}},{from:`kaltenbach.kaltenbach`,to:[`lena`],at:{d:1,t:`18:05`},read:!0,body:{de:`Grüß Gott Frau Hofer,

eine kurze Rückmeldung aus der Brauerei: Die Tourenplanung für unsere Gastro-Lieferungen läuft seit der Umstellung deutlich ruhiger, unsere Fahrer sparen pro Tag fast eine Stunde.

Wir überlegen, unseren Gastronomie-Kunden ein Portal für Nachbestellungen und Reklamationen anzubieten. Hätten Sie im Jänner Zeit für ein Gespräch dazu?

Herzliche Grüße
Georg Kaltenbach`,en:`Dear Ms Hofer,

some quick feedback from the brewery: route planning for our deliveries to restaurants has been much smoother since the switch – our drivers save almost an hour a day.

We are considering offering our restaurant customers a portal for reorders and complaints. Would you have time to talk about it in January?

Warm regards
Georg Kaltenbach`}}]},{key:`hofmann-workshop`,mailbox:`lena`,subject:{de:`Workshop Wartungsportal in Stuttgart – Terminvorschlag`,en:`Maintenance portal workshop in Stuttgart – proposed dates`},labels:[`kunden-hofmann`],unread:!0,focus:{category:`CALENDAR`,importance:64,needsReply:!0,needsFollowUp:!1,importanceTrend:`UP`},messages:[{from:`hofmann.schreiber`,to:[`lena`],cc:[`sophie`,`hofmann.hofmann`],at:{d:2,t:`10:15`},attachments:[{pdf:`agenda-hofmann`}],body:{de:`Sehr geehrte Frau Hofer,

wie vereinbart möchten wir den Workshop zum Wartungsportal bei uns in Stuttgart durchführen. Herr Hofmann und das Serviceteam könnten am 9. oder am 11. Dezember jeweils von 09:30 bis 15:00 Uhr.

Einen Entwurf der Agenda finden Sie im Anhang. Gerne können Sie Punkte ergänzen.

Viele Grüße
Julia Schreiber`,en:`Dear Ms Hofer,

as agreed, we would like to hold the maintenance portal workshop at our site in Stuttgart. Mr Hofmann and the service team are available on 9 or 11 December, from 09:30 to 15:00 on either day.

Please find a draft agenda attached. Feel free to add topics.

Best regards
Julia Schreiber`}},{from:`lena`,to:[`hofmann.schreiber`],cc:[`sophie`,`hofmann.hofmann`],at:{d:2,t:`12:40`},body:{de:`Liebe Frau Schreiber,

vielen Dank! Der 9. Dezember passt uns sehr gut. Frau Wagner und ich kommen gemeinsam, wir bringen eine Demo-Umgebung mit Ihren Anlagendaten mit.

Die Agenda passt so. Ergänzen würde ich gerne einen kurzen Punkt zur SAP-Schnittstelle.

Herzliche Grüße
Lena Hofer`,en:`Dear Ms Schreiber,

thank you! 9 December works very well for us. Ms Wagner and I will come together and bring a demo environment with your equipment data.

The agenda looks good. I would like to add a short item on the SAP interface.

Best regards
Lena Hofer`}},{from:`hofmann.schreiber`,to:[`lena`,`sophie`],cc:[`hofmann.hofmann`],at:{d:1,t:`09:05`},body:{de:`Sehr geehrte Frau Hofer, sehr geehrte Frau Wagner,

anbei die Einladung für den Workshop am 9. Dezember. Parkplätze für Sie sind am Besuchereingang Tor 3 reserviert.

Viele Grüße
Julia Schreiber`,en:`Dear Ms Hofer, dear Ms Wagner,

please find the invitation for the workshop on 9 December attached. Parking spaces are reserved for you at visitor gate 3.

Best regards
Julia Schreiber`},invitation:{key:`hofmann-workshop`,method:`request`,title:{de:`Workshop Wartungsportal – Hofmann Maschinenbau`,en:`Maintenance portal workshop – Hofmann Maschinenbau`},organizer:`hofmann.schreiber`,attendees:[{party:`hofmann.schreiber`,status:`ACCEPTED`},{party:`hofmann.hofmann`,status:`ACCEPTED`},{party:`lena`,status:`NEEDS-ACTION`},{party:`sophie`,status:`NEEDS-ACTION`}],start:{d:10,t:`09:30`},end:{d:10,t:`15:00`},location:{de:`Hofmann Maschinenbau, Werk 2, Siemensstraße 140, Stuttgart`,en:`Hofmann Maschinenbau, plant 2, Siemensstraße 140, Stuttgart`},description:{de:`Ziele des Wartungsportals, Ist-Prozess Störungsmeldung, Demo mit Hofmann-Daten, SAP-Schnittstelle und nächste Schritte.`,en:`Goals of the maintenance portal, current fault-report process, demo with Hofmann data, SAP interface and next steps.`}}}]},{key:`steinbauer-upgrade`,mailbox:`lena`,subject:{de:`Umstieg auf Business für alle sechs Filialen`,en:`Moving all six branches to Business`},labels:[`kunden`],unread:!0,messages:[{from:`steinbauer.steinbauer`,to:[`lena`],at:{d:3,t:`07:12`},body:{de:`Sehr geehrte Frau Hofer,

nach einem Jahr mit dem Starter-Paket möchten wir mit allen sechs Filialen auf den Business-Plan umsteigen. Vor allem die Wartungsplanung für unsere Öfen und Kühlräume hat uns überzeugt.

Wichtig ist uns der Offline-Modus: In der Filiale Urfahr haben wir im Backstubenkeller kein stabiles Netz. Ist das mit dem Business-Plan abgedeckt?

Freundliche Grüße
Monika Steinbauer`,en:`Dear Ms Hofer,

after a year on the Starter plan we would like to move all six branches to the Business plan. The maintenance planning for our ovens and cold rooms in particular has convinced us.

Offline mode is important to us: in the Urfahr branch there is no stable network in the bakery basement. Is that covered by the Business plan?

Kind regards
Monika Steinbauer`}},{from:`lena`,to:[`steinbauer.steinbauer`],cc:[`jonas`],at:{d:3,t:`09:40`},body:{de:`Sehr geehrte Frau Steinbauer,

das freut uns sehr! Der Offline-Modus der Techniker-App kommt mit Release 4.3 Mitte Jänner und ist im Business-Plan enthalten. Bis dahin richten wir für die Filiale Urfahr eine Zwischenlösung ein.

Mein Kollege Jonas Berger aus dem Customer Success meldet sich mit einem Vorschlag für die Umstellung.

Mit freundlichen Grüßen
Lena Hofer`,en:`Dear Ms Steinbauer,

we are delighted! Offline mode for the technician app arrives with release 4.3 in mid-January and is included in the Business plan. Until then we will set up an interim solution for the Urfahr branch.

My colleague Jonas Berger from Customer Success will be in touch with a proposal for the switch.

Kind regards
Lena Hofer`}},{from:`jonas`,to:[`steinbauer.steinbauer`],cc:[`lena`],at:{d:2,t:`16:22`},body:{de:`Sehr geehrte Frau Steinbauer,

für die Umstellung schlage ich folgenden Ablauf vor:

- Montag: Übernahme der Wartungspläne und Checklisten aus dem Starter-Konto
- Dienstag: Einrichtung der Filialen Urfahr, Leonding und Traun
- Mittwoch: Schulung der Filialleitungen (60 Minuten, online)

Die Umstellung läuft im Hintergrund, Ihre Mitarbeiterinnen und Mitarbeiter können ganz normal weiterarbeiten.

Freundliche Grüße
Jonas Berger`,en:`Dear Ms Steinbauer,

I suggest the following plan for the switch:

- Monday: transfer the maintenance plans and checklists from the Starter account
- Tuesday: set up the Urfahr, Leonding and Traun branches
- Wednesday: training for the branch managers (60 minutes, online)

The switch runs in the background, so your staff can keep working as usual.

Best regards
Jonas Berger`}},{from:`steinbauer.steinbauer`,to:[`jonas`],cc:[`lena`],at:{d:0,t:`06:58`},body:{de:`Lieber Herr Berger,

der Ablauf passt für uns. Können wir die Schulung am Mittwoch auf 14:00 Uhr legen? Vormittags ist in den Filialen zu viel los.

Und eine Frage noch: Gibt es die Checklisten auch zum Ausdrucken für die Filiale Urfahr?

Danke und liebe Grüße
Monika Steinbauer`,en:`Dear Mr Berger,

the plan works for us. Could we move Wednesday's training to 14:00? The branches are too busy in the mornings.

And one more question: are the checklists also available as a printout for the Urfahr branch?

Thanks and best wishes
Monika Steinbauer`}}]},{key:`nordlicht-demo`,mailbox:`lena`,subject:{de:`Kontakt von der Messe Hamburg – Demo für Service-Teams`,en:`Contact from the Hamburg trade fair – demo for service teams`},labels:[`kunden`],reminder:{returnedAgo:95},focus:{category:`CUSTOMER`,importance:66,needsReply:!1,needsFollowUp:!0,importanceTrend:`FLAT`},messages:[{from:`nordlicht.petersen`,to:[`lena`],at:{d:5,t:`11:30`},body:{de:`Sehr geehrte Frau Hofer,

wir hatten uns auf der Messe „Energie & Netze“ in Hamburg kurz unterhalten. Wir betreiben 14 Windparks in Norddeutschland und koordinieren rund 40 Servicetechnikerinnen und -techniker – aktuell noch mit Excel und viel Telefon.

Ihre Lösung für Einsatz- und Wartungsplanung klang sehr passend. Wäre eine Demo im Dezember möglich?

Mit freundlichen Grüßen
Jan Petersen`,en:`Dear Ms Hofer,

we spoke briefly at the "Energie & Netze" trade fair in Hamburg. We operate 14 wind farms in northern Germany and coordinate around 40 service technicians – currently still with spreadsheets and a lot of phone calls.

Your solution for field and maintenance scheduling sounded like a great fit. Would a demo in December be possible?

Kind regards
Jan Petersen`}},{from:`lena`,to:[`nordlicht.petersen`],cc:[`sophie`],at:{d:5,t:`15:10`},opens:2,body:{de:`Sehr geehrter Herr Petersen,

vielen Dank für Ihre Nachricht – ich erinnere mich gut an unser Gespräch. Eine Demo im Dezember ist sehr gerne möglich. Meine Kollegin Sophie Wagner, Leiterin Vertrieb DACH, übernimmt die Präsentation.

Schlagen Sie uns gerne zwei, drei Termine vor, die Ihnen passen.

Mit freundlichen Grüßen
Lena Hofer`,en:`Dear Mr Petersen,

thank you for your message – I remember our conversation well. A demo in December is very much possible. My colleague Sophie Wagner, Head of Sales DACH, will run the presentation.

Please suggest two or three slots that suit you.

Kind regards
Lena Hofer`}},{from:`nordlicht.carstens`,to:[`lena`],cc:[`nordlicht.petersen`,`sophie`],at:{d:1,t:`12:02`},body:{de:`Sehr geehrte Frau Hofer,

im Auftrag von Herrn Petersen: Am besten passt Dienstag, der 15.12., um 14:00 Uhr per Video. Teilnehmen würden außerdem unser Leiter Instandhaltung und eine Kollegin aus der IT.

Vorab hätten wir folgende Fragen:
- Wie werden Einsätze bei Sturmwarnungen kurzfristig umgeplant?
- Ist eine Anbindung an unser Ersatzteillager möglich?

Mit freundlichen Grüßen
Insa Carstens
Assistenz der Geschäftsführung`,en:`Dear Ms Hofer,

on behalf of Mr Petersen: Tuesday 15 December at 14:00 via video works best. Our head of maintenance and a colleague from IT would also join.

We have the following questions in advance:
- How are jobs rescheduled at short notice when a storm warning comes in?
- Can it connect to our spare-parts inventory?

Kind regards
Insa Carstens
Executive Assistant`}}]},{key:`weber-dsgvo`,mailbox:`lena`,subject:{de:`Fragen zu Datenschutz und Auftragsverarbeitung`,en:`Questions on data protection and processing`},labels:[`kunden`],reminder:{inDays:2,t:`09:00`},focus:{category:`CUSTOMER`,importance:58,needsReply:!0,needsFollowUp:!1,importanceTrend:`DOWN`},messages:[{from:`weber.leitner`,to:[`lena`],at:{d:8,t:`09:45`},body:{de:`Sehr geehrte Frau Hofer,

unsere Praxisgemeinschaft in Graz plant, die Hausbesuche unserer Therapeutinnen mit Alpenblick Cloud zu organisieren. Bevor wir starten, haben wir einige Fragen zum Datenschutz:

- Wo werden die Daten gespeichert?
- Stellen Sie einen Auftragsverarbeitungsvertrag zur Verfügung?
- Wie sieht Ihr Löschkonzept aus, insbesondere für Adressen von Patientinnen und Patienten?

Vielen Dank vorab
Petra Leitner
Praxismanagerin`,en:`Dear Ms Hofer,

our practice in Graz plans to organise our therapists' home visits with Alpenblick Cloud. Before we start, we have a few data protection questions:

- Where is the data stored?
- Do you provide a data processing agreement?
- What is your deletion policy, especially for patients' addresses?

Thank you in advance
Petra Leitner
Practice Manager`}},{from:`lena`,to:[`weber.leitner`],cc:[`max`],at:{d:7,t:`10:20`},body:{de:`Sehr geehrte Frau Leitner,

gerne beantworte ich Ihre Fragen:

- Alle Daten liegen ausschließlich in Deutschland (Rechenzentrum Süd, Nürnberg) und werden verschlüsselt gespeichert.
- Ja, unseren AVV nach Art. 28 DSGVO schicken wir Ihnen gerne zu.
- Adressen werden 30 Tage nach Abschluss eines Einsatzes automatisch pseudonymisiert; die Fristen können Sie selbst festlegen.

Unsere ISO/IEC 27001-Zertifizierung schließen wir im ersten Quartal 2027 ab.

Mit freundlichen Grüßen
Lena Hofer`,en:`Dear Ms Leitner,

I am happy to answer your questions:

- All data is stored exclusively in Germany (Rechenzentrum Süd, Nuremberg) and encrypted at rest.
- Yes, we will gladly send you our DPA under Art. 28 GDPR.
- Addresses are pseudonymised automatically 30 days after a visit is completed; you can set the retention periods yourself.

We will complete our ISO/IEC 27001 certification in the first quarter of 2027.

Kind regards
Lena Hofer`}},{from:`weber.weber`,to:[`lena`],cc:[`weber.leitner`],at:{d:2,t:`19:12`},body:{de:`Sehr geehrte Frau Hofer,

vielen Dank für die ausführlichen Antworten. Wir würden Alpenblick Cloud gerne drei Monate mit sechs Nutzerinnen testen. Was benötigen Sie dafür von uns?

Mit freundlichen Grüßen
Dr. Helga Weber`,en:`Dear Ms Hofer,

thank you for the detailed answers. We would like to trial Alpenblick Cloud for three months with six users. What do you need from us?

Kind regards
Dr Helga Weber`}}]},{key:`bergwerk-pilot`,mailbox:`lena`,subject:{de:`Pilotprojekt für vier Filialen in Tirol und Vorarlberg`,en:`Pilot project for four stores in Tyrol and Vorarlberg`},labels:[`kunden`,`angebote`],unread:!0,focus:{category:`CUSTOMER`,importance:77,needsReply:!0,needsFollowUp:!1,importanceTrend:`UP`,dueInDays:2},messages:[{from:`bergwerk.rainer`,to:[`lena`],at:{d:4,t:`08:55`},body:{de:`Sehr geehrte Frau Hofer,

wir möchten die Wartung unserer Leihski- und Fahrradwerkstätten besser planen und würden Alpenblick Cloud gerne in vier Filialen testen: Innsbruck, Kufstein, Lienz und Bludenz.

Die Budgetfreigabe für 2027 erfolgt Mitte Jänner. Könnten Sie uns bis dahin ein Pilotangebot schicken?

Viele Grüße
Lisa Rainer
Leiterin Filialen`,en:`Dear Ms Hofer,

we would like to plan maintenance in our ski-rental and bike workshops better and would like to trial Alpenblick Cloud in four stores: Innsbruck, Kufstein, Lienz and Bludenz.

Budget approval for 2027 happens in mid-January. Could you send us a pilot proposal before then?

Best regards
Lisa Rainer
Head of Stores`}},{from:`lena`,to:[`bergwerk.rainer`],cc:[`bergwerk.praxmarer`],at:{d:3,t:`17:30`},opens:2,attachments:[{pdf:`angebot-bergwerk`}],body:{de:`Sehr geehrte Frau Rainer,

sehr gerne! Anbei unser Angebot für einen dreimonatigen Pilotbetrieb mit 20 Lizenzen in den vier Filialen. Bei einer Übernahme in den Regelbetrieb rechnen wir die Pilotlizenzen voll an.

Herrn Praxmarer habe ich für die technischen Fragen in Kopie gesetzt.

Mit freundlichen Grüßen
Lena Hofer`,en:`Dear Ms Rainer,

with pleasure! Please find attached our proposal for a three-month pilot with 20 licences across the four stores. If you move to production, the pilot licences are fully credited.

I have copied Mr Praxmarer for the technical questions.

Kind regards
Lena Hofer`}},{from:`bergwerk.praxmarer`,to:[`lena`],cc:[`bergwerk.rainer`],at:{d:0,t:`09:31`},body:{de:`Hallo Frau Hofer,

danke für das Angebot. Aus IT-Sicht zwei Fragen:

- Unterstützt Alpenblick Cloud Single Sign-on mit Microsoft Entra ID?
- Gibt es eine Schnittstelle zu unserem Kassensystem, damit Reparaturaufträge direkt übernommen werden?

Wenn beides geht, steht dem Pilot aus meiner Sicht nichts im Weg.

Beste Grüße
Thomas Praxmarer`,en:`Hello Ms Hofer,

thanks for the proposal. Two questions from IT:

- Does Alpenblick Cloud support single sign-on with Microsoft Entra ID?
- Is there an interface to our point-of-sale system so repair orders are taken over directly?

If both work, nothing stands in the way of the pilot from my side.

Best regards
Thomas Praxmarer`}}]},{key:`pichler-avv`,mailbox:`lena`,subject:{de:`AVV-Vorlage Version 3 – unsere Anmerkungen`,en:`DPA template version 3 – our comments`},labels:[`vertraege`,`partner`],reminder:{inDays:1,t:`08:00`},messages:[{from:`pichler.hartl`,to:[`lena`],cc:[`max`],at:{d:5,t:`16:45`},attachments:[{pdf:`avv-pichler`}],body:{de:`Sehr geehrte Frau Hofer,

anbei unsere Anmerkungen zur dritten Fassung Ihrer AVV-Vorlage. Die wesentlichen Punkte betreffen die Liste der Unterauftragsverarbeiter, die Meldefrist bei Datenpannen und die Löschfrist nach Vertragsende.

Wir empfehlen, die Änderungen vor dem Versand an Donautal Logistik einzuarbeiten.

Mit freundlichen Grüßen
Dr. Eva Hartl`,en:`Dear Ms Hofer,

please find attached our comments on the third version of your DPA template. The main points concern the list of sub-processors, the breach notification period and the deletion period after the end of the contract.

We recommend incorporating the changes before sending it to Donautal Logistik.

Kind regards
Dr Eva Hartl`}},{from:`max`,to:[`pichler.hartl`],cc:[`lena`],at:{d:4,t:`09:10`},body:{de:`Sehr geehrte Frau Dr. Hartl,

danke für die Anmerkungen. Zu den TOMs (§ 9): Das Audit für ISO/IEC 27001 ist für Februar 2027 geplant. Bis dahin können wir auf unseren aktuellen Prüfbericht und das Informationssicherheitskonzept verweisen.

Die 24-Stunden-Meldefrist setzen wir technisch bereits um.

Beste Grüße
Maximilian Gruber`,en:`Dear Dr Hartl,

thank you for the comments. Regarding the TOMs (§ 9): the ISO/IEC 27001 audit is scheduled for February 2027. Until then we can refer to our current audit report and information security policy.

We already meet the 24-hour notification period technically.

Best regards
Maximilian Gruber`}},{from:`pichler.hartl`,to:[`lena`],cc:[`max`],at:{d:3,t:`11:00`},body:{de:`Sehr geehrte Frau Hofer, sehr geehrter Herr Gruber,

vielen Dank. Wir arbeiten das so ein und schicken Ihnen die finale Fassung Anfang nächster Woche. Unseren Aufwand schätzen wir auf rund drei Stunden.

Mit freundlichen Grüßen
Dr. Eva Hartl`,en:`Dear Ms Hofer, dear Mr Gruber,

thank you. We will incorporate this and send you the final version early next week. We estimate our effort at around three hours.

Kind regards
Dr Eva Hartl`}}]},{key:`moser-jahresabschluss`,mailbox:`lena`,subject:{de:`Jahresabschluss 2026: Unterlagenliste und Termin`,en:`Annual accounts 2026: document checklist and meeting`},labels:[`finanzen`],unread:!0,messages:[{from:`moser.moser`,to:[`lena`],cc:[`anna`],at:{d:6,t:`10:05`},attachments:[{pdf:`checkliste-moser`}],body:{de:`Sehr geehrte Frau Hofer,

anbei die Unterlagenliste für den Jahresabschluss 2026. Bitte beachten Sie, dass wir für die Forschungsprämie heuer eine ausführlichere Projektbeschreibung benötigen.

Für die Besprechung schlage ich einen Termin Mitte Jänner in unserer Kanzlei vor.

Mit freundlichen Grüßen
Christine Moser`,en:`Dear Ms Hofer,

please find attached the document checklist for the 2026 annual accounts. Please note that this year we need a more detailed project description for the research premium.

For our meeting I suggest a date in mid-January at our office.

Kind regards
Christine Moser`}},{from:`anna`,to:[`moser.moser`],cc:[`lena`],at:{d:6,t:`13:30`},body:{de:`Sehr geehrte Frau Moser,

vielen Dank! Den Großteil der Unterlagen stellen wir Ihnen bis 20.12. über das Portal bereit. Die Projektbeschreibung zur Forschungsprämie liefert Herr Gruber Anfang Jänner nach.

Freundliche Grüße
Anna Steiner`,en:`Dear Ms Moser,

thank you! We will upload most of the documents to the portal by 20 December. Mr Gruber will provide the project description for the research premium in early January.

Kind regards
Anna Steiner`}},{from:`moser.moser`,to:[`lena`,`anna`],at:{d:2,t:`08:40`},body:{de:`Sehr geehrte Frau Hofer, sehr geehrte Frau Steiner,

anbei die Einladung für unsere Besprechung zum Jahresabschluss.

Mit freundlichen Grüßen
Christine Moser`,en:`Dear Ms Hofer, dear Ms Steiner,

please find the invitation for our annual accounts meeting attached.

Kind regards
Christine Moser`},invitation:{key:`moser-termin`,method:`request`,title:{de:`Besprechung Jahresabschluss 2026 – Moser Steuerberatung`,en:`Annual accounts 2026 meeting – Moser Steuerberatung`},organizer:`moser.moser`,attendees:[{party:`moser.moser`,status:`ACCEPTED`},{party:`lena`,status:`NEEDS-ACTION`},{party:`anna`,status:`ACCEPTED`}],start:{d:45,t:`10:00`},end:{d:45,t:`12:00`},location:{de:`Kanzlei Moser, Josefstädter Straße 21, 1080 Wien`,en:`Moser office, Josefstädter Straße 21, 1080 Vienna`}}}]},{key:`rzsued-wartung`,mailbox:`lena`,subject:{de:`Wartungsfenster 12.12.: Migration Storage-Cluster`,en:`Maintenance window 12 Dec: storage cluster migration`},labels:[`partner`],focus:{category:`KNOWN`,importance:45,needsReply:!1,needsFollowUp:!1,importanceTrend:`FLAT`},messages:[{from:`rzsued.wolf`,to:[`lena`],cc:[`max`,`david`],at:{d:3,t:`13:20`},body:{de:`Sehr geehrte Frau Hofer,

wir migrieren am Samstag, 12.12., zwischen 22:00 und 02:00 Uhr den Storage-Cluster in Nürnberg auf neue Hardware. Für Ihre Systeme erwarten wir eine Unterbrechung von weniger als fünf Minuten.

Bitte bestätigen Sie uns kurz, ob das Wartungsfenster für Sie passt.

Mit freundlichen Grüßen
Andreas Wolf
Account Manager`,en:`Dear Ms Hofer,

on Saturday 12 December between 22:00 and 02:00 we will migrate the storage cluster in Nuremberg to new hardware. We expect an interruption of less than five minutes for your systems.

Please briefly confirm whether this maintenance window works for you.

Kind regards
Andreas Wolf
Account Manager`}},{from:`max`,to:[`rzsued.wolf`],cc:[`lena`,`david`],at:{d:3,t:`15:02`},body:{de:`Hallo Herr Wolf,

das Wartungsfenster passt. David Novak ist an dem Abend in Bereitschaft. Können Sie uns den Link zur Statusseite und eine Notfallnummer schicken?

Danke und Grüße
Max Gruber`,en:`Hello Mr Wolf,

the maintenance window works. David Novak will be on call that evening. Could you send us the link to the status page and an emergency number?

Thanks and regards
Max Gruber`}},{from:`rzsued.bauer`,to:[`max`],cc:[`lena`,`david`,`rzsued.wolf`],at:{d:2,t:`09:12`},body:{de:`Hallo Herr Gruber,

die Statusseite finden Sie unter status.rechenzentrum-sued.example. Während der Wartung ist unsere Technik-Hotline unter +49 911 555 5051 durchgehend besetzt.

Viele Grüße
Kerstin Bauer
Technischer Support`,en:`Hello Mr Gruber,

you can find the status page at status.rechenzentrum-sued.example. During the maintenance our technical hotline is staffed around the clock at +49 911 555 5051.

Best regards
Kerstin Bauer
Technical Support`}}]},{key:`invite-donautal-call`,mailbox:`lena`,subject:{de:`Einladung: Video-Call Donautal – Angebotsbesprechung`,en:`Invitation: Donautal video call – proposal review`},labels:[`kunden-donautal`],unread:!0,focus:{category:`CALENDAR`,importance:69,needsReply:!0,needsFollowUp:!1,importanceTrend:`UP`},messages:[{from:`donautal.ebner`,to:[`lena`],cc:[`donautal.reiter`,`donautal.lindner`,`sophie`],at:{d:1,t:`17:45`},body:{de:`Sehr geehrte Frau Hofer,

wie besprochen sende ich Ihnen die Einladung für Donnerstag. Herr Lindner aus der IT nimmt ebenfalls teil.

Mit freundlichen Grüßen
Markus Ebner`,en:`Dear Ms Hofer,

as discussed, here is the invitation for Thursday. Mr Lindner from IT will also join.

Kind regards
Markus Ebner`},invitation:{key:`donautal-call`,method:`request`,title:{de:`Video-Call Donautal – Angebotsbesprechung Flottenmodul`,en:`Donautal video call – fleet module proposal review`},organizer:`donautal.ebner`,attendees:[{party:`donautal.ebner`,status:`ACCEPTED`},{party:`donautal.reiter`,status:`ACCEPTED`},{party:`donautal.lindner`,status:`TENTATIVE`},{party:`lena`,status:`NEEDS-ACTION`},{party:`sophie`,status:`ACCEPTED`}],start:{d:4,t:`10:00`},end:{d:4,t:`11:00`},location:{de:`Videokonferenz (Einwahldaten in der Beschreibung)`,en:`Video conference (dial-in in the description)`},description:{de:`Agenda: Lizenzaufteilung je Standort, Telematik-Schnittstelle, Preisstaffel ab 140 Fahrzeugen, Zahlungsbedingungen.
Einwahl: Meeting-ID 482 117 903, Kenncode 6612.`,en:`Agenda: licence split by site, telematics interface, pricing from 140 vehicles, payment terms.
Dial-in: meeting ID 482 117 903, passcode 6612.`}}}]},{key:`invite-sprint-review-reply`,mailbox:`lena`,subject:{de:`Zugesagt: Sprint-Review Release 4.3 „Gletscher“`,en:`Accepted: Sprint review release 4.3 "Gletscher"`},labels:[`intern`],messages:[{from:`lukas`,to:[`lena`],at:{d:1,t:`10:02`},noSignature:!0,body:{de:`Lukas Mayer hat die Einladung angenommen.`,en:`Lukas Mayer has accepted this invitation.`},invitation:{key:`sprint-review`,method:`reply`,title:{de:`Sprint-Review Release 4.3 „Gletscher“`,en:`Sprint review release 4.3 "Gletscher"`},organizer:`lena`,attendees:[{party:`lukas`,status:`ACCEPTED`}],start:{d:4,t:`14:00`},end:{d:4,t:`15:00`},location:{de:`Büro Wien, Raum Kahlenberg`,en:`Vienna office, room Kahlenberg`},comment:{de:`Ich bringe die Release Notes mit.`,en:`I'll bring the release notes.`}}}]},{key:`invite-messe-cancel`,mailbox:`lena`,subject:{de:`Abgesagt: Abstimmung Messeauftritt Digital Business Wien`,en:`Cancelled: Digital Business Wien trade fair sync`},labels:[`messe`],messages:[{from:`katharina`,to:[`lena`,`sophie`],at:{d:2,t:`16:30`},body:{de:`Hallo ihr beiden,

ich sage den Termin morgen ab – die Standplanung ist so weit fertig, die offenen Punkte stehen in meiner Mail von heute. Wir sehen uns im Jour fixe.

LG Katharina`,en:`Hi both,

I'm cancelling tomorrow's meeting – the booth plan is nearly done and the open points are in my email from today. See you at the weekly meeting.

Best, Katharina`},invitation:{key:`messe-sync`,method:`cancel`,title:{de:`Abstimmung Messeauftritt Digital Business Wien`,en:`Digital Business Wien trade fair sync`},organizer:`katharina`,attendees:[{party:`lena`,status:`ACCEPTED`},{party:`sophie`,status:`ACCEPTED`}],start:{d:1,t:`11:00`},end:{d:1,t:`11:45`},location:{de:`Büro Wien, Raum Leopoldsberg`,en:`Vienna office, room Leopoldsberg`},sequence:1}}]},{key:`invite-bewerbung`,mailbox:`lena`,subject:{de:`Einladung: Bewerbungsgespräch Senior Frontend Developer`,en:`Invitation: interview Senior Frontend Developer`},labels:[`recruiting`],unread:!0,focus:{category:`CALENDAR`,importance:55,needsReply:!0,needsFollowUp:!1,importanceTrend:`FLAT`},messages:[{from:`miriam`,to:[`lena`,`david`],at:{d:0,t:`11:20`},body:{de:`Hallo Lena, hallo David,

anbei die Einladung für das Zweitgespräch mit Nina Hammerl (Senior Frontend, aktuell in Linz). Lebenslauf und Notizen aus dem Erstgespräch findet ihr im Karriereportal.

Danke euch!
Miriam`,en:`Hi Lena, hi David,

here is the invitation for the second interview with Nina Hammerl (Senior Frontend, currently in Linz). You'll find her CV and notes from the first interview in the careers portal.

Thanks!
Miriam`},invitation:{key:`bewerbung-hammerl`,method:`request`,title:{de:`Bewerbungsgespräch: Senior Frontend Developer (Nina Hammerl)`,en:`Interview: Senior Frontend Developer (Nina Hammerl)`},organizer:`miriam`,attendees:[{party:`miriam`,status:`ACCEPTED`},{party:`lena`,status:`NEEDS-ACTION`},{party:`david`,status:`ACCEPTED`}],start:{d:2,t:`14:00`},end:{d:2,t:`15:00`},location:{de:`Büro Wien, Raum Kahlenberg`,en:`Vienna office, room Kahlenberg`}}}]},{key:`invite-nordlicht-counter`,mailbox:`lena`,subject:{de:`Neuer Terminvorschlag: Demo Alpenblick Cloud`,en:`New time proposed: Alpenblick Cloud demo`},labels:[`kunden`],messages:[{from:`nordlicht.petersen`,to:[`lena`],at:{d:0,t:`10:41`},body:{de:`Jan Petersen hat eine neue Zeit vorgeschlagen.`,en:`Jan Petersen has proposed a new time.`},noSignature:!0,invitation:{key:`nordlicht-demo`,method:`counter`,title:{de:`Demo Alpenblick Cloud – Nordlicht Energie`,en:`Alpenblick Cloud demo – Nordlicht Energie`},organizer:`lena`,attendees:[{party:`nordlicht.petersen`,status:`NEEDS-ACTION`}],start:{d:16,t:`15:00`},end:{d:16,t:`16:00`},location:{de:`Videokonferenz`,en:`Video conference`},comment:{de:`Können wir auf 15:00 Uhr verschieben? Unser Leiter Instandhaltung ist bis 14:30 Uhr im Windpark.`,en:`Could we move it to 15:00? Our head of maintenance is at the wind farm until 14:30.`}}}]},{key:`invite-messe-publish`,mailbox:`lena`,subject:{de:`Aufbauzeiten Digital Business Wien – Stand 214`,en:`Set-up times Digital Business Wien – booth 214`},labels:[`messe`],messages:[{from:`messe`,to:[`lena`],at:{d:4,t:`13:00`},noSignature:!0,body:{de:`Sehr geehrte Ausstellerin, sehr geehrter Aussteller,

anbei finden Sie die Aufbauzeiten für Ihren Stand 214 in Halle B als Kalendereintrag. Die Anlieferung erfolgt über Tor 5, Ausstellerausweise erhalten Sie am Infopoint.

Ihr Team der Digital Business Wien`,en:`Dear exhibitor,

please find the set-up times for your booth 214 in hall B attached as a calendar entry. Deliveries come in via gate 5; exhibitor badges are available at the info point.

Your Digital Business Wien team`},invitation:{key:`messe-aufbau`,method:`publish`,title:{de:`Messeaufbau Digital Business Wien, Stand 214`,en:`Trade fair set-up Digital Business Wien, booth 214`},organizer:`messe`,attendees:[],start:{day:23},end:{day:24},location:{de:`Messezentrum Wien, Halle B`,en:`Messezentrum Vienna, hall B`},description:{de:`Aufbau ab 07:00 Uhr, Strom und Netzwerk am Stand ab 10:00 Uhr verfügbar.`,en:`Set-up from 07:00, power and network at the booth from 10:00.`}}}]},{key:`invite-jour-fixe`,mailbox:`lena`,subject:{de:`Einladung: Jour fixe Geschäftsführung (wöchentlich)`,en:`Invitation: Management weekly (recurring)`},labels:[`intern`],done:!0,messages:[{from:`max`,to:[`lena`,`sophie`,`anna`],at:{d:16,t:`08:30`},body:{de:`Hallo zusammen,

ab sofort treffen wir uns jeden Montag um 9:30 Uhr zum Jour fixe. Agenda wie gewohnt: Zahlen, Vertrieb, Produkt, Personal.

Max`,en:`Hi all,

from now on we'll meet every Monday at 9:30 for our weekly management meeting. Agenda as usual: numbers, sales, product, people.

Max`},invitation:{key:`jour-fixe`,method:`request`,title:{de:`Jour fixe Geschäftsführung`,en:`Management weekly`},organizer:`max`,attendees:[{party:`max`,status:`ACCEPTED`},{party:`lena`,status:`ACCEPTED`},{party:`sophie`,status:`ACCEPTED`},{party:`anna`,status:`ACCEPTED`}],start:{d:1,t:`09:30`},end:{d:1,t:`10:30`},location:{de:`Büro Wien, Raum Kahlenberg`,en:`Vienna office, room Kahlenberg`},recurrence:[`RRULE:FREQ=WEEKLY;BYDAY=MO`]}}]}],P={kunden:[`Kunden`,`Customers`],angebote:[`Angebote`,`Proposals`],rechnungen:[`Rechnungen`,`Invoices`],vertraege:[`Verträge`,`Contracts`],partner:[`Partner`,`Partners`],finanzen:[`Finanzen`,`Finance`],intern:[`Intern`,`Internal`],messe:[`Messe`,`Trade show`],recruiting:[`Recruiting`,`Recruiting`]};s(`email`,(e,t)=>{let n=t.people[0],r=Object.values(e.tables[i.links]??{}).map(e=>e).find(e=>e.macro_id===n.userId&&e.is_primary);if(!r)throw Error(`The synthetic mailbox requires its primary demo link`);let a=e.tables[i.labels]??={},o=e.tables[i.messages]??={},s=e.tables[i.threads]??={},c=e.tables[i.reminders]??={},l=S(t.now),u={linkId:r.id,ownerId:n.userId,address:n.email},d=e=>{let n=t.ids.uuid(`email-label:`+e);if(!a[n]){let i=P[e],o=i?i[t.locale===`de`?0:1]:e.split(`-`).map(e=>e.charAt(0).toUpperCase()+e.slice(1)).join(`/`);a[n]={id:n,linkId:r.id,providerLabelId:e,name:o,type:`User`,labelListVisibility:`LabelShow`,messageListVisibility:`Show`,createdAt:r.created_at}}return e};for(let e of N){let r=M(e,t,l,u,d,()=>null);s[r.thread.id]=r.thread;for(let e of r.messages)o[e.id]=e;r.reminder&&(c[r.thread.id]={id:r.thread.id,threadId:r.thread.id,userId:n.userId,...r.reminder,createdAt:r.thread.createdAt,updatedAt:r.thread.updatedAt,note:null})}},{version:1});