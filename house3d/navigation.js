// A rectangular navigation mesh. Expand obstacles by the puppy's body radius,
// then cut the plane at their edges. Adjacent free cells share whole portals.
export function navigation(furniture,[sx,sz]=[1,1]) {
  const walls = [[0,-3.8,.16,3.4],[0,2.3,.16,6.4],[-5.05,0,1.9,.16],[1.55,0,8.9,.16]]
  const boxes = [...walls.map(([x,z,w,d])=>[x*sx,z*sz,w*sx,d*sz]),...furniture].map(([x,z,w,d]) =>
    [x-w/2-.22,x+w/2+.22,z-d/2-.22,z+d/2+.22])
  function cuts(axis,limit) {
    const values = boxes.flatMap(b=>b.slice(axis,axis+2)).filter(t=>Math.abs(t)<limit)
    return [...new Set([-limit,limit,...values])].sort((a,b)=>a-b)
  }
  const xs=cuts(0,6*sx-.31), zs=cuts(2,5.5*sz-.31)
  const mesh=new Map()
  for(let i=1;i<xs.length;i++) for(let j=1;j<zs.length;j++) {
    const x=(xs[i-1]+xs[i])/2,z=(zs[j-1]+zs[j])/2
    if(boxes.some(([l,r,t,b])=>x>l && x<r && z>t && z<b)) continue
    const cell={x,z,i,j,links:[]}
    mesh.set(i+','+j,cell)
    for(const neighbor of [mesh.get((i-1)+','+j),mesh.get(i+','+(j-1))]) {
      if(neighbor) {cell.links.push(neighbor);neighbor.links.push(cell)}
    }
  }
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
  const clamp=(v,l,h)=>Math.min(h,Math.max(l,v))
  function nearest(p) {
    let result, best=Infinity
    for(const cell of mesh.values()) {
      const {i,j}=cell
      const point={x:clamp(p.x,xs[i-1],xs[i]),z:clamp(p.z,zs[j-1],zs[j])}
      const d=distance(p,point)
      if(d<best){result={cell,point};best=d}
      if(!d) break
    }
    return result
  }
  function clear(a,b) {
    return !boxes.some(rect=>{
      let lo=0,hi=1
      for(const [axis,i] of [['x',0],['z',2]]) {
        const d=b[axis]-a[axis], min=rect[i]+1e-6,max=rect[i+1]-1e-6
        if(!d) {if(a[axis]<min||a[axis]>max)return false;continue}
        const s=(min-a[axis])/d,t=(max-a[axis])/d
        lo=Math.max(lo,Math.min(s,t));hi=Math.min(hi,Math.max(s,t))
      }
      return lo<hi
    })
  }
  return function path(start,end) {
    const {cell:from}=nearest(start),{cell:to,point}=nearest(end)
    const open=new Set([from]),cost=new Map([[from,0]]),parent=new Map()
    while(open.size) {
      let node,best=Infinity
      for(const c of open) {
        const score=cost.get(c)+distance(c,to)
        if(score<best) {node=c;best=score}
      }
      if(node===to) {
        const route=[point]
        for(let p=node;p;p=parent.get(p))route.unshift(p)
        const steps=[]
        for(let i=0;i<route.length;) {
          let j=route.length-1
          while(j>i&&!clear(steps.at(-1)||start,route[j]))j--
          steps.push({x:route[j].x,z:route[j].z})
          i=j+1
        }
        return steps
      }
      open.delete(node)
      for(const next of node.links) {
        const g=cost.get(node)+distance(node,next)
        if(g<(cost.get(next)??Infinity)) {cost.set(next,g);parent.set(next,node);open.add(next)}
      }
    }
    return []
  }
}
