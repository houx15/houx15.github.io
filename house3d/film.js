import {chromium} from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
const out=process.env.OUT
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']})
try{
  const size={width:1440,height:900}
  const context=await browser.newContext({viewport:size,recordVideo:{dir:out,size}})
  const page=await context.newPage()
  await page.route('http://localhost/**',r=>{
    const p=new URL(r.request().url()).pathname
    return r.fulfill({path:path.resolve('_site'+p+(p.endsWith('/')?'index.html':''))})
  })
  await page.goto('http://localhost/lab/house-3d/?move=camera&measure')
  await page.waitForFunction(()=>window.house?.renderer.info.render.calls,null,{timeout:7000})
  await page.waitForTimeout(600)
  await page.keyboard.press('1')
  await page.waitForTimeout(2500)
  async function turn(dx,dy,duration){
    await page.mouse.move(700,470)
    await page.mouse.down()
    const start=Date.now()
    let f
    do{
      f=Math.min(1,(Date.now()-start)/duration)
      const t=f*f*(3-2*f)
      await page.mouse.move(700+dx*t,470+dy*t)
    }while(f<1)
    await page.mouse.up()
  }
  await turn(38,0,1500)
  await turn(-71,-26,2200)
  await turn(33,26,1300)
  await page.evaluate(()=>house.inspect('desk'))
  await page.waitForTimeout(1400)
  await turn(-104,29,2600)
  await turn(183,-54,3400)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(2000)
  await page.evaluate(()=>house.inspect('journal'))
  await page.waitForTimeout(1600)
  await turn(56,22,1400)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(2000)
  const video=page.video()
  await context.close()
  fs.renameSync(await video.path(),out+'/study-camera.webm')
}finally{await browser.close()}
