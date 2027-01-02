import {gzipSync,gunzipSync} from 'node:zlib'
import fs from 'node:fs'
import draco from 'draco3d'
import {encodeToKTX2} from 'ktx2-encoder'
import {PNG} from 'pngjs'

const assets='../src/assets/house3d/'
const file=fs.readFileSync('.cache/mesh.bin')
const n=file.length/16
const D=await draco.createEncoderModule()
const builder=new D.MeshBuilder(),mesh=new D.Mesh(),encoder=new D.Encoder()
builder.AddFacesToMesh(mesh,n/3,Uint32Array.from({length:n},(_,i)=>i))
for(const [attr,k,offset,size,read] of [
  [D.POSITION,3,0,2,'readInt16LE'],[D.NORMAL,3,6,1,'readInt8'],
  [D.COLOR,3,9,1,'readUInt8'],[D.TEX_COORD,2,12,2,'readUInt16LE']
]){
  const values=Int32Array.from({length:n*k},(_,i)=>file[read](Math.floor(i/k)*16+offset+i%k*size))
  builder.AddInt32AttributeToMesh(mesh,attr,n,k,values)
}
encoder.SetSpeedOptions(4,4)
encoder.SetEncodingMethod(D.MESH_SEQUENTIAL_ENCODING)
const data=new D.DracoInt8Array()
const size=encoder.EncodeMeshToDracoBuffer(mesh,data)
const compressed=fs.readFileSync(assets+'house.mesh')
console.log({draco:size,meshopt:gunzipSync(compressed).length,dracoGzip:gzipSync(Uint8Array.from({length:size},(_,i)=>data.GetValue(i)),{level:9}).length,meshoptGzip:compressed.length})
if(fs.existsSync('.cache/corner.png')){
  const imageDecoder=async bytes=>PNG.sync.read(Buffer.from(bytes))
  const ktx=await encodeToKTX2(fs.readFileSync('.cache/corner.png'),{imageDecoder,isUASTC:true,generateMipmap:true})
  console.log({ktx:ktx.length,webp:fs.statSync(assets+'corner.webp').size})
}
