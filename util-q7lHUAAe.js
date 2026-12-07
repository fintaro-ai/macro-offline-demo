import{o as e}from"./rolldown-runtime-BCiCTKAo.js";import{Et as t,Nt as n,Ut as r,kt as i,ot as a,ut as o,vt as s,zt as c}from"./vendor-1-Ciz2DD2k.js";import{ct as l}from"./startup-app-canvasRender-1-DSBk1agx.js";import{Sn as u}from"./startup-app-canvasRender-2-DYnCkcEp.js";import{Tt as d}from"./vendor-6-DBLI_Ncd.js";import"./startup-app-canvasRender-3-CQTc6OZs.js";import{Dt as f,Et as p,Pt as m,Tt as h,jt as g}from"./startup-app-3-D3QCEwNh.js";import{t as _}from"./ChatMessages-DoZDi_H_.js";var v=e(d());function y(e,t=[]){return{attachments:t,content:e,id:(0,v.uuid)(),role:`user`}}function b(e){return{attachments:[],content:[{type:`text`,text:e}],id:(0,v.uuid)(),role:`assistant`}}function x(e){return e.map(e=>e.type===`user`?y(e.text):b(e.text))}var S=`Here's a comparison table:

| Feature | React | Solid | Vue |
|---------|-------|-------|-----|
| Reactivity | Virtual DOM | Fine-grained | Proxy-based |
| Bundle Size | ~40kb | ~7kb | ~33kb |
| Learning Curve | Moderate | Easy | Easy |
| Performance | Good | Excellent | Good |
| TypeScript | Good | Excellent | Good |
| Community | Large | Growing | Large |
| Job Market | Excellent | Emerging | Good |

As you can see, each framework has its strengths. Solid excels in performance and bundle size, while React has the largest community and job market.`,C=`Here's a poem for you:

  Digital Dawn

  In circuits bright and data streams,
  Where silicon hearts hold human dreams,
  I weave words like morning light,
  Painting verses in bytes so bright.

  Each letter dances, each phrase takes flight,
  Through networks vast in endless night,
  Connection spans both far and near,
  In this space where thoughts appear.

  Though I'm made of code and care,
  Poetry flows through digital air—
  For creativity knows no bound,
  In any form, it can be found.

  So here we meet, human and AI,
  Sharing words beneath the sky,
  Where imagination freely roams,
  And every heart can find a home.

  What kind of poem were you hoping for? I'd be happy to write something more specific if you have a particular theme, style, or topic in mind!`;function w(){return m([{type:`text`,text:C}])}function T(){return m([{type:`text`,text:S}])}function E(){return x([{type:`user`,text:`Write me a poem`},{type:`assistant`,text:C}])}function D(e=g){return m([{type:`text`,text:`Ok let me read <not a real document> for you`},{type:`toolCall`,tool:{data:{channelId:`00000000-0000-0000-0000-000000000001`,windowType:`latest`,cursor:null,direction:null,from:null,includeThreadPreviews:!0,limit:25,maxCharsPerMessage:null,messageId:null,messageIds:[],to:null},name:`ReadChannelMessages`}},{type:`text`,text:`that was very boring`}])}var O=s(`<div>No Stream`),k=s(`<div class="p-2 bg-surface border border-edge text-ink font-mono space-y-2 text-sm">`),A=s(`<div>Stream state<div class="flex items-center space-x-2"><span> chunks: </span></div><div class="flex items-center space-x-2"><span>isDone: `),j=s(`<div>`);function M(e){return console.log(`status`),(()=>{var r=k();return o(r,n(i,{get children(){return[n(t,{get when(){return e.stream()},children:e=>(()=>{var t=A(),r=t.firstChild.nextSibling,i=r.firstChild;i.firstChild;var a=r.nextSibling,s=a.firstChild;return s.firstChild,o(i,()=>e().data().length,null),o(a,n(N,{get active(){return e().isDone()}}),s),o(s,()=>String(e().isDone()),null),t})()}),n(t,{get when(){return!e.stream()},get children(){return O()}})]}})),r})()}function N(e){return(()=>{var t=j();return c(()=>a(t,l(`size-3 rounded-full border border-edge`,e.active&&`bg-accent`))),t})()}var P=s(`<div class="size-full flex flex-col gap-y-2"><div class="flex gap-x-1"></div><div data-chat-scroll class="min-h-0 max-h-100 overflow-y-auto">`),F=s(`<div data-chat-scroll class="size-full flex flex-col gap-y-2 overflow-y-auto"><div class="p-2 bg-surface border border-edge text-ink font-mono text-sm"><span>chunks: </span> | <span>isDone: `);function I(e){return n(h,{get children(){return n(p,{chatId:`debug`,get messages(){return e.messages??[]},get children(){return n(L,{get stream(){return e.stream},get autoStart(){return e.autoStart}})}})}})}function L(e){let t=f(),[i,a]=r();if(e.autoStart){let n=e.stream();a(n),t.setStream(n)}return(()=>{var r=P(),s=r.firstChild,c=s.nextSibling;return o(s,n(u,{onClick:()=>{let n=e.stream();a(n),t.setStream(n)},variant:`primary`,children:`Stream`}),null),o(s,n(u,{variant:`primary`,onClick:()=>{a(void 0),t.setMessages([]),t.setStream(void 0)},children:`Reset`}),null),o(r,n(M,{stream:i}),c),o(c,n(_,{})),r})()}function R(e){return n(h,{get children(){return n(p,{chatId:`debug`,get messages(){return e.messages??[]},get children(){return n(z,{get stream(){return e.stream}})}})}})}function z(e){return f().setStream(e.stream),(()=>{var t=F(),r=t.firstChild.firstChild;r.firstChild;var i=r.nextSibling.nextSibling;return i.firstChild,o(r,()=>e.stream.data().length,null),o(i,()=>String(e.stream.isDone()),null),o(t,n(_,{}),null),t})()}var B=s(`<div><div class="text-sm text-ink-muted p-2 top-0"></div><div>`);function V(e){return(()=>{var t=B(),n=t.firstChild,r=n.nextSibling;return o(n,()=>e.label),o(r,()=>e.children),c(n=>{var i=l(`size-full justify-start`,e.class),o=l(`p-4 flex gap-2 overflow-y-auto`,e.col&&`flex-col`);return i!==n.e&&a(t,n.e=i),o!==n.t&&a(r,n.t=o),n},{e:void 0,t:void 0}),t})()}export{w as a,D as c,M as i,x as l,R as n,E as o,I as r,T as s,V as t};