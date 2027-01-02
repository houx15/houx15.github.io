// Compare the passes with an approved local reference. Nothing from it ships with the site.
import {chromium} from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
const {OUT,REFERENCE}=process.env
const prefix=process.argv[2]||'proof'
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']})
const output={}
async function values(bytes){
  const raw=await sharp(bytes).removeAlpha().raw().toBuffer()
  const bins=new Uint32Array(256)
  for(let i=0;i<raw.length;i+=3)bins[Math.round(.2126*raw[i]+.7152*raw[i+1]+.0722*raw[i+2])]++
  return [.02,.1,.5,.9,.98].map(q=>{
    let sum=0
    for(let i=0;i<256;i++)if((sum+=bins[i])>=raw.length*q/3)return +(i/255).toFixed(3)
  })
}
try{
  const page=await browser.newPage({viewport:{width:1344,height:756}})
  await page.route('http://localhost/**',r=>{
    const p=new URL(r.request().url()).pathname
    const asset=p==='/clay.png'?'house3d/.cache/clay.png':p.startsWith('/assets/')?'src'+p:'_site'+p+'index.html'
    return r.fulfill({path:path.resolve(asset)})
  })
  await page.goto('http://localhost/lab/house-3d/?measure')
  await page.waitForFunction(()=>window.house?.renderer.info.render.calls,null,{timeout:9000})
  output.target=await values(REFERENCE)
  await page.evaluate(async()=>{
    const image=new Image()
    image.src='/clay.png'
    await image.decode()
    window.clay=new house.atlas.constructor(image)
    clay.colorSpace=house.atlas.colorSpace
    clay.image=image
    clay.needsUpdate=true
    window.original=new Map()
    house.scene.traverse(mesh=>{
      if(mesh.material?.map)original.set(mesh,mesh.material.map)
    })
    house.enter('study')
    house.rotate(-.19,-.09)
  })
  for(const stage of ['light','forms','surface','garden','lens','study']){
    await page.evaluate(stage=>{
      const bounds=['light','forms'].includes(stage)
      for(const [mesh,texture] of original){
        const neighbour=['study:papers','study:notes','study:news','study'].includes(mesh.name)
        if(texture===house.atlas)mesh.material.map=bounds||neighbour&&stage!=='study'?clay:texture
        if(['garden','sky'].includes(mesh.name)){
          mesh.material.visible=['garden','lens','study'].includes(stage)
        }
      }
      if(stage==='lens')house.rotate(.19,.09)
      if(stage==='forms')house.rotate(.055,.02)
      if(stage==='surface')house.rotate(-.055,-.02)
    },stage)
    await page.waitForTimeout(135)
    const image=await page.screenshot({quality:97,type:'jpeg'})
    output[stage]=await values(image)
    const convert=img=>stage==='light'?sharp(img).greyscale().jpeg({quality:98}).toBuffer():img
    await sharp({create:{width:2688,height:756,channels:3,background:'#332920'}})
      .composite([{input:await convert(image),top:0,left:0},{input:await convert(REFERENCE),top:0,left:1344}])
      .jpeg({quality:95}).toFile(path.join(OUT,prefix+'-'+stage+'.jpg'))
    await fs.promises.writeFile(path.join(OUT,prefix+'-'+stage+'-view.jpg'),image)
  }
  await page.evaluate(()=>{
    const {camera,scene,renderer}=house
    const render=renderer.render.bind(renderer)
    renderer.render=(...args)=>{
      if(window.pose){
        const [eye,look,fov]=window.pose
        camera.position.set(...eye)
        camera.lookAt(...look)
        camera.fov=fov
        camera.updateProjectionMatrix()
        for(const mesh of scene.children)if(mesh.isMesh)mesh.visible=!['garden','sky'].includes(mesh.name)||eye[2]>-3
      }
      render(...args)
    }
  })
  for(const [id,pose] of Object.entries({
    reverse:[[-1.69,1.45,-3.53],[-3.96,.68,-1.31],53],
    low:[[-1.15,.37,-1.39],[-2.38,1.12,-3.24],68]
  })){
    await page.evaluate(p=>window.pose=p,pose)
    await page.waitForTimeout(150)
    await page.screenshot({quality:96,path:path.join(OUT,prefix+'-'+id+'.jpg')})
  }
  console.log(output)
  fs.writeFileSync(path.join(OUT,prefix+'-values.json'),JSON.stringify(output,null,2))
}finally{await browser.close()}
