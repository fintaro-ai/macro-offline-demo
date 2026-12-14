const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const url = process.argv[2] || 'http://127.0.0.1:4279/?demo-locale=de&workspace-shell=off&demo-tools&demo-clean&demo-fast&demo-hide=view-tours#/agents'
const prefix = process.argv[3] || require('node:path').join(require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'macro-dashboard-')), 'case')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM || chromium.executablePath(), args:['--disable-dev-shm-usage','--disable-gpu','--disable-background-networking','--disable-extensions','--renderer-process-limit=2','--js-flags=--optimize-for-size','--disable-software-rasterizer']})
 const p=await b.newPage({viewport:{width:1512,height:974},locale:'de-AT',colorScheme:'light'})
 const external=new Set(), errors=[]
 await p.route('**/*',r=>{const t=new URL(r.request().url());if (['file:','data:','blob:'].includes(t.protocol)||t.hostname==='127.0.0.1')return r.continue();external.add(t.origin);return r.abort()})
 p.setDefaultTimeout(22000)
 p.on('pageerror',e=>{errors.push(e.message);console.log('pageerror',e.stack?.slice(0,400))})
 p.on('response',x=>{if(x.status()>=400)console.log(x.status(),x.url().slice(0,100))})
 p.on('console',m=>{if(m.type()==='error')console.log('error',m.text().slice(0,160))})
 const shot=async n=>{await p.waitForTimeout(540);await p.screenshot({path:prefix+'-'+n+'.png'});console.log(n,p.url().slice(-160),p.frames().length)}
 const btn=s=>p.getByRole('button',{name:s,exact:true}).first()
 const editor=()=>p.locator('[contenteditable=true]:visible').last()
 const text=async()=>console.log((await p.locator('body').innerText()).slice(-840))
 const closeTour=async()=>{if(await btn('Schließen').isVisible())await btn('Schließen').click({timeout:1800}).catch(()=>{})}
 const board=async block=>{const until=Date.now()+15000;while(Date.now()<until){for(const f of p.frames()){if(await f.locator('[data-block="'+block+'"]').count().catch(()=>0))return f}await p.waitForTimeout(200)}throw Error('Missing HTML tile '+block)}
 try {
 await p.goto(url,{waitUntil:'domcontentloaded',timeout:65000})
 await btn('Neues Dashboard').waitFor({timeout:60000})
 await p.waitForTimeout(650)
 await closeTour()
 await shot('start')
 const catalog=p.getByRole('dialog',{name:'Macro-Module'})
 const results=[]
 await btn('Neues Dashboard').click()
 await btn('Alle Module').click()
 await catalog.waitFor()
 const ids=await catalog.locator('[data-module]').evaluateAll(nodes=>nodes.map(i=>i.dataset.module))
 await p.setViewportSize({width:390,height:844})
 await shot('narrow')
 await p.setViewportSize({width:1512,height:974})
 await catalog.getByRole('button',{name:'Abbrechen'}).click()
 console.log('IDs',ids.length)
 for(const id of ids){
   if(!await btn('Alle Module').isVisible())await btn('Neues Dashboard').click({timeout:5000})
   await btn('Alle Module').click({timeout:5000})
   const launch=catalog.locator('[data-module="'+id+'"] .db-launch')
   await launch.waitFor()
   if(await launch.isDisabled()){console.log('INACTIVE',id);await catalog.getByRole('button',{name:'Abbrechen'}).click();continue}
   await launch.click()
   await p.waitForTimeout(540)
   const result={id,hash:decodeURIComponent(p.url().split('#').pop()).slice(-180),visible:(await p.locator('body').innerText()).slice(-70).replace(/\n/g,' ')}
   console.log(JSON.stringify(result))
   results.push(result)
   if(['tasks-projects','drive-databases','connections','artifacts','routines','companies'].includes(id))await shot('view-'+id)
   await p.goto(p.url().split('#')[0]+'#/agents',{waitUntil:'commit'})
   await p.waitForTimeout(230)
 }
 console.log('Complete',results.length)
 assert.equal(results.length,26)
 assert.equal(errors.length,0)
 assert.equal(external.size,0)
 }catch(err){console.error(err.message.slice(0,840)); await text(); await shot('fail');process.exitCode=1}
 finally{console.log('External attempts',Array.from(external),'Errors',errors.length);await b.close()}
})().catch(e=>{console.error(e.message.slice(-1400));process.exitCode=1})
