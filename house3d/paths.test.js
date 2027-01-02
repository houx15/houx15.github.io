import test from 'node:test'
import assert from 'node:assert/strict'
import {navigation} from './navigation.js'

const route=navigation([[-3,-3,1,1],[-2,-5,1.5,.7]])
test('walk around a desk',()=>{
  const path=route({x:-5,z:-3},{x:-1,z:-3})
  assert.ok(path.length>=3)
  assert.ok(path.some(p=>Math.abs(p.z+3)>=.72))
})
test('both open portals and the closed wing',()=>{
  const path=route({x:3,z:-4},{x:-4,z:3})
  assert.deepEqual(path.at(-1),{x:-4,z:3})
  assert.deepEqual(route({x:3,z:-4},{x:3,z:3}),[])
  const points=[{x:3,z:-4},...path]
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    if(a.x>=0&&b.x<0){
      const z=a.z+(b.z-a.z)*a.x/(a.x-b.x)
      assert.ok(Math.abs(z+1.5)<=.38)
    }
    if(a.z<=0&&b.z>0){
      const x=a.x+(b.x-a.x)*a.z/(a.z-b.z)
      assert.ok(Math.abs(x+3.5)<=.38)
    }
  }
})

import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {MeshoptDecoder} from 'meshoptimizer/decoder'

const asset=name=>readFileSync(new URL('../src/assets/house3d/house.'+name,import.meta.url))
const house=JSON.parse(asset('json'))
test('every published station approach is reachable from the study without the journal bay',()=>{
  const {scale,obstacles,targets}=house
  const walk=navigation(obstacles,scale)
  const start={x:-3*scale[0],z:-2.75*scale[1]}
  const [cx,cz,w,d]=obstacles.at(-1)
  assert.equal(Object.keys(targets).length,12)
  for(const [id,[,x,z,,dx,dz]] of Object.entries(targets)){
    const steps=walk(start,{x:x+dx*.93,z:z+dz*.93})
    const end=steps.at(-1)
    assert.ok(end&&Math.hypot(x-end.x,z-end.z)<1.65,id)
    let a=start
    for(const b of steps){
      for(let i=0;i<=64;i++){
        const px=a.x+(b.x-a.x)*i/64,pz=a.z+(b.z-a.z)*i/64
        assert.ok(Math.abs(px-cx)>=w/2+.21 || Math.abs(pz-cz)>=d/2+.21,id)
      }
      a=b
    }
  }
})
test('production mesh decodes to complete triangles inside the construction envelope',async()=>{
  await MeshoptDecoder.ready
  const count=house.parts.reduce((n,p)=>n+p[1],0)
  const bytes=new Uint8Array(count*16)
  MeshoptDecoder.decodeVertexBuffer(bytes,count,16,gunzipSync(asset('mesh')))
  const values=new Int16Array(bytes.buffer)
  for(const [,n] of house.parts)assert.equal(n%3,0)
  for(let i=0;i<count;i++){
    assert.ok(Math.abs(values[i*8]/1600)<15)
    assert.ok(Math.abs(values[i*8+2]/1600)<15)
  }
})
