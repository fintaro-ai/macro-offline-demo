import{o as e}from"./rolldown-runtime-BCiCTKAo.js";import{Ft as t,Q as n,Tt as r,jt as i,nt as a,ut as o,vt as s,xt as c}from"./vendor-1-CP3C3bZc.js";import{ct as l}from"./startup-app-canvasRender-1-D28xxs9f.js";import{hn as u}from"./startup-app-canvasRender-2-BYu5lC3n.js";import{Tt as d}from"./vendor-6-B8dwiUWp.js";import"./startup-app-canvasRender-3-BDvwmXd3.js";import{Dt as f,Et as p,Pt as m,Tt as h,jt as g}from"./startup-app-3-2o8VajwS.js";import{t as _}from"./ChatMessages-DG4TUwGj.js";var v=e(d());function y(e,t=[]){return{attachments:t,content:e,id:(0,v.uuid)(),role:`user`}}function b(e){return{attachments:[],content:[{type:`text`,text:e}],id:(0,v.uuid)(),role:`assistant`}}function x(e){return e.map(e=>e.type===`user`?y(e.text):b(e.text))}var S=`Here's a comparison table:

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

  What kind of poem were you hoping for? I'd be happy to write something more specific if you have a particular theme, style, or topic in mind!`;function w(){return m([{type:`text`,text:C}])}function T(){return m([{type:`text`,text:S}])}function E(){return x([{type:`user`,text:`Write me a poem`},{type:`assistant`,text:C}])}function D(e=g){return m([{type:`text`,text:`Ok let me read <not a real document> for you`},{type:`toolCall`,tool:{data:{channelId:`00000000-0000-0000-0000-000000000001`,windowType:`latest`,cursor:null,direction:null,from:null,includeThreadPreviews:!0,limit:25,maxCharsPerMessage:null,messageId:null,messageIds:[],to:null},name:`ReadChannelMessages`}},{type:`text`,text:`that was very boring`}])}var O=o(`<div>No Stream`),k=o(`<div class="p-2 bg-surface border border-edge text-ink font-mono space-y-2 text-sm">`),A=o(`<div>Stream state<div class="flex items-center space-x-2"><span> chunks: </span></div><div class="flex items-center space-x-2"><span>isDone: `),j=o(`<div>`);function M(e){return console.log(`status`),(()=>{var t=k();return a(t,r(c,{get children(){return[r(s,{get when(){return e.stream()},children:e=>(()=>{var t=A(),n=t.firstChild.nextSibling,i=n.firstChild;i.firstChild;var o=n.nextSibling,s=o.firstChild;return s.firstChild,a(i,()=>e().data().length,null),a(o,r(N,{get active(){return e().isDone()}}),s),a(s,()=>String(e().isDone()),null),t})()}),r(s,{get when(){return!e.stream()},get children(){return O()}})]}})),t})()}function N(e){return(()=>{var t=j();return i(()=>n(t,l(`size-3 rounded-full border border-edge`,e.active&&`bg-accent`))),t})()}var P=o(`<div class="size-full flex flex-col gap-y-2"><div class="flex gap-x-1"></div><div data-chat-scroll class="min-h-0 max-h-100 overflow-y-auto">`),F=o(`<div data-chat-scroll class="size-full flex flex-col gap-y-2 overflow-y-auto"><div class="p-2 bg-surface border border-edge text-ink font-mono text-sm"><span>chunks: </span> | <span>isDone: `);function I(e){return r(h,{get children(){return r(p,{chatId:`debug`,get messages(){return e.messages??[]},get children(){return r(L,{get stream(){return e.stream},get autoStart(){return e.autoStart}})}})}})}function L(e){let n=f(),[i,o]=t();if(e.autoStart){let t=e.stream();o(t),n.setStream(t)}return(()=>{var t=P(),s=t.firstChild,c=s.nextSibling;return a(s,r(u,{onClick:()=>{let t=e.stream();o(t),n.setStream(t)},variant:`primary`,children:`Stream`}),null),a(s,r(u,{variant:`primary`,onClick:()=>{o(void 0),n.setMessages([]),n.setStream(void 0)},children:`Reset`}),null),a(t,r(M,{stream:i}),c),a(c,r(_,{})),t})()}function R(e){return r(h,{get children(){return r(p,{chatId:`debug`,get messages(){return e.messages??[]},get children(){return r(z,{get stream(){return e.stream}})}})}})}function z(e){return f().setStream(e.stream),(()=>{var t=F(),n=t.firstChild.firstChild;n.firstChild;var i=n.nextSibling.nextSibling;return i.firstChild,a(n,()=>e.stream.data().length,null),a(i,()=>String(e.stream.isDone()),null),a(t,r(_,{}),null),t})()}var B=o(`<div><div class="text-sm text-ink-muted p-2 top-0"></div><div>`);function V(e){return(()=>{var t=B(),r=t.firstChild,o=r.nextSibling;return a(r,()=>e.label),a(o,()=>e.children),i(r=>{var i=l(`size-full justify-start`,e.class),a=l(`p-4 flex gap-2 overflow-y-auto`,e.col&&`flex-col`);return i!==r.e&&n(t,r.e=i),a!==r.t&&n(o,r.t=a),r},{e:void 0,t:void 0}),t})()}export{w as a,D as c,M as i,x as l,R as n,E as o,I as r,T as s,V as t};