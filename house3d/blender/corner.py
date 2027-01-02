"""Window bay. Paint layers use object-scale grain and world-scale wash."""
paint=True
group='study:'
ink='42251c'
dark='613827'
wood='94664c'
oak='b97c4d'
edge='dca771'
cream='e6d4b4'
paper='fff0c8'
sage='616952'
brass='bc8741'
linen='eed4a4'
red='9e4430'

def linear(hexcode):
    return [(int(hexcode[i:i+2],16)/255)**2.2 for i in (0,2,4)]

exec((root/'blender/materials.py').read_text())

def disc(x,z,y,r,h,c):
    rod((x,z,y),(x,z,y+h),r,c,n=16)

def stud(x,z,y,r,c):
    rod((x,z,y),(x,z+.018,y),r,c,n=12)

def ribbon(rows,c):
    b=bmesh.new()
    last=None
    for row in rows:
        points=[b.verts.new(xyz(p)) for p in row]
        if last:
            for i in range(len(row)-1):
                b.faces.new((last[i],last[i+1],points[i+1],points[i]))
        last=points
    o=part(b,(0,0,0),c)
    for p in o.data.polygons:
        p.use_smooth=True
    return o

# Staggered boards and shadow gaps
box(-3,-2.75,-.045,6,5.5,.037,wood)
for i in range(25):
    start=-6
    for end in [-4.92+(i%3)*.64,-2.43+(i%3)*.64,0]:
        box((start+end)/2,-5.39+i*.22,-.008,end-start-.0015,.219,.008,random.choice(['bd8653','c08b5c','c49060','d09c6a']),.002)
        start=end

for x,w in [(-5,2),(-.9,1.8)]:
    box(x,-5.5,0,w,.16,3,cream)
for y,t in [(0,.9),(2.6,.4)]:
    box(-2.9,-5.5,y,2.2,.16,t,cream)
box(-3,-5.397,0,5.84,.046,.86,wood)
for i in range(12):
    x=-5.675+.487*i
    box(x,-5.368,.12,.438,.025,.64,dark,.008)
    box(x,-5.35,.15,.396,.03,.58,oak,.012)
for h,t,d,c in [(0,.1,.12,dark),(.1,.026,.116,edge),(.78,.042,.09,dark),(.822,.044,.128,oak),(.866,.016,.122,edge),(2.83,.08,.1,wood),(2.91,.09,.16,dark)]:
    box(-3,-5.42+d/2,h,5.84,d,t,c,.006)
# Sash with recessed stops and brass latch
for x in [-4,-1.8]:
    box(x,-5.45,.855,.154,.25,1.81,wood,.01)
    box(x,-5.314,.865,.044,.03,1.8,edge,.006)
for i in range(5):
    x=-4+.55*i
    box(x,-5.47,.91,.035,.061,1.68,wood,.006)
    box(x-.012,-5.429,.91,.01,.012,1.68,edge)
for i in range(5):
    h=.888+i*.425
    box(-2.9,-5.47,h,2.236,.078,.042,wood,.005)
    box(-2.9,-5.415,h+.035,2.22,.017,.01,edge)
box(-2.9,-5.32,.865,2.52,.33,.078,oak,.017)
box(-2.9,-5.32,.853,2.46,.29,.02,dark,.007)
stud(-2.9,-5.406,1.77,.043,brass)
# Botanical print, turned frame rails and soft leather slippers.
for w,h,z,c in [(.624,.77,-5.383,dark),(.58,.734,-5.368,edge),(.547,.7,-5.351,wood),(.496,.65,-5.335,paper)]:
    box(-4.94,z,1.89-h/2,w,.033,h,c,.006)
rod((-4.92,-5.31,1.65),(-4.985,-5.31,2.1),.006,wood,n=6)
for i in range(6):
    sign=(-1)**i
    o=oval(-4.92-.01*i+sign*.045,-5.31,1.75+.056*i,.03,.006,.078,sage if i%3 else '9a9354',2)
    o.rotation_euler.y=sign*.74
for x in [-1.25,-1.055]:
    oval(x,-4.55,.023,.086,.161,.023,dark)
    oval(x,-4.55,.039,.08,.152,.022,linen)
    oval(x,-4.61,.069,.085,.103,.057,oak)
    rod((x-.07,-4.56,.089),(x+.07,-4.56,.089),.011,cream)
# Keep the distant sky out of the light transport.
paint=False
group='sky'
box(-3,-9,-1.46,11,.005,6.19,229).hide_render=True
group='garden'
box(-3.32,-6.27,.727,3.88,.005,2.18,227).hide_render=True
paint=True
group='study:curtain'
rod((-4.37,-5.15,2.75),(-1.43,-5.15,2.75),.024,dark)
for side in [-1,1]:
    oval(-2.9+side*1.48,-5.15,2.75,.072,.054,.054,brass)
    def fold(i,j):
        f=j/16
        w=.218+(.32 if f>.36 else .18)*abs(f-.36)**.78
        u=i/32
        ripple=cos(8*pi*u+.24*sin(f*6))
        return (-2.9+side*(1.18-w*(1-u)+.077*sin(4*f)), -5.118+(.029+.041*abs(f-.36))*ripple, .56+2.16*f+.024*ripple*(1-f))
    # Gravity settles the pleats between a pinned rod and the tied waist.
    cloth=ribbon([[fold(i if side==-1 else 32-i,j) for i in range(33)] for j in range(17)],linen)
    pins=cloth.vertex_groups.new(name='Rod and tie')
    pins.add([j*33+i for j in (6,16) for i in range(33)],1.0,'REPLACE')
    mod=cloth.modifiers.new('Linen','CLOTH')
    mod.settings.quality=4
    mod.settings.mass=.17
    mod.settings.vertex_group_mass=pins.name
    mod.settings.bending_stiffness=.7
    mod.collision_settings.use_collision=False
    cloth.modifiers.new('Fold smoothing','SUBSURF').levels=1
    cloth.modifiers.new('Hem thickness','SOLIDIFY').thickness=.004
    for frame_index in range(1,13):
        scene.frame_set(frame_index)
    cloth.data=bpy.data.meshes.new_from_object(cloth.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    cloth.modifiers.clear()
    scene.frame_set(1)
    for i in range(5):
        x,z,h=fold(i*8,16)
        rod((x,-5.15,2.776),(x,z,h-.046),.022,oak)
    x,z,h=fold(16,6)
    oval(x,-5.12,h,.138,.076,.054,brass)
    rod((x,-5.18,h),(x+.045*side,-5.19,h-.17),.009,brass)
    rod((x+.045*side,-5.19,h-.17),(x+.045*side,-5.19,h-.26),.018,brass,.044)

group='study:bench'
box(-2.9,-5,0,2.88,.56,.437,wood,.014)
for i in range(4):
    x=-3.94+i*.69
    box(x,-4.713,.063,.615,.04,.315,dark,.013)
    box(x,-4.69,.085,.57,.025,.27,oak,.009)
    stud(x,-4.666,.304,.023,brass)
box(-2.9,-5,.437,2.96,.61,.028,dark,.009)
box(-2.9,-5,.465,3,.64,.062,oak,.015)
box(-3.13,-5,.527,2.38,.52,.086,'b38a59',.037)
station('journal',-1.72,-4.93,.58,.6,1,.75)
for h,t,c in [(0,.012,dark),(.012,.047,cream),(.059,.014,red)]:
    box(-1.72,-4.93,.527+h,.321,.236,t,c,.005,.14)
box(-1.72,-4.93,.6,.158,.092,.003,brass,.001,.14)
box(-1.72,-4.93,.603,.147,.082,.002,dark,.0007,.14)
box(-1.72,-4.93,.605,.11,.012,.001,cream,a=.14)
box(-1.66,-4.799,.544,.021,.105,.003,red,a=.14)
station('desk',-2.97,-4.24,.82,.25,1,1.85)
block(-2.97,-4.24,2,.86)
for x in [-3.85,-2.09]:
    for z in [-4.55,-3.93]:
        rod((x,z,0),(x,z,.58),.035,wood,.052,8)
        for h,r,c in [(0,.041,dark),(.04,.042,oak),(.49,.056,oak),(.53,.062,dark)]:
            disc(x,z,h,r,.026,c)
        box(x,z,.55,.105,.105,.17,wood,.009)
    box(x,-4.24,.566,.084,.62,.15,wood,.008)
box(-2.97,-4.24,.576,1.71,.64,.149,dark,.009)
for i in [-1,0,1]:
    x=-2.97+i*.565
    box(x,-3.91,.584,.55,.052,.134,wood,.009)
    box(x,-3.879,.601,.507,.017,.1,oak,.005)
    for j in [-1,1]:
        stud(x+j*.069,-3.868,.66,.017,brass)
        rod((x+j*.069,-3.845,.66),(x+j*.055,-3.824,.626),.009,dark)
    rod((x-.055,-3.824,.626),(x+.055,-3.824,.626),.009,brass)
for h,t,w,d,c in [(.718,.027,1.967,.832,dark),(.745,.055,2,.86,wood),(.8,.009,1.991,.85,oak)]:
    box(-2.97,-4.24,h,w,d,t,c,.004)
for h,w,d,c in [(.809,1.03,.59,dark),(.814,1,.57,sage),(.818,.962,.536,edge),(.82,.952,.526,'646e4e')]:
    box(-3.078,-4.21,h,w,d,.005,c,.002)
for i in range(4):
    box(-3.12,-4.19,.825+i*.004,.358,.398,.004,paper if i==3 else linen,.001,.033*(3-i))
for i in range(9):
    x=-3.252
    z=-4.31+i*.032
    for j in range(3):
        length=random.uniform(.034,.078)
        rod((x,z,.841),(x+length,z+.001,.841),.0025,dark,n=4)
        x+=length+.018
rod((-2.779,-4.387,.836),(-2.69,-4.083,.836),.011,ink)
rod((-2.69,-4.083,.836),(-2.682,-4.053,.836),.011,brass,.001)
disc(-2.235,-4.5,.809,.081,.174,wood)
disc(-2.235,-4.5,.983,.087,.012,brass)
disc(-2.235,-4.5,.995,.074,.004,ink)
for i in range(6):
    x=-2.235+.1*cos(i)
    z=-4.5+.084*sin(i)
    rod((-2.235+.051*cos(i),-4.5+.041*sin(i),.985),(x,z,1.18+i*.01),.011,[red,brass,sage][i%3],n=6)
    rod((x,z,1.18+i*.01),(x,z,1.211+i*.01),.011,cream,.001,n=6)
# Hinged task lamp with turned brass collars and enamel shade
for h,r,c in [(.809,.147,ink),(.826,.138,brass),(.843,.116,dark),(.86,.059,brass)]:
    disc(-3.74,-4.45,h,r,.019,c)
p=(-3.74,-4.45,.894)
q=(-3.898,-4.457,1.281)
s=(-3.442,-4.354,1.595)
for v in [p,q,s]:
    oval(*v,.044,.034,.044,dark)
    stud(v[0],v[1]+.03,v[2],.021,brass)
for a,b in [(p,q),(q,s)]:
    for sign in [-1,1]:
        rod((a[0]+.017*sign,*a[1:]),(b[0]+.017*sign,*b[1:]),.012,brass)
rod(s,(-3.431,-4.354,1.522),.041,brass,.064)
rod((-3.424,-4.354,1.522),(-3.424,-4.354,1.385),.066,'e4ae52',.155,32)
disc(-3.424,-4.354,1.377,.158,.016,brass)
oval(-3.424,-4.354,1.371,.078,.078,.042,'ffdb77')
station('badge',-2.347,-4.09,.901,.08,1,.48)
box(-2.347,-4.09,.809,.248,.113,.023,dark,.008)
box(-2.347,-4.09,.832,.211,.026,.147,brass,.009)
box(-2.347,-4.072,.839,.196,.01,.132,paper,.005)
stud(-2.398,-4.074,.905,.037,sage)
stud(-2.398,-4.053,.914,.014,cream)
box(-2.398,-4.05,.879,.042,.015,.021,cream,.007)
for i,w in enumerate([.067,.052,.073]):
    box(-2.342+w/2,-4.066,.927-i*.021,w,.004,.006,wood)

group='study:chair'
block(-3.025,-3.43,.63,.63)
x,z=-3.025,-3.43
for i in range(5):
    a=i*2*pi/5
    end=(x+.315*sin(a),z+.315*cos(a),.095)
    rod((x,z,.154),end,.047,wood,.031)
    oval(end[0],end[1],.05,.043,.037,.05,ink)
rod((x,z,.096),(x,z,.462),.064,dark,.056)
for y in [.124,.206,.34,.397]:
    disc(x,z,y,.074,.024,oak)
box(x,z,.437,.617,.544,.064,wood,.024)
box(x,z,.5,.592,.531,.081,linen,.037)
for i in range(-3,4):
    u=i*.087
    rod((x+u,z+.213,.468),(x+u*1.12,z+.311,1.064-u*u),.026 if abs(i)==3 else .016,wood)
exec((root/'blender/soft.py').read_text())
rails=[]
for i in range(-5,6):
    u=i*.063
    rails.append([(x+u,z+.308-u*u*.44+.037*cos(j*pi/5),1.042-u*u*.35+.064*sin(j*pi/5)) for j in range(10)])
loft(rails,wood,level=2)
for sign in [-1,1]:
    u=x+sign*.293
    rod((u,z-.149,.49),(u,z-.135,.703),.021,wood)
    box(u,z+.046,.693,.064,.465,.04,oak,.014)

group='study:rug'
for h,w,d,c in [(0,3.21,2.24,'884e39'),(.004,3.19,2.22,linen),(.007,3.16,2.21,'b1694e'),(.009,3.14,2.19,cream),(.011,3.12,2.165,'c78760')]:
    box(-3.09,-2.53,h,w,d,.004,c)
for i in [-1,1]:
    for j in range(38):
        box(-3.09+i*1.633,-3.58+j*.056,0,.055,.022,.004,cream,a=random.uniform(-.08,.08))
paint=False
exec((root/'blender/bake.py').read_text())
