"""blender -b --python-exit-code 1 -P tools/assemble_warden.py -- /tmp/kit H06 T06"""
from pathlib import Path
import json
import sys
import bpy
from mathutils import Vector

directory=Path('Design/Warden').resolve()
rules=json.loads(Path('tests/fixtures/arena-rules.json').read_text())
hulls={i['name'] for i in rules['hulls']}
guns={i['name'] for i in rules['weapons']}


def source(part):
    name={'Twins':'Hunter','Smoky':'Titan'}.get(part,part)
    folder=directory if name in ('Hunter','Titan') else directory/'Modules'
    return str(folder/(name+'.blend'))


def assemble(hull,gun,out):
    assert hull in hulls and gun in guns
    bpy.ops.wm.open_mainfile(filepath=source(hull),load_ui=False)
    scene=bpy.context.scene
    scene.frame_set(1)
    root=bpy.data.objects['Hull']
    if 'Turret' in scene.objects:
        for obj in list(scene.objects['Turret'].children_recursive)+[scene.objects['Turret']]:
            bpy.data.objects.remove(obj,do_unlink=True)
    with bpy.data.libraries.load(source(gun)) as (src,dst):
        dst.objects=[name for name in src.objects if name.split('.')[0] in ('Turret','Barrel','Hatch')]
    for obj in dst.objects:
        scene.collection.objects.link(obj)
    turret=next(obj for obj in dst.objects if obj.name.split('.')[0]=='Turret')
    turret.parent=root
    turret.location=(0,root.get('mount_y',-.2 if hull=='Titan' else -.15),
                     root.get('mount_z',1.36 if hull=='Titan' else 1.62))
    pivot=Vector((0,.38,1.26))
    cam=scene.camera
    cam.location=(-9.7,7.7,5.4)
    cam.rotation_euler=(pivot-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=54 if gun in ('Railgun','T03') else 61
    scene.render.resolution_percentage=67
    scene.cycles.samples=12
    scene.cycles.max_bounces=3
    output=out/(hull+'-'+gun.replace(' ','-'))
    scene.render.filepath=str(output.with_suffix('.png'))
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(output.with_suffix('.blend')),compress=True)
    bpy.ops.render.render(write_still=True)


args=sys.argv[sys.argv.index('--')+1:]
out=Path(args[0]).resolve()
out.mkdir(parents=True,exist_ok=True)
if len(args)==3:
    assemble(args[1],args[2],out)
elif len(args)==1:
    for pair in [('Wasp','Firebird'),('Dictator','Railgun'),('Hornet','Twins'),
                 ('Viking','M65 Vulcan'),('Mammoth','Smoky'),('Titan','T06')]:
        assemble(*pair,out)
    for i in range(1,7):
        assemble('H%02d'%i,'T%02d'%i,out)
else:
    raise ValueError('Expected an output folder and optional hull and weapon names')
