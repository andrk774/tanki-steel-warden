from pathlib import Path
import struct
import numpy as np
# Параметрическая модель. В расчётах Z направлена вверх, Y вдоль орудия.
from math import cos, sin, pi


from collections import defaultdict


def tank(detail):
    parts = [defaultdict(list) for _ in range(3)]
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
        if lod and c not in ['cyan','red','gold']:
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
    # Additional bolt-on side armour for heavy chassis
    group=defaultdict(list)
    heavy=group
    for s in [-1,1]:
        for i in range(3):
            y=-1.04+i*1.12
            slab('olive',.87,1.408,.184,1.074,.051,s*1.906,y,.042)
            box('iron',s*2,y,1.15,.04,.943,.12)
            box('gold',s*2.024,y-.334,1.15,.021,.11,.11)
    group=parts[1]
    # Башня. Ломаный лоб, две накладные щеки, кормовой отсек.
    def octagon(w,rear,front,a,b):
        return [(-w+a,rear),(w-a,rear),(w,rear+a),(w,front-b),(w-b,front),(-w+b,front),(-w,front-b),(-w,rear+a)]
    loft('olive',[(1.735,octagon(.89,-1.47,.67,.23,.32)),(1.898,octagon(1.122,-1.609,.866,.258,.419)),(2.34,octagon(1.131,-1.6,.849,.231,.447)),(2.645,octagon(.813,-1.357,.536,.196,.299)),(2.678,octagon(.767,-1.31,.497,.158,.275))])
    slab('olive',1.949,2.372,1.765,.492,.118,y=-1.549,b=.051)
    for s in [-1,1]:
        for k in range(3):
            box('iron',s*(.416+k*.098),-1.799,2.163,.061,.041,.241)
        # Накладная броня
        def pad(w,start,end,t):
            return [(s*.416,start),(s*w,start),(s*w,end-t),(s*(w-t),end),(s*.416,end)][::s]
        loft('olive',[(1.898,pad(1.134,-.943,.907,.489)),(1.978,pad(1.224,-1.037,.97,.524)),(2.344,pad(1.224,-1.037,.954,.529)),(2.537,pad(1.019,-.932,.828,.408))])
        for off in [-.112,.112]:
            y=off-.448
            a=[(s*1.226,y+dy,z) for dy,z in [(.137,2.004),(.275,2.004),(.069,2.315),(-.069,2.315)]]
            face('gold',a[::s])
        box('dark',s*1.135,-1.232,2.156,.066,.316,.254)
        for j in range(3):box('steel',s*1.177,-1.232,2.076+j*.074,.031,.286,.026)
        loft('olive',[(2.312,rect(.521,.47,.055)),(2.544,rect(.492,.463,.055)),(2.602,rect(.394,.378,.049))],2,(s*.686,.647,0))
        box('dark',s*.698,.801,2.479,.403,.184,.164,.038)
        box('steel',s*.698,.893,2.491,.368,.041,.132,.018)
        box('cyan',s*.698,.917,2.49,.268,.013,.067)
        for p in [-.972,-.145]:
            for t in [-1,1]:box('iron',s*.725,p+t*.09,2.701,.042,.046,.096)
            box('steel',s*.725,p,2.748,.046,.22,.048)
    slab('dark',2.67,2.702,.72,.62,.119,x=-.274,y=-.646,b=.01)
    slab('olive',2.702,2.741,.696,.596,.111,x=-.274,y=-.646)
    slab('iron',2.664,2.884,.51,.441,.061,x=.342,y=-.487,b=.052)
    box('dark',.342,-.253,2.78,.344,.063,.126)
    box('blue',.342,-.218,2.78,.249,.028,.071)
    # Маска и ствол поворачиваются вместе, точка опоры у основания.
    group=parts[2]
    def tube(c,start,end,r,n=16,b=0):
        drum(c,(0,(start+end)/2,2.164),1,r,end-start,n,b,pi/n)
    tube('dark',.603,1.051,.414,8,.042)
    tube('olive',.926,1.302,.39,8,.064)
    tube('iron',1.279,1.377,.262,16,.026)
    tube('steel',1.33,2.023,.189,20)
    tube('iron',1.931,2.117,.223,20,.024)
    tube('steel',2.098,3.889,.196,20)
    for j in range(0 if lod else 5):
        y=2.256+j*.225
        for k in [-3,-1,1,3,7,9,11,13]:
            # Тёмные вставки параллельны граням кожуха.
            a=k*pi/10
            ring=rect(.146,.043)
            first=len(group['dark'])
            loft('dark',[(.19,ring),(.1945,ring)],0)
            for tri in group['dark'][first:]:
                for index,p in enumerate(tri):
                    u,v,w=p
                    tri[index]=[u*cos(a)-w*sin(a),y+v,2.164+u*sin(a)+w*cos(a)]
    tube('gold',3.521,3.614,.202,20)
    tube('iron',3.821,3.957,.213,16,.012)
    tube('steel',3.917,4.386,.264,8,.033)
    for s in [-1,1]:
        for j in range(2):box('dark',s*.245,4.049+j*.185,2.164,.009,.111,.18)
    tube('dark',4.375,4.391,.176,8)
    tube('rubber',4.39,4.394,.122,12)

    return parts+[heavy]

dst=Path(__file__).resolve().parents[2]/"Assets/TankiIntegration/Runtime/Resources"
palette={'olive':'7a845f','iron':'34434d','steel':'74828f','dark':'1b222a','rubber':'10121b','gold':'ffaf25','cyan':'68ecff','blue':'267391','red':'ff5228'}
lods=[tank(l) for l in range(3)]
for name,ix in [('VanguardBody',0),('VanguardTurret',1),('VanguardBarrel',2),('VanguardHeavy',0)]:
 with (dst/(name+'.bytes')).open('wb') as file:
  for lod in lods:
   batch=[]
   for g in ([lod[0],lod[3]] if name=='VanguardHeavy' else [lod[ix]]):
    for c,tri in g.items():
     if not tri:continue
     a=np.asarray(tri)
     a-=np.array([(0,0,0),(0,-.273,1.683),(0,.765,2.164)])[ix]
     # Reorient to Unity, clockwise front faces. Recompute explicit normals.
     p=a[:,[0,2,1]][:,:,[0,2,1]]
     n=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
     n/=np.linalg.norm(n,axis=1,keepdims=True)
     rgba=list(bytes.fromhex(palette[c]))+[{'olive':255,'gold':170,'cyan':85,'red':85}.get(c,0)]
     batch.append(np.c_[p.reshape(-1,3),n.repeat(3,0),np.tile(rgba,(len(n)*3,1))])
   v,i=np.unique(np.concatenate(batch).round(6),axis=0,return_inverse=True)
   print(name,len(v),i.size//3)
   assert len(v)<65536 and abs(v[:,:3]).max()<4
   file.write(struct.pack('<ii',len(v),i.size))
   for a in v:
    file.write(struct.pack('<6h4B',*np.rint(a[:3]*8000).astype(int),*np.rint(a[3:6]*32767).astype(int),*a[6:].astype(int)))
   file.write(i.ravel().astype('<u2').tobytes())
