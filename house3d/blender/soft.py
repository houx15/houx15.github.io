"""Shaped objects in the study, in local construction-grid coordinates."""
def loft(rings,c,closed=True,level=1):
    b=bmesh.new()
    rows=[[b.verts.new(xyz(p)) for p in r] for r in rings]
    for a,brow in zip(rows,rows[1:]):
        for j in range(0 if closed else 1,len(a)):
            b.faces.new([a[j-1],a[j],brow[j],brow[j-1]])
    if closed:
        b.faces.new(rows[0][::-1])
        b.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(b,faces=list(b.faces))
    o=part(b,(0,0,0),c)
    o.modifiers.new('Upholstery','SUBSURF').levels=level
    bpy.context.view_layer.update()
    o.data=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o.modifiers.clear()
    for poly in o.data.polygons:
        poly.use_smooth=True
    return o

def armchair():
    def local(x,z,h):
        return (-5.14+x*.95+z*.31,-1.42+z*.95-x*.31,h)
    # Follow one spline around both rolled arms and the tall padded back.
    path=[(.534,-.481,.701,.18),(.527,-.481,.701,.81),(.498,-.481,.701,1.1),
          (.392,-.475,.698,1),(.182,-.47,.705,1),(-.135,-.46,.72,1),
          (-.323,-.45,.812,1),(-.392,-.44,1.044,1),(-.457,-.343,1.166,1),
          (-.473,-.216,1.196,1),(-.473,0,1.213,1)]
    path+= [(x,-z,h,f) for x,z,h,f in path[-2::-1]]
    shell=[]
    for i,(x,z,h,f) in enumerate(path):
        x1,z1,*_=path[max(0,i-1)]
        x2,z2,*_=path[min(i+1,len(path)-1)]
        dx=x2-x1
        dz=z2-z1
        norm=math.hypot(dx,dz)
        shell.append([local(x+dz*w*f/norm,z-dx*w*f/norm,.44+(y-.44)*f) for w,y in
                      [(-.08,.137),(-.09,.25),(-.09,h-.174),(-.15,h-.122),(-.152,h-.038),
                       (-.097,h+.014),(.02,h+.031),(.112,h-.018),(.124,h-.088),(.094,.44),(.096,.2),(.068,.137)]])
    loft(shell,'edcb93',level=2)
    # Stuffed cushion with a depressed centre and rolled piping.
    layers=[]
    for h,r in [(.309,.13),(.312,.87),(.352,1),(.46,1),(.518,.936),(.525,.77),(.503,.48),(.478,.12)]:
        layers.append([local(.064+.482*r*math.copysign(abs(cos(j*pi/8))**.45,cos(j*pi/8)),.4*r*math.copysign(abs(sin(j*pi/8))**.45,sin(j*pi/8)),h) for j in range(16)])
    loft(layers,'f1cd96',level=2)
    o=box(-5.12,-1.42,.119,1.02,.919,.234,'d3a975',.067,.314)
    for x in [-.38,.38]:
        for z in [-.39,.39]:
            u,v,_=local(x,z,0)
            rod((u,v,0),(u,v,.17),.038,wood,.051)

def leaf(start,angle,length,c):
    x,z,h=start
    w=length*.37
    rows=[]
    for t in [0,.09,.29,.54,.8,1]:
        spread=w*max(.012,sin(pi*t)**.68)*(1.2-.52*t)
        rows.append([(x+cos(angle)*length*t-sin(angle)*spread*j,z+sin(angle)*length*t+cos(angle)*spread*j,
                      h+length*(.31*sin(pi*t)-.76*t)-abs(j)*spread*.33) for j in [-1,0,1]])
    loft(rows,c,False,1)

def pothos():
    rng=random.Random(31)
    for i in range(4):
        last=(-5.54,-4.04,2.65)
        for k in range(8 if i==0 else 5):
            stem=(-5.32+.063*cos(k*1.3+i),-4.05+.138*sin(k*.7+i),2.69-.098*k+.088*sin(.84*k))
            rod(last,stem,.009,'657436',n=6)
            leaf(stem,i*2.11+k*1.87,rng.uniform(.135,.245),rng.choice(['698141','445d29','829147','617535']))
            last=stem
    for i in range(8):
        leaf((-5.53,-4.01,2.74),i*pi/4,.201,'607239')
    # Small dried stems on the filing cabinet.
    for i in range(8):
        tip=(-5.52+.147*sin(i*1.61),-4.91+.146*cos(i*1.61),1.427+.048*sin(i))
        rod((-5.55,-4.88,1.21),tip,.006,wood,n=5)
        for j in [-1,1]:
            oval(tip[0]+j*.012,tip[1],tip[2],.018,.018,.037,oak)

def teapot():
    # Lathed porcelain pot with a curved hollow spout, a lid and a loop handle.
    x,z=-3.852,-1.551
    loft([[(x+r*cos(a*pi/10),z+r*sin(a*pi/10),y) for a in range(20)]
          for r,y in [(.068,.462),(.103,.47),(.131,.553),(.114,.628),(.067,.665),(.074,.678)]],paper)
    oval(x,z,.679,.084,.084,.023,cream)
    oval(x,z,.712,.021,.021,.019,wood)
    loft([[(x-.006+u,z+v+u*.53+r*cos(a*pi/6),h+r*sin(a*pi/6)) for a in range(12)]
          for u,v,h,r in [(-.068,0,.534,.044),(-.133,0,.554,.035),(-.182,0,.604,.033),(-.245,0,.656,.018),(-.262,0,.66,.021)]],paper)
    for j in range(10):
        a,b=pi*j/10,pi*(j+1)/10
        rod((x+.075+.082*sin(a),z,.575+.075*cos(a)),(x+.075+.082*sin(b),z,.575+.075*cos(b)),.012,linen)
    disc(-3.862,-1.214,.46,.096,.014,paper)
    rod((-3.862,-1.214,.474),(-3.862,-1.214,.563),.045,cream,.064,18)
    disc(-3.862,-1.214,.563,.058,.002,'714327')

def newsprint():
    for j in range(5):
        y=.462+.008*j
        box(-4.202+.002*j,-1.409+.003*j,y,.362,.371,.0075,paper if j%2 else cream,.002,.012*j)
        rod((-4.386,-1.589,y+.002),(-4.384,-1.222,y+.002),.004,linen)
    for j in range(3):
        rod((-4.34,-1.228,.467+j*.011),(-4.033,-1.213,.469+j*.011),.005,'ae9472',n=6)
    box(-4.286,-1.481,.505,.11,.081,.002,'8d795f',a=.042)
    for j in range(8):
        for k in [-1,1]:
            box(-4.199+.075*k,-1.526+.035*j,.503,.119-.011*(j%3),.017 if j==0 else .005,.001,'7f6043',a=.042)
