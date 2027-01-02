// Multiply the two Cycles passes in linear space. Light stays fixed for a clay review.
import {PNG} from 'pngjs'
import {readFileSync,writeFileSync} from 'node:fs'
const load=name=>PNG.sync.read(readFileSync('.cache/'+name+'.png'))
const light=PNG.sync.read(await sharp('.cache/light.png').blur(1.45).png().toBuffer())
const paint=load('paint')
const linear=Array.from({length:256},(_,i)=>Math.pow(i/255,2.2))
const display=v=>Math.round(255*Math.min(1,Math.pow(v,1/2.2)))
for(let i=0;i<light.data.length;i++){
  if(i%4===3){light.data[i]=paint.data[i]=255;continue}
  const lux=.25+4.35*linear[light.data[i]]
  paint.data[i]=display(linear[paint.data[i]]*lux)
  light.data[i]=display(.55*lux)
}
for(const [name,img] of [['corner',paint],['clay',light]]){
  writeFileSync('.cache/'+name+'.png',PNG.sync.write(img))
}
import sharp from 'sharp'
await sharp('.cache/corner.png').removeAlpha().webp({quality:91}).toFile('../src/assets/house3d/corner.webp')
