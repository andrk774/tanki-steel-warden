import json,re,shutil,os
from pathlib import Path
import sys
root=Path(__file__).resolve().parents[2]
os.chdir(Path(__file__).parent)
s=Path(sys.argv[1]);b=root/'Builds';w=b/'WebGL';n=root/'network'
if not s.is_absolute() or any(p.name!='.git' for p in s.iterdir()):raise RuntimeError('Expected empty isolated checkout')
active=re.search('release-[a-f0-9]{16}',(w/'index.html').read_text())[0]
for p in w.rglob('*'):
 if p.is_dir() or p.relative_to(w).parts[0]=='landing' or p.suffix in ['.meta','.br','.gz','.gif'] or p.name in ['friends.js','chat.js','support.js','squad.js','referrals.js','tankcoins.js']:continue
 q=s/p.relative_to(w);q.parent.mkdir(exist_ok=True,parents=True)
 if q.relative_to(s).parts[0].startswith('release-') and q.relative_to(s).parts[0]!=active:continue
 shutil.copyfile(p,q)
for f in ['LICENSE','THIRD_PARTY_NOTICES.md']:shutil.copyfile(root/f,s/f)
(s/'.nojekyll').touch()
def edit(f,fun):(s/f).write_text(fun((w/f).read_text()))
edit('index.html',lambda t:t.replace('interface.css"','interface.css?v=38.1"').replace('pilot.css"','pilot.css?v=39.0-cinema"').replace('<script src="pilot.js">','<script src="guest.js?v=38.1"></script><script src="pilot.js?v=39.0-cinema">').replace('briefing.js"','briefing.js?v=38.1"').replace('productVersion:"0.3.0"','productVersion:"38.1"').replace('landing.js"','landing.js?v=39.0-cinema"').replace('loading.css"','loading.css?v=38.1"').replace('productName:"Tanki Unity"','productName:"Steel Warden"'))
edit('landing.js',lambda t:re.sub("    const script = document.createElement.*?script.src = 'auth.js';","""    const script = document.createElement('script'); script.src = 'auth.js?v=38.1';""",t).replace('ТАНКОВЫЕ БОИ · БРАУЗЕРНЫЙ ПРОТОТИП','STEEL WARDEN · V38.1 · WEBGL').replace('Собери свой танк. Освой полигон. Выходи на арену вместе с другом.','В комнатах выбери арену в разделе «Семь рубежей» или сразись с боссом в операции «Железный гигант».').replace('Для игры нужен аккаунт.','Гостевой режим без регистрации.').replace('0.3 ·','v38.1 ·').replace('Online battles for 2–8 players. Browse rooms, find a quick match or send a friend an invitation.','Open Rooms to choose an arena and time of day.').replace('You need an account to play.','Guest mode.'))
auth=(w/'auth.js').read_text().replace("hangar.css'","hangar.css?v=38.1'").replace("lobby.css'","lobby.css?v=38.1'").replace("hangar.src='hangar.js'","hangar.src='hangar.js?v=38.1'").replace("lobby.src='lobby.js'","lobby.src='lobby.js?v=38.1'").splitlines()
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
t=p.read_text()
t=t.replace("landing.css'","landing.css?v=38.1'")
t=t.replace("script.src = 'auth.js'","script.src = 'auth.js?v=38.1'")
t=t.replace("update:'v39 · Кинематографическая графика'", "catalog:'3D-каталог · 63',update:'v39 · Кинематографическая графика'").replace("update:'v39 · Cinematic graphics'", "catalog:'3D gallery · 63',update:'v39 · Cinematic graphics'")
t=t.replace('<a class="sw-text-button" href="#sw-footage">','<a class="sw-text-button" href="catalog/" data-copy="catalog"></a></div><div><a class="sw-text-button" href="#sw-footage">')
for key,values in [('balance',['Играйте без регистрации. В этой версии доступны одиночные операции и бои с ботами. Общий рейтинг, покупки и сохранение прогресса на сервере отключены.','Guest sessions support solo missions and bot battles. Online rankings, purchases and cloud saves are disabled.']),('networkText',['В «Комнатах» открой «Титаны». Выбери захват флага, регби, осаду или охоту на джаггернаута. В мастерской есть девять серий для пушек, корпусов и модулей.','Open Rooms, then Titans. Pick Capture the Flag, Rugby, Siege or Juggernaut. Find nine finishes for guns, hulls and modules in the workshop.'])]:
 for v in values:
  t=re.sub(key+r""":\s*'[^']*'""",key+'TEMP: '+repr(v),t,count=1)
 t=t.replace(key+'TEMP',key)
p.write_text(t.replace('An account is required.','No account required.').replace('Build your tank. Learn the ropes. Enter the arena with a friend.','Choose Titans in Rooms to join a 6 vs 6 battle.').replace('Вместе на одной арене','Титаны · 6 на 6').replace('Собрать свой танк','Войти в ангар'))
# The network launcher serves these two entry points only on the dedicated origin.
# Remove social/account tabs. Keep actual room lists and reservations.
lobby=(w/'lobby.js').read_text()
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
print(active,flush=True)
