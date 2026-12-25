"""Render transparent equipment layers from Steel Warden Unity prefabs.

Run from the repository root in a fresh Blender 4.3 background process.
All layers: blender -b --python-exit-code 1 -P tools/render-garage.py
Subset: append -- /tmp/preview Wasp Smoky
"""

import bpy, mathutils as m, numpy as np, re, json, math, sys
from pathlib import Path
D = Path('Assets/TankiIntegration/Generated')
assets = {}
for p in D.rglob('*.meta'):
    if p.name.endswith(('.asset.meta', '.mat.meta')):
        assets[re.search('guid: (\\w+)', p.read_text())[1]] = p.with_suffix('')

def grab(rx, s):
    return re.search(rx, s)[1]

def vec(k, s):
    return [float(i) for i in re.findall(': ([^,}]+)', grab(k + ': (\\{.*\\})', s))]
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = 'CYCLES'
s.cycles.samples = 12
s.cycles.max_bounces = 3
s.cycles.use_denoising = False
s.render.film_transparent = True
s.render.image_settings.file_format = 'WEBP'
s.render.image_settings.color_mode = 'RGBA'
s.render.image_settings.quality = 94
s.render.resolution_x = 800
s.render.resolution_y = 500
s.render.resolution_percentage = 100
s.world = bpy.data.worlds.new('sky')
s.world.color = (0.1, 0.16, 0.2)
s.view_settings.view_transform = 'AgX'
s.view_settings.look = 'AgX - High Contrast'
V = m.Vector

def face(obj, d):
    obj.rotation_euler = (-V(d)).to_track_quat('-Z', 'Y').to_euler()
for d, e, size, col in [((2, -4, 7), 750, 4, (1, 0.93, 0.84)), ((-5, 3, 3), 1500, 4, (0.28, 0.76, 1)), ((6, 4, 2), 1050, 3, (1, 0.5, 0.17)), ((4, -5, 1), 280, 4, (0.74, 0.86, 1))]:
    bpy.ops.object.light_add(type='AREA', location=d)
    l = bpy.context.object
    l.data.energy = e * 0.42
    l.data.size = size
    l.data.color = col
    face(l, d)
bpy.ops.object.camera_add()
cam = bpy.context.object
s.camera = cam
cam.data.type = 'ORTHO'
cache = {}
mats = {}

def mesh(id, g):
    k = (id, g)
    if k in cache:
        return cache[k]
    if g in assets:
        raw = assets[g].read_text()
        count = int(grab('m_VertexCount: (\\d+)', raw))
        v = np.frombuffer(bytes.fromhex(grab('_typelessdata: (\\w+)', raw)), dtype='<f4').reshape(count, -1)[:, :3]
        ids = np.frombuffer(bytes.fromhex(grab('m_IndexBuffer: (\\w+)', raw)), dtype='<u4' if 'm_IndexFormat: 1' in raw else '<u2').reshape(-1, 3)
        a = bpy.data.meshes.new('part')
        a.from_pydata(v.tolist(), [], ids.tolist())
        a.update()
    else:
        if id == '10206':
            bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.5, depth=2)
        elif id == '10207':
            bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.5)
        else:
            bpy.ops.mesh.primitive_cube_add(size=1)
        obj = bpy.context.object
        a = obj.data
        a.transform(m.Matrix.Rotation(math.pi / 2, 4, 'X'))
        bpy.data.objects.remove(obj, do_unlink=True)
    a.materials.append(None)
    cache[k] = a
    return a

def mat(g):
    key = assets[g].stem.lower() if g in assets else g
    if key in mats:
        return mats[key]
    color = {'rubber': (0.016, 0.019, 0.021), 'bolt': (0.37, 0.36, 0.32), 'dark': (0.025, 0.033, 0.042), 'rim': (0.11, 0.126, 0.13)}.get(key, (0.14, 0.169, 0.157))
    if re.search('amber|identification', key):
        color = (1, 0.31, 0.035)
    if re.search('machined|exposed', key):
        color = (0.39, 0.5, 0.55)
    if re.search('recess|track', key):
        color = (0.055, 0.067, 0.087)
    b = bpy.data.materials.new(key)
    b.use_nodes = True
    n = b.node_tree.nodes.get('Principled BSDF')
    n.inputs['Base Color'].default_value = (*color, 1)
    n.inputs['Metallic'].default_value = 0.62
    n.inputs['Roughness'].default_value = 0.36
    if 'optic' in key:
        n.inputs['Emission Color'].default_value = (0.02, 0.8, 1, 1)
        n.inputs['Emission Strength'].default_value = 3
    if 'optic' not in key:
        tree = b.node_tree

        def node(kind):
            return tree.nodes.new('ShaderNode' + kind)
        link = tree.links.new
        coord = node('TexCoord')
        noise = node('TexNoise')
        noise.inputs['Scale'].default_value = 28
        noise.inputs['Detail'].default_value = 5
        link(coord.outputs['Object'], noise.inputs['Vector'])
        rough = node('Bump')
        rough.inputs['Strength'].default_value = 0.29
        rough.inputs['Distance'].default_value = 0.024
        link(noise.outputs['Fac'], rough.inputs['Height'])
        link(rough.outputs[0], n.inputs['Normal'])
        link(noise.outputs['Fac'], n.inputs['Roughness'])
        broad = node('TexNoise')
        broad.inputs['Scale'].default_value = 1.85
        broad.inputs['Detail'].default_value = 3
        link(coord.outputs['Object'], broad.inputs['Vector'])
        ramp = node('ValToRGB')
        r = ramp.color_ramp
        r.interpolation = 'EASE'
        r.elements[0].position = 0.445
        r.elements[1].position = 0.56
        r.elements[0].color = (*[v * 0.22 for v in color], 1)
        r.elements[1].color = (*color, 1)
        r.elements.new(0.49).color = (*[v * 0.76 for v in color], 1)
        link(broad.outputs['Fac'], ramp.inputs[0])
        mix = node('MixRGB')
        mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 0.68
        link(ramp.outputs[0], mix.inputs[1])
        link(noise.outputs['Fac'], mix.inputs[2])
        link(mix.outputs[0], n.inputs['Base Color'])
    mats[key] = b
    return b

def detail(o, tag):
    if tag not in ('Road wheel', 'Segmented skirt', 'Track shoe', 'Layered turret cheek', 'Cannon barrel', 'Wedge turret', 'Sloped upper glacis'):
        return

    def piece(shape, pos, scale, material):
        a = bpy.data.objects.new('kit', mesh(shape, 'builtin'))
        s.collection.objects.link(a)
        obs.append(a)
        a.matrix_world = o.matrix_world @ m.Matrix.Translation(V(pos)) @ m.Matrix.Diagonal(V((*scale, 1)))
        a.material_slots[0].link = 'OBJECT'
        a.material_slots[0].material = mat(material)
    if tag == 'Road wheel':
        sign = -1 if o.matrix_world.translation.x > 0 else 1
        for r, y, material in [(0.88, 1.02, 'rubber'), (0.79, 1.045, 'rim'), (0.63, 1.07, 'dark'), (0.39, 1.12, 'rim'), (0.24, 1.17, 'bolt')]:
            piece('10206', (0, y * sign, 0), (r, 0.028, r), material)
        for i in range(10):
            a = i * 0.628319
            piece('10206', (0.244 * math.cos(a), 1.12 * sign, 0.244 * math.sin(a)), (0.056, 0.034, 0.056), 'bolt')
    if tag == 'Segmented skirt':
        sign = 1 if o.matrix_world.translation.x > 0 else -1
        piece('box', (0.501 * sign, 0, 0), (0.04, 0.78, 0.89), 'dark')
        piece('box', (0.53 * sign, 0.02, 0), (0.05, 0.67, 0.79), 'armor')
        for z in [-0.32, 0.32]:
            for y in [-0.2, 0.2]:
                piece('box', (0.56 * sign, y, z), (0.034, 0.09, 0.042), 'bolt')
        piece('box', (0, 0.49, 0), (0.75, 0.08, 0.74), 'dark')
        for z in [-0.26, 0, 0.26]:
            piece('box', (0, 0.54, z), (0.69, 0.09, 0.22), 'rim')
    if tag == 'Track shoe':
        piece('box', (0, 0.49, 0), (0.78, 0.21, 0.7), 'rubber')
        piece('box', (0, 0.54, 0.29), (0.92, 0.25, 0.09), 'rim')
    if tag == 'Cannon barrel':
        for y in [-0.77, -0.45, 0.42, 0.75]:
            piece('10206', (0, y, 0), (1.11, 0.022, 1.11), 'rim')
def render_module(name, hull, output_path):
    # The first two Blender sources contain a complete loadout. Split them
    # at the bearing so that CSS can compose any of the 143 pairs.
    directory = Path('Design/Warden')
    source = {'Twins':'Hunter','Smoky':'Titan'}.get(name,name)
    path = directory / (source+'.blend')
    if not path.exists():
        path = directory/'Modules'/(source+'.blend')
    if not path.exists():
        return False
    types = ('Hull','Wheel','Link','Swing arm') if hull else ('Turret','Barrel','Hatch')
    with bpy.data.libraries.load(str(path.resolve())) as (src, dst):
        dst.objects = [o for o in src.objects if o.split('.')[0] in types]
    objects = list(dst.objects)
    anchor = next(o for o in objects if o.name.split('.')[0]==types[0])
    anchor.parent = None
    anchor.location = (0,0,0)
    for obj in objects:
        s.collection.objects.link(obj)
    s.frame_set(1)
    if hull:
        offset = V((0,anchor.get('mount_y',-.2 if name=='Titan' else -.15),
                      anchor.get('mount_z',1.36 if name=='Titan' else 1.62)))
    else:
        offset = V((0,0,0))
    direction = V((-8,8,3.1))
    face(cam,direction)
    cam.location = offset + direction - cam.rotation_euler.to_matrix() @ V((0,.32,0))
    cam.data.ortho_scale = 7.35
    s.render.filepath = output_path
    bpy.ops.render.render(write_still=True)
    for obj in objects:
        bpy.data.objects.remove(obj,do_unlink=True)
    return True


args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
output = Path(args[0] if args else 'Assets/WebGLTemplates/TankiGarage/media/parts').resolve()
output.mkdir(parents=True, exist_ok=True)
rules = json.loads(Path('tests/fixtures/arena-rules.json').read_text())
for part in sorted(rules['hulls'] + rules['weapons'], key=lambda x: x['name'] not in ['Wasp', 'Hunter', 'Smoky', 'Twins']):
    name = part['name']
    out = str(output / (name.replace(' ', '-') + '.webp'))
    if args[1:] and name not in args[1:]:
        continue
    if render_module(name,part in rules['hulls'],out):
        continue
    src = (D / 'GarageParts/Resources/GarageParts' / (name + '.prefab')).read_text()
    tags = {}
    tr = {}
    bygo = {}
    models = {}
    mount = None
    fin = {}
    obs = []
    for entry in src.split('--- !u!')[1:]:
        kind, idx = entry.splitlines()[0].split(' &')
        if kind == '1':
            tags[idx] = grab('m_Name: (.*)', entry)
        if kind == '1' and 'm_Name: mount' in entry:
            mount = idx
        if kind not in ('4', '33', '23'):
            continue
        go = grab('m_GameObject: \\{fileID: (\\d+)', entry)
        if kind == '4':
            x, y, z, w = vec('m_LocalRotation', entry)
            tr[idx] = (grab('m_Father: \\{fileID: (\\d+)', entry), m.Matrix.LocRotScale(V(vec('m_LocalPosition', entry)), m.Quaternion((w, x, y, z)), V(vec('m_LocalScale', entry))))
            bygo[go] = idx
        if kind == '33':
            models[go] = re.search('m_Mesh: \\{fileID: (\\d+), guid: (\\w+)', entry).groups()
        if kind == '23':
            fin[go] = grab('m_Materials:\\s+- \\{fileID: \\d+, guid: (\\w+)', entry)

    def transform(i):
        if i == '0':
            return m.Matrix.Rotation(math.pi / 2, 4, 'X')
        parent, local = tr[i]
        return transform(parent) @ local
    for go, k in models.items():
        o = bpy.data.objects.new('p', mesh(*k))
        s.collection.objects.link(o)
        o.matrix_world = transform(bygo[go])
        o.material_slots[0].link = 'OBJECT'
        o.material_slots[0].material = mat(fin[go])
        obs.append(o)
        detail(o, tags[go])
    bpy.context.view_layer.update()
    direction = V((8, -8, 3.1))
    face(cam, direction)
    rot = cam.rotation_euler.to_matrix()
    points = np.array([rot.transposed() @ (o.matrix_world @ V(x)) for o in obs for x in o.bound_box])
    lo, hi = (points.min(axis=0), points.max(axis=0))
    size = hi - lo
    # Register every hull and weapon at the same turret pivot for CSS layering.
    center = transform(bygo[mount]).translation if mount else V((0, 0, 0))
    cam.location = center + direction - rot @ V((0, 0.32, 0))
    cam.data.ortho_scale = 7.35
    print(name, mount is not None, (lo - rot.transposed() @ center).round(2), (hi - rot.transposed() @ center).round(2))
    s.render.filepath = out
    bpy.ops.render.render(write_still=True)
    for o in obs:
        bpy.data.objects.remove(o, do_unlink=True)
