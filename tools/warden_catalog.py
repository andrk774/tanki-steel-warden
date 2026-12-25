"""Run with Blender 4.3 from the project root. See Design/Warden/README.md."""
import bpy
import json
import re
import struct
import sys
import uuid
from math import sin, cos, pi, atan2, hypot
from mathutils import Euler, Vector
from pathlib import Path

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
import warden_chassis as sw
from warden_chassis import (box, drum, plate, build, place, OLIVE, GRAPHITE,
                            RUBBER, IRON, RIM, GOLD, ICE, RED)

SAND, SLATE, OXIDE = range(8,11)
sw.palette.extend([('Limestone',(.44,.39,.278)),('Storm',(.12,.18,.235)),
                   ('Oxide',(.48,.055,.025))])
root = Path(__file__).resolve().parents[1]
prefabs = root/'Assets/TankiIntegration/Generated/GarageParts/Resources/GarageParts'
out = Path(sys.argv[-1]).resolve()
out.mkdir(parents=True,exist_ok=True)

# Coat, shoulder modules per side, lower skirt, glacis width and slope.
hulls = {
    'Wasp':     (OLIVE,3,1.08,1.78,1.28),
    'Dictator': (GRAPHITE,4,.72,2.18,1.62),
    'Hornet':   (GRAPHITE,3,.81,1.51,1.16),
    'Viking':   (OLIVE,5,.86,2.06,1.42),
    'Mammoth':  (GRAPHITE,6,.71,2.42,1.72),
    'H01':      (SAND,4,1.02,1.48,1.19),
    'H02':      (OLIVE,5,.93,2.12,1.71),
    'H03':      (GRAPHITE,2,.68,2.65,1.78),
    'H04':      (GRAPHITE,5,1.01,1.12,1.43),
    'H05':      (OLIVE,4,1.0,2.12,1.55),
    'H06':      (SLATE,6,.93,2.15,1.47)
}
# Coat, barrel count, forward tip, turret width, rear overhang.
guns = {
    'Firebird': (OLIVE,1,2.19,2.01,1.19),
    'Railgun': (SLATE,1,3.69,2.23,1.51),
    'M65 Vulcan': (GRAPHITE,6,2.89,2.18,1.3),
    'T01': (OLIVE,1,2.90,1.87,1.14),
    'T02': (OLIVE,2,2.90,2.24,1.32),
    'T03': (SLATE,1,3.70,2.08,1.59),
    'T04': (SAND,1,2.20,1.88,1.23),
    'T05': (GRAPHITE,6,2.90,2.05,1.43),
    'T06': (SLATE,2,2.90,2.34,1.46)
}


def pivot(source, name):
    pos = re.search(r'  m_Name: '+name+r'\n.*?m_LocalPosition: \{(.*?)\}',source,re.S)[1]
    return [float(v.split(':')[1]) for v in pos.split(',')]


def slope_panel(x, front, shoulder, deck, width, color):
    # Align the maintenance hatch, recessed runners and latches to the glacis.
    start=len(sw.vertices)
    span=hypot(front-shoulder,deck-.998)
    panel=span*.78
    box(0,0,.006,width,panel,.031,IRON,.056)
    box(0,0,.025,width-.041,panel-.05,.028,color,.041)
    for side in (-1,1):
        for end in (-1,1):
            drum(side*(width/2-.069),end*(panel/2-.08),.042,.021,.018,RIM,'Z',6)
    box(0,-panel*.3,.052,width*.39,.056,.029,IRON)
    rot=Euler((-atan2(deck-.998,front-shoulder),0,0)).to_matrix()
    offset=Vector((x,(front+shoulder)*.5,(deck+.902)*.5))
    sw.vertices[start:]=[offset+rot@Vector(v) for v in sw.vertices[start:]]


def chassis(name):
    paint,n,low,nose,shoulder=hulls[name]
    source=(prefabs/(name+'.prefab')).read_text()
    _,deck,mount=pivot(source,'mount_point')
    track=pivot(source,'Right track loop')[0]
    half=float(re.search(r'  halfLength: (.+)',source)[1])
    count=source.count('m_Name: Track shoe')//2
    # Short wheelbases need a smaller tyre to keep adjacent wheels clear.
    radius=min(.335,half/5-.004)
    front=half+.49
    length=front*2
    top=track*2-.56
    scout=name in ('H01','H04','Wasp','Hornet')
    split=name in ('H02','H03','H05','H06')
    plate(0,0,[(.27,top-.18,length-.71,.19,0),(.75,top,length-.17,.18,0),
               (.97,top,length-.37,.21,0)],IRON)
    # Independent front and rear slopes on the central welded tub.
    plate(0,0,[(.66,nose,length-.23,.16,.115),(.95,nose+.05,length-.11,.14,.055),
               (deck-.048,top,front+shoulder-.18,.31,(shoulder-front+.18)/2)],paint)
    if name in ('H04','H01','Wasp','Hornet'):
        slope_panel(0,front,shoulder,deck,nose*.54,paint)
    else:
        for side in (-1,1):
            slope_panel(side*.405,front,shoulder,deck,.671,paint)
    if split:
        plate(0,front-.125,[(.29,nose-.16,.19,.06,.085),
                            (.89,nose,.21,.06,-.065)],IRON)
    if name=='H03':
        plate(0,front-.08,[(.36,3.27,.28,.112,.015),
                           (1.17,2.88,.25,.091,-.09)],GRAPHITE)
    # Recess and annular bearing under the common 1.7 m turret foot.
    drum(0,mount,deck-.022,.936,.044,IRON,'Z',40)
    drum(0,mount,deck-.003,.832,.009,RUBBER,'Z',40)
    for i in range(20):
        a=i*pi/10
        drum(.884*cos(a),mount+.884*sin(a),deck+.003,.019,.009,RIM,'Z',6)
    rear=-front+.57
    lid=deck-.052
    if name=='H05':
        plate(0,rear,[(1.31,2.05,.94,.12,0),(deck-.015,1.86,.84,.14,0)],paint)
        lid=deck-.015
    for side in (-1,1):
        x=track*side
        # Twin radiator grilles, exhaust stacks and rear lamps.
        box(side*.45,rear,lid,.73,.59,.034,IRON,.05)
        for i in range(7):
            box(side*.45,rear+(i-3)*.072,lid+.025,.636,.036,.031,RUBBER)
        drum(x,-front+.1,1.12,.118,.386,IRON,'Y')
        drum(x,-front-.099,1.12,.085,.02,RUBBER,'Y')
        box(x,-front+.014,1.279,.295,.07,.063,RED)
        box(x,0,1.105,.81,length-.28,.121,IRON,.048)
        pitch=(length-.19)/n
        for i in range(n):
            y=(i-(n-1)*.5)*pitch
            crown=1.282 if scout else 1.489
            if name=='H04': crown=1.21
            if name in ('H01','H05','H06','H02'): crown=1.29
            if name=='Mammoth': crown=1.52
            if i==n-1: crown-=.113
            color=GOLD if name=='Hornet' and i==1 else paint
            if name=='H04' and i==2: color=SAND
            bevel=.122 if n<5 else .064
            plate(x,y,[(low,.866,pitch-.025,.059,0),
                       (max(low+.036,1.105),.866,pitch-.025,.059,0),
                       (max(crown,1.15),.658,pitch-.09,bevel,-.024)],color)
            if name in ('Viking','Mammoth','Dictator','Wasp'):
                box(x,y-.018,crown+.018,.56,pitch-.17,.061,paint,.051)
            if name in ('Mammoth','H03','Dictator','Hornet'):
                box(x+side*.436,y,.948,.031,pitch-.121,.223,IRON,.014)
                box(x+side*.454,y,.948,.015,pitch-.159,.189,color,.007)
            if name in ('Mammoth','H03','H01','H06','H05'):
                box(x,y-.052,max(crown,1.15)+.021,.344,.058,.042,IRON)
            if name=='Viking':
                box(x+side*.415,y,1.161,.065,pitch-.038,.061,OXIDE)
            if name in ('H02','H06') and i in (1,2,3):
                box(x+side*.223,y,1.344,.214,pitch-.118,.489,paint,.046)
                box(x+side*.223,y,1.591,.172,pitch-.179,.022,IRON)
            for d in (-1,1):
                drum(x+side*.437,y+d*(pitch/2-.106),low+.052,.024,.022,RIM,'X',6)
        light=x if not split else x*.79
        box(light,front-.091,1.058,.691,.316,.24,paint,.06)
        box(light,front+.075,1.062,.526,.084,.153,RUBBER)
        if name in ('Wasp','Dictator','Mammoth'):
            for j in (-1,1):
                drum(light+j*.109,front+.126,1.062,.068,.033,ICE,'Y',12)
        else:
            box(light,front+.121,1.062,.436,.026,.075,ICE)
        if name=='Hornet':
            box(light,front+.036,1.184,.532,.066,.04,GOLD)
        if name=='H05':
            for j in range(3):
                box(side*1.173,-1.24+j*.357,1.347,.244,.212,.134,IRON)
        if name=='H06':
            drum(x,-1.46,1.347,.075,.149,IRON)
            drum(x,-1.695,1.419,.018,.52,IRON,'Y',8)
        if name=='H04':
            box(side*.908,.677,1.464,.269,.374,.088,GOLD)
        if name in ('H01','H04','H06'):
            drum(side*.672,.916,deck-.048,.172,.046,IRON)
            drum(side*.672,.916,deck-.012,.139,.038,paint)
        if name in ('Wasp','Viking','Dictator','Mammoth'):
            box(side*.578,1.078,deck-.057,.377,.301,.093,paint,.058)
            box(side*.578,1.147,deck-.01,.265,.069,.04,IRON)
        drum(side*.61,front-.009,.754,.094,.112,IRON,'Y')
        drum(side*.61,front+.057,.754,.05,.022,RIM,'Y',8)
    base=place(build('Hull',.013),None,(0,0,0))
    base['mount_y']=mount
    base['mount_z']=deck
    base['radius']=radius
    sw.paint=paint
    sw.make_wheel()
    sw.vertices[:]=[(x,y*radius/.335,z*radius/.335) for x,y,z in sw.vertices]
    wheel=build('Wheel',0)
    sw.shoe()
    link=build('Link',0)
    box(0,.5,0,.098,1,.104,IRON)
    arm=build('Swing arm',0)
    sw.animate(base,wheel,link,arm,count,track,half,radius)
    return base


def tube(name,color,tip):
    if name in ('M65 Vulcan','T05'):
        drum(0,(tip+.76)/2,0,.064,tip-.76,IRON,'Y')
        for y in (.96,1.25,1.85,tip-.42,tip-.108):
            drum(0,y,0,.098,.099,RIM if name=='T05' else GRAPHITE,'Y',12)
        drum(0,tip-.044,0,.073,.088,RIM,'Y')
        drum(0,tip+.002,0,.047,.007,RUBBER,'Y')
    elif name in ('Railgun','T03'):
        # Two horizontal accelerator jaws vs four independent rails.
        for s in (-1,1):
            if name=='Railgun':
                box(0,(tip+.81)/2,s*.143,.395,tip-.81,.142,SLATE,.07)
                box(0,(tip+.92)/2,s*.075,.328,tip-.94,.032,IRON)
                for i in range(9):
                    box(0,1.274+.237*i,s*.065,.274,.074,.019,ICE)
                for x in (-.193,.193):
                    box(x,2.21,s*.162,.026,1.75,.035,IRON)
            else:
                for row in (-1,1):
                    box(s*.134,(tip+.8)/2,row*.123,.124,tip-.8,.132,IRON,.022)
                    box(s*.134,2.26,row*.181,.091,2.75,.026,RIM)
                    for i in range(10):
                        box(s*.121,1.24+.204*i,row*.059,.108,.06,.027,GRAPHITE)
        box(0,1,0,.516,.46,.462,GRAPHITE,.08)
    elif name=='T06':
        drum(0,1.775,0,.139,1.952,IRON,'Y')
        for i in range(14):
            drum(0,1.389+i*.069,0,.151,.036,ICE,'Y')
        for x in (-.155,.155):
            box(x,1.851,0,.036,1.126,.096,RIM)
        drum(0,1.174,0,.198,.389,GRAPHITE,'Y',12)
        drum(0,tip-.302,0,.201,.604,SLATE,'Y',12)
        drum(0,tip-.405,0,.21,.064,ICE,'Y',12)
        drum(0,tip,0,.165,.013,IRON,'Y',12)
        box(0,tip+.011,0,.079,.024,.236,ICE)
    else:
        fire=name in ('Firebird','T04')
        radius=.171 if fire else .121
        drum(0,(tip+.78)/2,0,.102,tip-.78,IRON if fire else color,'Y',24)
        for y,r,length in [(1.073,.171,.35),(1.293,.14,.103),(tip-.469,.123,.064)]:
            drum(0,y,0,r,length,GRAPHITE if fire else color,'Y',20)
        drum(0,tip-.194,0,radius,.388,GOLD if name=='Firebird' else RIM,'Y',24)
        drum(0,tip+.002,0,radius*.724,.009,RUBBER,'Y',20)
        for i in range(3):
            drum(0,tip-.12-i*.106,0,radius+.006,.024,IRON,'Y',20)
        for side in (-1,1):
            for i in range(3):
                drum(side*radius,tip-.078-i*.106,0,.033,.013,RUBBER,'X',10)
        if fire:
            box(0,tip-.262,-.201,.088,.51,.041,IRON)
            box(0,tip-.055,-.175,.068,.052,.042,OXIDE)


def tower(name):
    color,count,tip,w,back=guns[name]
    rotary=count==6
    rail=name in ('Railgun','T03')
    sw.stream.write(struct.pack('<Bf',count,tip))
    drum(0,0,.074,.847,.148,IRON,'Z',32)
    drum(0,0,.136,.895,.057,color,'Z',32)
    front=.882 if rail else .964
    plate(0,(front-back)*.5,[(.152,w-.282,front+back-.251,.369,0),
                             (.306,w,front+back,.393,0),
                             (.45,w-.029,front+back-.03,.388,0),
                             (.861,w-.444,front+back-.475,.288,-.12)],color)
    box(0,-back+.165,.545,w-.56,.485,.445,IRON,.115)
    for i in range(8):
        box((i-3.5)*.139,-back+.122,.776,.081,.287,.036,GRAPHITE)
    drum(-.23,-.4,.887,.374,.083,IRON,'Z',24)
    for i in range(10):
        a=i*pi/5
        drum(-.23+.334*cos(a),-.4+.334*sin(a),.927,.015,.019,RIM,'Z',6)
    for side in (-1,1):
        x=side*(w/2-.109)
        box(side*.551,.292,.862,.202,.194,.094,IRON,.031)
        box(side*.551,.391,.865,.151,.026,.042,ICE)
        if name in ('T04','T05','T06'):
            for y in ([-.849,-.208] if name=='T06' else [-.507]):
                length=.548 if name=='T06' else 1.158
                drum(x*1.129,y,.499,.245,length,color,'Y',20)
                for sign in (-1,1):
                    drum(x*1.129,y+sign*length*.411,.499,.256,.068,
                         ICE if name=='T06' else IRON,'Y',20)
                drum(x*1.129,y+length*.51,.499,.177,.054,IRON,'Y')
                drum(x*1.129,y+length*.55,.499,.107,.044,ICE if name=='T06' else RIM,'Y')
        elif name=='M65 Vulcan':
            for j in range(7):
                box(x*1.111,-.752+j*.128,.496,.341,.113,.427,IRON,.031)
                box(x*1.165,-.752+j*.128,.496,.283,.053,.321,RIM)
        elif rail:
            box(x,-.49,.498,.405,1.061,.378,GRAPHITE,.119)
            for i in range(4):
                box(x*1.206,-.869+i*.233,.495,.081,.174,.284,
                    RIM if name=='T03' else SLATE)
            box(side*.544,.684,.64,.272,.244,.094,IRON)
            box(side*.544,.793,.665,.146,.052,.035,ICE)
        else:
            plate(x,-.311,[(.279,.322,.676,.059,0),(.648,.211,.586,.084,-.048)],color)
            for y in (-.449,-.135):
                drum(x+side*.152,y,.411,.027,.034,RIM,'X',6)
            drum(side*.578,-.693,1.088,.012,.503,IRON,'Z',8)
        for j in range(4):
            drum(side*.679,-.671+j*.231,.868,.023,.022,RIM,'Z',6)
        for i in range(3):
            drum(side*.477,.136+i*.096,.869,.024,.023,RIM,'Z',6)
        box(side*.46,-.562,.875,.288,.301,.044,IRON,.026)
        for i in range(4):
            box(side*.46,-.662+i*.065,.905,.234,.033,.032,color)
        if name in ('T01','T02','Firebird','T05'):
            box(side*.539,.693,.491,.162,.088,.341,IRON,.031)
            for dz in (-.122,.122):
                drum(side*.539,.741,.491+dz,.026,.026,RIM,'Y',6)
    box(0,.744,.48,1.114 if count==2 else .875,.489,.538,IRON,.123)
    if rotary:
        drum(0,.986,.48,.337,.269,GRAPHITE,'Y',24)
        drum(0,1.119,.48,.288,.024,RUBBER,'Y',24)
    elif not rail:
        for x in ([-.32,.32] if count==2 else [0]):
            drum(x,.978,.48,.224,.256,color,'Y',20)
    base=place(build('Turret',.012),None,(0,0,0))
    tube(name,color,tip)
    barrel=build('Barrel',0)
    for i in range(count):
        x,z=0,.48
        if rotary:
            x=.2*cos(i*pi/3)
            z+=.2*sin(i*pi/3)
        elif count==2:
            x=(2*i-1)*.32
        place(barrel,base,(x,0,z))
    drum(0,0,0,.331,.052,color,'Z',20)
    drum(0,0,.071,.261,.095,IRON,'Z',16)
    drum(0,0,.122,.28,.044,color,'Z',16)
    for i in range(12):
        a=i*pi/6
        drum(.251*cos(a),.251*sin(a),.071,.02,.051,ICE if name=='T06' else SLATE,'Z',6)
    box(0,0,.162,.216,.052,.053,RIM)
    place(build('Hatch',0),base,(-.23,-.4,.948))
    return base


def export(name):
    sw.begin()
    is_hull=name in hulls
    target=sw.assets/('Warden'+name+'.bytes')
    with target.with_suffix('.tmp').open('wb') as stream:
        sw.stream=stream
        if is_hull:
            stream.write(b'SW02')
            chassis(name)
        else:
            stream.write(b'SW03')
            tower(name)
    target.with_suffix('.tmp').replace(target)
    meta=Path(str(target)+'.meta')
    if not meta.exists():
        meta.write_text('fileFormatVersion: 2\nguid: '+uuid.uuid5(uuid.NAMESPACE_URL,'steelwarden/modules/'+name).hex+
                        '\nTextScriptImporter:\n  externalObjects: {}\n  userData:\n  assetBundleName:\n  assetBundleVariant:\n')
    sw.studio()
    scene=sw.scene
    cam=scene.camera
    pivot=Vector((0,0,.85)) if is_hull else Vector((0,1.12 if name in ('Railgun','T03') else .81,.5))
    cam.location=(-8.6,8,6.6) if is_hull else (-6.2,5.3,3.85)
    cam.rotation_euler=(pivot-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=67 if is_hull else (43 if name in ('Railgun','T03') else 54)
    if not is_hull:
        bpy.data.objects['Plane'].location.z=0
    scene.render.resolution_percentage=60
    scene.cycles.samples=10
    scene.render.filepath=str(out/(name+'.png'))
    bpy.ops.wm.save_as_mainfile(filepath=str(out/(name+'.blend')),compress=True)
    bpy.ops.render.render(write_still=True)


for part in list(hulls)+list(guns):
    if len(sys.argv[sys.argv.index('--')+1:])==1 or part in sys.argv[sys.argv.index('--')+1:-1]:
        export(part)
