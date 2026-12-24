"""python mobile.py Forge27 catalog opt.so (NumPy + Pillow). Keep the desktop assets untouched."""
from pathlib import Path
import numpy as np, struct, sys, io, json
from PIL import Image
import ctypes as C
lib=C.CDLL(str(Path(sys.argv[3]).resolve()))
P,S=C.c_void_p,C.c_size_t
lib.meshopt_simplify.argtypes=[P,P,S,P,S,S,S,C.c_float,C.c_uint,P]
lib.meshopt_simplify.restype=S
lib.meshopt_optimizeVertexCache.argtypes=[P,P,S,S]
lib.meshopt_optimizeVertexCache.restype=None
src,cat=map(Path,sys.argv[1:3])
out=cat/'mobile'
out.mkdir(exist_ok=True)
rows=[]
for i in range(1,64):
 for part in range(2 if i in (18,52) else 1):
  key=f'{i}-{part}'
  raw=(src/f'p{i}_{part}.bytes').read_bytes()
  sig,size=struct.unpack_from('<II',raw)
  assert sig==0x39325753
  p=8+size
  old=(cat/(key+'.bin')).read_bytes()
  oldn,oldm=struct.unpack_from('<II',old)
  assert (oldn,oldm)==struct.unpack_from('<II',raw,p)

  n,m=struct.unpack_from('<II',raw,p);p+=8
  v=np.frombuffer(raw,'<i2',8*n,p).reshape(n,8).copy();p+=16*n
  ao=np.frombuffer(raw,'u1',n,p).copy();p+=n
  ix=np.frombuffer(raw,'<u2',m,p)
  assert 0<m<=oldm and m%3==0 and ix.max()<n and n<=65535
  pos=np.ascontiguousarray(v[:,:3],dtype=np.float32)/32767
  source=ix.astype(np.uint32)
  dest=np.empty_like(source)
  error=C.c_float()
  m=lib.meshopt_simplify(dest.ctypes.data,source.ctypes.data,m,pos.ctypes.data,n,12,
                          3*int((m//3)*(.68 if i<=18 else .54)),.014,0,C.byref(error))
  assert 0<m<=oldm and m%3==0 and error.value<=.01401
  lib.meshopt_optimizeVertexCache(source.ctypes.data,dest.ctypes.data,m,n)
  verts,indices=np.unique(source[:m],return_inverse=True)
  ix=indices.astype('<u2');v=v[verts];ao=ao[verts];n=len(v)
  assert ix.max()<n and np.all(np.ptp(v[:,:3].astype(float),axis=0)>0)
  bad=~v[:,3:6].any(axis=1)
  if bad.any():
   pos=v[:,:3].astype(float)
   a,b,c=ix.reshape(-1,3).T
   face=np.cross(pos[b]-pos[a],pos[c]-pos[a])
   normal=np.zeros_like(pos)
   for inds in (a,b,c):np.add.at(normal,inds,face)
   for j in np.flatnonzero(bad):
    vec=normal[j]
    if not np.any(vec):
     good=np.flatnonzero(~bad)
     vec=v[good[np.argmin(np.sum((pos[good]-pos[j])**2,axis=1))],3:6].astype(float)
    v[j,3:6]=np.rint(vec*32767/np.linalg.norm(vec))
  assert v[:,3:6].any(axis=1).all()
  im=Image.open(io.BytesIO(raw[8:8+size])).convert('RGB')
  im.thumbnail((384,384),Image.Resampling.LANCZOS)
  w,h=im.size
  if not part:
   atlas=Image.new('RGB',(w,h+16));atlas.paste(im)
   for j,c in enumerate(['#20282a','#535e50','#21272c','#c0b79a','#707d60','#495052','#42d2ea']):
    atlas.paste(c,(j*w//7,h,(j+1)*w//7,h+16))
   atlas.save(out/f'{i}.webp',quality=85)
   albedo=raw[8:8+size]
  else:assert albedo==raw[8:8+size]
  v[:,7]=32767-(32767-v[:,7].astype(float))*h/(h+16)
  mask=ao<7
  v[mask,6]=(ao[mask]+.5)*32767/7;v[mask,7]=32767*8/(h+16)
  ao[mask]=255
  (out/(key+'.bin')).write_bytes(struct.pack('<II',n,m)+v.tobytes()+ix.tobytes()+ao.tobytes())
  rows.append(dict(part=key,error=round(error.value,6),repaired=int(bad.sum()),desktop=oldm//3,mobile=m//3))
assert len(rows)==65
for folder in [cat,out]:
 print(folder,sum(p.stat().st_size for p in folder.iterdir() if p.suffix in ['.bin','.webp']))
print([sum(r[k] for r in rows) for k in ('desktop','mobile')])
(out/'report.json').write_text(json.dumps(rows,indent=1))
