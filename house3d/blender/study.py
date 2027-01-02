exec((root/'blender/soft.py').read_text())
"""Extend the lit bay to its visible neighbours in the painterly room view."""
paint=True
group='study:trim'
box(-5.906,-2.75,0,.026,5.34,3,cream)
box(-5.879,-2.75,0,.035,5.34,.87,wood)
for i in range(11):
    z=-5.16+i*.486
    box(-5.857,z,.115,.025,.431,.643,dark,.008)
    box(-5.84,z,.143,.024,.389,.58,oak,.008)
for h,t,d,c in [(0,.11,.118,dark),(.78,.084,.125,oak),(2.85,.148,.172,wood)]:
    box(-5.927+d/2,-2.75,h,d,5.32,t,c,.01)
# Glazed garden leaf and panelled store door. The two open internal portals remain traversable.
for i in [-1,1]:
    box(-5.806,-1.49+i*.554,0,.137,.109,2.46,wood,.013)
    box(-.781+i*.558,-5.238,0,.108,.131,2.46,wood,.011)
box(-5.806,-1.49,2.352,.137,1.19,.112,wood,.012)
box(-.781,-5.238,2.37,1.224,.131,.112,wood,.012)
box(-5.825,-1.49,.008,.117,1.01,2.37,wood,.009)
box(-.781,-5.283,0,1.047,.094,2.39,wood,.009)
for sign in [-1,1]:
    box(-.781+sign*.48,-5.192,0,.05,.058,2.375,oak,.008)
    box(-.781+sign*.554,-5.163,0,.028,.04,2.418,wood,.005)
box(-.781,-5.154,2.327,1.245,.039,.044,oak,.008)
box(-1.226,-5.15,.817,.089,.05,.34,brass,.014)
box(-1.226,-5.121,.851,.059,.021,.201,wood,.006)

for h,t in [(.12,.65),(.88,1.34)]:
    box(-.781,-5.236,h,.862,.038,t,dark,.009)
    box(-.781,-5.204,h+.034,.81,.041,t-.067,oak,.012)
    box(-.781,-5.187,h+.077,.72,.026,t-.15,wood,.008)
for i in range(3):
    for j in [-1,1]:
        box(-5.753,-1.49+j*.216,.94+i*.43,.057,.381,.382,'a4afa0',.009)
oval(-5.682,-1.93,1,.057,.042,.042,brass)
oval(-1.228,-5.122,1,.049,.048,.049,brass)
for z in [-4.768]:
    box(-5.845,z,1.67,.055,.504,.655,dark,.009)
    box(-5.81,z,1.698,.029,.445,.596,cream,.006)
    for j in range(6):
        o=oval(-5.792,z+.049*(-1)**j,1.826+j*.068,.008,.041,.069,sage,1)
        o.rotation_euler.x=(-1)**j*.8

# Give the grey neighbouring props simple material families and a shared bake.
for key in ['study:notes','study:papers','study:news','study']:
    for o in groups[key]:
        v=o['color']
        if key=='study:notes':
            if .16<o.dimensions.z<.34 or o.dimensions.z<.06 and o.dimensions.y<.36:
                c=random.choice(['b85e41','53786a','ae904d','658069','e4ab63','914342','4e7688','ac8254','c4aa7a','7e5974'])
            else:
                c=linen if v==202 else wood
        elif key=='study:papers':
            c=brass if v==90 else oak
        else:
            c={222:paper,200:cream,129:'ae6340',118:'698249',171:'d3a975',184:'edcb93',182:'e9c58a',114:sage}.get(v,wood)
        o['paint']=True
        o['color']=c
        surface(o,c)
group='study:notes'
box(-5.607,-3.52,2.349,.564,1.749,.075,wood,.012)
box(-5.607,-3.52,.01,.563,1.752,.102,wood,.013)
for book in list(groups[group]):
    if .16<book.dimensions.z<.34 and book.dimensions.y<.095 and abs(book.rotation_euler.x)<.01:
        if random.random()<.67:
            x,y,h=book.location
            box(x+book.dimensions.x/2,-y,h+book.dimensions.z*.24,.007,.061,.011,brass,.002)
            box(x+book.dimensions.x/2,-y,h-book.dimensions.z*.32,.006,.061,.007,edge)
pothos()
group='study:papers'
for h in [.08,.54]:
    box(-5.185,-4.86,h+.262,.04,.247,.084,brass,.006)
    box(-5.16,-4.86,h+.275,.01,.204,.057,linen)
for i in range(4):
    box(-5.424,-4.626,1+i*.036,.261,.22,.036,[sage,cream,dark,sage][i],.004,.06*i)
group='study'
armchair()
for x in [-4.62,-4.25]:
    disc(x,-2.56,.119,.091,.004,'524132')
group='study:news'
teapot()
newsprint()

# Return walls face the reverse camera. Keep the existing portals clear.
group='returns'
for x,w in [(-5.01,1.8),(-1.49,2.79)]:
    box(x,-.093,0,w,.02,2.97,cream)
    box(x,-.118,0,w,.037,.8,wood)
    box(x,-.142,.8,w,.074,.063,oak,.006)
    box(x,-.142,2.835,w,.074,.15,wood,.006)
    for j in range(int(w/.46)):
        box(x-w/2+.258+.457*j,-.147,.096,.401,.024,.622,oak,.008)
for z,d in [(-3.76,3.31),(-.486,.802)]:
    box(-.093,z,0,.022,d,2.97,cream)
    box(-.108,z,0,.041,d,.8,wood)
    box(-.142,z,.8,.084,d,.063,oak,.006)
    box(-.142,z,2.835,.084,d,.15,wood,.006)
for x in [-4.14,-2.86]:
    box(x,-.143,0,.11,.071,2.359,oak,.009)
box(-3.5,-.143,2.32,1.442,.07,.098,oak,.008)
for z in [-2.14,-.86]:
    box(-.143,z,0,.071,.11,2.359,oak,.009)
box(-.143,-1.5,2.32,.07,1.442,.098,oak,.008)

# Separate the visible ceiling from the cutaway view.
group='ceiling'
for i in [-2,-.7,.7,2]:
    box(-3+i,-2.75,2.81,.146,5.36,.187,wood,.01)
box(-3,-2.75,2.994,5.83,5.35,.01,cream)
paint=False
