// Denoise radiance independently from the swatch pass. This keeps the painted
// wallpaper, paper edges and long strokes sharp while protecting mullion shadows.
import {PNG} from 'pngjs'
import {readFileSync,writeFileSync} from 'node:fs'
import sharp from 'sharp'
const load=name=>PNG.sync.read(readFileSync('.cache/'+name+'.png'))
const light=load('light')
const paint=load('paint')
const linear=Array.from({length:256},(_,i)=>Math.pow(i/255,2.2))
const display=v=>Math.round(255*Math.min(1,Math.pow(Math.max(0,v),1/2.2)))
const {width,height}=light
const guide=await sharp('.cache/light.png').removeAlpha().greyscale().blur(1.05).raw().toBuffer()
const weights=Array.from({length:256},(_,d)=>Math.exp(-d*d/(2*18*18)))
const offsets=[]
for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)offsets.push([y*width+x,Math.exp(-(x*x+y*y)/5.6)])
const src=Buffer.from(light.data)
const white=[1,.988,.955]
const balance=[1.16,1.26,1.19]
for(let i=0;i<width*height;i++){
  let r=0,g=0,b=0,total=0
  for(const [delta,k] of offsets){
    const j=i+delta
    if(j<0||j>=width*height)continue
    const w=k*weights[Math.abs(guide[i]-guide[j])]
    r+=w*linear[src[4*j]]
    g+=w*linear[src[4*j+1]]
    b+=w*linear[src[4*j+2]]
    total+=w
  }
  const rgb=[r,g,b]
  for(let channel=0;channel<3;channel++){
    const j=i*4+channel
    // Restore the two stops reserved by the float bake and roll off the hot window.
    const lux=.12+4.38*rgb[channel]/total
    const tone=x=>x<.69?x:.69+.31*(1-Math.exp(-3.22*(x-.69)))
    paint.data[j]=display(white[channel]*tone(balance[channel]*linear[paint.data[j]]*lux))
    light.data[j]=display(white[channel]*tone(.42*lux))
  }
  light.data[i*4+3]=paint.data[i*4+3]=255
}
for(const [name,img] of [['corner',paint],['clay',light]]){
  writeFileSync('.cache/'+name+'.png',PNG.sync.write(img))
}
await sharp('.cache/corner.png').removeAlpha().webp({quality:91}).toFile('../src/assets/house3d/corner.webp')
