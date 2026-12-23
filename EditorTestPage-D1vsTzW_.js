import{At as e,Ct as t,Dt as n,Nt as r,ct as i,et as a,vt as o}from"./vendor-1-Bjw7c5lg.js";import{Fn as s,ds as c,fs as l,gl as u,lr as d,on as f}from"./startup-app-canvasRender-13-B9RpzogA.js";import{Zn as p}from"./startup-app-canvasRender-2-DV6Mj7Aj.js";var m=i(`<div class="flex flex-col gap-4 w-full max-w-xl p-4 bg-surface rounded-lg border border-edge h-64"><label class="text-xs text-ink-muted"></label><div class="h-px bg-edge"></div><div class="h-full overflow-y-auto">`),h=i(`<div class="flex flex-col size-full"><div class="size-full p-8 flex-1 flex flex-row flex-wrap gap-4 overflow-y-auto items-start justify-center content-start">`),g=i(`<div class="flex items-center justify-center h-full text-ink-muted">Loading markdown editor...`),_=`user mention:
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
\`\`\``,v="```javascript\nconst a = 1;\nconst b = 2;\n\nconsole.log(a + b);\n```\n\n```css\n.my-class {\n  color: red;\n}\n```";function y(e){return(()=>{var t=m(),n=t.firstChild,r=n.nextSibling.nextSibling;return a(n,()=>e.label),a(r,()=>e.children),t})()}function b(){let[i]=e(async()=>(await new Promise(e=>setTimeout(e,3e3)),`# Loaded

This content was loaded from a resource that resolved after a delay.`)),[a,o]=r();return n(()=>{let e=a(),t=i();t&&e&&u(e,t)}),t(f,{type:`markdown`,editable:()=>!0,initialValue:`Waiting for resource`,captureEditor:o})}function x(){let[e,n]=r(``),[i,u]=r(``),m=()=>(u(e()),!0);return(()=>{var e=h(),r=e.firstChild;return a(e,t(d,{get children(){return t(s,{label:`Markdown Test Page`})}}),r),a(r,t(y,{label:`With Suspense`,get children(){return t(o,{get fallback(){return g()},get children(){return t(b,{})}})}}),null),a(r,t(y,{label:`regular markdown editor`,get children(){return t(f,{type:`markdown`,editable:()=>!0})}}),null),a(r,t(y,{label:`readonly with custom md text`,get children(){return t(f,{type:`markdown`,editable:()=>!1,initialValue:_})}}),null),a(r,t(y,{label:`chat editor + custom placeholder`,get children(){return t(f,{type:`chat`,editable:()=>!0,placeholder:`Cool Placeholder!`})}}),null),a(r,t(y,{get label(){return`editor with on enter handler {message: ${i()}}`},get children(){return t(f,{type:`chat`,editable:()=>!0,onChange:e=>n(e),onEnter:m,initialValue:` - [ ] this is a todo`})}}),null),a(r,t(y,{label:`static markdown renderer - no context`,get children(){return t(c,{markdown:_})}}),null),a(r,t(y,{label:`multi render in context`,get children(){return t(l,{get children(){return[t(c,{markdown:`message 1

- nice to see you`}),t(c,{markdown:`message 2

- nice to see **you** too`}),t(c,{markdown:`message 3

\`robo mode\``})]}})}}),null),a(r,t(y,{label:`static markdown with syntax highlighting`,get children(){return t(l,{get children(){return t(c,{markdown:v})}})}}),null),a(r,t(y,{label:`read only editor with syntax highlighting`,get children(){return t(f,{type:`markdown`,editable:()=>!1,initialValue:v})}}),null),a(r,t(y,{label:`markdown area with onTab and onEscape handlers`,get children(){return t(f,{type:`markdown`,editable:()=>!0,onTab:e=>(console.log(`TAB`,e),!0),onEscape:e=>(console.log(`ESCAPE`,e),!0)})}}),null),a(r,t(y,{label:`test buildMentionMarkdownString(info: MentionInfo)`,get children(){return t(f,{type:`markdown`,editable:()=>!1,get initialValue(){return[p({type:`user`,userId:`macro|seamus@macro.com`,email:`seamus@macro.com`}),p({type:`document`,documentId:`85a8b7c3-5976-440e-a0b6-5f9d9448073a`,blockName:`canvas`,documentName:``}),p({type:`contact`,contactId:`macro`,name:`macro`,emailOrDomain:`macro`,isCompany:!0}),p({type:`date`,date:new Date().toISOString(),displayFormat:Date.now().toLocaleString()})].join(`

`)}})}}),null),e})()}export{x as default};