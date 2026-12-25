"""Blender background check for interference between exported hulls and guns.
Run from repository root with blender -b --python-exit-code 1 -P tools/check_warden_fit.py
"""
from pathlib import Path
import json
import sys
import re
import struct
from math import pi, radians, cos, sin
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

base=Path('Assets/TankiIntegration')
rules=json.loads(Path('tests/fixtures/arena-rules.json').read_text())
hulls={}
guns={}


def read_mesh(f):
    count,size=struct.unpack('<II',f.read(8))
    vertices=[Vector((x,z,y)) for x,y,z in struct.iter_unpack('<3f13x',f.read(count*25))]
    return vertices,list(struct.iter_unpack('<3H',f.read(size*2)))


def tree(parts,limit):
    points,faces=[],[]
    for (verts,tris),matrix in parts:
        index=len(points)
        points.extend(matrix@v for v in verts)
        faces.extend((a+index,b+index,c+index) for a,b,c in tris
                     if any(points[index+i].z<=limit for i in (a,b,c)))
    return BVHTree.FromPolygons(points,faces,all_triangles=True)


for item in rules['hulls']+rules['weapons']:
    name=item['name']
    if name in ('Smoky','Twins'):
        continue
    with (base/'Runtime/Resources'/('Warden'+name+'.bytes')).open('rb') as f:
        version=f.read(4)
        if version in (b'SW01',b'SW02'):
            shell=read_mesh(f)
            prefab=(base/'Generated/GarageParts/Resources/GarageParts'/(name+'.prefab')).read_text()
            h,z=map(float,re.search(r'm_Name: mount_point\n.*?m_LocalPosition: .x: 0, y: (.*?), z: (.*?)\}',prefab,re.S).groups())
            hulls[name]=tree([(shell,Matrix.Translation((0,-z,-h)))],10)
        if version==b'SW01':
            key,count,height=('Smoky',1,.53) if name=='Titan' else ('Twins',2,.48)
        elif version==b'SW03':
            key,count,height=name,f.read(1)[0],.48
            f.read(4)
        else:
            continue
        guns[key]=(read_mesh(f),read_mesh(f),count,height)

assert len(hulls)==13 and len(guns)==11
output=base/'Runtime/Resources/WardenClearance.json'
bake='--bake' in sys.argv
if bake:
    limits={name:{key:0 for key in guns} for name in hulls}
else:
    rows=json.loads(output.read_text())['pairs']
    limits={h:{entry['weapon']:entry['degrees'] for entry in rows if entry['body']==h} for h in hulls}
    assert len(rows)==143 and all(set(row)==set(guns) for row in limits.values())
collisions=set()
checks=0
for key,(tower,barrel,count,height) in guns.items():
    blocked=set()
    samples=(0,2,4,6,8,10,12) if bake else sorted({0,-22}|{row[key] for row in limits.values()})
    for tilt in samples:
        active=[name for name in hulls if (name not in blocked if bake else tilt<=0 or tilt==limits[name][key])]
        if not active: continue
        pivot=Vector((0,.72,height))
        pitch=Matrix.Translation(pivot) @ Matrix.Rotation(-radians(tilt),4,'X') @ Matrix.Translation(-pivot)
        parts=[]
        for j in range(count):
            x,z=0,height
            if count==2:
                x=(j*2-1)*.32
            if count==6:
                # Include the lowest position between the rest positions.
                x=.2*cos(j*pi/3+pi/6)
                z+=.2*sin(j*pi/3+pi/6)
            parts.append((barrel,pitch@Matrix.Translation((x,0,z))))
        if tilt==0:
            verts,tris=tower
            armor=[tri for tri in tris if min(verts[i].z for i in tri)>.12]
            parts.append(((verts,armor),Matrix.Identity(4)))
        # Only the lowest surfaces can reach the deck. Cull once before yaw sampling.
        low=[]
        for (verts,tris),mat in parts:
            pts=[mat@v for v in verts]
            faces=[t for t in tris if min(pts[i].z for i in t)<.15]
            if not faces: continue
            remap={v:k for k,v in enumerate(sorted({i for t in faces for i in t}))}
            low.append(([pts[i] for i in remap],[tuple(remap[i] for i in t) for t in faces]))
        for yaw in range(0,360,5):
            rotate=Matrix.Rotation(radians(yaw),4,'Z')
            swept=tree([(mesh,rotate) for mesh in low],.15) if low else None
            for name in active:
                checks+=1
                if swept and hulls[name].overlap(swept):
                    if bake and tilt>0:
                        blocked.add(name)
                    else:
                        collisions.add((name,key,tilt,yaw))
        if bake:
            for name in active:
                if name not in blocked: limits[name][key]=tilt
    print('Checked',key,flush=True)
print('Checked',len(hulls)*len(guns),'pairs,',checks,'poses,',len(collisions),'overlaps')
assert not collisions,sorted(collisions)[:5]
if bake:
    rows=[dict(body=h,weapon=g,degrees=d) for h,row in limits.items() for g,d in row.items()]
    assert min(r['degrees'] for r in rows)>0
    output.write_text(json.dumps(dict(pairs=rows),indent=2)+'\n')
