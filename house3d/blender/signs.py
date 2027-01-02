# Frame plates are separate solid meshes on both sides of each lintel.
def plate(x,z,angle,label):
    box(x,z,2.48,1.06,.04,.29,96,.018,angle)
    font=bpy.data.curves.new('plate','FONT')
    font.body=label
    font.size=.14
    font.align_x='CENTER'
    font.align_y='CENTER'
    font.resolution_u=2
    font.extrude=.002
    obj=bpy.data.objects.new('type',font)
    scene.collection.objects.link(obj)
    obj.location=xyz((x+.023*sin(angle),z+.023*cos(angle),2.62))
    obj.rotation_euler=(pi/2,0,angle)
    bpy.context.view_layer.update()
    mesh=bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    text=bpy.data.objects.new(label,mesh)
    text.matrix_world=obj.matrix_world
    text['color']=235
    text['paint']=False
    scene.collection.objects.link(text)
    groups.setdefault(group,[]).append(text)
    bpy.data.objects.remove(obj,do_unlink=True)

plate(-.1,-1.5,-pi/2,'WORKSHOP')
plate(.1,-1.5,pi/2,'STUDY')
plate(-3.5,-.1,pi,'STUDIO')
plate(-3.5,.1,0,'STUDY')
