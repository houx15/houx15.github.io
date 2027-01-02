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
