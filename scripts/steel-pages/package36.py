"""Package a generated v36 site with its bundled Node server and guest launcher."""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile, ZIP_DEFLATED
import shutil, sys
root = Path(__file__).resolve().parents[2]
bundle = Path(sys.argv[1]).resolve()
archive = Path(sys.argv[2]).resolve()
assert (bundle/'site/index.html').is_file() and (bundle/'server.cjs').is_file()
assert archive.parent != bundle and bundle not in archive.parents
for file in (Path(__file__).parent/'launcher').iterdir():
    if file.suffix == '.cmd':
        (bundle/file.name).write_bytes(file.read_text().replace('\n','\r\n').encode())
    else:
        shutil.copyfile(file, bundle/file.name)
shutil.copyfile(root/'network/node_modules/ws/LICENSE',bundle/'WS-LICENSE.txt')
with ZipFile(archive, 'w', ZIP_DEFLATED, compresslevel=4) as out:
    for file in sorted(bundle.rglob('*')):
        assert not file.is_symlink()
        if file.is_dir():
            continue
        assert file.suffix not in {'.log','.meta','.key','.pem','.env'} and '.git' not in file.parts
        out.write(file,file.relative_to(bundle))
with ZipFile(archive) as inp:
    assert inp.testzip() is None
    assert len([f for f in inp.namelist() if f.endswith('.wasm')]) == 1
    for f in ('server.cjs','WS-LICENSE.txt','Network.cmd','Start.cmd','start.py','site/index.html','site/catalog/index.html','site/maps.json','site/sandbox.json','site/guest.js','site/lan-lobby.js'):
        assert inp.read(f) == (bundle/f).read_bytes()
    print('CRC OK',len(inp.namelist()),archive.stat().st_size)
digest=sha256(archive.read_bytes()).hexdigest()
archive.with_suffix('.sha256').write_text(digest+'  '+archive.name+'\n')
print(digest)
