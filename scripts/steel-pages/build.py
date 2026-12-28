import hashlib,json,re,shutil,os,subprocess
from pathlib import Path
import sys
root=Path(__file__).resolve().parents[2]
os.chdir(Path(__file__).parent)
s=Path(sys.argv[1]);b=root/'Builds';w=b/'WebGL';n=root/'network'
if not s.is_absolute() or any(p.name!='.git' for p in s.iterdir()):raise RuntimeError('Expected empty isolated checkout')
html=(w/'index.html').read_text()
active=re.search('release-[a-f0-9]{16}',html)[0]
# The generated player defines its own version. Never relabel a cached binary.
version=re.search(r'productVersion:\s*"([0-9]+[.][0-9]+(?:[.][0-9]+)?)"',html)[1]

def source_commit():
 marker=root/'VERIFIED.txt'
 revision=os.getenv('WARDEN_SOURCE_COMMIT')
 if marker.is_file():
  stamp=re.search(r'^Source commit ([a-f0-9]{40})$',marker.read_text(),re.M)
  if stamp:
   if revision and revision!=stamp[1]:raise RuntimeError('Source commit conflicts with VERIFIED.txt')
   revision=stamp[1]
 elif not revision and (root/'.git').exists():
  def git(*args):return subprocess.check_output(['git',*args],cwd=root,text=True).strip()
  if not git('status','--porcelain'):revision=git('rev-parse','HEAD')
 if revision and not re.fullmatch('[a-f0-9]{40}',revision):raise RuntimeError('Expected full source commit SHA')
 return revision

revision=source_commit()
verified=(b/'build-result.json').exists() or (b/'mode-validation.json').exists()
if verified:
 # Apply the same report and stage checks as the licensed runner.
 subprocess.run(['node','-e',"require('./scripts/verify-player.cjs')(process.cwd())"],cwd=root,check=True)

for p in w.rglob('*'):
 if p.is_dir() or p.relative_to(w).parts[0]=='landing' or p.suffix in ['.meta','.br','.gz','.gif'] or p.name in ['friends.js','chat.js','support.js','squad.js','referrals.js','tankcoins.js']:continue
 q=s/p.relative_to(w)
 if q.relative_to(s).parts[0].startswith('release-') and q.relative_to(s).parts[0]!=active:continue
 q.parent.mkdir(exist_ok=True,parents=True)
 shutil.copyfile(p,q)
for f in ['LICENSE','THIRD_PARTY_NOTICES.md']:shutil.copyfile(root/f,s/f)
(s/'.nojekyll').touch()
def edit(f,fun):(s/f).write_text(cache_tags(fun((w/f).read_text())))
def cache_tags(text):
 return re.sub(r"""(?<=['"])([a-zA-Z0-9_-]+[.](?:css|js))(?:[?]v=[a-zA-Z0-9._-]+)?(?=['"])""",
               lambda m:m[1]+'?v='+version,text)

# Invalidate every top-level script and stylesheet, including existing ?v= tags.
# Unity loader/framework files already use an immutable release-<digest>/Build path.
html=cache_tags(html)
pilot_tag=f'<script src="pilot.js?v={version}">'
html=html.replace(pilot_tag,f'<script src="guest.js?v={version}"></script>'+pilot_tag)
(s/'index.html').write_text(html)
auth=cache_tags((w/'auth.js').read_text()).splitlines()
(s/'auth.js').write_text('\n'.join(l for l in auth[:17] if 'src=' not in l or 'hangar.js' in l or 'lobby.js' in l)+"""
document.body.classList.add('in-game');
window.wardenProfile=guestPilot;
window.dispatchEvent(new CustomEvent('tanki-profile',{detail:guestPilot}));
window.startTanki();
})();""")
edit('lobby.js',lambda t:t.replace('Обычный бой — 2–8 игроков. Захват флага — 10 на 10. Бронь места на 2 минуты.','Выберите арену или операцию, затем нажмите «Войти в бой».').replace('Standard rooms seat 2–8 players. Capture the flag is 10 vs 10. Seats are held for two minutes.','Select a mission or a CTF arena and enter the battle.').replace('header,server,intro,controls,cupBox,guide,preview,status,content','header,intro,cupBox,guide,status,content').replace('Сетевой бой','Бой с ботами').replace('Network battle','Bot battle'))
p=json.load(open('profile.json'))
hulls=['Wasp','Hornet','Hunter','Viking','Dictator','Titan','Mammoth']+['H%02d'%i for i in range(1,7)]
guns=['Smoky','Twins','Railgun','Firebird','M65 Vulcan']+['T%02d'%i for i in range(1,7)]
p.update(name='Гость',id='guest-v38',trainingCompleted=True,online=True,inventory=hulls+guns,
         loadout=dict(hull='Titan',gun='T01',paint=''))
mods={}
def add(f):
 if f in mods:return
 t=(n/f).read_text().replace('},500).unref()','},500)').replace('now-p.lastInput>15000||','')
 mods[f]=t
 for dep in re.findall(r"""require\(['"]\./([^'"]+)""",t):add(dep)
add('arena.cjs')
add('league38.cjs')
(s/'guest.js').write_text('const guestPilot='+json.dumps(p)+',guestParts='+json.dumps(dict(hull=hulls,gun=guns))+';\n(()=>{const factories={'+',\n'.join(json.dumps('./'+k)+':function(module,require){\n'+t+'\n}' for k,t in mods.items())+'};\n'+Path('guest.js').read_text()+'\n})();')
(s/'maps.json').write_text('{'+','.join(json.dumps(f.stem[6:])+':'+f.read_text() for f in sorted(b.glob('arena-*Battle.json')) if f.name!='arena-SandboxBattle.json')+',"rules":'+(b/'arena-rules.json').read_text()+'}')
shutil.copyfile(b/'arena-SandboxBattle.json',s/'sandbox.json')
edit('briefing.js',lambda t:t.replace("if(map!==name){","if(map!==name){if(name==='SandboxBattle')window.dispatchEvent(new Event('warden-sandbox'));"))
p=s/'landing.js'
t=cache_tags(p.read_text()).replace('Для игры нужен аккаунт.','Гостевой режим без регистрации.').replace('You need an account to play.','Guest mode.')
t=t.replace("update:'v39 · Кинематографическая графика'", "catalog:'3D-каталог · 63',update:'v39 · Кинематографическая графика'").replace("update:'v39 · Cinematic graphics'", "catalog:'3D gallery · 63',update:'v39 · Cinematic graphics'")
t=t.replace('<a class="sw-text-button" href="#sw-footage">','<a class="sw-text-button" href="catalog/" data-copy="catalog"></a></div><div><a class="sw-text-button" href="#sw-footage">')
for key,values in [('balance',['Играйте без регистрации. В этой версии доступны одиночные операции и бои с ботами. Общий рейтинг, покупки и сохранение прогресса на сервере отключены.','Guest sessions support solo missions and bot battles. Online rankings, purchases and cloud saves are disabled.']),('networkText',['В «Комнатах» открой «Титаны». Выбери захват флага, регби, осаду или охоту на джаггернаута. В мастерской есть девять серий для пушек, корпусов и модулей.','Open Rooms, then Titans. Pick Capture the Flag, Rugby, Siege or Juggernaut. Find nine finishes for guns, hulls and modules in the workshop.'])]:
 for v in values:
  t=re.sub(key+r""":\s*'[^']*'""",key+'TEMP: '+repr(v),t,count=1)
 t=t.replace(key+'TEMP',key)
p.write_text(t.replace('An account is required.','No account required.').replace('Build your tank. Learn the ropes. Enter the arena with a friend.','Choose Titans in Rooms to join a 6 vs 6 battle.').replace('Вместе на одной арене','Титаны · 6 на 6').replace('Собрать свой танк','Войти в ангар'))
# The network launcher serves these two entry points only on the dedicated origin.
# Remove social/account tabs. Keep actual room lists and reservations.
lobby=cache_tags((w/'lobby.js').read_text())
lobby=lobby[:lobby.index('    if(data.privateMatch)content')]+lobby[lobby.index('    if(!data.reservation||data.rooms'):]
lobby=lobby[:lobby.index("    content.append(el('h3',text('Пригласить друга")]+lobby[lobby.index("    selected.dataset.key='seat'"):]
lobby=lobby.replace("text('Сетевой бой','Online battle')","text('Сетевая игра','Network')+' · '+guestPilot.name")
(s/'lan-lobby.js').write_text(lobby)
lan=(s/'landing.js').read_text()
lan=lan.replace('В этой версии доступны одиночные операции и бои с ботами.', 'Подключите друзей по адресу сервера и выберите одну карту в комнатах.')
lan=lan.replace('Guest sessions support solo missions and bot battles.', 'Join the same server and select the same arena to play with friends.')
lan=lan.replace('Гостевой режим без регистрации.', 'Сетевая игра без регистрации.').replace('No account required.', 'Network play. No account required.')
lan=lan.replace('Титаны · 6 на 6','Сетевая игра · 6 на 6')
lan=lan.replace('Общий рейтинг, покупки и сохранение прогресса на сервере отключены.','Лига и кланы действуют на этом сервере до завершения сеанса.').replace('Online rankings, purchases and cloud saves are disabled.','Rankings and clans are shared during this LAN session.')
(s/'lan-landing.js').write_text(lan)
p=s/'lobby.js';t=p.read_text();p.write_text(t[:t.index('    if(data.privateMatch)content')]+t[t.index("    selected.dataset.key='seat'"):])
with (s/'lobby.css').open('w') as out:out.write((w/'lobby.css').read_text()+'\n.flag-cup details,#steel-hangar .wallet .coins{display:none!important}\n')

for suffix in ('data','wasm','framework.js','loader.js'):
 if not (s/active/'Build'/('WebGLStaging.'+suffix)).stat().st_size:raise RuntimeError(suffix)
if 'guest.js' not in (s/'index.html').read_text():raise RuntimeError('Missing guest adapter')
for f in s.rglob('*'):
 if f.is_file() and '.git' not in f.parts and (f.stat().st_size>=100*1024**2 or f.suffix in ['.env','.key','.pem','.log']):raise RuntimeError(f)
def checksum(path):
 digest=hashlib.sha256()
 with path.open('rb') as stream:
  for chunk in iter(lambda:stream.read(1024*1024),b''):digest.update(chunk)
 return digest.hexdigest()

hashes={f.relative_to(s).as_posix():checksum(f) for f in sorted(s.rglob('*'))
        if f.is_file() and '.git' not in f.parts and f!=s/'version.json'}
if verified:
 for name,digest in hashes.items():
  if name.startswith(active+'/Build/') and checksum(b/'WebGLStaging'/'Build'/Path(name).name)!=digest:
   raise RuntimeError('Player differs from verified Unity output: '+name)
manifest=dict(version=version,release=active,sourceCommit=revision,webUiSourceCommit=revision,
              unitySourceCommit=revision if verified else None,sha256=hashes)
(s/'version.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(active,flush=True)
