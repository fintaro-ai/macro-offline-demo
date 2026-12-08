import{i as e}from"./rolldown-runtime-COiEfhsA.js";import{Ct as t,Jt as n,Pt as r,Rt as i,Wt as a,dt as o,ht as s,jt as c}from"./vendor-1-DtNtgUFG.js";import{nt as l}from"./startup-app-canvasRender-1-4-TPaR8_.js";import{sn as u}from"./startup-app-canvasRender-2-DRY9VmAz.js";import{Tt as d}from"./vendor-6-mzH5Gqnd.js";import"./startup-app-canvasRender-3-BrgVbeao.js";import{at as f,dt as p,mt as m,ot as h,st as g}from"./startup-app-3-saBeHkU7.js";import{t as _}from"./ChatMessages-BUzer4J-.js";var v=e(d());function y(e,t=[]){return{attachments:t,content:e,id:(0,v.uuid)(),role:`user`}}function b(e){return{attachments:[],content:[{type:`text`,text:e}],id:(0,v.uuid)(),role:`assistant`}}function x(e){return e.map(e=>e.type===`user`?y(e.text):b(e.text))}var S=`Here's a comparison table:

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

  What kind of poem were you hoping for? I'd be happy to write something more specific if you have a particular theme, style, or topic in mind!`;function w(){return m([{type:`text`,text:C}])}function T(){return m([{type:`text`,text:S}])}function E(){return x([{type:`user`,text:`Write me a poem`},{type:`assistant`,text:C}])}function D(e=p){return m([{type:`text`,text:`Ok let me read <not a real document> for you`},{type:`toolCall`,tool:{data:{channelId:`00000000-0000-0000-0000-000000000001`,windowType:`latest`,cursor:null,direction:null,from:null,includeThreadPreviews:!0,limit:25,maxCharsPerMessage:null,messageId:null,messageIds:[],to:null},name:`ReadChannelMessages`}},{type:`text`,text:`that was very boring`}])}var O=t(`<div>No Stream`),k=t(`<div class="p-2 bg-surface border border-edge text-ink font-mono space-y-2 text-sm">`),A=t(`<div>Stream state<div class="flex items-center space-x-2"><span> chunks: </span></div><div class="flex items-center space-x-2"><span>isDone: `),j=t(`<div>`);function M(e){return console.log(`status`),(()=>{var t=k();return s(t,i(r,{get children(){return[i(c,{get when(){return e.stream()},children:e=>(()=>{var t=A(),n=t.firstChild.nextSibling,r=n.firstChild;r.firstChild;var a=n.nextSibling,o=a.firstChild;return o.firstChild,s(r,()=>e().data().length,null),s(a,i(N,{get active(){return e().isDone()}}),o),s(o,()=>String(e().isDone()),null),t})()}),i(c,{get when(){return!e.stream()},get children(){return O()}})]}})),t})()}function N(e){return(()=>{var t=j();return a(()=>o(t,l(`size-3 rounded-full border border-edge`,e.active&&`bg-accent`))),t})()}var P=t(`<div class="size-full flex flex-col gap-y-2"><div class="flex gap-x-1"></div><div data-chat-scroll class="min-h-0 max-h-100 overflow-y-auto">`),F=t(`<div data-chat-scroll class="size-full flex flex-col gap-y-2 overflow-y-auto"><div class="p-2 bg-surface border border-edge text-ink font-mono text-sm"><span>chunks: </span> | <span>isDone: `);function I(e){return i(f,{get children(){return i(h,{chatId:`debug`,get messages(){return e.messages??[]},get children(){return i(L,{get stream(){return e.stream},get autoStart(){return e.autoStart}})}})}})}function L(e){let t=g(),[r,a]=n();if(e.autoStart){let n=e.stream();a(n),t.setStream(n)}return(()=>{var n=P(),o=n.firstChild,c=o.nextSibling;return s(o,i(u,{onClick:()=>{let n=e.stream();a(n),t.setStream(n)},variant:`primary`,children:`Stream`}),null),s(o,i(u,{variant:`primary`,onClick:()=>{a(void 0),t.setMessages([]),t.setStream(void 0)},children:`Reset`}),null),s(n,i(M,{stream:r}),c),s(c,i(_,{})),n})()}function R(e){return i(f,{get children(){return i(h,{chatId:`debug`,get messages(){return e.messages??[]},get children(){return i(z,{get stream(){return e.stream}})}})}})}function z(e){return g().setStream(e.stream),(()=>{var t=F(),n=t.firstChild.firstChild;n.firstChild;var r=n.nextSibling.nextSibling;return r.firstChild,s(n,()=>e.stream.data().length,null),s(r,()=>String(e.stream.isDone()),null),s(t,i(_,{}),null),t})()}var B=t(`<div><div class="text-sm text-ink-muted p-2 top-0"></div><div>`);function V(e){return(()=>{var t=B(),n=t.firstChild,r=n.nextSibling;return s(n,()=>e.label),s(r,()=>e.children),a(n=>{var i=l(`size-full justify-start`,e.class),a=l(`p-4 flex gap-2 overflow-y-auto`,e.col&&`flex-col`);return i!==n.e&&o(t,n.e=i),a!==n.t&&o(r,n.t=a),n},{e:void 0,t:void 0}),t})()}export{w as a,D as c,M as i,x as l,R as n,E as o,I as r,T as s,V as t};