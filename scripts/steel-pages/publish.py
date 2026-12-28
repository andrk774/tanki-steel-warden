"""Build and test the Pages overlay. Only --publish writes to GitHub."""
import argparse, functools, hashlib, http.server, json, os, subprocess, tempfile, threading, time, urllib.request
from pathlib import Path
here=Path(__file__).resolve().parent
root=here.parents[1]
repo="andrk774/tanki-steel-warden"
url=f"https://github.com/{repo}.git"
base="https://andrk774.github.io/tanki-steel-warden/"
args=argparse.ArgumentParser()
args.add_argument("--publish",action="store_true")
args.add_argument("--screenshot",type=Path,default=root/"Builds/pages-smoke.png")
args.add_argument("--reference",type=Path,help="Optional local gh-pages clone for deduplication")
opt=args.parse_args()
def run(*cmd,cwd=root):
    subprocess.run(cmd,cwd=cwd,check=True)
def capture(*cmd,cwd=root):
    return subprocess.check_output(cmd,cwd=cwd,text=True).strip()
def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
with tempfile.TemporaryDirectory(dir=root/'Builds') as tmp:
    site=Path(tmp)/'site'
    site.mkdir()
    run("python3",here/"build.py",site)
    manifest=json.loads((site/'version.json').read_text())
    if opt.publish and not manifest['unitySourceCommit']:
        raise RuntimeError('Publish requires verified Unity output and a source revision')
    run("node",here/"test-guest.cjs",site)
    for script in sorted(site.glob('*.js')):
        run('node','--check',script)
    with http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=tmp)) as httpd:
        threading.Thread(target=httpd.serve_forever,daemon=True).start()
        try:
            subprocess.run(['node',here/'check.cjs',f'http://127.0.0.1:{httpd.server_port}/site/',opt.screenshot.resolve()],check=True,cwd=root,timeout=600)
        finally:httpd.shutdown()
    if not opt.publish:print('Local smoke OK');raise SystemExit()
    # Create an isolated checkout. A concurrent release cannot be overwritten.
    checkout=Path(tmp)/'deploy'
    src=opt.reference.resolve() if opt.reference else url
    run('git','clone','--no-checkout','--single-branch','--branch','gh-pages',src,checkout)
    def git(*a):run('git',*a,cwd=checkout)
    if opt.reference:git('remote','set-url','origin',url)
    head=capture('git','rev-parse','HEAD',cwd=checkout)
    if head!=capture('git','ls-remote',url,'refs/heads/gh-pages').split()[0]:raise RuntimeError('Refresh your reference clone')
    files={p.relative_to(site) for p in site.rglob('*') if p.is_file()}
    previous=set(map(Path,capture('git','ls-tree','-r','--name-only','HEAD',cwd=checkout).splitlines()))
    # Keep older release trees in the Git index without copying their large files to disk.
    if Path('catalog/index.html') not in previous:raise RuntimeError('Missing 3D catalogue')
    git('read-tree','HEAD')
    git('checkout','HEAD','--','catalog')
    run('python3',here/'catalog.py',checkout/'catalog/index.html')
    incoming={f.parts[0] for f in files}
    retained={f for f in previous if f.parts[0] not in incoming and
              (f.parts[0]=='landing' or f.parts[0].startswith('release-'))}
    expected=files|retained|{f.relative_to(checkout) for f in (checkout/"catalog").rglob("*") if f.is_file()}
    if previous-expected:raise RuntimeError('Review unexpected removal: '+str(sorted(previous-expected)))
    for f in site.iterdir():f.rename(checkout/f.name)
    git('add','--','catalog',*sorted(incoming))
    if set(map(Path,capture('git','ls-files',cwd=checkout).splitlines()))!=expected:raise RuntimeError("Unexpected Git index")
    if capture('git','diff','--cached','--name-only',cwd=checkout):
        uid=capture('gh','api','users/andrk774','--jq','.id')
        git('-c','user.name=andrk774','-c',f'user.email={uid}+andrk774@users.noreply.github.com','commit','-qm','Publish tested Steel Warden WebGL build')
        git('-c','http.postBuffer=157286400','-c','http.version=HTTP/1.1','push','origin','HEAD:refs/heads/gh-pages')
    rev=capture('git','rev-parse','HEAD',cwd=checkout)
    print(rev,flush=True)
    for i in range(45):
        status=json.loads(capture('gh','api',f'repos/{repo}/pages/builds/latest'))
        if status.get('commit')==rev:
            if status['status']=='built':break
            if status['status']=='errored':raise RuntimeError(status.get('error'))
        time.sleep(8)
    else:raise TimeoutError('Pages build')
    for path in sorted(files):
        if path.name not in ['index.html','version.json','auth.js','guest.js','hangar.js','landing.js','lobby.js','maps.json','sandbox.json','pilot.js','pilot.css','briefing.js'] and '/Build/' not in str(path):continue
        local=sha(checkout/path)
        for attempt in range(6):
            try:
                with urllib.request.urlopen(base+str(path)+'?build='+rev,timeout=100) as response:
                    if hashlib.sha256(response.read()).hexdigest()==local:break
            except OSError as error:print(str(error))
            time.sleep(6)
        else:raise RuntimeError('Published file mismatch: '+str(path))
    print(base,'verified')
