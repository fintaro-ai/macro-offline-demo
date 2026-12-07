import{At as e,Dt as t,Z as n,at as r,bt as i,ht as a,wt as o}from"./vendor-1-Ai9ceVkF.js";import{At as s,ao as c,in as l,oo as u,tt as d,uc as f}from"./startup-app-canvasRender-13-DCLnPh85.js";import{jt as p}from"./startup-app-canvasRender-1-CHLbpZ1i.js";var m=r(`<div class="flex flex-col gap-4 w-full max-w-xl p-4 bg-surface rounded-lg border border-edge h-64"><label class="text-xs text-ink-muted"></label><div class="h-px bg-edge"></div><div class="h-full overflow-y-auto">`),h=r(`<div class="flex flex-col size-full"><div class="size-full p-8 flex-1 flex flex-row flex-wrap gap-4 overflow-y-auto items-start justify-center content-start">`),g=r(`<div class="flex items-center justify-center h-full text-ink-muted">Loading markdown editor...`),_=`user mention:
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
\`\`\``,v="```javascript\nconst a = 1;\nconst b = 2;\n\nconsole.log(a + b);\n```\n\n```css\n.my-class {\n  color: red;\n}\n```";function y(e){return(()=>{var t=m(),r=t.firstChild,i=r.nextSibling.nextSibling;return n(r,()=>e.label),n(i,()=>e.children),t})()}function b(){let[n]=t(async()=>(await new Promise(e=>setTimeout(e,3e3)),`# Loaded

This content was loaded from a resource that resolved after a delay.`)),[r,a]=e();return o(()=>{let e=r(),t=n();t&&e&&f(e,t)}),i(d,{type:`markdown`,editable:()=>!0,initialValue:`Waiting for resource`,captureEditor:a})}function x(){let[t,r]=e(``),[o,f]=e(``),m=()=>(f(t()),!0);return(()=>{var e=h(),t=e.firstChild;return n(e,i(l,{get children(){return i(s,{label:`Markdown Test Page`})}}),t),n(t,i(y,{label:`With Suspense`,get children(){return i(a,{get fallback(){return g()},get children(){return i(b,{})}})}}),null),n(t,i(y,{label:`regular markdown editor`,get children(){return i(d,{type:`markdown`,editable:()=>!0})}}),null),n(t,i(y,{label:`readonly with custom md text`,get children(){return i(d,{type:`markdown`,editable:()=>!1,initialValue:_})}}),null),n(t,i(y,{label:`chat editor + custom placeholder`,get children(){return i(d,{type:`chat`,editable:()=>!0,placeholder:`Cool Placeholder!`})}}),null),n(t,i(y,{get label(){return`editor with on enter handler {message: ${o()}}`},get children(){return i(d,{type:`chat`,editable:()=>!0,onChange:e=>r(e),onEnter:m,initialValue:` - [ ] this is a todo`})}}),null),n(t,i(y,{label:`static markdown renderer - no context`,get children(){return i(c,{markdown:_})}}),null),n(t,i(y,{label:`multi render in context`,get children(){return i(u,{get children(){return[i(c,{markdown:`message 1

- nice to see you`}),i(c,{markdown:`message 2

- nice to see **you** too`}),i(c,{markdown:`message 3

\`robo mode\``})]}})}}),null),n(t,i(y,{label:`static markdown with syntax highlighting`,get children(){return i(u,{get children(){return i(c,{markdown:v})}})}}),null),n(t,i(y,{label:`read only editor with syntax highlighting`,get children(){return i(d,{type:`markdown`,editable:()=>!1,initialValue:v})}}),null),n(t,i(y,{label:`markdown area with onTab and onEscape handlers`,get children(){return i(d,{type:`markdown`,editable:()=>!0,onTab:e=>(console.log(`TAB`,e),!0),onEscape:e=>(console.log(`ESCAPE`,e),!0)})}}),null),n(t,i(y,{label:`test buildMentionMarkdownString(info: MentionInfo)`,get children(){return i(d,{type:`markdown`,editable:()=>!1,get initialValue(){return[p({type:`user`,userId:`macro|seamus@macro.com`,email:`seamus@macro.com`}),p({type:`document`,documentId:`85a8b7c3-5976-440e-a0b6-5f9d9448073a`,blockName:`canvas`,documentName:``}),p({type:`contact`,contactId:`macro`,name:`macro`,emailOrDomain:`macro`,isCompany:!0}),p({type:`date`,date:new Date().toISOString(),displayFormat:Date.now().toLocaleString()})].join(`

`)}})}}),null),e})()}export{x as default};