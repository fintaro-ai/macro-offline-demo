import{i as e}from"./rolldown-runtime-COiEfhsA.js";import{At as t,Et as n,Z as r,at as i,bt as a,gt as o,pt as s,q as c}from"./vendor-1-Ai9ceVkF.js";import{ct as l}from"./startup-app-canvasRender-1-DYXh-ccF.js";import{fn as u}from"./startup-app-canvasRender-2-Dctqvrvc.js";import{Tt as d}from"./vendor-6-D3wEvwuf.js";import"./startup-app-canvasRender-3-DjdicDPQ.js";import{ct as f,dt as p,it as m,nt as h,rt as g}from"./startup-app-3-D3jHzQW5.js";import{t as _}from"./ChatMessages-BXVMdHVa.js";var v=e(d());function y(e,t=[]){return{attachments:t,content:e,id:(0,v.uuid)(),role:`user`}}function b(e){return{attachments:[],content:[{type:`text`,text:e}],id:(0,v.uuid)(),role:`assistant`}}function x(e){return e.map(e=>e.type===`user`?y(e.text):b(e.text))}var S=`Here's a comparison table:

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

  What kind of poem were you hoping for? I'd be happy to write something more specific if you have a particular theme, style, or topic in mind!`;function w(){return p([{type:`text`,text:C}])}function T(){return p([{type:`text`,text:S}])}function E(){return x([{type:`user`,text:`Write me a poem`},{type:`assistant`,text:C}])}function D(e=f){return p([{type:`text`,text:`Ok let me read <not a real document> for you`},{type:`toolCall`,tool:{data:{channelId:`00000000-0000-0000-0000-000000000001`,windowType:`latest`,cursor:null,direction:null,from:null,includeThreadPreviews:!0,limit:25,maxCharsPerMessage:null,messageId:null,messageIds:[],to:null},name:`ReadChannelMessages`}},{type:`text`,text:`that was very boring`}])}var O=i(`<div>No Stream`),k=i(`<div class="p-2 bg-surface border border-edge text-ink font-mono space-y-2 text-sm">`),A=i(`<div>Stream state<div class="flex items-center space-x-2"><span> chunks: </span></div><div class="flex items-center space-x-2"><span>isDone: `),j=i(`<div>`);function M(e){return console.log(`status`),(()=>{var t=k();return r(t,a(o,{get children(){return[a(s,{get when(){return e.stream()},children:e=>(()=>{var t=A(),n=t.firstChild.nextSibling,i=n.firstChild;i.firstChild;var o=n.nextSibling,s=o.firstChild;return s.firstChild,r(i,()=>e().data().length,null),r(o,a(N,{get active(){return e().isDone()}}),s),r(s,()=>String(e().isDone()),null),t})()}),a(s,{get when(){return!e.stream()},get children(){return O()}})]}})),t})()}function N(e){return(()=>{var t=j();return n(()=>c(t,l(`size-3 rounded-full border border-edge`,e.active&&`bg-accent`))),t})()}var P=i(`<div class="size-full flex flex-col gap-y-2"><div class="flex gap-x-1"></div><div data-chat-scroll class="min-h-0 max-h-100 overflow-y-auto">`),F=i(`<div data-chat-scroll class="size-full flex flex-col gap-y-2 overflow-y-auto"><div class="p-2 bg-surface border border-edge text-ink font-mono text-sm"><span>chunks: </span> | <span>isDone: `);function I(e){return a(h,{get children(){return a(g,{chatId:`debug`,get messages(){return e.messages??[]},get children(){return a(L,{get stream(){return e.stream},get autoStart(){return e.autoStart}})}})}})}function L(e){let n=m(),[i,o]=t();if(e.autoStart){let t=e.stream();o(t),n.setStream(t)}return(()=>{var t=P(),s=t.firstChild,c=s.nextSibling;return r(s,a(u,{onClick:()=>{let t=e.stream();o(t),n.setStream(t)},variant:`primary`,children:`Stream`}),null),r(s,a(u,{variant:`primary`,onClick:()=>{o(void 0),n.setMessages([]),n.setStream(void 0)},children:`Reset`}),null),r(t,a(M,{stream:i}),c),r(c,a(_,{})),t})()}function R(e){return a(h,{get children(){return a(g,{chatId:`debug`,get messages(){return e.messages??[]},get children(){return a(z,{get stream(){return e.stream}})}})}})}function z(e){return m().setStream(e.stream),(()=>{var t=F(),n=t.firstChild.firstChild;n.firstChild;var i=n.nextSibling.nextSibling;return i.firstChild,r(n,()=>e.stream.data().length,null),r(i,()=>String(e.stream.isDone()),null),r(t,a(_,{}),null),t})()}var B=i(`<div><div class="text-sm text-ink-muted p-2 top-0"></div><div>`);function V(e){return(()=>{var t=B(),i=t.firstChild,a=i.nextSibling;return r(i,()=>e.label),r(a,()=>e.children),n(n=>{var r=l(`size-full justify-start`,e.class),i=l(`p-4 flex gap-2 overflow-y-auto`,e.col&&`flex-col`);return r!==n.e&&c(t,n.e=r),i!==n.t&&c(a,n.t=i),n},{e:void 0,t:void 0}),t})()}export{w as a,D as c,M as i,x as l,R as n,E as o,I as r,T as s,V as t};