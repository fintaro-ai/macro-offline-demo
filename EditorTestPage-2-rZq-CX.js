import{Ft as e,Mt as t,Tt as n,bt as r,kt as i,nt as a,ut as o}from"./vendor-1-CP3C3bZc.js";import{Dt as s,Q as c,no as l,ro as u,sc as d,tn as f}from"./startup-app-canvasRender-13-BmidPC5E.js";import{jt as p}from"./startup-app-canvasRender-1-D28xxs9f.js";var m=o(`<div class="flex flex-col gap-4 w-full max-w-xl p-4 bg-surface rounded-lg border border-edge h-64"><label class="text-xs text-ink-muted"></label><div class="h-px bg-edge"></div><div class="h-full overflow-y-auto">`),h=o(`<div class="flex flex-col size-full"><div class="size-full p-8 flex-1 flex flex-row flex-wrap gap-4 overflow-y-auto items-start justify-center content-start">`),g=o(`<div class="flex items-center justify-center h-full text-ink-muted">Loading markdown editor...`),_=`user mention:
<m-user-mention>{"userId":"macro|seamus@macro.com","email":"seamus@macro.com"}</m-user-mention>



document mention:
<m-document-mention>{"documentId":"16152a98-4cd8-4e73-80c2-b8331b4f224d","blockName":"md","documentName":"✏️ Canvas Block Overview"}</m-document-mention>



document mention with params:
<m-document-mention>{"documentId":"fe35af45-5d56-4e5d-8af1-edb5e1950b4c","blockName":"pdf","documentName":"Business letter","blockParams":{"pdf_page_number":"2","pdf_page_y":"0"}}</m-document-mention>



date mention:
<m-date-mention>{"date":"2025-10-02T00:00:00.000Z","displayFormat":"Thu, Oct 2"}</m-date-mention>



- lists with nesting
  - nested list
  - nested list 2
    - nested list 3

- Lists of all types

1. nice

- [x] checkmate

this is a paragraph that is double returned. should be like that**.**

**bold** *italic* ***bolditalic*** ~~striiiiiiiike~~ and finally \`code\`

# H1

## H2

### H3

> block quote asdlkasjdlkasjdlkasjdlaskjdalskj

\`\`\`
code block
\`\`\``,v="```javascript\nconst a = 1;\nconst b = 2;\n\nconsole.log(a + b);\n```\n\n```css\n.my-class {\n  color: red;\n}\n```";function y(e){return(()=>{var t=m(),n=t.firstChild,r=n.nextSibling.nextSibling;return a(n,()=>e.label),a(r,()=>e.children),t})()}function b(){let[r]=t(async()=>(await new Promise(e=>setTimeout(e,3e3)),`# Loaded

This content was loaded from a resource that resolved after a delay.`)),[a,o]=e();return i(()=>{let e=a(),t=r();t&&e&&d(e,t)}),n(c,{type:`markdown`,editable:()=>!0,initialValue:`Waiting for resource`,captureEditor:o})}function x(){let[t,i]=e(``),[o,d]=e(``),m=()=>(d(t()),!0);return(()=>{var e=h(),t=e.firstChild;return a(e,n(f,{get children(){return n(s,{label:`Markdown Test Page`})}}),t),a(t,n(y,{label:`With Suspense`,get children(){return n(r,{get fallback(){return g()},get children(){return n(b,{})}})}}),null),a(t,n(y,{label:`regular markdown editor`,get children(){return n(c,{type:`markdown`,editable:()=>!0})}}),null),a(t,n(y,{label:`readonly with custom md text`,get children(){return n(c,{type:`markdown`,editable:()=>!1,initialValue:_})}}),null),a(t,n(y,{label:`chat editor + custom placeholder`,get children(){return n(c,{type:`chat`,editable:()=>!0,placeholder:`Cool Placeholder!`})}}),null),a(t,n(y,{get label(){return`editor with on enter handler {message: ${o()}}`},get children(){return n(c,{type:`chat`,editable:()=>!0,onChange:e=>i(e),onEnter:m,initialValue:` - [ ] this is a todo`})}}),null),a(t,n(y,{label:`static markdown renderer - no context`,get children(){return n(l,{markdown:_})}}),null),a(t,n(y,{label:`multi render in context`,get children(){return n(u,{get children(){return[n(l,{markdown:`message 1

- nice to see you`}),n(l,{markdown:`message 2

- nice to see **you** too`}),n(l,{markdown:`message 3

\`robo mode\``})]}})}}),null),a(t,n(y,{label:`static markdown with syntax highlighting`,get children(){return n(u,{get children(){return n(l,{markdown:v})}})}}),null),a(t,n(y,{label:`read only editor with syntax highlighting`,get children(){return n(c,{type:`markdown`,editable:()=>!1,initialValue:v})}}),null),a(t,n(y,{label:`markdown area with onTab and onEscape handlers`,get children(){return n(c,{type:`markdown`,editable:()=>!0,onTab:e=>(console.log(`TAB`,e),!0),onEscape:e=>(console.log(`ESCAPE`,e),!0)})}}),null),a(t,n(y,{label:`test buildMentionMarkdownString(info: MentionInfo)`,get children(){return n(c,{type:`markdown`,editable:()=>!1,get initialValue(){return[p({type:`user`,userId:`macro|seamus@macro.com`,email:`seamus@macro.com`}),p({type:`document`,documentId:`85a8b7c3-5976-440e-a0b6-5f9d9448073a`,blockName:`canvas`,documentName:``}),p({type:`contact`,contactId:`macro`,name:`macro`,emailOrDomain:`macro`,isCompany:!0}),p({type:`date`,date:new Date().toISOString(),displayFormat:Date.now().toLocaleString()})].join(`

`)}})}}),null),e})()}export{x as default};