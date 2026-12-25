import assert from 'node:assert/strict'
import { operations } from '../src/model.ts'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
const errors=[]
const url=process.env.PPS_WEB_URL || 'http://127.0.0.1:5173/'
const desktop={width:1320,height:850}
let phase='startup'
try {
 const p=await browser.newPage({viewport:desktop})
 p.setDefaultTimeout(9000)
 p.on('pageerror',err=>errors.push(err.message))
 p.on('console',msg=>{if(msg.type()==='error')console.log('console',msg.text().slice(0,180))})
 const shot=async name=>{
   await p.evaluate(()=>document.fonts.ready)
   // Allow JS-driven entry transitions to settle for visual review only.
   if(!await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches))await p.waitForTimeout(450)
   await p.screenshot({path:'output/playwright/shell-'+name+'.png',fullPage:true,animations:'disabled'})
 }
 const waitMethod=async name=>{
   const area=p.getByRole('region',{name:'Lời giải '+name,exact:true})
   await area.locator('.derivation > li').first().waitFor()
   await p.locator('.result-pane[aria-busy="false"]').waitFor()
   await p.locator('[cmdk-input]').waitFor({state:'hidden'})
   await p.locator('.stale').waitFor({state:'hidden'})
   return area
 }
 const search=async (name,query=name)=>{
   await p.keyboard.press('Control+k')
   await p.locator('[cmdk-input]').fill(query)
   await p.keyboard.press('Enter')
   return waitMethod(name)
 }
 const jump=async n=>{
   await p.locator('.step-picker select').selectOption(String(n))
   await p.waitForFunction(i=>{
     const row=document.querySelector('.derivation').children[i]
     const bar=document.querySelector('.reader-tools').getBoundingClientRect()
     const rect=row.querySelector('h3').getBoundingClientRect()
     return rect.top>=bar.bottom-2 && rect.top<innerHeight && document.querySelector('.step-picker select').value===String(i)
   },n)
 }
 const layout=async width=>{
   const metrics=await p.evaluate(()=>{
     const get=s=>document.querySelector(s)
     const bounds=s=>get(s).getBoundingClientRect()
     const win=bounds('.point-window')
     const table=get('.derivation table')?.parentElement
     return {
       width:innerWidth, overflow:document.documentElement.scrollWidth-innerWidth,
       toolbar:get('.toolbar').scrollWidth-get('.toolbar').clientWidth,
       action:Math.round(bounds('.run').bottom), firstHeading:Math.round(bounds('.derivation h3').top),
       visibleRows:[...document.querySelectorAll('.point-window tbody tr')].filter(row=>{
         const r=row.getBoundingClientRect()
         return r.top>=win.top-1 && r.bottom<=Math.min(win.bottom,innerHeight)+1
       }).length,
       tableOverflow:table ? table.scrollWidth-table.clientWidth : null
     }
   })
   console.log('layout',metrics)
   assert.equal(metrics.width,width)
   assert.ok(metrics.overflow<=1,'document overflow '+width)
   assert.ok(metrics.toolbar<=1,'toolbar overflow '+width)
   assert.equal(metrics.visibleRows,5)
   if(width>=390)assert.equal(metrics.tableOverflow,0)
   if(width>=760)assert.ok(metrics.action<=p.viewportSize().height+1,'hidden action '+width)
 }
 const toggle=p.locator('.toolbar .toggle-input')
 const setFocus=async (active,byKeyboard)=>{
   if(byKeyboard)await p.keyboard.press('Control+b')
   else await toggle.click()
   await p.waitForFunction(enabled=>(document.querySelector('.shell').dataset.focus==='true')===enabled &&
     document.querySelector('.input-pane').inert===enabled,active)
   await p.locator('.reader-tools').waitFor()
   if(active){
     await p.locator('.focus-name').waitFor()
     assert.ok(await p.locator('.focus-name').evaluate(button=>button.clientWidth>75),'method name clipped')
     await p.keyboard.press('Tab')
     assert.equal(await p.evaluate(()=>!!document.activeElement.closest('.input-pane')),false,'inert input received focus')
   }
 }
 await p.goto(url)
 await waitMethod('Newton tiến')
 await p.evaluate(()=>document.fonts.ready)
 for(const [width,height] of [[1320,850],[1024,768],[760,560],[390,844],[320,700]]){
   phase='viewport '+width
   await p.setViewportSize({width,height})
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
   await shot(width===1320?'desktop':'view'+width)
   await layout(width)
   if(width===320 || width===390 || width===760 || width===1320){
     const original=await p.locator('.result-pane').boundingBox()
     await setFocus(true,width===760)
     if(width>=760)await p.waitForFunction(w=>document.querySelector('.result-pane').getBoundingClientRect().width>w+100,original.width)
     await shot('focus'+width)
     await setFocus(false,width!==760)
     await p.waitForFunction(w=>Math.abs(document.querySelector('.result-pane').getBoundingClientRect().width-w)<2,original.width)
     assert.equal(await p.locator('.point-cell').first().inputValue(),'0')
   }
 }
 phase='mobile keyboard search'
 await search('Spline bậc ba','spline bac ba')
 await p.setViewportSize(desktop)
 await search('Newton tiến')
 phase='dock'
 await p.locator('.dock-key').first().click()
 await p.locator('.method-menu').waitFor()
 await shot('menu')
 await p.keyboard.press('End')
 await p.keyboard.press('Enter')
 await waitMethod('Bessel')
 await search('Stirling')
 await jump(2)
 await shot('jump')
 await setFocus(true,true)
 assert.equal(await p.locator('.step-picker select').inputValue(),'2')
 await setFocus(false,true)
 assert.equal(await p.locator('.step-picker select').inputValue(),'2')
 phase='track and plot'
 await p.locator('.step-track button').first().click()
 await p.waitForFunction(()=>document.querySelector('.step-picker select').value==='0')
 await p.getByText('Đồ thị',{exact:true}).first().click()
 await p.waitForSelector('.pps-curve')
 await shot('plot')
 phase='history'
 await search('Spline bậc ba','spline bac ba')
 await shot('spline')
 await p.keyboard.press('Control+Enter')
 await p.getByRole('button',{name:'Lịch sử tính'}).click()
 await p.locator('.recent-list button').first().click()
 await waitMethod('Spline bậc ba')
 for(const {name} of operations){
   phase='method '+name
   const area=await search(name)
   assert.ok(await area.locator('.derivation > li').count()>=2,'missing derivation '+name)
 }
 assert.equal(operations.length,27)
 console.log('methods',operations.length)
 phase='desktop controls'
 await p.addInitScript(()=>{ window.saucer={startDrag(){}} })
 await p.reload()
 await waitMethod('Newton tiến')
 await p.locator('.window-controls').waitFor()
 await p.evaluate(()=>document.fonts.ready)
 for(const width of [760,921,1081,1151,1251,1320]){
   await p.setViewportSize({width,height:850})
   await layout(width)
 }
 await shot('native-layout')
 phase='reduced motion'
 await p.emulateMedia({reducedMotion:'reduce'})
 await p.reload()
 await waitMethod('Newton tiến')
 assert.ok(await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches))
 await setFocus(true,true)
 await shot('reduced')
 await setFocus(false,true)
 phase='large Newton'
 const first=p.locator('.point-cell').first()
 await first.focus()
 await first.evaluate(input=>{
    const clipboardData=new DataTransfer()
    clipboardData.setData('text/plain',Array.from({length:128},(_,i)=>(i-64)+'\t'+(i-64)**2).join('\n'))
    input.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}))
 })
 await p.locator('.point-window tbody tr').nth(127).waitFor({state:'attached'})
 await p.locator('.stale').waitFor()
 const start=Date.now()
 await p.keyboard.press('Control+Enter')
 const area=await waitMethod('Newton tiến')
 const count=await area.locator('.derivation > li').count()
 await jump(count-1)
 console.log('large Newton submit to final jump (ms)',Date.now()-start)
 await area.locator('.pps-value strong').filter({hasText:'6.25'}).waitFor()
 await shot('large-end')
 await jump(0)
 await p.waitForFunction(()=>{
   const table=document.querySelector('.derivation > li:first-child table')
   return table?.tBodies[0]?.rows.length===128 && table.querySelectorAll('td[data-marked]').length===128
 },null,{timeout:15000})
 await shot('large-start')
 assert.deepEqual(errors,[])
 console.log('passed shell checks')
} catch(error) {
 console.error('FAILED',phase,errors)
 const p=browser.contexts()[0]?.pages()[0]
 if(p){
   console.error(await p.locator('h1,.input-error,.import-error,.step-picker').allTextContents().catch(()=>[]))
   await p.screenshot({path:'output/playwright/shell-failure.png',timeout:3500}).catch(()=>{})
 }
 throw error
} finally {await browser.close()}
