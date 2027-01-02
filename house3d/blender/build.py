"""Metres. Plan coordinates x east, z south, h up. Export converts to Y up."""
import bpy, bmesh, math, random, json, struct, sys
from pathlib import Path
from mathutils import Vector, Matrix
from math import sin, cos, pi
root = Path(__file__).resolve().parents[1]
cache = root / '.cache'
cache.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
random.seed(7)
grey = '--grey' in sys.argv
groups, obstacles, targets = {}, [], {}
group = 'base'
paint = False
materials = {}

def xyz(p):
    return Vector((p[0], -p[1], p[2]))

def part(b, pos, color, bevel=0, angle=0):
    if bevel:
        bmesh.ops.bevel(b, geom=list(b.edges), offset=bevel, segments=4 if bevel>=.045 else (2 if paint else 1), clamp_overlap=True, affect='EDGES')
    mesh = bpy.data.meshes.new(group)
    b.to_mesh(mesh)
    b.free()
    if bevel>=.045:
        for polygon in mesh.polygons:
            polygon.use_smooth=True
    o = bpy.data.objects.new(group, mesh)
    scene.collection.objects.link(o)
    o.location = xyz(pos)
    o.rotation_euler.z = angle
    o['color'] = color
    o['paint'] = paint
    groups.setdefault(group, []).append(o)
    if paint:
        surface(o, color)
    return o

def box(x,z,h,w,d,t,c=170,r=0,a=0):
    b = bmesh.new()
    bmesh.ops.create_cube(b,size=1)
    for v in b.verts:
        v.co.x *= w
        v.co.y *= d
        v.co.z *= t
    return part(b,(x,z,h+t/2),c,r,a)

def rod(p,q,r,c=145,s=None,n=10):
    delta = xyz(q)-xyz(p)
    b = bmesh.new()
    bmesh.ops.create_cone(b,cap_ends=True,segments=n,radius1=r,radius2=r if s is None else s,depth=delta.length)
    o = part(b,[(x+y)/2 for x,y in zip(p,q)],c)
    for face in o.data.polygons:
        face.use_smooth=len(face.vertices)==4
    o.rotation_euler = delta.to_track_quat('Z','Y').to_euler()
    return o

def oval(x,z,h,w,d,t,c=165,level=2):
    b=bmesh.new()
    bmesh.ops.create_icosphere(b,subdivisions=max(level,2),radius=1)
    for v in b.verts:
        v.co.x *= w
        v.co.y *= d
        v.co.z *= t
    o=part(b,(x,z,h),c)
    for p in o.data.polygons:
        p.use_smooth=True
    return o

def block(x,z,w,d):
    obstacles.append([x,z,w,d])

def station(name,x,z,h,dx=0,dz=1,dist=1.7):
    global group
    group=room+':'+name
    targets[name]=[room,x,z,h,dx,dz,dist]

def table(x,z,w,d,h):
    block(x,z,w,d)
    box(x,z,h-.08,w,d,.08,154,.018)
    for i in (-1,1):
        for j in (-1,1):
            box(x+i*(w/2-.08),z+j*(d/2-.08),0,.08,.08,h-.08,132,.01)

def chair(x,z):
    table(x,z,.5,.52,.47)
    box(x,z+.22,.47,.48,.06,.45,150,.025)

def lamp(x,z,h):
    rod((x,z,h),(x,z,h+.045),.12)
    rod((x,z,h),(x-.17,z,h+.45),.022)
    rod((x-.17,z,h+.45),(x+.12,z,h+.62),.023)
    rod((x+.12,z,h+.62),(x+.12,z,h+.48),.055,182,.135)

def frame(x,z,h,w,t,side=False):
    for e,c in [(0,115),(.05,207),(.1,158)]:
        box(x,z,h+e,.04+e/4 if side else w-2*e,w-2*e if side else .04+e/4,t-2*e,c)

# Split walls at passable doorways. Outer faces nearest the plan camera cut away.
box(0,0,-.42,36,36,.24,105)
box(0,0,-.18,12.55,11.55,.14,126,.05)
for x in [-6,0,6]:
    group='east' if x==6 else 'walls'
    for a,b in ([(-5.5,-2.1),(-.9,5.5)] if x==0 else [(-5.5,5.5)]):
        box(x,(a+b)/2,0,.16,b-a,3,189,.01)
    if not x:
        box(0,-1.5,2.32,.16,1.2,.68,189)
        for z in [-2.14,-.86]:
            box(0,z,0,.23,.09,2.37,126)
        box(0,-1.5,2.32,.23,1.38,.1,126)
group='walls'
for a,b in [(-6,-4.1),(-2.9,1.4),(2.6,6)]:
    box((a+b)/2,0,0,b-a,.16,3,185,.01)
for x in [-3.5,2]:
    box(x,0,2.32,1.2,.16,.68,185)
    for dx in [-.64,.64]:
        box(x+dx,0,0,.09,.24,2.38,130)
    box(x,0,2.32,1.4,.24,.1,130)
exec((root/'blender/signs.py').read_text())
box(2,0,0,1.2,.09,2.32,115)
block(2,0,1.2,.16)
group='south'
box(0,5.5,0,12,.16,3,190)
group='walls'
box(3,-5.5,0,6,.16,3,192)
for x,z,room in [(-3,-2.75,'study'),(3,-2.75,'workshop'),(-3,2.75,'studio'),(3,2.75,'attic')]:
    group=room
    if room!='study' or grey:
        box(x,z,-.04,6,5.5,.04,164)
    if room!='attic' and (grey or room!='study'):
        box(x,z,0,2.55,1.8,.012,133,.005)
        box(x,z,.012,2.35,1.6,.005,148)
    group='beams'
    for i in ([] if room=="study" and not grey else [-2,-.7,.7,2]):
        box(x+i,z,2.82,.14,5.36,.18,125,.012)

box(0,0,3.005,12,11,.055,201)
room='study'
if grey:
    group=room
    for x,w in [(-5,2),(-.9,1.8)]:
        box(x,-5.5,0,w,.16,3,190)
    for y,t in [(0,.9),(2.6,.4)]:
        box(-2.9,-5.5,y,2.2,.16,t,190)
    for x in [-4,-1.8]:
        box(x,-5.29,.56,.3,.23,2.2,212,.06)
    for i in range(5):
        box(-4+i*.55,-5.48,.9,.04,.12,1.7,126)
    box(-2.9,-5,.0,2.85,.62,.53,140)
    station('desk',-2.97,-4.24,.8,.25,1)
    table(-2.97,-4.24,2,.86,.79)
    lamp(-3.7,-4.36,.79)
    box(-3,-4.2,.79,.5,.3,.025,222)
    chair(-3,-3.53)
    station('badge',-2.4,-4.15,.86,0,1,.51)
    box(-2.4,-4.15,.79,.2,.045,.15,220)
    station('journal',-1.7,-5,.57,.6,1,.9)
    box(-1.7,-5,.53,.32,.23,.055,110)
else:
    exec((root/'blender/corner.py').read_text())
block(-2.9,-5,2.85,.8)
station('notes',-5.55,-3.52,1.28,1,.18,2.63)
block(-5.63,-3.52,.55,1.7)
box(-5.83,-3.52,0,.12,1.65,2.34,132)
for z in [-4.32,-2.72]:
    box(-5.61,z,0,.48,.07,2.34,125)
for i in range(7):
    box(-5.61,-3.52,.08+i*.37,.5,1.65,.05,120)
    if i<6:
        j=0
        while j<18:
            if (i,j) in [(2,3),(4,11),(0,7)]:
                for k in range(3):
                    box(-5.585,-4.109+j*.083,.13+i*.37+k*.058,.308,.297,.056,random.randrange(100,202),.004,.016*k)
                j+=4
                continue
            height=random.uniform(.218,.316)
            leaning=(i*3+j)%7==2 and j<17
            book=box(-5.58,-4.23+j*.083,.132+i*.37,random.uniform(.261,.326),.072,height,random.randrange(100,202),.005)
            if leaning:
                book.rotation_euler.x=-.254
                book.location.z+=.005
                j+=1
            j+=1
for i in [0,1]:
    rod((-5.54,-3.74,2.36+i*.108),(-5.54,-3.09,2.36+i*.108),.054,202,n=12)
station('papers',-5.55,-4.86,.56,1,.38,1.5)
block(-5.55,-4.86,.64,.86)
box(-5.55,-4.86,0,.64,.86,1,157,.03)
for i in [.08,.54]:
    box(-5.22,-4.86,i,.06,.76,.41,132,.016)
    box(-5.16,-4.86,i+.19,.07,.2,.05,90)
group=room
for x,z,h in [(-5.55,-4.88,1),(-5.58,-4,2.425)]:
    rod((x,z,h),(x,z,h+.24),.09,129,.15)
    for i in (range(7) if grey else []):
        oval(x+.14*sin(i),z+.14*cos(i),h+.29,.1,.1,.14,118,1)
if grey:
    frame(-5.91,-2.21,1.54,.7,.55,True)
if grey:
    frame(-4.94,-5.38,1.48,.58,.76)
block(-5.12,-1.46,1.12,1.12)
if grey:
    box(-5.12,-1.46,.09,1,1,.42,171,.09)
    box(-5.51,-1.46,.42,.32,1,.67,184,.145)
    for z in [-1.92,-1]:
        box(-5.07,z,.25,1,.23,.48,182,.108)
station('news',-4.05,-1.38,.52,.7,.5,1)
table(-4.05,-1.38,.83,.61,.46)
if grey:
    box(-4.17,-1.4,.46,.4,.34,.065,222)
    rod((-3.8,-1.4,.46),(-3.8,-1.4,.59),.075,200)
group=room
if grey:
    for x in [-1.25,-1.07]:
        oval(x,-4.55,.05,.08,.16,.05)
for x,z in [(-4.62,-2.56),(-4.25,-2.56)]:
    rod((x,z,0),(x,z,.12),.14,114,.105)
    block(x,z,.28,.28)

if not grey:
    bpy.context.view_layer.update()
    exec((root/'blender/study.py').read_text())

room='workshop'
group=room
table(1.67,-4.87,2.5,.94,.86)
lamp(2.52,-4.95,.86)
box(.95,-4.91,.86,.66,.45,.34,130,.04)
box(1.83,-4.77,.86,.78,.42,.03,115)
box(1.66,-5.39,1.28,2,.06,1.16,133)
for i in range(11):
    x=.82+i*.16
    box(x,-5.32,1.53,.045,.055,.53,199)
    if i%3==0:
        box(x,-5.32,1.99,.126,.07,.08,104)
    elif i%3==1:
        rod((x,-5.32,1.94),(x,-5.32,2.13),.043,95)
    else:
        rod((x-.053,-5.32,1.84),(x+.051,-5.32,2.07),.02,96)
        rod((x+.053,-5.32,1.84),(x-.051,-5.32,2.07),.02,96)
box(.99,-4.91,.05,.78,.52,.29,126)
for i in range(5):
    rod((.74+i*.124,-4.94,.32),(.79+i*.124,-4.94,.61),.05,168+i*9)
for i in range(3):
    rod((.81+.13*i,-4.69,1.01),(.81+.13*i,-4.64,1.01),.043,88)
box(2.09,-4.89,.894,.22,.18,.08,164)
rod((1.84,-3.93,0),(1.84,-3.93,.6),.13)
rod((1.84,-3.93,.6),(1.84,-3.93,.68),.27)
block(1.84,-3.93,.54,.54)
station('projects',3.91,-4.76,1.17,0,1,1.8)
table(3.91,-4.86,1.88,.92,.79)
box(3.91,-4.9,.79,.77,.66,.22,179,.025)
box(3.91,-4.94,1.01,.72,.69,.63,201,.07)
box(3.91,-4.59,1.09,.57,.05,.46,82,.024)
box(3.91,-4.49,.79,.71,.21,.055,206)
chair(3.8,-3.92)
station('games',5.28,-3.75,.74,-1,.8,1.25)
block(5.33,-3.75,.87,1.22)
box(5.33,-3.75,0,.87,1.22,.59,135,.03)
box(5.23,-3.89,.59,.14,.6,.32,196,.043)
box(5.15,-3.89,.63,.04,.43,.24,72)
box(5.25,-3.41,.59,.29,.21,.16,111)
frame(5.9,-3.76,1.48,.68,.8,True)
station('sport',5.84,-1.55,1.16,-1,0,2.68)
box(5.85,-1.55,0,.14,1.28,2.39,120)
for y in [.24,2.14]:
    box(5.76,-1.55,y,.06,1.28,.13,81)
rod((5.72,-1.55,1.65),(5.8,-1.55,1.65),.25,191,n=24)

room='studio'
group=room
frame(-5.9,1.87,.87,1.31,1.76,True)
for i in range(4):
    box(-5.85,1.27+.4*i,.9,.065,.046,1.68,119)
for i in range(5):
    box(-5.85,1.87,.9+.41*i,.065,1.24,.037,119)
frame(-4.98,.1,1.56,.96,.66)
box(-5.87,3.26,1.16,.12,.98,.78,142)
for i in range(8):
    box(-5.79,2.94+.21*(i%4),1.24+i//4*.31,.03,.17,.226,173+8*i)
frame(-2.18,.11,2.18,.85,.49)
for i in range(5):
    box(-5.58+i*.155,.54,0,.105,.74,1.16+i*.08,192)
block(-5.24,.54,.84,.74)
station('works',-5.05,1.88,1.28,1,.3,2.36)
block(-5.05,1.88,.88,1.18)
for s in [-1,1]:
    rod((-4.8,1.88+s*.53,0),(-5.1,1.88+s*.18,2.13),.043)
rod((-5.55,1.88,0),(-5.1,1.88,2),.055)
box(-4.93,1.88,.71,.27,1.32,.08,123)
box(-4.91,1.88,.79,.09,1.09,1.21,219)
group=room
box(-5.859,4.57,0,.112,1.184,2.378,121,.009)
for i in range(4):
    for j in [-1,1]:
        box(-5.795,4.57+.251*j,.221+i*.506,.04,.429,.432,215,.005)
oval(-5.711,4.083,1.096,.05,.048,.048,109)
table(-4.49,4.19,1.06,.82,.61)
oval(-4.157,4.38,.64,.151,.196,.029,203)
for j in range(5):
    oval(-4.157+.091*sin(j),4.38+.113*cos(j),.67,.031,.031,.01,111+j*18)
box(-4.82,4.44,.61,.393,.12,.04,157)
for i in range(3):
    x=-4.82+i*.25
    rod((x,4.19,.61),(x,4.19,.85),.083)
    for j in range(4):
        rod((x,4.19,.81),(x+.065*j-.1,4.18,1.04),.012,89)
frame(-2.18,.11,1.44,.91,.64)
rod((-1.7,.54,0),(-1.7,.54,.45),.18,153,.25)
block(-1.7,.54,.65,.65)
for i in range(9):
    oval(-1.7+.22*sin(i),.54+.23*cos(i),.64+i*.056,.17,.13,.23,123)
station('podcast',-.86,.62,1.14,-.3,1,1.65)
table(-.91,.59,1.53,.78,.79)
chair(-.96,1.34)
lamp(-1.43,.59,.79)
box(-.71,.54,.79,.76,.4,.72,115)
for x in [-.9,-.52]:
    rod((x,.74,1.32),(x,.82,1.32),.18,203,n=22)
    rod((x,.82,1.32),(x,.84,1.32),.046,88)
box(-.89,.23,1.92,1.31,.34,.06,134)
for i in range(10):
    box(-1.45+i*.1,.23,1.98,.09,.21,.29,112+i*9)
for i in range(9):
    a=i*pi/9
    rod((-.23,.59+.148*cos(a),.49+.148*sin(a)),(-.23,.59+.148*cos(a+pi/9),.49+.148*sin(a+pi/9)),.018,98)
for z in [.45,.73]:
    rod((-.23,z,.49),(-.32,z,.49),.083,89)
rod((-1.34,.14,2.48),(-1.34,.49,2.34),.03,108)
rod((-1.34,.49,2.34),(-1.34,.49,2.19),.048,201,.13)
station('places',-.19,3.88,1.19,-1,0,2.92)
box(-.16,3.88,0,.14,1.34,1.9,96)
rod((-.09,3.88,1.9),(-.23,3.88,1.9),.67,96,n=32)
rod((-.23,3.88,1.1),(-.28,3.88,1.1),.21,183,n=18)
group='attic'
for x,z,w,d,h in [(1.2,3,1.1,1.8,.8),(3.3,4.55,1.93,1,1.07),(5,.99,1.55,1.32,1.86),(4.94,3,1.34,.93,.71)]:
    box(x,z,0,w,d,h,124,.18)
    cloth=bmesh.new()
    ring=None
    for v,k in [(0,1.04),(.13,1.025),(.55,1.012),(.92,1.01),(1.04,.92),(1.09,.72),(1.11,.32),(1.12,.02)]:
        row=[]
        for j in range(48):
            a=2*pi*j/48
            flutter=.034*(1-v)*sin(9*a+.3*v)
            width=(k+flutter)*math.copysign(abs(cos(a))**.33,cos(a))
            depth=(k+flutter)*math.copysign(abs(sin(a))**.33,sin(a))
            row.append(cloth.verts.new((w*width*.5,d*depth*.5,h*v+.024*(1+sin(7*a)))))
        if ring:
            for j in range(48):
                cloth.faces.new((ring[j-1],ring[j],row[j],row[j-1]))
        ring=row
    cloth.faces.new(row)
    cover=part(cloth,(x,z,0),151)
    for face in cover.data.polygons:
        face.use_smooth=True
    block(x,z,w,d)

# Fit the construction grid to the approved 9.4 x 8.4 x 2.75 metre shell.
sx,sz,sh=9.4/12,8.4/11,2.75/3
fit=Matrix.Diagonal(Vector((sx,sz,sh,1)))
bpy.context.view_layer.update()
for batch in groups.values():
    for o in batch:
        world=o.matrix_world.copy()
        o.data.transform(world.inverted() @ fit @ world)
        o.data.update()
for target in targets.values():
    target[1]*=sx
    target[2]*=sz
    target[3]*=sh
    target[6]*=.81
# Keep the whole bay behind the desk outside the puppy route.
block(-1.76,-4.99,1.67,1.28)
obstacles=[[x*sx,z*sz,w*sx,d*sz] for x,z,w,d in obstacles]
if not grey:
    bake()
bpy.context.view_layer.update()
manifest=dict(scale=[sx,sz,sh],obstacles=obstacles,targets=targets,parts=[])
with (cache/'mesh.bin').open('wb') as f:
    for name,objects in groups.items():
        start=f.tell()
        for o in objects:
            mesh=o.data
            mat=o.matrix_world
            c=o['color']
            rgb=(c,c,c) if type(c)==int else (255,255,255)
            for tri in mesh.loop_triangles:
                n=mat.to_3x3() @ tri.normal
                for j in tri.loops:
                    vertex=mesh.vertices[mesh.loops[j].vertex_index]
                    if tri.use_smooth:
                        n=mat.to_3x3() @ vertex.normal
                    v=mat @ vertex.co
                    u,t=mesh.uv_layers.active.data[j].uv if o['paint'] else (0,0)
                    f.write(struct.pack('<hhhbbbBBBHH',*[round(a*1600) for a in (v.x,v.z,-v.y)],*[round(a*127) for a in (n.x,n.z,-n.y)],*rgb,round(u*65535),round(t*65535)))
        manifest['parts'].append([name,(f.tell()-start)//16,bool(objects[0]['paint'])])
(cache/'scene.json').write_text(json.dumps(manifest))
