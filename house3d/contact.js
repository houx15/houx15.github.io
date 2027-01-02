import sharp from 'sharp'
const out=process.env.OUT
const layers=[]
async function tile(input,left,top,width,height){
  const buffer=await sharp(input).resize(width,height,{fit:'contain',background:'#2d2622'}).jpeg({quality:95}).toBuffer()
  layers.push({input:buffer,left,top})
}
const reference='src/assets/lab/v7/art/study-v7.webp'
for(let i=0;i<10;i++){
  const row=Math.floor(i/2),x=(i%2)*1000,y=row*470
  await tile(out+'/corner-1440-'+(i+1)+'.jpg',x+10,y+10,720,450)
  await tile(out+'/corner-390-'+(i+1)+'.jpg',x+740,y+10,208,450)
  if(i%2===0)await tile(reference,1970,y+10,800,450)
}
await sharp({create:{width:2780,height:2350,channels:3,background:'#2d2622'}})
  .composite(layers).jpeg({quality:95}).toFile(out+'/contact.jpg')
