"""blender -b -t 4 -P tools/warden_chassis.py -- /tmp/warden
Metres. +Y forward in Blender; convert to Unity +Z when serializing.
"""
import bpy
import bmesh
from math import sin, cos, pi, atan2
from mathutils import Vector, Euler
from pathlib import Path
import struct
import sys

assets = Path(__file__).resolve().parents[1]/'Assets/TankiIntegration/Runtime/Resources'
tau = 2*pi
# Surface IDs shared with Coachwork.shader
OLIVE, GRAPHITE, RUBBER, IRON, RIM, GOLD, ICE, RED = range(8)
palette = [('Sage',(.18,.21,.113)),('Basalt',(.115,.133,.15)),
           ('Elastomer',(.022,.025,.028)),('Steel',(.074,.08,.087)),
           ('Nickel',(.29,.31,.29)),('Ochre',(.61,.32,.066)),
           ('Headlamp',(.31,.82,1)),('Tail',(.94,.05,.012))]


def section(rings, surface):
    base = len(vertices)
    n = len(rings[0])
    for ring in rings:
        vertices.extend(ring)
    def face(ids):
        faces.append(tuple(base+i for i in ids))
        surfaces.append(surface)
    face(range(n-1,-1,-1))
    for row in range(len(rings)-1):
        for i in range(n):
            a = row*n+i
            b = row*n+(i+1)%n
            face([a,b,b+n,a+n])
    face(range(n*(len(rings)-1),n*len(rings)))


def plate(x, y, levels, mat):
    rings = []
    for z,w,l,cut,shift in levels:
        a,b = w/2,l/2
        c = min(cut,.98*a,.98*b)
        rings.append([(x+u,y+v+shift,z) for u,v in
                      [(-a+c,-b),(a-c,-b),(a,-b+c),(a,b-c),
                       (a-c,b),(-a+c,b),(-a,b-c),(-a,-b+c)]])
    section(rings,mat)


def box(x,y,z,w,l,h,mat,c=.015):
    plate(x,y,[(z-h/2,w,l,c,0),(z+h/2,w,l,c,0)],mat)


def drum(x,y,z,r,length,mat,axis='Z',n=16):
    center = Vector((x,y,z))
    rot = Euler({'X':(0,pi/2,0),'Y':(-pi/2,0,0),'Z':(0,0,0)}[axis]).to_matrix()
    section([[center+rot@Vector((r*cos(tau*i/n),r*sin(tau*i/n),d))
              for i in range(n)] for d in (-length/2,length/2)],mat)


def build(name, bevel):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    for m in mats:
        mesh.materials.append(m)
    for poly,mat in zip(mesh.polygons,surfaces):
        poly.material_index = mat
    if bevel:
        bm = bmesh.new()
        bm.from_mesh(mesh)
        edges = [e for e in bm.edges if e.calc_face_angle()>.69 and e.calc_length()>.11]
        bmesh.ops.bevel(bm,geom=edges,offset=bevel,segments=1,clamp_overlap=True)
        bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=0.00001)
        bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=0.00001)
        bm.to_mesh(mesh)
        bm.free()
    mesh.update()
    assert not mesh.validate(), name
    mesh.calc_loop_triangles()
    # Split hard normals and palette boundaries; weld corners within each plane.
    lookup, indices = {}, []
    for tri in mesh.loop_triangles:
        if tri.area < 1e-10:
            continue
        for i in reversed(tri.vertices):
            x,y,z = mesh.vertices[i].co
            a,b,c = tri.normal
            key = struct.pack('<6fB',x,z,y,a,c,b,tri.material_index)
            indices.append(lookup.setdefault(key,len(lookup)))
    print(name,len(lookup),len(indices)//3)
    stream.write(struct.pack('<II',len(lookup),len(indices)))
    stream.writelines(lookup)
    stream.write(struct.pack('<%dH'%len(indices),*indices))
    vertices.clear()
    faces.clear()
    surfaces.clear()
    return mesh


def place(mesh,parent,xyz,angle=0):
    obj = bpy.data.objects.new(mesh.name,mesh)
    scene.collection.objects.link(obj)
    obj.parent = parent
    obj.location = xyz
    obj.rotation_euler.x = angle
    return obj


def hull():
    # Raised glacis, recessed lower tub and rear engine pack
    plate(0,0,[(.25,1.85,3.58,.17,0),(.76,2.14,4.31,.19,0),
               (.99,2.24,4.24,.16,0)],IRON)
    plate(0,0,[(.68,2.08,4.36,.14,0),(.93,2.51,4.4,.22,0),
               (deck,2.18,3.39 if heavy else 3.24,.28,-.22)],paint)
    plate(0,-.18,[(deck-.08,2.24,2.96,.19,0),(deck+.021,2.17,2.89,.18,0)],paint)
    box(0,-1.59,deck+.009,1.73,.53,.04,RUBBER)
    for j in range(14):
        box((j-6.5)*.119,-1.59,deck+.042,.073,.48,.044,IRON)
    for s in (-1,1):
        x = s*track
        box(x,0,1.065,.84,4.17,.085,IRON)
        count = 6 if heavy else 5
        pitch = 4.17/count
        for i in range(count):
            y = (i-(count-1)/2)*pitch
            top = (1.31 if heavy else 1.48)-(.14 if i==count-1 else 0)
            mat = GOLD if heavy and i in (1,4) else paint
            plate(x,y,[(.95,.87,pitch-.035,.054,0),(1.13,.87,pitch-.035,.054,0),
                       (top,.68,pitch-.08,.085,-.036)],mat)
            box(x+s*.439,y,1.052,.022,pitch-.14,.105,IRON)
            for a in (-1,1):
                drum(x+s*.456,y+a*(pitch/2-.12),1.05,.029,.023,RIM,'X',6)
            if i!=count-1:
                box(x,y,top+.01,.37,.048,.033,IRON)
        # Armoured headlight pockets and twin tail lamps
        box(x,2.075,1.075,.72,.225,.25,paint,.055)
        box(x,2.197,1.078,.566,.068,.149,RUBBER)
        box(x,2.236,1.078,.457,.036,.086,ICE)
        box(x,-2.09,1.114,.43,.09,.106,RED)
        drum(s*.72,2.168,.758,.086,.094,IRON,'Y')
        drum(s*.72,2.219,.758,.043,.02,RIM,'Y',8)
        for i in range(7):
            drum(s*.986,(i-3)*.384-.18,deck+.033,.027,.026,RIM,'Z',6)
        # Flush access rails on the inclined glacis
        front = (3.39 if heavy else 3.24)/2-.22
        for j in range(3):
            t=.16+j*.33
            y=2.2+(front-2.2)*t
            z=.93+(deck-.93)*t
            drum(s*.86,y,z,.033,.048,IRON,'Z',8)
        section([[ (s*.73+dx,y,z+dz) for dx,dz in
                  [(-.022,-.023),(.022,-.023),(.022,.023),(-.022,.023)] ]
                 for y,z in [(2.182,.947),(front,deck)]],paint)
        box(s*.57,2.202,.831,.247,.056,.074,IRON)
        for dx in (-.088,.088):
            drum(s*.57+dx,2.234,.831,.021,.022,RIM,'Y',6)
    drum(0,mount,deck,.93,.078,IRON,'Z',40)


def turret():
    w = 2.46 if heavy else 2.15
    drum(0,0,.075,.85,.142,RUBBER,'Z',32)
    plate(0,-.17,[(.13,w-.38,1.99,.34,0),(.36,w,2.27,.43,0),
                  (.48,w,2.21,.43,0),(.86,w-.51,1.74,.37,-.05)],paint)
    for s in (-1,1):
        x=s*(w/2-.105)
        plate(x,-.24,[(.26,.2,1.21,.08,0),(.48,.37,1.46,.16,0),
                       (.72,.16,1.15,.07,-.06)],paint)
        box(x+s*.179,-.19,.48,.042,.79,.112,IRON)
        box(x+s*.205,-.19,.48,.022,.42,.048,GOLD if heavy else RIM)
        for i in range(4):
            drum(x+s*.194,-.67+i*.324,.42,.024,.048,RIM,'X',6)
        drum(.68*s,-.76,.888,.074,.099,IRON)
        drum(.68*s,-.76,1.144,.011,.473,IRON,'Z',8)
        box(s*.54,.217,.91,.27,.25,.14,paint)
        box(s*.54,.347,.92,.181,.018,.063,ICE)
    drum(-.23,-.4,.898,.376,.077,IRON,'Z',24)
    for i in range(5):
        box(.398+i*.072,-.49,.879,.04,.416,.044,IRON)
    for s in (-1,1):
        for j in range(3):
            drum(s*(.58+j*.095),-.16,.869,.023,.022,RIM,'Z',6)
        box(s*.77,-.99,.53,.243,.42,.35,IRON,.054)
        box(s*.77,-.99,.73,.261,.43,.055,paint)
        box(s*.77,-1.208,.56,.057,.028,.23,RIM)
    box(0,.765,height,1.02,.39,.434,IRON,.11)
    for x in guns:
        drum(x,.952,height,.219,.261,paint,'Y',16)


def barrel():
    r=.137 if heavy else .096
    for start,end,rad,mat in [(.89,1.32,r*1.32,IRON),(1.29,1.49,r*1.15,RIM),
                              (1.48,tip-.34,r,paint),(1.58,1.63,r*1.1,IRON),
                              (tip-.49,tip-.44,r*1.09,IRON),(tip-.38,tip,r*1.35,RIM)]:
        drum(0,(start+end)/2,0,rad,end-start,mat,'Y',24)
    drum(0,tip+.002,0,r*.91,.008,RUBBER,'Y',24)
    for s in (-1,1):
        for i in range(4):
            for z in ([-.061,.061] if heavy else [0]):
                drum(s*r*1.28,tip-.069-i*.079,z,.031,.029,RUBBER,'X',10)


def make_wheel():
    drum(0,0,0,.335,.542,RUBBER,'X',24)
    for s in (-1,1):
        for x,r,mat in [(.272,.291,RIM),(.289,.261,paint),(.303,.186,IRON),
                        (.319,.118,paint),(.335,.079,RIM)]:
            drum(s*x,0,0,r,.024,mat,'X',20)
        for i in range(8):
            a=tau*i/8
            drum(s*.31,.223*cos(a),.223*sin(a),.023,.027,RIM,'X',6)


def shoe():
    box(0,0,-.04,.75,.18,.11,IRON,.018)
    box(0,0,.024,.57,.117,.024,RUBBER)
    box(0,0,.038,.72,.038,.019,RIM)
    for s in (-1,1):
        drum(.367*s,0,-.022,.05,.06,RIM,'X',8)


def assemble():
    base = place(build('Hull',.014),None,(0,0,0))
    turret()
    tower = place(build('Turret',.012),base,(0,mount,deck))
    barrel()
    tube = build('Barrel',0)
    for x in guns:
        place(tube,tower,(x,0,height))
    make_wheel()
    rim = build('Wheel',0)
    shoe()
    link = build('Link',0)
    drum(0,0,0,.337,.044,paint,'Z',24)
    box(0,0,.047,.233,.046,.052,RIM)
    place(build('Hatch',0),tower,(-.23,-.4,.948))
    box(0,.5,0,.098,1,.104,IRON)
    arm=build('Swing arm',0)
    animate(base,rim,link,arm,51 if heavy else 49,track,half)


def animate(base,rim,link,arm,count,track,half,radius=.335):
    center=.205+radius
    scene.frame_start,scene.frame_end=1,97
    scene.render.fps=24
    for side in (-1,1):
        wheels=[place(rim,base,(side*track,half*(2*i/5-1),center)) for i in range(6)]
        arms=[place(arm,base,(side*(track-.32),wheel.location.y,center)) for wheel in wheels]
        shoes=[place(link,base,(0,0,0)) for _ in range(count)]
        for frame in range(1,98):
            t=(frame-1)/96
            # A four-second bench test. A bump travels from front to rear,
            # with different track speeds and travel on the two sides.
            distance=t*(5.6+side*.84)
            offsets=[0]+[(.093+side*.022)*max(0,1-abs(i-6+7*t)/1.32)**2
                         for i in range(1,5)]+[0]
            for wheel,lever,dz in zip(wheels,arms,offsets):
                wheel.location.z=lever.location.z=center+dz
                wheel.rotation_euler.x=-distance/radius
                lever.rotation_euler.x=atan2(.21-dz,.24)
                lever.scale.y=((.21-dz)**2+.24**2)**.5
                lever.keyframe_insert('scale',index=1,frame=frame)
                for obj in (wheel,lever):
                    obj.keyframe_insert('location',index=2,frame=frame)
                    obj.keyframe_insert('rotation_euler',index=0,frame=frame)
            perimeter=4*half+tau*.43
            for i,pad in enumerate(shoes):
                lap,d=divmod(i*perimeter/count+distance,perimeter)
                back=d>=perimeter/2
                if back:
                    d-=perimeter/2
                a=max(0,d-2*half)/.43
                sign=-1 if back else 1
                y=sign*(min(half,d-half)+.43*sin(a))
                z=.54+sign*.43*cos(a)
                angle=-a-pi*back-tau*lap
                if back and d<2*half:
                    x=(y/half+1)*2.5
                    k=min(4,int(x))
                    u=x-k
                    delta=offsets[k+1]-offsets[k]
                    z+=offsets[k]+delta*u*u*(3-2*u)
                    angle+=atan2(6*u*(1-u)*delta*2.5,half)
                pad.location=(side*track,y,z)
                pad.rotation_euler.x=angle
                pad.keyframe_insert('location',frame=frame)
                pad.keyframe_insert('rotation_euler',index=0,frame=frame)
    scene.frame_set(1)


def studio():
    scene.render.engine='CYCLES'
    scene.cycles.samples=24
    scene.cycles.use_denoising=False
    scene.render.resolution_x,scene.render.resolution_y=1080,720
    scene.render.resolution_percentage=100
    scene.world=bpy.data.worlds.new('Studio')
    scene.world.color=(.28,.31,.36)
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,.0625))
    floor=bpy.data.materials.new('Slate')
    floor.diffuse_color=(.152,.165,.185,1)
    bpy.context.object.data.materials.append(floor)
    target=Vector((0,.28,1.14))
    for pos,power,size in [((-4,4,7),890,5),((4,-4,6),1350,4),((4,5,4),560,3)]:
        bpy.ops.object.light_add(type='AREA',location=pos)
        lamp=bpy.context.object
        lamp.data.energy=power
        lamp.data.size=size
        lamp.rotation_euler=(target-lamp.location).to_track_quat('-Z','Y').to_euler()
    bpy.ops.object.camera_add(location=(-9.7,7.7,4.89))
    cam=bpy.context.object
    cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=61
    scene.camera=cam


def begin():
    global scene, mats, vertices, faces, surfaces
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    mats=[]
    for label,color in palette:
        m=bpy.data.materials.new(label)
        m.diffuse_color=(*color,1)
        m.metallic=.63 if label in ('Steel','Nickel') else .21
        m.roughness=.43
        if label=='Headlamp':
            m.use_nodes=True
            shader=m.node_tree.nodes.get('Principled BSDF')
            shader.inputs['Emission Color'].default_value=(*color,1)
            shader.inputs['Emission Strength'].default_value=3
        mats.append(m)
    vertices,faces,surfaces=[],[],[]


def original(name,out):
    global heavy,deck,mount,half,track,height,tip,guns,paint,stream
    begin()
    heavy=name=='Titan'
    deck,mount,half,track,height,tip=(1.36,-.2,1.748,1.525,.53,2.93) if heavy else (1.62,-.15,1.6568,1.405,.48,2.89)
    guns=[0] if heavy else [-.32,.32]
    paint=GRAPHITE if heavy else OLIVE
    target=assets/('Warden'+name+'.bytes')
    with target.with_suffix(".tmp").open('wb') as stream:
        stream.write(b'SW01')
        hull()
        assemble()
    target.with_suffix(".tmp").replace(target)
    studio()
    scene.render.filepath=str(out/(name+'.png'))
    bpy.ops.wm.save_as_mainfile(filepath=str(out/(name+'.blend')),compress=True)
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    out = Path(sys.argv[-1]).resolve()
    out.mkdir(exist_ok=True,parents=True)
    for name in ('Hunter','Titan'):
        original(name,out)
