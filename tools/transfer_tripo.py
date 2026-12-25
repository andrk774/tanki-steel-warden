"""Bake Tripo GLBs onto SW01 meshes. Python 3, numpy, scipy, Pillow, xatlas 0.0.11.
Run python tools/transfer_tripo.py DIR containing Hunter.glb and Titan.glb.
"""
import io, json, struct, sys, uuid, re, hashlib
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt
import xatlas

ROOT = Path(__file__).resolve().parents[1]/'Assets/TankiIntegration/Runtime/Resources'
SIZE = 2048


def meta(path, linear=False):
    template = 'BorealSteel.png.meta' if path.suffix == '.png' else 'WardenHunter.bytes.meta'
    data = (ROOT/template).read_text()
    guid = uuid.uuid5(uuid.NAMESPACE_URL, 'steel-warden/'+path.name).hex
    data = re.sub('guid: [a-f0-9]{32}', 'guid: '+guid, data, count=1)
    data = data.replace('maxTextureSize: 512', 'maxTextureSize: '+str(SIZE))
    if linear:
        data = data.replace('sRGBTexture: 1', 'sRGBTexture: 0')
    Path(str(path)+'.meta').write_text(data)


def donor(path):
    with path.open('rb') as f:
        magic, version, _, length, _ = struct.unpack('<4s4I', f.read(20))
        assert magic == b'glTF' and version == 2
        g = json.loads(f.read(length))
        f.read(8)
        data = f.read()
    def view(i):
        v = g['bufferViews'][i]
        start = v.get('byteOffset',0)
        return data[start:start+v['byteLength']]
    def acc(i):
        a = g['accessors'][i]
        return np.frombuffer(view(a['bufferView']), {5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']],
                             offset=a.get('byteOffset',0)).reshape(a['count'],-1)
    p = g['meshes'][0]['primitives'][0]
    tri = acc(p['indices']).reshape(-1,3)
    uv = acc(p['attributes']['TEXCOORD_0'])[tri]
    xyz = acc(p['attributes']['POSITION'])[:,[2,1,0]] * [-1,1,-1]
    # Align track width, ground, turret roof and muzzle to the original scene.
    titan = path.stem == 'Titan'
    xyz *= np.array([3.985,2.678,4.956] if titan else [3.745,2.938,4.946])/np.ptp(xyz,axis=0)
    xyz += [0,.062,.258 if titan else .273]
    def texture(slot):
        img = g['images'][g['textures'][slot['index']]['source']]
        return np.asarray(Image.open(io.BytesIO(view(img['bufferView']))).convert('RGB'))
    m = g['materials'][0]
    maps = m['pbrMetallicRoughness']
    return xyz[tri], uv, [texture(slot) for slot in (maps['baseColorTexture'],maps['metallicRoughnessTexture'],m['normalTexture'])]


def unwrap(name):
    titan = name == 'Titan'
    deck, mount, track = (1.36,-.2,1.525) if titan else (1.62,-.15,1.405)
    # One representative copy for each repeating local mesh.
    offsets = [(0,0,0),(0,deck,mount),(0 if titan else -.32,deck+(.53 if titan else .48),mount),
               (-track,.54,-.35),(-track,.15,0),(-.23,deck+.948,mount-.4),(-track+.32,.54,0)]
    raw = (ROOT/('Warden'+name+'.bytes')).read_bytes()
    f = io.BytesIO(raw)
    assert f.read(4)==b'SW01'
    atlas = xatlas.Atlas()
    parts = []
    for offset in offsets:
        n,k = struct.unpack('<II',f.read(8))
        v = np.frombuffer(f.read(25*n),dtype='6<f4,u1')
        pos = v['f0'][:,:3].copy()
        faces = np.frombuffer(f.read(2*k),'<u2').astype('i4').reshape(-1,3)
        atlas.add_mesh(pos,faces)
        parts.append((pos+offset,faces))
    assert not f.read()
    opts = xatlas.PackOptions()
    opts.resolution, opts.padding = SIZE, 6
    atlas.generate(pack_options=opts)
    assert atlas.atlas_count==1
    side = ROOT/('Tripo'+name+'.bytes')
    points, coords = [], []
    with side.open('wb') as out:
        out.write(b'UV01'+hashlib.sha256(raw).digest())
        for i,(pos,faces) in enumerate(parts):
            ids,idx,uv = atlas[i]
            assert len(ids)<65536 and np.array_equal(ids[idx],faces)
            out.write(struct.pack('<I',len(ids)))
            out.write(ids.astype('<u2').tobytes())
            out.write(uv.astype('<f4').tobytes())
            out.write(idx.astype('<u2').tobytes())
            points.append(pos[faces])
            coords.append(uv[idx])
    meta(side)
    return np.vstack(points),np.vstack(coords)


def unit(v):
    return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-10)


def basis(xyz,uv):
    a,b = (xyz[:,1:]-xyz[:,:1]).transpose(1,0,2)
    c,d = (uv[:,1:]-uv[:,:1]).transpose(1,0,2)
    sign = np.sign(c[:,0]*d[:,1]-c[:,1]*d[:,0])[:,None]
    x = unit((a*d[:,1:]-b*c[:,1:])*sign)
    y = unit((b*c[:,:1]-a*d[:,:1])*sign)
    return np.stack([x,unit(y-x*(x*y).sum(1,keepdims=True))],axis=1)


def raster(uv):
    # Barycentric locations of texel centres.
    for i,t in enumerate(uv*SIZE-.5):
        lo = np.maximum(np.ceil(t.min(0)).astype(int),0)
        hi = np.minimum(np.floor(t.max(0)).astype(int),SIZE-1)
        if np.any(lo>hi): continue
        a,b = t[1:]-t[0]
        det = a[0]*b[1]-a[1]*b[0]
        if abs(det)<1e-8: continue
        y,x = np.mgrid[lo[1]:hi[1]+1,lo[0]:hi[0]+1]
        dx,dy = x-t[0,0],y-t[0,1]
        u,v = (dx*b[1]-dy*b[0])/det,(dy*a[0]-dx*a[1])/det
        ok = (u>=0)&(v>=0)&(u+v<=1)
        if ok.any():
            yield i,y[ok],x[ok],np.stack([(1-u-v)[ok],u[ok],v[ok]],axis=1)


def bake(name):
    src,st,maps = donor(Path(sys.argv[1])/(name+'.glb'))
    dst,dt = unwrap(name)
    print(name,'UV ready',len(dst),flush=True)
    # Dense area-weighted surface sampling avoids projecting across UV seams.
    area = np.linalg.norm(np.cross(src[:,1]-src[:,0],src[:,2]-src[:,0]),axis=1)
    rng = np.random.default_rng(42)
    tri = rng.choice(len(src),2200000,p=area/area.sum())
    bary = rng.dirichlet([1,1,1],len(tri))
    tree = cKDTree(np.einsum('ij,ijk->ik',bary,src[tri]))
    tex = np.einsum('ij,ijk->ik',bary,st[tri])
    sb = basis(src,st*[1,-1])
    db = basis(dst,dt)
    pixels = np.zeros((SIZE,SIZE,7),np.uint8)
    valid = np.zeros((SIZE,SIZE),bool)
    def transfer(batch):
        samples = np.vstack([weights@dst[i] for i,y,x,weights in batch])
        idx = tree.query(samples,workers=3)[1]
        faces = np.repeat([q[0] for q in batch],[len(q[1]) for q in batch])
        uv = tex[idx].clip(0,.9999999)
        col,mr,n = [m[(uv[:,1]*len(m)).astype(int),(uv[:,0]*m.shape[1]).astype(int)] for m in maps]
        # Rotate tangent-space deviations to the new islands.
        world = np.einsum('ij,ijk->ik',n[:,:2]/127.5-1,sb[tri[idx]])
        norm = np.einsum('ij,ikj->ik',world,db[faces])
        y,x = [np.concatenate([q[j] for q in batch]) for j in (1,2)]
        pixels[y,x] = np.column_stack([col,((norm+1)*127.5).clip(0,255),mr[:,1:]])
        valid[y,x] = True
    batch,size = [],0
    for record in raster(dt):
        batch.append(record)
        size += len(record[1])
        if size>=80000:
            transfer(batch)
            batch,size = [],0
    if batch: transfer(batch)
    assert valid.mean()>.15
    near = distance_transform_edt(~valid,return_distances=False,return_indices=True)
    pixels = pixels[tuple(near)][::-1]
    for suffix,channels in [('Color',slice(0,3)),('Surface',slice(3,7))]:
        path = ROOT/('Tripo'+name+suffix+'.png')
        Image.fromarray(pixels[:,:,channels]).save(path)
        meta(path,suffix=='Surface')
    print(name,'coverage',valid.mean(),flush=True)


for model in (sys.argv[2:] or ("Hunter","Titan")):
    bake(model)
