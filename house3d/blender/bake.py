def light(kind,point,energy,rgb):
    data=bpy.data.lights.new(kind,kind)
    data.energy=energy
    data.color=rgb
    o=bpy.data.objects.new(kind,data)
    scene.collection.objects.link(o)
    o.location=xyz(point)
    return o

def bake():
    # One temporary mesh lets Cycles trace one scene for the entire atlas.
    # Preserve polygon order when distributing UV loops back to clickable parts.
    bpy.context.view_layer.update()
    groups["beams"][-1].hide_render=True
    objects=[o for batch in groups.values() for o in batch if o['paint']]
    vertices,faces,indices,unwrap=[],[],[],[]
    # Allocate more texels per metre to objects seen within arm's reach.
    density={'study:badge':4,'study:journal':3.5,'study:desk':2.2,'study:chair':1.45,'garden':.55}
    palette=list(materials.values())
    for o in objects:
        mesh=o.data
        k=len(vertices)
        vertices.extend(o.matrix_world @ v.co for v in mesh.vertices)
        scale=density.get(o.name.split('.')[0],1)
        unwrap.extend(o.matrix_world @ (v.co*scale) for v in mesh.vertices)
        faces.extend(tuple(k+j for j in p.vertices) for p in mesh.polygons)
        indices.extend([palette.index(mesh.materials[0])]*len(mesh.polygons))
        o.hide_render=True
    combined=bpy.data.meshes.new('window bay')
    combined.from_pydata(unwrap,[],faces)
    combined.update()
    atlas=bpy.data.objects.new('window bay',combined)
    scene.collection.objects.link(atlas)
    for m in palette:
        combined.materials.append(m)
    combined.polygons.foreach_set('material_index',indices)
    atlas.select_set(True)
    bpy.context.view_layer.objects.active=atlas
    combined.uv_layers.new()
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.22,island_margin=.00165,margin_method='ADD')
    bpy.ops.object.mode_set(mode='OBJECT')
    for v,p in zip(combined.vertices,vertices,strict=True):
        v.co=p
    combined.update()
    start=0
    uv=combined.uv_layers.active.data
    for o in objects:
        layer=o.data.uv_layers.new()
        for i in range(len(o.data.loops)):
            layer.data[i].uv=uv[start+i].uv
        start+=len(o.data.loops)
    assert start==len(uv)
    scene.render.engine='CYCLES'
    scene.cycles.samples=48
    scene.cycles.max_bounces=3
    scene.cycles.diffuse_bounces=2
    scene.cycles.seed=17
    world=scene.world=bpy.data.worlds.new('cream skylight')
    world.color=(.84,.77,.68)
    sun=light('SUN',(-2,-6,5),3.9,(1,.82,.55))
    sun.rotation_euler=xyz((-.44,1,-.84)).to_track_quat('-Z','Y').to_euler()
    sun.data.angle=.074
    sky=light('AREA',(-2.9,-5.7,2.28),148,(1,.91,.73))
    sky.data.size=2.2
    sky.rotation_euler=xyz((0,1,-.46)).to_track_quat('-Z','Y').to_euler()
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
        bpy.ops.object.bake(type='DIFFUSE',pass_filter=passes,margin=4,margin_type='EXTEND',use_clear=True)
        if name=='light':
            import numpy as np
            pixels=np.empty(len(image.pixels),dtype=np.float32)
            image.pixels.foreach_get(pixels)
            pixels.reshape((-1,4))[:,:3]*=.25
            image.pixels.foreach_set(pixels)
        image.filepath_raw=str(cache/(name+'.png'))
        image.file_format='PNG'
        image.save()
