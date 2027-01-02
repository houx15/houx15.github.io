import * as T from 'three'
import {MeshoptDecoder} from 'meshoptimizer/decoder'
import {navigation} from './navigation.js'

const base='/assets/house3d/'
const V=(x,y,z)=>new T.Vector3(x,y,z)
const query=new URLSearchParams(location.search)
const lead=query.get('move')==='puppy'
const classic=document.querySelector('a')
const back=document.querySelector('button')
const rooms={study:[-3,-2.75],workshop:[3,-2.75],studio:[-3,2.75],attic:[3,2.75]}
const roomAt=({x,z})=>z<0?(x<0?'study':'workshop'):(x<0?'studio':'attic')
const canvas=document.createElement('canvas')
if(!matchMedia('(prefers-reduced-motion: reduce)').matches && canvas.getContext('webgl2',{antialias:true})) {
  start().catch(console.error)
}

async function start(){
  const renderer=new T.WebGLRenderer({canvas,antialias:true})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(57,1,.035,90)
  scene.background=new T.Color(0xdec6a3)
  const [{parts,targets,obstacles,scale},bytes]=await Promise.all([
    fetch(base+'house.json').then(r=>r.json()),
    fetch(base+'house.mesh').then(r=>new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),MeshoptDecoder.ready
  ])
  const [sx,sz,sh]=scale
  for(const center of Object.values(rooms)){center[0]*=sx;center[1]*=sz}
  const path=navigation(obstacles,scale)
  const count=parts.reduce((n,p)=>n+p[1],0)
  const raw=new Uint8Array(count*16)
  MeshoptDecoder.decodeVertexBuffer(raw,count,16,new Uint8Array(bytes))
  const ints=new Int16Array(raw.buffer),uvs=new Uint16Array(raw.buffer),signed=new Int8Array(raw.buffer)
  const meshes=[], baked=parts.some(p=>p[2])
  const atlas=baked?await new T.TextureLoader().loadAsync(base+'corner.webp'):null
  if(atlas){
    atlas.colorSpace=T.SRGBColorSpace
    atlas.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy())
  }
  const garden={}
  if(baked)await Promise.all(['garden','sky'].map(async id=>{
    garden[id]=await new T.TextureLoader().loadAsync(base+id+'.webp')
    garden[id].colorSpace=T.SRGBColorSpace
  }))
  let offset=0
  for(const [name,n,paint] of parts) {
    const geo=new T.BufferGeometry()
    const pos=new Float32Array(n*3),normal=new Float32Array(n*3),color=new Float32Array(n*3),uv=new Float32Array(n*2)
    for(let i=0;i<n;i++,offset+=16){
      for(let j=0;j<3;j++){
        pos[3*i+j]=ints[offset/2+j]/1600
        normal[3*i+j]=signed[offset+6+j]/127
        color[3*i+j]=(raw[offset+9+j]/255)**2.2
      }
      uv[2*i]=uvs[offset/2+6]/65535
      uv[2*i+1]=uvs[offset/2+7]/65535
    }
    for(const [key,array] of Object.entries({position:pos,normal,color,uv}))geo.setAttribute(key,new T.BufferAttribute(array,key==='uv'?2:3))
    const mesh=new T.Mesh(geo,paint?new T.MeshBasicMaterial({map:atlas,side:T.DoubleSide}):new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
    if(garden[name]){
      geo.computeBoundingBox()
      const {min,max}=geo.boundingBox
      for(let i=0;i<n;i++){
        uv[2*i]=(pos[3*i]-min.x)/(max.x-min.x)
        uv[2*i+1]=(pos[3*i+1]-min.y)/(max.y-min.y)
      }
      mesh.material=new T.MeshBasicMaterial({map:garden[name],transparent:name==='garden',depthWrite:name!=='garden'})
    }
    mesh.name=name
    meshes.push(mesh)
    scene.add(mesh)
  }
  const sun=new T.DirectionalLight(0xffefd4,2.25)
  sun.position.set(3,9,5)
  scene.add(new T.HemisphereLight(0xfffcf5,0xe6ccb0,1.76),sun)
  const dog=new T.Group(),legs=[]
  const fur=new T.MeshLambertMaterial({color:0xfaf6ed}),nose=new T.MeshLambertMaterial({color:0x352d2b})
  function tuft(x,y,z,w,h,d,m=fur){
    const ball=new T.Mesh(new T.SphereGeometry(1,12,8),m)
    ball.position.set(x,y,z);ball.scale.set(w,h,d)
    ball.castShadow=true
    dog.add(ball)
    return ball
  }
  tuft(0,.225,0,.157,.158,.225)
  tuft(0,.337,.17,.176,.16,.15)
  tuft(0,.295,.295,.09,.068,.06)
  tuft(0,.32,.35,.035,.023,.025,nose)
  tuft(0,.325,-.21,.088,.115,.089)
  for(const i of [-1,1]){
    tuft(.105*i,.455,.145,.062,.105,.052)
    tuft(.074*i,.356,.303,.018,.021,.015,nose)
    for(const j of [-1,1])legs.push(tuft(.092*i,.105,.113*j,.053,.096,.058))
  }
  dog.scale.setScalar(.76)
  dog.position.set(-2.4,.012,-2.25)
  scene.add(dog)
  if(lead){
    renderer.shadowMap.enabled=true
    sun.castShadow=true
    Object.assign(sun.shadow.camera,{left:-1,right:1,bottom:-1,top:1})
    sun.shadow.camera.updateProjectionMatrix()
    scene.add(sun.target)
    // Transparent receiver preserves the baked colour.
    const shadow=new T.Mesh(new T.PlaneGeometry(1.9,1.9),new T.ShadowMaterial({opacity:.32}))
    shadow.rotation.x=-Math.PI/2
    shadow.position.y=.021
    dog.add(shadow)
  }
  let heading=.59,manual=false
  let room=null,focus=null,yaw=0,pitch=0,steps=[],phase=0,travel=null,previous=null
  const look=V(0,0,0),ray=new T.Raycaster()
  function resize(){
    renderer.setSize(innerWidth,innerHeight)
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
  }
  resize()
  const angles={study:.78,workshop:-.65,studio:.39,attic:-.6}
  function view(){
    const ratio=Math.min(1,camera.aspect)
    if(!room)return [V(7.2,11.45,7.2).multiplyScalar(Math.max(1,1.04/ratio)),V(0,1,0)]
    if(focus){
      const [,x,z,h,dx,dz,d]=targets[focus]
      const a=Math.atan2(dx,dz)+yaw
      const radius=d*(ratio<.7?1.15:.88)
      const incline=(['desk','news','journal','badge'].includes(focus)?.6:.16)+pitch
      const center=V(x,h,z)
      return [center.clone().add(V(Math.sin(a)*Math.cos(incline),Math.sin(incline),Math.cos(a)*Math.cos(incline)).multiplyScalar(radius)),center]
    }
    const [x,z]=rooms[room]
    const a=yaw+(lead?heading:angles[room])
    if(lead){
      const center=dog.position.clone().add(V(0,.3,0))
      const inDoor=Math.min(Math.hypot(dog.position.x,dog.position.z+1.5*sz),Math.hypot(dog.position.x+3.5*sx,dog.position.z))
      const clearance=T.MathUtils.smoothstep(inDoor,.75,2.4)
      const direction=V(Math.sin(a),.42+.32*clearance+pitch,Math.cos(a)).normalize()
      ray.set(center,direction)
      const hit=ray.intersectObjects(meshes.filter(m=>m.visible))[0]
      const distance=Math.min(2.6+.95*clearance,Math.max(.08,(hit?.distance??4)-.15))
      if(distance<1.55){
        direction.multiplyScalar(distance)
        direction.y+=(1.55-distance)*1.12
        return [center.clone().add(direction),center]
      }
      return [center.clone().addScaledVector(direction,distance),center]
    }
    if(room==='study'&&baked){
      // Level two-point perspective. The near partitions cut away behind the eye.
      const arc=yaw*.39
      const eye=V(1.105+3.6*Math.sin(arc),1.32+pitch*1.7,1.246-3.6*Math.sin(arc))
      const bearing=.761+yaw*.95-(ratio<.7?.164:0)
      return [eye,eye.clone().add(V(-Math.sin(bearing)*5,0,-Math.cos(bearing)*5)),ratio<.7?47:36.6]
    }
    const extent=room==='attic'?1.56:Math.min(2.83,2.62*sx/Math.abs(Math.sin(a)),2.43*sz/Math.abs(Math.cos(a)))
    const eye=V(x+Math.sin(a)*extent,1.385*sh,z+Math.cos(a)*extent)
    return [eye,eye.clone().add(V(-Math.sin(a)*4,-.29+pitch*4,-Math.cos(a)*4))]
  }
  function fly(lift=false){
    travel={cutaway:room==='study'||camera.fov!==57,fov:camera.fov,lift,from:camera.position.clone(),target:look.clone(),start:performance.now(),duration:focus?850:1280}
    back.hidden=!room
  }
  let pending=null
  function walk(x,z){
    pending=null
    steps=path(dog.position,{x,z})
  }
  function enter(id){
    if(!rooms[id]||lead&&id==='attic')return
    if(lead&&room){if(focus)up();walk(...rooms[id]);return}
    const switchRooms=room&&room!==id
    room=id;focus=null;yaw=pitch=0
    if(lead){heading=angles[id];manual=false;const [x,z]=rooms[id];dog.position.set(x,.012,z)}
    fly(switchRooms)
  }
  function inspect(id){
    const target=targets[id]
    if(!target)return
    const [r,x,z,,dx,dz]=target
    if(lead&&Math.hypot(dog.position.x-x,dog.position.z-z)>1.65){
      walk(x+dx*.93,z+dz*.93)
      pending=id
      return
    }
    if(focus===id){
      const href=id==='news'?'https://dailynuts.houyx15.workers.dev/today':classic.pathname.replace(/classic\/$/,'')+'#'+id
      location.assign(href)
      return
    }
    if(!focus)previous=[yaw,pitch]
    pending=null;room=r;focus=id;yaw=pitch=0;steps=[]
    fly()
  }
  function up(){
    if(focus){focus=null;[yaw,pitch]=previous}
    else{pending=null;room=null;steps=[];yaw=pitch=0}
    fly()
  }
  back.onclick=up
  function pick(x,y){
    ray.setFromCamera({x:x/innerWidth*2-1,y:1-y/innerHeight*2},camera)
    const hit=ray.intersectObjects(meshes.filter(m=>m.visible))[0]
    if(!hit)return
    const {point,object}=hit,id=object.name.split(':')[1]
    if(!room)return enter(roomAt(point))
    if(targets[id])return inspect(id)
    if(focus)return up()
    if(lead)return walk(point.x,point.z)
    if(roomAt(point)!==room)enter(roomAt(point))
  }
  function rotate(dx,dy){
    if(!room)return
    travel=null
    if(!focus)manual=true
    const limit=focus ? .57 : !lead&&room==='study' ? (camera.aspect<.7?.54:.29) : Math.PI
    yaw=T.MathUtils.clamp(yaw+dx,-limit,limit)
    pitch=T.MathUtils.clamp(pitch+dy,-.29,.32)
  }
  let drag
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,moved:0}
  }
  canvas.onpointermove=e=>{
    if(!drag)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    drag.moved+=Math.hypot(dx,dy)
    if(drag.moved>5)rotate(dx*.005,dy*.004)
    drag.x=e.clientX;drag.y=e.clientY
  }
  canvas.onpointercancel=()=>drag=null
  canvas.onpointerup=e=>{
    if(drag&&drag.moved<=5)pick(e.clientX,e.clientY)
    drag=null
  }
  let choice=-1
  window.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return
    const key=e.key.toLowerCase()
    if(key==='escape')return up()
    if(+key>0&&+key<=4)return enter(Object.keys(rooms)[+key-1])
    if(!room||e.target.matches('a,button')&&key==='enter')return
    if(key.startsWith('arrow')){
      e.preventDefault()
      rotate(({arrowleft:.11,arrowright:-.11})[key]||0,({arrowup:.06,arrowdown:-.06})[key]||0)
    }
    if(key==='enter'){
      const options=Object.keys(targets).filter(k=>targets[k][0]===room)
      inspect(focus||pending||options[choice=(choice+1)%options.length])
    }
    if(lead&&!focus&&['w','a','s','d'].includes(key)){
      const dir=camera.getWorldDirection(V(0,0,0))
      dir.y=0;dir.normalize().applyAxisAngle(V(0,1,0),({w:0,a:Math.PI/2,d:-Math.PI/2,s:Math.PI})[key])
      walk(dog.position.x+dir.x*.85,dog.position.z+dir.z*.85)
    }
  }
  window.onresize=resize
  function pose(p,t){camera.position.copy(p);look.copy(t);camera.lookAt(look)}
  pose(...view())
  document.body.append(canvas)
  let last=performance.now()
  function frame(time){
    const dt=Math.min(.06,(time-last)/1000)
    last=time
    if(steps.length){
      const {x,z}=steps[0],delta=V(x-dog.position.x,0,z-dog.position.z)
      const dist=Math.min(delta.length(),dt*.95)
      if(delta.length()<=dist)steps.shift()
      dog.position.addScaledVector(delta.normalize(),dist)
      dog.rotation.y=Math.atan2(delta.x,delta.z)
      if(!manual){
        const turn=dog.rotation.y+Math.PI-heading
        heading+=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*3.1)
      }
      phase+=dist*2*Math.PI/.54
      room=roomAt(dog.position)
    }
    legs.forEach((leg,i)=>leg.rotation.x=steps.length?Math.sin(phase)*.59*(i===1||i===2?1:-1):0)
    dog.visible=lead&&!!room
    if(lead){
      sun.target.position.copy(dog.position)
      sun.position.copy(dog.position).add(V(3,9,5))
    }
    const high=camera.position.y>2.75
    for(const m of meshes){
      const cut=baked&&!lead&&!high&&(travel?.lift
        ? ((time-travel.start<travel.duration/2) ? travel.fov!==57 : room==='study')
        : room==='study'||travel?.cutaway)
      if(cut&&!/^(study|garden|sky|ceiling)/.test(m.name)){
        m.visible=false
        continue
      }
      m.visible=['garden','sky'].includes(m.name)?!high:['beams','ceiling'].includes(m.name)?!high&&(!travel||camera.position.y<2.45):['east','south'].includes(m.name)?!high:true
    }
    const [p,t,fov=57]=view()
    camera.fov=fov
    if(travel){
      const u=Math.min(1,Math.max(0,(time-travel.start)/travel.duration)),f=u*u*(3-2*u)
      camera.fov=travel.fov+(fov-travel.fov)*f
      p.lerp(travel.from,1-f)
      if(travel.lift)p.y+=Math.sin(f*Math.PI)*4.3
      pose(p,t.lerp(travel.target,1-f))
      if(u===1)travel=null
    }else pose(p,t)
    camera.updateProjectionMatrix()
    renderer.render(scene,camera)
    requestAnimationFrame(frame)
  }
  if(query.has('measure'))window.house={enter,inspect,up,walk,rotate,renderer,camera,scene,dog,look,targets,atlas,
    get state(){return {room,focus,moving:!!steps.length,flying:!!travel}}}
  requestAnimationFrame(frame)
}
