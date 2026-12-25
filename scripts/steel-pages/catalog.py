"""Refresh the viewer and regenerate game model streams in a Pages catalogue."""
from pathlib import Path
import struct,shutil,sys
root=Path(__file__).resolve().parents[2]
base=Path(sys.argv[1]).resolve().parent
assert (base/'models.json').is_file() and (base/'mobile/63-0.bin').is_file()
out=base/'steel'
out.mkdir(exist_ok=True)
tools=root/'tools/vanguard'
src=root/'Assets/TankiIntegration/Runtime/Resources'
for name in ('Lacquer','Alloy','Slab','Cladding'):
    data=(src/('Steel35'+name+'.bytes')).read_bytes()
    if data[:2]!=b'\xff\xd8':raise ValueError('Missing surface '+name)
    (out/(name+'.jpg')).write_bytes(data)
for name in ['Vanguard'+name for name in ('Body','Heavy','Barrel')]+['Steel35Bogey','Steel35Cupola8']+['Steel35Hull'+str(i) for i in (1,2,4,5,7)]+[
        'Steel35'+part+str(i) for i in range(9,18) for part in ('Cupola','Bore')]:
    data=(src/(name+'.bytes')).read_bytes()
    p=0
    for level in range(3):
        n,m=struct.unpack_from('<II',data,p)
        end=p+8+16*n+2*m
        if not (3<=n<=65535 and 3<=m<=100000 and m%3==0 and end<=len(data)):raise ValueError(name)
        if level<2:(out/f'{name}-{level}.bin').write_bytes(data[p:end])
        p=end
    if p!=len(data):raise ValueError(name)
shutil.copyfile(tools/'viewer.min.js',base/'viewer.js')
shutil.copyfile(tools/'catalog.html',base/'index.html')
