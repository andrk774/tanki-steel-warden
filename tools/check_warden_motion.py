"""blender -b Design/Warden/Hunter.blend --python-exit-code 1 -P tools/check_warden_motion.py"""
import bpy
from mathutils import Vector


def group(name):
    return [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.data.name == name]


scene = bpy.context.scene
wheels, arms, links = map(group, ('Wheel', 'Swing arm', 'Link'))
assert len(wheels) == len(arms) == 12
base = group('Hull')[0]
radius = base.get('radius', .335)
if 'radius' in base:
    assert 90 <= len(links) <= 110
else:
    assert len(links) in (98, 102)
    assert len(group('Barrel')) == (2 if len(links) == 98 else 1)
scene.frame_set(1)
pins = [arm.matrix_world @ Vector((0, 1, 0)) for arm in arms]
previous = [pad.location.copy() for pad in links]
distance = [0.0] * len(links)
peak = 0
for frame in range(1, 98):
    scene.frame_set(frame)
    for arm, pin in zip(arms, pins):
        assert ((arm.matrix_world @ Vector((0, 1, 0))) - pin).length < .0001
        assert any(abs(arm.location.z - w.location.z) < .0001 and
                   abs(arm.location.y - w.location.y) < .0001 and
                   arm.location.x * w.location.x > 0 for w in wheels)
    peak = max(peak, max(wheel.location.z - (.205 + radius) for wheel in wheels))
    assert min(p.location.z for p in links) > .1099
    for i, pad in enumerate(links):
        step = (pad.location - previous[i]).length
        if frame > 1:
            assert .04 < step < .09, (frame, pad.name, step)
        distance[i] += step
        previous[i] = pad.location.copy()
assert peak > .10
for wheel in wheels:
    travel = -wheel.rotation_euler.x * radius
    expected = 4.76 if wheel.location.x < 0 else 6.44
    assert abs(travel - expected) < .0001
    for pad, path in zip(links, distance):
        if pad.location.x * wheel.location.x > 0:
            # Deflection adds a small distance on the lower run.
            assert abs(path - travel) < .01 * travel, (pad.name, path, travel)
print('PASS', bpy.data.filepath, len(links), 'links, 97 frames, peak lift', round(peak, 3))
