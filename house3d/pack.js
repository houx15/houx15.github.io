import {gzipSync} from 'node:zlib'
import {MeshoptEncoder as encoder} from 'meshoptimizer'
import {readFileSync, writeFileSync} from 'node:fs'
const mesh=readFileSync('.cache/mesh.bin')
await encoder.ready
const data=gzipSync(encoder.encodeVertexBuffer(mesh,mesh.length/16,16),{level:9})
const path='../src/assets/house3d/'
writeFileSync(path+'house.mesh',data)
writeFileSync(path+'house.json',readFileSync('.cache/scene.json'))
console.log(mesh.length/48,'triangles',data.length,'bytes')
