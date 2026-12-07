import{Bt as e,Lt as t,Nt as n,Ot as r,Ut as i,ut as a,vt as o}from"./vendor-1-Ciz2DD2k.js";import{Et as s,Z as c,en as l,no as u,oc as d,to as f}from"./startup-app-canvasRender-13-C6qD7Bbm.js";import{jt as p}from"./startup-app-canvasRender-1-DSBk1agx.js";var m=o(`<div class="flex flex-col gap-4 w-full max-w-xl p-4 bg-surface rounded-lg border border-edge h-64"><label class="text-xs text-ink-muted"></label><div class="h-px bg-edge"></div><div class="h-full overflow-y-auto">`),h=o(`<div class="flex flex-col size-full"><div class="size-full p-8 flex-1 flex flex-row flex-wrap gap-4 overflow-y-auto items-start justify-center content-start">`),g=o(`<div class="flex items-center justify-center h-full text-ink-muted">Loading markdown editor...`),_=`user mention:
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
\`\`\``,v="```javascript\nconst a = 1;\nconst b = 2;\n\nconsole.log(a + b);\n```\n\n```css\n.my-class {\n  color: red;\n}\n```";function y(e){return(()=>{var t=m(),n=t.firstChild,r=n.nextSibling.nextSibling;return a(n,()=>e.label),a(r,()=>e.children),t})()}function b(){let[r]=e(async()=>(await new Promise(e=>setTimeout(e,3e3)),`# Loaded

This content was loaded from a resource that resolved after a delay.`)),[a,o]=i();return t(()=>{let e=a(),t=r();t&&e&&d(e,t)}),n(c,{type:`markdown`,editable:()=>!0,initialValue:`Waiting for resource`,captureEditor:o})}function x(){let[e,t]=i(``),[o,d]=i(``),m=()=>(d(e()),!0);return(()=>{var e=h(),i=e.firstChild;return a(e,n(l,{get children(){return n(s,{label:`Markdown Test Page`})}}),i),a(i,n(y,{label:`With Suspense`,get children(){return n(r,{get fallback(){return g()},get children(){return n(b,{})}})}}),null),a(i,n(y,{label:`regular markdown editor`,get children(){return n(c,{type:`markdown`,editable:()=>!0})}}),null),a(i,n(y,{label:`readonly with custom md text`,get children(){return n(c,{type:`markdown`,editable:()=>!1,initialValue:_})}}),null),a(i,n(y,{label:`chat editor + custom placeholder`,get children(){return n(c,{type:`chat`,editable:()=>!0,placeholder:`Cool Placeholder!`})}}),null),a(i,n(y,{get label(){return`editor with on enter handler {message: ${o()}}`},get children(){return n(c,{type:`chat`,editable:()=>!0,onChange:e=>t(e),onEnter:m,initialValue:` - [ ] this is a todo`})}}),null),a(i,n(y,{label:`static markdown renderer - no context`,get children(){return n(f,{markdown:_})}}),null),a(i,n(y,{label:`multi render in context`,get children(){return n(u,{get children(){return[n(f,{markdown:`message 1

- nice to see you`}),n(f,{markdown:`message 2

- nice to see **you** too`}),n(f,{markdown:`message 3

\`robo mode\``})]}})}}),null),a(i,n(y,{label:`static markdown with syntax highlighting`,get children(){return n(u,{get children(){return n(f,{markdown:v})}})}}),null),a(i,n(y,{label:`read only editor with syntax highlighting`,get children(){return n(c,{type:`markdown`,editable:()=>!1,initialValue:v})}}),null),a(i,n(y,{label:`markdown area with onTab and onEscape handlers`,get children(){return n(c,{type:`markdown`,editable:()=>!0,onTab:e=>(console.log(`TAB`,e),!0),onEscape:e=>(console.log(`ESCAPE`,e),!0)})}}),null),a(i,n(y,{label:`test buildMentionMarkdownString(info: MentionInfo)`,get children(){return n(c,{type:`markdown`,editable:()=>!1,get initialValue(){return[p({type:`user`,userId:`macro|seamus@macro.com`,email:`seamus@macro.com`}),p({type:`document`,documentId:`85a8b7c3-5976-440e-a0b6-5f9d9448073a`,blockName:`canvas`,documentName:``}),p({type:`contact`,contactId:`macro`,name:`macro`,emailOrDomain:`macro`,isCompany:!0}),p({type:`date`,date:new Date().toISOString(),displayFormat:Date.now().toLocaleString()})].join(`

`)}})}}),null),e})()}export{x as default};