const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM || chromium.executablePath(),args:['--disable-dev-shm-usage','--disable-gpu']})
 try {
  for(const name of ['Mein-Tag','Standortvergleich','Finanzen-CRM']){
   const p=await b.newPage({locale:'de-AT'})
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   await p.route('**/*',r=>{if(r.request().url().startsWith('file:'))return r.continue();errors.push('external request');return r.abort()})
   await p.goto(pathToFileURL(path.resolve(__dirname,'../../../docs/demo/dashboard-builder/examples',name+'.html')).href)
   for(const width of [320,390,820,1280]){
    await p.setViewportSize({width,height:800})
    await p.emulateMedia({colorScheme:width===820?'dark':'light'})
    await p.waitForTimeout(170)
    assert.equal(await p.locator('.inspect:visible').count(),0)
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))
    if(name==='Mein-Tag'){
     await p.locator('#block-search').fill('E-Mail')
     assert.equal(await p.locator('article:visible').count(),1)
     await p.locator('#block-search').clear()
     await p.locator('[data-jump=mail]').click()
     await p.locator('#view-mail [data-value=table]').click()
     assert.ok(await p.locator('#table-mail').isVisible())
     await p.locator('#view-mail [data-value=chart]').click()
    }else if(name==='Finanzen-CRM'){
     assert.equal(await p.locator('[data-block]').count(),3)
     assert.equal(await p.locator('[data-kind=example]').count(),2)
     assert.equal(await p.locator('[data-block=companies] .value').innerText(),'26')
     await p.locator('[data-jump=roi]').click()
     await p.locator('#view-roi [data-value=table]').click()
     assert.ok(await p.locator('#table-roi').isVisible())
     await p.locator('#view-roi [data-value=chart]').click()
    }else{
     assert.match(await p.locator('[data-block=montage] .value').innerText(),/227/)
    }
    console.log(name,width,'OK')
   }
   assert.deepEqual(errors,[])
   await p.close()
  }
 }finally{await b.close()}
})().catch(err=>{console.error(err.message);process.exitCode=1})
