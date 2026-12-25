"""Run from the project root with Blender 4.3.2:
blender -b Design/Warden/Hunter.blend -P tools/tripo_blend.py -- OUTPUT_DIR
Uses the SW01 rendering triangles so seams can run through Blender n-gons.
The original hierarchy, object pivots and animation data remain unchanged.
"""
import bpy
from pathlib import Path
import struct, sys, hashlib
import numpy as np

root = Path('Assets/TankiIntegration/Runtime/Resources').resolve()
model = Path(bpy.data.filepath).stem
out = Path(sys.argv[sys.argv.index('--')+1]).resolve()
out.mkdir(exist_ok=True,parents=True)
target = out/(model+'-Tripo.blend')
prefix = 'Tripo'+model
raw = (root/('Warden'+model+'.bytes')).read_bytes()
side = (root/(prefix+'.bytes')).read_bytes()
assert raw[:4]==b'SW01' and side[:36]==b'UV01'+hashlib.sha256(raw).digest()
color, surface = [bpy.data.images.load(str(root/(prefix+k+'.png'))) for k in ('Color','Surface')]
surface.colorspace_settings.name = 'Non-Color'
surface.alpha_mode = 'CHANNEL_PACKED'
for image in (color,surface):
    image.pack()


def install(mat, slot):
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    wire = mat.node_tree.links.new
    def node(kind,x,y):
        n = nodes.new('ShaderNode'+kind)
        n.location = (x,y)
        return n
    bsdf = nodes.get('Principled BSDF')
    pigment = node('TexImage',-1080,500)
    pigment.image = color
    packed = node('TexImage',-1080,140)
    packed.image = surface
    tint = node('MixRGB',-635,500)
    tint.inputs[0].default_value = .76 if slot<2 else .38
    tint.inputs[1].default_value = mat.diffuse_color
    wire(pigment.outputs[0],tint.inputs[2])
    wire(tint.outputs[0],bsdf.inputs['Base Color'])
    split = node('SeparateColor',-740,90)
    wire(packed.outputs[0],split.inputs[0])
    wire(split.outputs[2],bsdf.inputs['Roughness'])
    wire(packed.outputs[1],bsdf.inputs['Metallic'])
    normal = node('CombineColor',-550,-205)
    wire(split.outputs[0],normal.inputs[0])
    wire(split.outputs[1],normal.inputs[1])
    normal.inputs[2].default_value = 1
    bump = node('NormalMap',-350,-210)
    bump.inputs[0].default_value = .72
    wire(normal.outputs[0],bump.inputs[1])
    wire(bump.outputs[0],bsdf.inputs['Normal'])


a,b = 4,36
for name in ('Hull','Turret','Barrel','Wheel','Link','Hatch','Swing arm'):
    mesh = bpy.data.meshes[name]
    n,k = struct.unpack_from('<II',raw,a)
    a += 8
    v = np.frombuffer(raw,'6<f4,u1',n,a)
    a += 25*n
    src = np.frombuffer(raw,'<u2',k,a)
    a += 2*k
    count, = struct.unpack_from('<I',side,b)
    b += 4
    ids = np.frombuffer(side,'<u2',count,b)
    b += 2*count
    uv = np.frombuffer(side,'<f4',2*count,b).reshape(-1,2)
    b += 8*count
    idx = np.frombuffer(side,'<u2',k,b)
    b += 2*k
    assert np.array_equal(ids[idx],src)
    # Convert Unity winding back to Blender and weld on position only.
    pts, indices = np.unique(v['f0'][:,[0,2,1]],axis=0,return_inverse=True)
    faces = indices.reshape(-1)[src].reshape(-1,3)[:,::-1]
    if name == 'Hull':
        for i in range(6): install(mesh.materials[i],i)
    mesh.clear_geometry()
    mesh.from_pydata(pts.tolist(),[],faces.tolist())
    mesh.update()
    mesh.polygons.foreach_set('material_index',v['f1'][src[::3]].astype(np.int32))
    layer = mesh.uv_layers.new(name='Tripo')
    layer.data.foreach_set('uv',uv[idx.reshape(-1,3)[:,::-1]].flatten())
    assert len(mesh.polygons)==k//3
assert a==len(raw) and b==len(side)
bpy.context.scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(target),compress=True)
