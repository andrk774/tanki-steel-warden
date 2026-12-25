from pathlib import Path
import struct
import numpy as np
# Параметрическая модель. В расчётах Z направлена вверх, Y вдоль орудия.
from math import cos, sin, pi


from collections import defaultdict


def tank(detail):
    parts = [defaultdict(list)]
    group = parts[0]
    lod=detail
    # Плоские грани сохраняют силуэт при уменьшении модели.
    def face(c, verts):
        for i in range(1,len(verts)-1):
            group[c].append([verts[0],verts[i],verts[i+1]])
    def loft(c, rows, axis=2, center=(0,0,0), rot=0):
        # Сечения в порядке против часовой стрелки, от начала оси к концу.
        u,v=(axis+1)%3,(axis+2)%3
        def pos(a,b,d):
            p=list(center)
            p[u]+=a*cos(rot)-b*sin(rot)
            p[v]+=b*cos(rot)+a*sin(rot)
            p[axis]+=d
            return p
        rings=[[pos(a,b,d) for a,b in xy] for d,xy in rows]
        if lod and c not in ['cyan','red','gold'] and not (axis==1 and center[1]>4):
            ext=np.ptp(np.array(rings).reshape(-1,3),axis=0)
            if np.sort(ext)[-2] < (.095 if lod==1 else .245) and max(ext)<(.75 if lod==1 else 2.2): return
        face(c,rings[0][::-1])
        face(c,rings[-1])
        for A,B in zip(rings,rings[1:]):
            for j in range(len(A)):
                face(c,[A[j-1],A[j],B[j],B[j-1]])
    def rect(w,l,k=0):
        a,b=w/2,l/2
        if not k: return [(-a,-b),(a,-b),(a,b),(-a,b)]
        return [(-a+k,-b),(a-k,-b),(a,-b+k),(a,b-k),(a-k,b),(-a+k,b),(-a,b-k),(-a,-b+k)]
    def box(c,x,y,z,w,l,h,k=0,tilt=0):
        if tilt:
            p=rect(l,h,k)
            loft(c,[(-w/2,p),(w/2,p)],0,(x,y,z),tilt)
        else:
            p=rect(w,l,k)
            loft(c,[(-h/2,p),(h/2,p)],2,(x,y,z))
    def drum(c,center,axis,r,width,n=16,b=0,angle=0):
        if lod: n=max(6,n//(lod+1)); b=0
        def disk(rad):
            return [(cos(angle+i*2*pi/n)*rad,sin(angle+i*2*pi/n)*rad) for i in range(n)]
        a=width/2
        rows=[(-a,disk(r)),(a,disk(r))]
        if b: rows=[(-a,disk(r-b)),(-a+b,disk(r)),(a-b,disk(r)),(a,disk(r-b))]
        loft(c,rows,axis,center)
    def side(c,x,w,p):
        loft(c,[(-w/2,p),(w/2,p)],0,(x,0,0))
    def slab(c,z1,z2,w,d,k,x=0,y=0,b=.02):
        loft(c,[(z1,rect(w,d,k)),(z2-b,rect(w,d,k)),(z2,rect(w-2*b,d-2*b,k-b/2))],2,(x,y,0))
    # Бронекорпус, нижняя плита, верхняя палуба.
    side('iron',0,2.5,[(-1.87,.34),(1.9,.34),(2.39,.83),(2.28,1.12),(-2.38,1.12),(-2.38,.71)])
    side('olive',0,2.41,[(-2.52,.97),(2.56,.97),(2.56,1.17),(1.63,1.52),(-2.21,1.52),(-2.52,1.32)])
    slope=-np.arctan(.35/.93)
    box('dark',0,2.068,1.386,1.14,.659,.058,tilt=slope)
    box('olive',0,2.07,1.418,1.095,.625,.04,tilt=slope)
    slab('olive',1.52,1.56,1.33,.46,.065,y=1.35)
    for s in [-1,1]:
        x=1.455*s
        # Бортовые экраны и оптика
        side('dark',x,.819,[(-2.38,1.265),(2.21,1.265),(2.163,1.312),(1.831,1.435),(-2.12,1.495),(-2.52,1.39)])
        for i in range(4):
            y=-1.548+i*.965
            slab('olive',1.072,1.543,.842,.933,.052,x,y,.028)
            box('iron',x+s*.419,y-.402,1.395,.05,.1,.196)
            drum('steel',(x+s*.452,y-.402,1.423),0,.035,.025,6)
            box('steel',x,y-.412,1.553,.111,.052,.021)
        side('olive',x,.839,[(1.844,1.314),(2.456,1.183),(2.544,1.289),(1.844,1.547)])
        side('olive',x,.844,[(-2.51,1.295),(-2.035,1.201),(-2.035,1.54),(-2.394,1.492)])
        for off in [-.073,.073]:
            # Диагональные метки на передних крыльях
            a=x+off
            def mark(t,p):return (a+t+s*.38*(p-2.18),p,1.55-(p-1.844)*.258/.7)
            pts=[mark(t,p) for t,p in [(-.046,1.923),(.046,1.923),(.046,2.404),(-.046,2.404)]]
            face('gold',pts)
        box('iron',s*.872,2.135,1.39,.434,.361,.204,.04)
        box('dark',s*.872,2.314,1.419,.363,.025,.121)
        box('cyan',s*.872,2.334,1.42,.275,.024,.059)
        box('olive',s*.872,2.161,1.504,.448,.384,.033,.026)
        for u in [-1,1]: box('steel',s*.872+.175*u,2.344,1.422,.019,.018,.137)
        for j in range(4):
            y=-1.548+j*.965
            for off in [-.32,.32]:
                drum('steel',(x+s*.429,y+off,1.184),0,.021,.028,6)
            box('olive',x,y,1.548,.458,.61,.024,.048)
        for yy in [1.918,2.288]:
            zz=1.463+(yy-1.918)*-.377
            drum('steel',(s*.453,yy,zz+.042),2,.029,.033,6)
        for j in range(2):
            box('steel',s*.782,1.604+j*.111,1.518-j*.041,.155,.033,.031,tilt=slope)
        for y in [-1.884,1.225]:
            box('dark',s*.989,y,1.53,.397,.6,.025,.032)
            for j in range(7):box('iron',s*.989,y+(j-3)*.075,1.552,.363,.035,.026)
        for i in range(2):
            drum('steel',(s*.69+(i-.5)*.136,2.538,.995),1,.049,.11,8)
            box('iron',s*.69+(i-.5)*.136,2.592,.912,.039,.05,.182)
        box('steel',s*.69,2.592,.829,.171,.051,.041)
        box('red',s*1.438,-2.525,1.352,.294,.043,.064)
        box('iron',s*.354,1.874,1.52,.168,.058,.033,tilt=slope)
    box('dark',0,-1.939,1.526,1.383,.48,.026,.025)
    for i in range(12):box('iron',(i-5.5)*.108,-1.939,1.55,.044,.431,.029)
    for r,z,h,c in [(1.125,1.559,.089,'iron'),(1.001,1.649,.113,'dark'),(.908,1.706,.059,'steel')]:
        drum(c,(0,-.273,z),2,r,h,36,.013)
    for j in range(24):
        a=j*pi/12
        drum('steel',(1.06*cos(a),1.06*sin(a)-.273,1.619),2,.03,.041,6)
    def octagon(w,rear,front,a,b):
        return [(-w+a,rear),(w-a,rear),(w,rear+a),(w,front-b),(w-b,front),(-w+b,front),(-w,front-b),(-w,rear+a)]
    def tube(c,start,end,r,n=16,b=0):
        drum(c,(0,(start+end)/2,2.164),1,r,end-start,n,b,pi/n)
    # Five silhouettes share the running-gear footprint of Hunter and Titan.
    # Bake fittings into each level, avoiding extra renderers on mobile.
    kits={}
    for chassis in (1,2,4,5,7):
        group=defaultdict(list)
        kits['Hull'+str(chassis)]=(group,(0,0,0))
        for color,triangles in parts[0].items():group[color].extend(triangles)
        for s in (-1,1):
            if chassis==1:
                # Wasp: compact, paired rear boosters and split forward canards.
                drum('iron',(s*.86,-2.405,1.081),1,.27,.58,10,.04)
                drum('steel',(s*.86,-2.692,1.081),1,.239,.112,10,.02)
                drum('dark',(s*.86,-2.752,1.081),1,.198,.018,10)
                drum('cyan',(s*.86,-2.764,1.081),1,.103,.011,10)
                side('iron',s*1.855,.173,[(.32,1.19),(2.46,1.14),(1.11,1.56),(.59,1.56)])
                box('gold',s*1.947,.825,1.34,.02,.332,.119)
            if chassis==2:
                # Hornet: turbine intake, split skids and a nose wedge.
                for y in (-1.3,.39):
                    side('olive',s*1.898,.171,[(y-.62,.94),(y+.41,.94),(y+.78,1.35),(y-.36,1.49)])
                    for j in range(3):
                        box('iron',s*1.99,y-.25+.244*j,1.203,.034,.102,.316,tilt=.47)
                side('iron',s*.48,.925,[(2.44,.88),(2.87,.988),(2.51,1.251),(2.42,1.25)])
                box('gold',s*.6,2.739,1.088,.303,.095,.033,tilt=-.61)
            if chassis==4:
                # Viking: braced bumper, flared cheek plates and tow fittings.
                box('iron',s*.763,2.619,.984,1.5,.25,.268,.074)
                for x in (.225,.712,1.235):
                    box('steel',s*x,2.714,.957,.124,.224,.412,.044)
                for j in range(3):
                    y=-1.19+j*1.105
                    side('iron',s*1.915,.135,[(y-.51,.864),(y+.366,.862),(y+.533,1.449),(y-.41,1.449)])
                    slab('olive',.961,1.402,.153,.66,.044,s*2.008,y,.025)
                    if not lod:drum('steel',(s*2.092,y,1.162),0,.073,.022,8)
            if chassis==5:
                # Dictator: long radio side cases, transmitters and divided grille.
                slab('iron',.81,1.236,.291,3.629,.087,s*1.914,-.134,.056)
                slab('olive',1.236,1.571,.284,3.315,.067,s*1.914,-.134,.042)
                for y in (-1.59,-.154,1.225):
                    box('steel',s*2.053,y,1.177,.058,.126,.56)
                    box('gold',s*2.09,y,1.15,.02,.129,.1)
                drum('iron',(s*1.592,-1.8,1.594),2,.135,.285,8)
                drum('steel',(s*1.592,-1.8,1.883),2,.04,.546,6)
                drum('cyan',(s*1.592,-1.8,2.153),2,.052,.061,6)
            if chassis==7:
                # Mammoth: deep skirts, five overlapping blocks, broad ram plate.
                slab('iron',.57,1.325,.257,3.915,.084,s*1.954,0,.036)
                for j in range(5):
                    y=-1.549+j*.776
                    slab('olive',.655,1.397,.231,.731,.061,s*2.1,y,.031)
                    box('iron',s*2.21,y,.99,.046,.604,.152)
                    if j%2==0:box('gold',s*2.244,y,.99,.032,.19,.124,tilt=.33)
                side('iron',s*.676,1.315,[(2.44,.607),(2.908,.468),(2.672,1.162),(2.424,1.186)])
                for j in range(3):
                    box('steel',s*(.187+j*.457),2.804,.818,.093,.102,.701,tilt=.327)
    for index in range(8,18):
        group=defaultdict(list)
        kits['Cupola'+str(index)]=(group,(0,0,0))
        family=[0,1,2,3,4,0,1,2,3,4][index-8]
        export=index>=13
        w=[1.09,1.0,1.03,.965,1.1][family]-(.055 if export else 0)
        tall=[.98,.89,.8,.915,1.01][family]+(.065 if export else 0)
        tail=[-1.24,-1.09,-1.49,-1.13,-1.39][family]
        front=.84 if family in [0,1] else .75
        a=.19 if not export else .35
        b=.32 if family in [0,2] else .22
        drum('iron',(0,0,.055),2,.71,.16,22,.027)
        loft('olive',[(.08,octagon(w-.16,tail+.1,front-.1,a,b)),
                      (.23,octagon(w,tail,front,a,b)),
                      (tall-.23,octagon(w,tail,front,a,b)),
                      (tall,octagon(w-.23,tail+.21,front-.18,a,b))])
        slab('dark',tall-.01,tall+.064,.71,.74,.105,-.24,-.42,.028)
        slab('olive',tall+.05,tall+.099,.63,.68,.09,-.24,-.42,.017)
        for s in [-1,1]:
            if family in [2,3]:
                # Wrapped battery housings and pressure vessels.
                r=.206 if family==2 else .25
                drum('iron',(s*w,-.39,.55),1,r,1.49,10,.032)
                for j in [-.96,-.22,.2]:
                    drum('steel',(s*w,j,.55),1,r+.026,.093,10)
                drum('cyan' if family==2 else 'gold',(s*w,.372,.55),1,r*.69,.056,10)
            else:
                slab('olive',.27,.742,.26,1.24,.086,w*s,-.24,.046)
                box('iron',s*(w+.131),-.22,.51,.025,1.078,.23,.008)
                for j in range(2+family%3):
                    box('gold',s*(w+.15),-.54+j*.178,.51,.026,.094,.226,tilt=.42)
            box('iron',s*.53,tail,.46,.575,.16,.32,.034)
            if not lod:
                for j in range(4):
                    box('steel',s*.53,tail-.093,.363+.067*j,.434,.028,.022)
            if family==4:
                slab('iron',.64,1.089,.35,1.38,.076,s*.681,-.41,.03)
                box('gold',s*.681,.289,.89,.22,.043,.097)
            if export:
                box('steel',s*.738,-.66,tall+.08,.135,.82,.12,.03)
                box('gold',s*.738,-.23,tall+.08,.136,.06,.122)
        box('dark',.358,.089,tall+.048,.426,.4,.213,.056)
        box('steel',.358,.29,tall+.057,.33,.065,.148,.021)
        box('cyan',.358,.328,tall+.061,.268,.015,.078)
        if not lod:
            for j in range(6):
                drum('steel',(-.52+(j%2)*.57,-.64+(j//2)*.21,tall+.106),2,.024,.023,6)
        # The three faces carry separate vertex tags. They share the turret draw call.
        box('dark',0,tail-.077,.56,.88,.172,.255)
        for slot in range(3):
            box('signal'+str(slot),(slot-1)*.271,tail-.173,.56,.215,.04,.145)
        if family==0 and not export: continue
        group=defaultdict(list)
        kits['Bore'+str(index)]=(group,(0,.765,2.164))
        if family==4:
            # One revolving mesh. All six bores rotate around the same pivot.
            tube('dark',.52,1.24,.421,16,.035)
            tube('olive',1.08,1.44,.399,12,.032)
            tube('iron',1.422,4.28,.104,8)
            for y in [1.59,2.75,3.86]:
                tube('iron',y,y+.163,.322,12,.024)
                tube('gold' if y==3.86 else 'steel',y+.055,y+.097,.325,12)
            for j in range(6):
                f=pi*j/3
                x,z=cos(f)*.205,2.164+sin(f)*.205
                drum('steel',(x,2.881,z),1,.083,3.016,10)
                drum('dark',(x,4.39,z),1,.054,.008,8)
        elif family==2:
            tube('iron',.579,1.282,.333,8,.038)
            tube('steel',1.181,4.29,.119,10)
            for s in [-1,1]:
                box('dark',s*.204,2.739,2.164,.196,3.283,.317,.046)
                box('steel',s*.201,2.652,2.341,.19,2.98,.055,.022)
                box('cyan',s*.306,2.756,2.164,.013,2.664,.061)
            for y in [1.376,1.879,3.833,4.226]:
                tube('iron',y,y+.162,.355,8,.021)
            tube('cyan',4.384,4.394,.155,8)
        elif family==3:
            tube('iron',.511,2.123,.284,12,.034)
            tube('dark',1.95,4.37,.351,12,.071)
            for j in range(5):
                y=2.1+j*.395
                tube('steel',y,y+.26,.39,12,.035)
                tube('gold',y+.25,y+.294,.382,12)
            tube('olive',3.97,4.382,.446,12,.047)
            tube('dark',4.371,4.389,.336,12)
            tube('red',4.385,4.394,.203,12)
            for s in [-1,1]:
                box('iron',s*.326,2.369,2.344,.126,2.813,.126,.03)
        else:
            tube('iron',.632,1.469,.296,10,.042)
            tube('steel',1.391,4.059,.166,12)
            for j in range(5):
                y=1.763+j*.31
                tube('olive',y,y+.237,.192,10,.018)
            tube('gold',3.629,3.761,.184,12)
            tube('iron',3.954,4.382,.241,8,.045)
            tube('dark',4.375,4.394,.149,10)
        if export:
            for j in range(3):
                y=1.118+j*.205
                tube('gold' if j==0 else 'iron',y,y+.114,.428 if family==4 else .35,10,.021)
    # Recessed wheel, live axle and paired suspension cover.
    group=defaultdict(list)
    kits['Bogey']=(group,(0,0,0))
    drum('rubber',(0,0,0),0,.335,.45,20,.038)
    for s in [-1,1]:
        drum('steel',(s*.218,0,0),0,.277,.048,18,.012)
        drum('iron',(s*.245,0,0),0,.232,.032,16)
        drum('olive',(s*.267,0,0),0,.139,.055,12,.014)
        drum('steel',(s*.309,0,0),0,.074,.042,10)
        if lod==0:
            for j in range(8):
                f=j*pi/4
                drum('gold' if j==0 else 'steel',(s*.27,.192*cos(f),.192*sin(f)),0,.022,.028,6)
    return kits

dst=Path(__file__).resolve().parents[2]/"Assets/TankiIntegration/Runtime/Resources"
palette={'olive':'cadce5','iron':'263b51','steel':'7895aa','dark':'1b222a','rubber':'10121b','gold':'ff9925','cyan':'44ebff','blue':'267391','red':'ff5228'}
palette.update({'signal'+str(i):'36dffd' for i in range(3)})
sets=[tank(i) for i in range(3)]
packs={key:[variant[key] for variant in sets] for key in sets[0]}
for label,levels in packs.items():
 with (dst/('Steel35'+label+'.bytes')).open('wb') as file:
  for level,(g,pivot) in enumerate(levels):
   batch=[]
   for c,tri in g.items():
     if not tri:continue
     a=np.asarray(tri,dtype=float)
     a-=np.array(pivot)
     # Reorient to Unity, clockwise front faces. Recompute explicit normals.
     p=a[:,[0,2,1]][:,:,[0,2,1]]
     n=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
     n/=np.linalg.norm(n,axis=1,keepdims=True)
     rgba=list(bytes.fromhex(palette[c]))+[{'olive':255,'gold':170,'cyan':85,'red':85,'signal0':16,'signal1':30,'signal2':44}.get(c,0)]
     batch.append(np.c_[p.reshape(-1,3),n.repeat(3,0),np.tile(rgba,(len(n)*3,1))])
   v,i=np.unique(np.concatenate(batch).round(6),axis=0,return_inverse=True)
   print(label,len(v),i.size//3)
   assert len(v)<65536 and abs(v[:,:3]).max()<4
   file.write(struct.pack('<ii',len(v),i.size))
   for a in v:
    file.write(struct.pack('<6h4B',*np.rint(a[:3]*8000).astype(int),*np.rint(a[3:6]*32767).astype(int),*a[6:].astype(int)))
   file.write(i.ravel().astype('<u2').tobytes())
