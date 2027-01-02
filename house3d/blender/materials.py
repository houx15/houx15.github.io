# UVs for the painted sheet are independent of the Cycles light atlas.
sheet=bpy.data.images.load(str(root/'art/paint.jpg'))
def surface(o,c):
    mesh=o.data
    bounds=[(min(v.co[i] for v in mesh.vertices),max(v.co[i] for v in mesh.vertices)) for i in range(3)]
    lengths=[b-a for a,b in bounds]
    woodtones={wood,dark,oak,edge,ink,'bd8653','c08b5c','c49060','d09c6a'}
    pattern=None
    if c in woodtones:
        pattern='timber'
    elif c==cream and max(lengths)>1.62 and group!='ceiling':
        pattern='paper'
    elif c in ('f1cd96','e9c58a','edcb93','d3a975','e2bc84'):
        pattern='cloth'
    elif c=='c78760':
        pattern='rug'
    if group in ('study:desk','study:chair','study:news') and c==wood:
        c='b08357'
    if group in ('ceiling','study:trim','study:') and c==wood:
        c='724a32'
    coords=mesh.uv_layers.new(name='Swatch')
    if pattern:
        for face in mesh.polygons:
            axis=max(range(3),key=lambda j:abs(face.normal[j]))
            i,j=sorted((k for k in range(3) if k!=axis),key=lambda k:-lengths[k])
            for k in face.loop_indices:
                vertex=mesh.vertices[mesh.loops[k].vertex_index].co
                u=(vertex[i]-bounds[i][0])/max(.00001,lengths[i])
                v=(vertex[j]-bounds[j][0])/max(.00001,lengths[j])
                if pattern=='paper':
                    point=o.rotation_euler.to_matrix() @ vertex+o.location
                    u=(point.x+point.y)/2.18
                    v=point.z/1.84
                if pattern=='timber':
                    v=.24+(v-.5)*min(.45,lengths[j]*.7)
                    if lengths[j]<.5:v+=(o.location.x*.2+o.location.y*.31)% .43
                coords.data[k].uv=(u,v)
    key=(c,pattern)
    if key not in materials:
        m=materials[key]=bpy.data.materials.new(c)
        m.use_nodes=True
        nt=m.node_tree
        shader=nt.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value=(*linear(c),1)
        if pattern:
            # Repeat the printed motif in room space. Keep a gutter between swatches.
            uv=nt.nodes.new('ShaderNodeUVMap')
            uv.uv_map='Swatch'
            vector=uv.outputs[0]
            if pattern=='paper':
                wrap=nt.nodes.new('ShaderNodeVectorMath')
                wrap.operation='FRACTION'
                nt.links.new(vector,wrap.inputs[0])
                vector=wrap.outputs[0]
            transform=nt.nodes.new('ShaderNodeVectorMath')
            transform.operation='MULTIPLY_ADD'
            transform.inputs[1].default_value=(.49,.49,1)
            transform.inputs[2].default_value=(.505 if pattern in ('timber','cloth') else .005,.505 if pattern in ('timber','paper') else .005,0)
            nt.links.new(vector,transform.inputs[0])
            tex=nt.nodes.new('ShaderNodeTexImage')
            tex.image=sheet
            nt.links.new(transform.outputs[0],tex.inputs[0])
            mix=nt.nodes.new('ShaderNodeMixRGB')
            mix.inputs[0].default_value={'timber':.29,'paper':.65,'cloth':.72,'rug':1}[pattern]
            mix.inputs[1].default_value=(*linear(c),1)
            nt.links.new(tex.outputs[0],mix.inputs[2])
            nt.links.new(mix.outputs[0],shader.inputs['Base Color'])
    mesh.materials.append(materials[key])
