import {chromium} from 'playwright'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
const out=process.env.OUT
const grey=process.argv.includes('--grey')
const server=http.createServer((request,response)=>{
  const url=new URL(request.url,'http://localhost')
  const file=path.resolve('_site','.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''))
  if(!file.startsWith(path.resolve('_site')+'/')||!fs.existsSync(file)){
    response.writeHead(404).end()
    return
  }
  response.setHeader('Content-Type',({'.webp':'image/webp','.js':'application/javascript','.html':'text/html','.json':'application/json'})[path.extname(file)]||'application/octet-stream')
  response.setHeader('Content-Length',fs.statSync(file).size)
  fs.createReadStream(file).pipe(response)
})
server.listen(0,'127.0.0.1')
await new Promise(r=>server.once('listening',r))
const origin='http://127.0.0.1:'+server.address().port
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']})
const data=[]
try{
  for(const move of ['camera','puppy']){
    for(const width of grey?[1440]:[1440,390]){
      const viewport={width,height:width===390?844:900}
      const context=await browser.newContext({viewport,hasTouch:width===390,...(grey?{recordVideo:{dir:out,size:{width:1152,height:720}}}:{})})
      const page=await context.newPage()
      page.on('pageerror',e=>console.error(e))
      page.on('console',msg=>{if(msg.type()==='error')console.error(msg.text())})
      const client=await context.newCDPSession(page)
      if(width===390)await client.send('Emulation.setCPUThrottlingRate',{rate:4})
      if(!grey)await page.addInitScript(()=>{
        // Count storage requested from WebGL, including driver-facing formats and mip levels.
        window.allocations=[]
        const proto=WebGL2RenderingContext.prototype
        const allocate=proto.texStorage2D
        proto.texStorage2D=function(target,levels,format,width,height){
          if(width>=32)window.allocations.push({levels,format,width,height})
          return allocate.apply(this,arguments)
        }
      })
      await page.goto(origin+(width===390?'/zh':'')+'/lab/house-3d/?measure&move='+move)
      await page.waitForFunction(()=>window.house?.renderer.info.render.calls>0,null,{timeout:12000})
      const snap=name=>page.screenshot({path:out+'/'+name+'.jpg',quality:96})
      const settle=async()=>{
        await page.waitForFunction(()=>!house.state.flying&&!house.state.moving)
        await page.waitForTimeout(170)
      }
      if(grey&&move==='camera')await snap('grey-plan')
      if(width===390)await page.touchscreen.tap(175,336)
      else await page.keyboard.press('1')
      await settle()
      if(await page.evaluate(()=>house.state.room!=='study')){
        await page.keyboard.press('1');await settle()
      }
      if(grey){
        if(move==='camera')await snap('grey-study')
        await page.keyboard.press('2')
        await settle()
        if(move==='camera')await snap('grey-workshop')
        await page.keyboard.press('Enter')
        await settle()
        await page.keyboard.press('Escape');await settle()
        if(move==='camera'){
          for(const [key,id] of [['3','studio'],['4','attic']]){
            await page.keyboard.press('Escape');await settle()
            await page.keyboard.press(key);await settle()
            await snap('grey-'+id)
          }
        }
      }else{
        const stats=await page.evaluate(async()=>{
          const {renderer,atlas}=house
          const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info')
          const samples=[]
          let last=performance.now()
          for(let i=0;i<145;i++){
            house.rotate(.003*Math.cos(i/23),0)
            const now=await new Promise(requestAnimationFrame)
            if(i>19)samples.push(now-last)
            last=now
          }
          samples.sort((a,b)=>a-b)
          const resources=[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')].map(e=>[new URL(e.name).pathname,e.encodedBodySize,e.transferSize])
          return {allocations:window.allocations,gpu:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),resources,render:renderer.info.render,textures:renderer.info.memory.textures,atlas:[atlas.image.width,atlas.image.height],median:samples[62],p95:samples[118],mean:samples.reduce((a,b)=>a+b)/samples.length}
        })
        data.push({move,width,...stats})
        console.log(data.at(-1))
        if(move==='camera'){
          await page.evaluate(()=>house.rotate(-.115,.025))
          await settle()
          await snap('corner-'+width+'-9')
          await page.evaluate(()=>house.rotate(.19,-.025))
          await settle()
          await snap('corner-'+width+'-10')
          if(width===1440){
            await page.route('**/clay.png',route=>route.fulfill({path:'house3d/.cache/clay.png',contentType:'image/png'}))
            await page.evaluate(async()=>{
              const image=new Image()
              image.src='/clay.png'
              await image.decode()
              window.original=house.atlas.image
              house.atlas.image=image
              house.atlas.needsUpdate=true
            })
            await settle()
            await snap('clay-room')
            await page.evaluate(()=>house.inspect('desk'))
            await settle()
            await snap('clay-desk')
            await page.evaluate(()=>{
              house.atlas.image=window.original
              house.atlas.needsUpdate=true
            })
          }
          for(const [i,[id,a,p]] of [['desk',-.53,-.27],['desk',0,-.23],['desk',.32,-.25],['desk',-.43,.17],['desk',.47,.14],['badge',0,.13],['journal',-.25,.18],['journal',.37,.05]].entries()){
            await page.evaluate(([id,a,p])=>{
              if(house.state.focus)house.up()
              house.inspect(id)
              house.rotate(a,p)
            },[id,a,p])
            await settle()
            await snap('corner-'+width+'-'+(i+1))
          }
        }
      }
      const video=page.video()
      await context.close()
      if(video)fs.renameSync(await video.path(),out+'/'+move+'.webm')
    }
  }
  if(!grey)fs.writeFileSync(out+'/metrics.json',JSON.stringify(data,null,2))
  for(const disabled of [true,false]){
    const page=await browser.newPage({reducedMotion:disabled?'reduce':'no-preference'})
    if(!disabled)await page.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null})
    await page.goto(origin+'/zh/lab/house-3d/')
    await page.locator('a[href="/zh/classic/"]').waitFor()
    if(await page.locator('canvas').count())throw Error('fallback failed')
  }
}finally{await browser.close();server.close()}
