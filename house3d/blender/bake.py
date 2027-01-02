def light(kind,point,energy,rgb):
    data=bpy.data.lights.new(kind,kind)
    data.energy=energy
    data.color=rgb
    o=bpy.data.objects.new(kind,data)
    scene.collection.objects.link(o)
    o.location=fit @ xyz(point)
    return o

def bake():
    # One temporary mesh lets Cycles trace one scene for the entire atlas.
    # Preserve polygon order when distributing UV loops back to clickable parts.
    bpy.context.view_layer.update()
    groups["beams"][-1].hide_render=True
    objects=[o for batch in groups.values() for o in batch if o['paint']]
    vertices,faces,indices,unwrap=[],[],[],[]
    # Allocate more texels per metre to objects seen within arm's reach.
    density={'study:badge':4,'study:journal':3.5,'study:desk':2.2,'study:chair':1.45,'garden':.42,'ceiling':.48,'study:trim':.94,'returns':.48,'study:notes':.72}
    palette=list(materials.values())
    for o in objects:
        mesh=o.data
        k=len(vertices)
        vertices.extend(o.matrix_world @ v.co for v in mesh.vertices)
        scale=density.get(o.name.split('.')[0],1)
        if o["color"]==cream and max(o.dimensions)>1.6 and not o.name.startswith(("ceiling","returns")):
            scale=1.68
        unwrap.extend(o.matrix_world @ (v.co*scale) for v in mesh.vertices)
        faces.extend(tuple(k+j for j in p.vertices) for p in mesh.polygons)
        indices.extend([palette.index(mesh.materials[0])]*len(mesh.polygons))
        o.hide_render=True
    combined=bpy.data.meshes.new('window bay')
    combined.from_pydata(unwrap,[],faces)
    combined.update()
    combined.polygons.foreach_set('use_smooth',[p.use_smooth for o in objects for p in o.data.polygons])
    atlas=bpy.data.objects.new('window bay',combined)
    scene.collection.objects.link(atlas)
    for m in palette:
        combined.materials.append(m)
    combined.polygons.foreach_set('material_index',indices)
    atlas.select_set(True)
    bpy.context.view_layer.objects.active=atlas
    combined.uv_layers.new(name="Light")
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.22,island_margin=.00165,margin_method='ADD')
    bpy.ops.object.mode_set(mode='OBJECT')
    for v,p in zip(combined.vertices,vertices,strict=True):
        v.co=p
    combined.update()
    start=0
    combined.uv_layers.new(name="Swatch")
    combined.uv_layers.active_index=0
    combined.uv_layers[0].active_render=True
    uv=combined.uv_layers[0].data
    swatches=combined.uv_layers[1].data
    for o in objects:
        layer=o.data.uv_layers.new(name="Light")
        o.data.uv_layers.active_index=1
        for i in range(len(o.data.loops)):
            layer.data[i].uv=uv[start+i].uv
            swatches[start+i].uv=o.data.uv_layers[0].data[i].uv
        start+=len(o.data.loops)
    assert start==len(uv)
    scene.render.engine='CYCLES'
    scene.cycles.samples=48
    scene.cycles.max_bounces=3
    scene.cycles.diffuse_bounces=2
    scene.cycles.seed=17
    world=scene.world=bpy.data.worlds.new('cream skylight')
    world.color=(.84,.77,.68)
    sun=light('SUN',(-2,-6,5),7.05,(1,.82,.55))
    sun.rotation_euler=xyz((.408,1,-.775)).to_track_quat('-Z','Y').to_euler()
    sun.data.angle=.043
    sky=light('AREA',(-2.9,-5.7,2.28),146,(1,.91,.73))
    sky.data.size=2.2
    sky.rotation_euler=xyz((0,1,-.46)).to_track_quat('-Z','Y').to_euler()
    fill=light('AREA',(-1.15,-1.34,2.63),195,(1,.89,.77))
    fill.data.size=4.2
    fill.rotation_euler=xyz((-.75,-.67,-.58)).to_track_quat('-Z','Y').to_euler()
    lamp=light('POINT',(-3.39,-4.35,1.285),5.6,(1,.63,.2))
    lamp.data.shadow_soft_size=.08
    image=bpy.data.images.new('paint',width=2048,height=2048,alpha=False,float_buffer=True)
    for m in palette:
        tree=m.node_tree
        target=tree.nodes.new('ShaderNodeTexImage')
        target.image=image
        tree.nodes.active=target
    # Keep irradiance independent of finish so all directions have the same test.
    for name,passes in [('light',{'DIRECT','INDIRECT'}),('paint',{'COLOR'})]:
        if name=='paint':
            scene.cycles.samples=1
        bpy.ops.object.bake(type='DIFFUSE',uv_layer='Light',pass_filter=passes,margin=4,margin_type='EXTEND',use_clear=True)
        if name=='light':
            import numpy as np
            pixels=np.empty(len(image.pixels),dtype=np.float32)
            image.pixels.foreach_get(pixels)
            pixels.reshape((-1,4))[:,:3]*=.25
            image.pixels.foreach_set(pixels)
        image.filepath_raw=str(cache/(name+'.png'))
        image.file_format='PNG'
        image.save()
