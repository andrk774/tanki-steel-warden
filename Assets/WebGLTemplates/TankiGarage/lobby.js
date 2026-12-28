(() => {
  'use strict';
  const text=(ru,en)=>document.documentElement.lang==='en'?en:ru;
  const maps={AuroraBattle:()=>text('Радар «Аврора»','Aurora Array'),GlacierBattle:()=>text('Ледовая переправа','Glacier Crossing'),StationBattle:()=>text('Северная станция','North Station'),BreakwaterBattle:()=>text('Ледовый порт','Ice Harbor'),MesaBattle:()=>text('Медный каньон','Copper Canyon'),SandboxBattle:'Sandbox',FoundryBattle:()=>text('Литейная','Foundry'),QuarryBattle:()=>text('Карьер','Quarry'),HeliosBattle:()=>text('Гелиос','Helios'),LockBattle:()=>text('Шлюз','Lock'),PripyatBattle:()=>text('Припять','Pripyat'),ChernobylBattle:()=>text('Чернобыль','Chernobyl'),NeonBattle:()=>text('Неоновый мегаполис','Neon Metropolis'),PortBattle:()=>text('Порт','Port'),VolcanoBattle:()=>text('Вулкан','Volcano'),ForestBattle:()=>text('Лесной рубеж','Forest Line'),RuinsBattle:()=>text('Мёртвый город','Dead City'),PolarBattle:()=>text('Полярная база','Polar Base')};
  function roomArt(id){
    const image=el('img',null,'sw-room-art');
    image.loading='lazy';image.decoding='async';
    image.alt='';image.width=102;image.height=62;
    image.src='media/fronts/'+(Object.hasOwn(maps,id)?id:'SandboxBattle')+'.webp';
    return image;
  }
  const mapName=id=>typeof maps[id]==='function'?maps[id]():maps[id]||id;
  const errors={login_required:['Войдите в аккаунт.','Sign in first.'],already_in_battle:['Сначала вернитесь из боя в ангар.','Return to the garage first.'],room_unavailable:['Комната заполнена или бой заканчивается. Обновите список.','The room is full or the battle is ending. Refresh the list.'],friend_required:['Приглашать можно только взаимных друзей.','Only mutual friends can be invited.'],friend_busy:['Друг уже в бою или выбрал другую комнату.','Your friend is in a battle or has selected another room.'],invitation_expired:['Приглашение истекло. Попросите друга отправить новое.','The invitation expired. Ask your friend to send another one.'],unknown_map:['Карта недоступна.','Map unavailable.'],server_busy:['Сервер занят. Повторите позже.','The server is busy. Try again later.'],server_unavailable:['Игровой сервер недоступен.','Game server unavailable.']};
  const css=document.createElement('link');css.rel='stylesheet';css.href='lobby.css';document.head.append(css);
  const tab=document.createElement('button');tab.className='sw-lobby-launcher';tab.hidden=true;
  const dialog=document.createElement('dialog');dialog.className='sw-lobby';dialog.setAttribute('aria-labelledby','sw-lobby-title');
  const el=(tag,value,cls)=>{const e=document.createElement(tag);if(value)e.textContent=value;if(cls)e.className=cls;return e;};
  const title=el('h2',text('Сетевой бой','Online battle'));title.id='sw-lobby-title';
  const close=el('button',text('Закрыть','Close'));close.type='button';close.onclick=()=>dialog.close();
  const header=el('header');header.append(title,close);
  const guide=el('details',null,'sw-guide');
  const keys=el('summary');guide.append(keys);
  function controlsGuide(){
    keys.textContent=text('Управление в бою','Battle controls');
    guide.replaceChildren(keys);
    const k=window.wardenPilot.keyNames();
    for(const [key,ru,en] of [
      [k.slice(0,4).join(' ')+' / ↑ ← ↓ →','Движение и поворот','Drive and turn'],
      [text('Мышь','Mouse'),'Прицел','Aim'],
      [text('ЛКМ / ','LMB / ')+k[4],'Огонь','Fire'],
      [k.slice(5,9).join(' '),'Модули','Modules'],
      ['Shift / LT','Точный ход и поворот · удерживайте','Precision driving and steering · hold'],
      [k.includes('V')?'ИК':'V / ИК','Тепловизор · только видимые танки','Thermal sight · visible tanks only'],
      [k.includes('N')?'☾':'N / ☾','Ночь · меняет освещение','Night · change lighting'],
      ['F2','Фокус · скрыть второстепенные подписи','Focus · hide secondary labels'],
      ['+ / − / Home','Масштаб и сброс камеры','Zoom and reset camera'],
      [k[9]+' / Esc','Меню, сетевой бой продолжается','Menu, online battle continues']
    ]){
      const line=el('div');line.append(el('kbd',key),el('span',text(ru,en)));guide.append(line);
    }
    const open=el('button',text('Пульт пилота · управление, графика, профиль','Pilot console · controls, graphics, profile'),'pilot-open');
    open.onclick=window.wardenPilot.open;guide.append(open);
  }
  window.addEventListener('pilot-settings',controlsGuide);
  controlsGuide();
  const intro=el('p',text('Обычный бой — 2–8 игроков. Захват флага — 10 на 10. Бронь места на 2 минуты.','Standard rooms seat 2–8 players. Capture the flag is 10 vs 10. Seats are held for two minutes.'));
  const select=el('select');select.setAttribute('aria-label',text('Карта','Map'));
  for(const id of Object.keys(maps)){const option=el('option',mapName(id));option.value=id;select.append(option);}
  const preview=el('details',null,'sw-guide');
  function mapView(){
    const points=latest?.sites?.[select.value]||[];
    preview.replaceChildren(el('summary',text('Точки захвата · ','Capture points · ')+mapName(select.value)));
    if(!points.length)return;
    const id=select.value;
    const tactics={
      StationBattle:[text('Железнодорожный узел','Freight yard'),text('На мокрых рельсах тормози заранее. Заходи к депо через боковые проезды.','Brake early on wet rails. Flank the depot via the service roads.')],
      BreakwaterBattle:[text('Три переправы','Three crossings'),text('На мостах скользко. Снижай скорость до въезда и прикрывай центральный пролёт.','Slow down before the icy bridges. Cover the middle span.')],
      MesaBattle:[text('Каменные гряды','Rocky ridges'),text('В песке на флангах гусеницы буксуют. Используй скалы, чтобы разорвать линию огня.','Expect track slip on the sandy flanks. Break line of sight behind the ridges.')],
      SandboxBattle:[text('Разные высоты','Split levels'),text('Западный фланг выше восточного. Перед выстрелом с A проверь склон к C.','The west flank rises above the east. Check the slope from A toward C before firing.')],
      AuroraBattle:[text('Под антеннами','Under the dishes'),text('Используй низкие укрытия вдоль ледовой полосы.','Move between low covers along the ice.')],
      GlacierBattle:[text('Переход','Split route'),text('Меняй берег по одному из трёх мостов.','Use the three bridges to change banks.')],
      FoundryBattle:[text('Северная дуга','Northern arc'),text('Обе крайние точки на севере. Держи B на возвышении, пока союзник обходит фланг.','Both outer points are north. Hold the elevated B while an ally flanks.')],
      PolarBattle:[text('Ледовая полоса','Ice strip'),text('Прячься за ангарами и прикрывай ледовую полосу.','Use the hangars to cover the ice strip.')],
      RuinsBattle:[text('Разбитые кварталы','Broken blocks'),text('Уходи из-под огня с проспекта во дворы.','Leave the avenue for cover in the courtyards.')],
      ForestBattle:[text('Три моста','Three bridges'),text('Пока союзники держат центральный мост, пересекай реку с севера.','Cross the river in the north while your allies hold the middle bridge.')],
      VolcanoBattle:[text('Лавовый разлом','Lava rift'),text('Обходи центральный мост по южной переправе.','Flank the central bridge via the southern crossing.')],
      PortBattle:[text('Грузовые ряды','Cargo lanes'),text('Меняй позицию между контейнерами после каждого выстрела.','Switch lanes between containers after each shot.')],
      HeliosBattle:[text('Солнечная станция','Solar station'),text('Используй ряды панелей для обхода. Зелёный ящик в центре даёт дрон щита на 12 с.','Flank behind solar panels. The green crate in the centre grants a shield drone for 12 s.')],
      LockBattle:[text('Пять переправ','Five crossings'),text('Обходи центр по крайним мостам. На среднем мосту ищи зелёный ящик с дроном щита.','Flank across the outer bridges. Look for the green shield drone crate on the middle bridge.')],
      PripyatBattle:[text('Заброшенный парк','Abandoned park'),text('Ориентируйся по колесу на севере. Обойди жилые блоки через дворы.','The Ferris wheel marks north. Flank through the courtyards.')],
      ChernobylBattle:[text('Канал охлаждения','Cooling canal'),text('Три моста через канал. Прикрывай средний с берега или прорывайся по краю.','Cover the middle bridge from the bank or take either outer crossing.')],
      NeonBattle:[text('Ночной проспект','Night avenue'),text('Следи за перекрёстками и атакуй с боковых улиц.','Watch the junctions and attack from the side streets.')],
      QuarryBattle:[text('Диагональ','Diagonal'),text('От A к C двигайся через центр. Если B занята, прикрой подход с юга.','Cross the centre from A to C. If B is occupied, cover the southern approach.')]
    };
    const card=el('section',null,'terrain-card'),field=el('figure',null,'pilot-map');
    const image=el('img');image.alt=text('Рельеф центра карты','Central terrain')+' · '+mapName(id);
    image.src='media/'+id+'-terrain.png';image.onerror=()=>image.hidden=true;
    field.append(image,el('span','N ↑','bearing'),el('span','20 '+text('м','m'),'ruler'));
    const info=el('aside'),details=el('output'),tip=tactics[id];
    info.append(el('small',text('КОНТРОЛЬ   /   ','CONTROL   /   ')+mapName(id)),el('strong',tip[0]),el('p',tip[1]),details);
    card.append(field,info);preview.append(card);
    const markers=points.map((p,i)=>{
      const marker=el('button');marker.type='button';marker.append(el('b','ABC'[i]));
      marker.style.left=Math.min(93,Math.max(7,50+100*p.x/120))+'%';
      marker.style.top=Math.min(90,Math.max(10,50-100*p.z/72))+'%';
      marker.setAttribute('aria-label',text('Точка ','Point ')+'ABC'[i]);
      marker.onclick=()=>{
        markers.forEach(m=>m.setAttribute('aria-pressed',String(m===marker)));
        const dist=q=>Math.round(Math.hypot(q.x-p.x,q.z-p.z));
        const unit=text(' м',' m');
        details.replaceChildren(el('strong','ABC'[i]+'   /   '+text('Высота ','Height ')+Math.round(p.y)+unit),
          el('span',points.map((q,j)=>i===j?'':'→ '+'ABC'[j]+'  '+dist(q)+unit).filter(Boolean).join('     ')));
      };
      field.append(marker);return marker;
    });
    markers[1]?.click();
    preview.append(el('p',text('Сетка 10 м. Светлее — выше. Выбери точку, чтобы узнать расстояния по прямой.','10 m grid. Lighter areas are higher. Select a point for straight-line distances.'),'terrain-key'));
    preview.append(el('p',text('Захват в одиночку занимает 8 с, вдвоём — 4 с. Через 6 с без танков незавершённый захват нейтральной точки угасает.','Capture in 8 s solo or 4 s as a pair. Partial neutral captures fade after 6 s without tanks.'),'terrain-rule'));
  }
  select.onchange=mapView;
  const quick=el('button',text('Быстрый бой','Quick match'));quick.type='button';quick.onclick=()=>call({action:'quick',map:select.value});
  const refresh=el('button',text('Обновить','Refresh'));refresh.type='button';refresh.onclick=()=>call({action:'list'});
  const fieldNames={NeonBattle:text('Квартал 07','Block 07'),QuarryBattle:text('Бархан','Dune'),HeliosBattle:text('Луна · Селена','Moon · Selene'),ChernobylBattle:text('Энергокольцо','Power Ring'),PripyatBattle:text('Пятый квартал','Fifth District'),PolarBattle:text('Ледовый разлом','Ice Rift')};
  const cupBox=el('section',null,'flag-cup');
  const cupStyle=el('style');
  cupStyle.textContent=`
  .sw-lobby .flag-cup{margin:14px 0;padding:16px;background:linear-gradient(125deg,#1d3335,#142426);border:1px solid #375555;border-radius:10px}
  .sw-lobby .flag-cup h3{display:flex;align-items:center;gap:10px;margin:0;color:#fff;letter-spacing:.02em;font-size:18px}
  .flag-cup h3:before{content:'';width:17px;height:18px;background:#f7ac56;clip-path:polygon(0 0,100% 0,74% 30%,100% 60%,12% 60%,12% 100%,0 100%)}
  .sw-lobby .flag-cup p{font-size:13px;color:#c4d9d6;margin:7px 0 12px}
  .flag-cup .flag-grid{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr))}
  .sw-lobby .flag-grid button{position:relative;display:flex;flex-direction:column;justify-content:flex-end;align-items:flex-start;gap:4px;padding:13px 11px;min-height:92px;line-height:1.1;overflow:hidden;background:#0b1a1d;border:1px solid #527271;color:white;border-radius:6px;text-align:left}
  .sw-lobby .flag-grid img{position:absolute;width:100%;height:100%;inset:0;object-fit:cover;opacity:.46;mask-image:linear-gradient(#fff,#3333)}
  .flag-grid strong,.flag-grid small{position:relative;text-shadow:0 2px 4px #000}.flag-grid small{font-size:11px;color:#ffcb86}
  .sw-lobby .flag-grid button:is(:hover,:focus-visible){border-color:#ffbf70;background:#253e42}
  .flag-cup details{margin-top:12px;color:#abd8cf;font-size:13px}.flag-cup summary{cursor:pointer}.flag-cup li{padding:3px}
  `;
  document.head.append(cupStyle);
  const operations=[
    ['Последний рубеж','Last stand','Защитите станцию от трёх волн.','Hold the station for three waves.'],
    ['Железный гигант','Iron giant','Пробейте корму Грома. При импульсе отойдите на 12 м.','Hit the rear. Stay 12 m away from the pulse.'],
    ['Красная зона','Red zone','Держите перевес в круге 55 секунд. Снаружи радиация.','Outnumber the enemy inside for 55 seconds. Radiation outside.'],
    ['Ночная операция','Night raid','Удерживайте два маяка по 4 секунды. Включите ночную оптику.','Scan each beacon for 4 seconds. Use night optics.'],
    ['Эвакуация','Extraction','Ведите тягач с дистанции до 18 м. Ремонт в радиусе 9 м.','Escort within 18 m. Repairs within 9 m.']
  ];
  cupStyle.textContent+=`
  .sw-lobby .iron-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
  .sw-lobby .iron-head h3:before{background:#63ead1;clip-path:polygon(50% 0,100% 20%,90% 71%,50% 100%,10% 71%,0 20%)}
  .sw-lobby .iron-head select{width:auto;max-width:100%;background:#0e2024;color:#bff9ed;border:1px solid #497373;border-radius:6px;padding:6px;font:inherit}
  .sw-lobby .iron-grid{margin:12px 0 20px;grid-template-columns:repeat(auto-fit,minmax(min(158px,100%),1fr))}
  .sw-lobby .iron-grid button{background:linear-gradient(135deg,#26454a,#0c1c21);justify-content:flex-start;gap:7px;white-space:normal}
  .sw-lobby .iron-grid button:nth-child(2){background:linear-gradient(130deg,#613621,#221e20);border-color:#cc824c}
  .iron-grid b{color:#8de4d2;letter-spacing:.13em;font-size:11px}
  .iron-grid button:nth-child(2) b{color:#ffba6f}
  .sw-lobby .iron-grid small{color:#cfdfdf;line-height:1.35;font-size:12px}
  `;
  const ironHead=el('div',null,'iron-head'),area=el('select'),missions=el('div',null,'flag-grid iron-grid');
  area.setAttribute('aria-label',text('Карта операции','Operation map'));
  for(const id of Object.keys(fieldNames)){
    const option=el('option',mapName(id));option.value=id;area.append(option);
  }
  area.value='ChernobylBattle';
  ironHead.append(el('h3',text('Железный рубеж','Iron line')),area);
  operations.forEach(([ru,en,detail,hint],k)=>{
    const b=el('button');b.type='button';b.dataset.iron=k+1;
    b.append(el('b','0'+(k+1)+(k===1?text('  /  БОСС','  /  BOSS'):'')),el('strong',text(ru,en)),el('small',text(detail,hint)));
    b.onclick=()=>call({action:'iron',map:area.value,operation:k+1});
    missions.append(b);
  });
  // Tactical previews are generated from the same shapes as the simulation.
  const atlasLayouts=[[[0,0,16,14,0,1,-1,-1],[0,-24,16,14,0,1,-1,-1],[0,-24,26,14,5,1,7,-1],[0,24,16,12,3,1,5,0],[-36,0,56,96,0,1,-1,-1],[-18,24,20,12,4,6,0,-1],[-27,0,2,8,2,3,0,1],[-16,12,6,5,6,0,0,-1],[-49,-41,6,6,7,0,0,-1],[-10,18,3,3,2,4,0,3],[-9,-31,5,2,8,7,0,-1],[-9,-17,5,2,8,7,0,-1],[-17,-12,8,4,1,4,0,-1],[-37,15,4,14,1,6,0,-1],[-42,-18,10,3,1,3,0,-1],[-55,4,5,10,1,6,0,-1],[36,0,56,96,0,1,-1,-1],[18,24,20,12,4,6,0,-1],[27,0,2,8,2,3,0,2],[16,12,6,5,6,0,0,-1],[49,-41,6,6,7,0,0,-1],[10,18,3,3,2,4,0,4],[9,-31,5,2,8,7,0,-1],[9,-17,5,2,8,7,0,-1],[17,-12,8,4,1,4,0,-1],[37,15,4,14,1,6,0,-1],[42,-18,10,3,1,3,0,-1],[55,4,5,10,1,6,0,-1]],[[0,0,16,12,0,1,-1,-1],[0,-28,16,14,0,1,-1,-1],[0,-28,26,14,5,1,7,-1],[0,28,16,12,3,1,5,0],[-36,0,56,96,0,1,-1,-1],[-18,28,20,12,4,6,0,-1],[-27,0,2,8,2,3,0,1],[-16,12,6,5,6,0,0,-1],[-49,-41,6,6,7,0,0,-1],[-10,22,3,3,2,4,0,3],[-9,-35,5,2,8,7,0,-1],[-9,-21,5,2,8,7,0,-1],[-30,11,14,3,1,4,0,-1],[-39,-11,12,3,1,5,0,-1],[-50,18,4,15,1,9,0,-1],[-56,-22,4,9,1,8,0,-1],[-32,31,4,6,1,9,0,-1],[36,0,56,96,0,1,-1,-1],[18,28,20,12,4,6,0,-1],[27,0,2,8,2,3,0,2],[16,12,6,5,6,0,0,-1],[49,-41,6,6,7,0,0,-1],[10,22,3,3,2,4,0,4],[9,-35,5,2,8,7,0,-1],[9,-21,5,2,8,7,0,-1],[30,11,14,3,1,4,0,-1],[39,-11,12,3,1,5,0,-1],[50,18,4,15,1,9,0,-1],[56,-22,4,9,1,8,0,-1],[32,31,4,6,1,9,0,-1]],[[0,0,16,18,0,1,-1,-1],[0,-26,16,14,0,1,-1,-1],[0,-26,26,14,5,1,7,-1],[0,26,16,12,3,1,5,0],[-36,0,56,96,0,1,-1,-1],[-18,26,20,12,4,6,0,-1],[-27,0,2,8,2,3,0,1],[-16,12,6,5,6,0,0,-1],[-49,-41,6,6,7,0,0,-1],[-10,20,3,3,2,4,0,3],[-9,-33,5,2,8,7,0,-1],[-9,-19,5,2,8,7,0,-1],[-16,-10,6,6,1,9,0,-1],[-26,10,6,6,1,9,0,-1],[-34,17,4,17,1,7,0,-1],[-34,-17,4,17,1,7,0,-1],[-54,0,6,8,1,14,0,-1],[36,0,56,96,0,1,-1,-1],[18,26,20,12,4,6,0,-1],[27,0,2,8,2,3,0,2],[16,12,6,5,6,0,0,-1],[49,-41,6,6,7,0,0,-1],[10,20,3,3,2,4,0,4],[9,-33,5,2,8,7,0,-1],[9,-19,5,2,8,7,0,-1],[16,-10,6,6,1,9,0,-1],[26,10,6,6,1,9,0,-1],[34,17,4,17,1,7,0,-1],[34,-17,4,17,1,7,0,-1],[54,0,6,8,1,14,0,-1]],[[0,0,16,20,0,1,-1,-1],[0,-30,16,14,0,1,-1,-1],[0,-30,26,14,5,1,7,-1],[0,30,16,12,3,1,5,0],[-36,0,56,96,0,1,-1,-1],[-18,30,20,12,4,6,0,-1],[-27,0,2,8,2,3,0,1],[-16,12,6,5,6,0,0,-1],[-49,-41,6,6,7,0,0,-1],[-10,24,3,3,2,4,0,3],[-9,-37,5,2,8,7,0,-1],[-9,-23,5,2,8,7,0,-1],[-19,-16,5,6,1,4,0,-1],[-36,8,5,6,1,5,0,-1],[-54,-8,5,6,1,4,0,-1],[-42,29,10,4,1,6,0,-1],[36,0,56,96,0,1,-1,-1],[18,30,20,12,4,6,0,-1],[27,0,2,8,2,3,0,2],[16,12,6,5,6,0,0,-1],[49,-41,6,6,7,0,0,-1],[10,24,3,3,2,4,0,4],[9,-37,5,2,8,7,0,-1],[9,-23,5,2,8,7,0,-1],[19,-16,5,6,1,4,0,-1],[36,8,5,6,1,5,0,-1],[54,-8,5,6,1,4,0,-1],[42,29,10,4,1,6,0,-1]],[[0,0,16,12,0,1,-1,-1],[0,-22,16,14,0,1,-1,-1],[0,-22,26,14,5,1,7,-1],[0,22,16,12,3,1,5,0],[-36,0,56,96,0,1,-1,-1],[-18,22,20,12,4,6,0,-1],[-27,0,2,8,2,3,0,1],[-16,12,6,5,6,0,0,-1],[-49,-41,6,6,7,0,0,-1],[-10,16,3,3,2,4,0,3],[-9,-29,5,2,8,7,0,-1],[-9,-15,5,2,8,7,0,-1],[-26,10,5,6,1,15,0,-1],[-30,-11,6,7,1,19,0,-1],[-46,11,7,8,1,18,0,-1],[-53,-13,7,6,1,16,0,-1],[-55,31,6,8,1,11,0,-1],[36,0,56,96,0,1,-1,-1],[18,22,20,12,4,6,0,-1],[27,0,2,8,2,3,0,2],[16,12,6,5,6,0,0,-1],[49,-41,6,6,7,0,0,-1],[10,16,3,3,2,4,0,4],[9,-29,5,2,8,7,0,-1],[9,-15,5,2,8,7,0,-1],[26,10,5,6,1,15,0,-1],[30,-11,6,7,1,19,0,-1],[46,11,7,8,1,18,0,-1],[53,-13,7,6,1,16,0,-1],[55,31,6,8,1,11,0,-1]],[[0,0,16,16,0,1,-1,-1],[0,-24,16,14,0,1,-1,-1],[0,-24,26,14,5,1,7,-1],[0,24,16,12,3,1,5,0],[-36,0,56,96,0,1,-1,-1],[-18,24,20,12,4,6,0,-1],[-27,0,2,8,2,3,0,1],[-16,12,6,5,6,0,0,-1],[-49,-41,6,6,7,0,0,-1],[-10,18,3,3,2,4,0,3],[-9,-31,5,2,8,7,0,-1],[-9,-17,5,2,8,7,0,-1],[-21,-13,15,4,1,9,0,-1],[-38,12,4,12,1,13,0,-1],[-44,-21,4,14,1,9,0,-1],[-56,10,5,13,1,7,0,-1],[-32,32,9,5,1,4,0,-1],[36,0,56,96,0,1,-1,-1],[18,24,20,12,4,6,0,-1],[27,0,2,8,2,3,0,2],[16,12,6,5,6,0,0,-1],[49,-41,6,6,7,0,0,-1],[10,18,3,3,2,4,0,4],[9,-31,5,2,8,7,0,-1],[9,-17,5,2,8,7,0,-1],[21,-13,15,4,1,9,0,-1],[38,12,4,12,1,13,0,-1],[44,-21,4,14,1,9,0,-1],[56,10,5,13,1,7,0,-1],[32,32,9,5,1,4,0,-1]],[[0,0,16,14,0,1,-1,-1],[0,-28,16,14,0,1,-1,-1],[0,-28,26,14,5,1,7,-1],[0,28,16,12,3,1,5,0],[-36,0,56,96,0,1,-1,-1],[-18,28,20,12,4,6,0,-1],[-27,0,2,8,2,3,0,1],[-16,12,6,5,6,0,0,-1],[-49,-41,6,6,7,0,0,-1],[-10,22,3,3,2,4,0,3],[-9,-35,5,2,8,7,0,-1],[-9,-21,5,2,8,7,0,-1],[-26,14,6,4,1,4,0,-1],[-39,-8,6,7,1,7,0,-1],[-51,21,6,7,1,6,0,-1],[-56,-31,5,7,1,9,0,-1],[36,0,56,96,0,1,-1,-1],[18,28,20,12,4,6,0,-1],[27,0,2,8,2,3,0,2],[16,12,6,5,6,0,0,-1],[49,-41,6,6,7,0,0,-1],[10,22,3,3,2,4,0,4],[9,-35,5,2,8,7,0,-1],[9,-21,5,2,8,7,0,-1],[26,14,6,4,1,4,0,-1],[39,-8,6,7,1,7,0,-1],[51,21,6,7,1,6,0,-1],[56,-31,5,7,1,9,0,-1]],[[0,0,16,18,0,1,-1,-1],[0,-28,16,14,0,1,-1,-1],[0,-28,26,14,5,1,7,-1],[0,28,16,12,3,1,5,0],[-36,0,56,96,0,1,-1,-1],[-18,28,20,12,4,6,0,-1],[-27,0,2,8,2,3,0,1],[-16,12,6,5,6,0,0,-1],[-49,-41,6,6,7,0,0,-1],[-10,22,3,3,2,4,0,3],[-34,-8,3,8,2,4,0,5],[-9,-35,5,2,8,7,0,-1],[-9,-21,5,2,8,7,0,-1],[-18,-11,9,4,1,5,0,-1],[-36,-18,6,11,1,12,0,-1],[-33,20,5,8,1,7,0,-1],[-54,12,7,4,1,4,0,-1],[-57,-16,4,8,1,9,0,-1],[36,0,56,96,0,1,-1,-1],[18,28,20,12,4,6,0,-1],[27,0,2,8,2,3,0,2],[16,12,6,5,6,0,0,-1],[49,-41,6,6,7,0,0,-1],[10,22,3,3,2,4,0,4],[34,-8,3,8,2,4,0,6],[9,-35,5,2,8,7,0,-1],[9,-21,5,2,8,7,0,-1],[18,-11,9,4,1,5,0,-1],[36,-18,6,11,1,12,0,-1],[33,20,5,8,1,7,0,-1],[54,12,7,4,1,4,0,-1],[57,-16,4,8,1,9,0,-1]]];
  const titanLayouts=[atlasLayouts[7],
    [[0,0,16,22,0,1,-1,-1],[0,-32,16,14,0,1,-1,-1],[0,-32,26,14,5,1,7,-1],[0,32,16,12,3,1,5,0],[-36,0,56,96,0,1,-1,-1],[-18,32,20,12,4,6,0,-1],[-27,0,2,8,2,3,0,1],[-16,12,6,5,6,0,0,-1],[-49,-41,6,6,7,0,0,-1],[-10,26,3,3,2,4,0,3],[-34,-8,3,8,2,4,0,5],[-9,-39,5,2,8,7,0,-1],[-9,-25,5,2,8,7,0,-1],[-19,-16,12,4,1,5,0,-1],[-38,13,4,18,1,8,0,-1],[-47,-20,12,4,1,5,0,-1],[-56,23,4,10,1,6,0,-1],[-34,-36,4,7,1,5,0,-1],[36,0,56,96,0,1,-1,-1],[18,32,20,12,4,6,0,-1],[27,0,2,8,2,3,0,2],[16,12,6,5,6,0,0,-1],[49,-41,6,6,7,0,0,-1],[10,26,3,3,2,4,0,4],[34,-8,3,8,2,4,0,6],[9,-39,5,2,8,7,0,-1],[9,-25,5,2,8,7,0,-1],[19,-16,12,4,1,5,0,-1],[38,13,4,18,1,8,0,-1],[47,-20,12,4,1,5,0,-1],[56,23,4,10,1,6,0,-1],[34,-36,4,7,1,5,0,-1]],
    [[0,0,16,16,0,1,-1,-1],[0,-26,16,14,0,1,-1,-1],[0,-26,26,14,5,1,7,-1],[0,26,16,12,3,1,5,0],[-36,0,56,96,0,1,-1,-1],[-18,26,20,12,4,6,0,-1],[-27,0,2,8,2,3,0,1],[-16,12,6,5,6,0,0,-1],[-49,-41,6,6,7,0,0,-1],[-10,20,3,3,2,4,0,3],[-34,-8,3,8,2,4,0,5],[-9,-33,5,2,8,7,0,-1],[-9,-19,5,2,8,7,0,-1],[-14,-11,6,5,1,8,0,-1],[-28,-16,8,5,1,4,0,-1],[-35,23,6,12,1,10,0,-1],[-47,10,11,4,1,4,0,-1],[-53,-16,6,14,1,8,0,-1],[-19,40,11,5,1,5,0,-1],[36,0,56,96,0,1,-1,-1],[18,26,20,12,4,6,0,-1],[27,0,2,8,2,3,0,2],[16,12,6,5,6,0,0,-1],[49,-41,6,6,7,0,0,-1],[10,20,3,3,2,4,0,4],[34,-8,3,8,2,4,0,6],[9,-33,5,2,8,7,0,-1],[9,-19,5,2,8,7,0,-1],[14,-11,6,5,1,8,0,-1],[28,-16,8,5,1,4,0,-1],[35,23,6,12,1,10,0,-1],[47,10,11,4,1,4,0,-1],[53,-16,6,14,1,8,0,-1],[19,40,11,5,1,5,0,-1]],
    [[0,0,16,20,0,1,-1,-1],[0,-30,16,14,0,1,-1,-1],[0,-30,26,14,5,1,7,-1],[0,30,16,12,3,1,5,0],[-36,0,56,96,0,1,-1,-1],[-18,30,20,12,4,6,0,-1],[-27,0,2,8,2,3,0,1],[-16,12,6,5,6,0,0,-1],[-49,-41,6,6,7,0,0,-1],[-10,24,3,3,2,4,0,3],[-34,-8,3,8,2,4,0,5],[-9,-37,5,2,8,7,0,-1],[-9,-23,5,2,8,7,0,-1],[-18,-15,5,7,1,11,0,-1],[-29,14,5,8,1,10,0,-1],[-40,31,12,5,1,6,0,-1],[-42,-16,6,5,1,14,0,-1],[-53,14,6,5,1,14,0,-1],[-58,-33,5,12,1,6,0,-1],[36,0,56,96,0,1,-1,-1],[18,30,20,12,4,6,0,-1],[27,0,2,8,2,3,0,2],[16,12,6,5,6,0,0,-1],[49,-41,6,6,7,0,0,-1],[10,24,3,3,2,4,0,4],[34,-8,3,8,2,4,0,6],[9,-37,5,2,8,7,0,-1],[9,-23,5,2,8,7,0,-1],[18,-15,5,7,1,11,0,-1],[29,14,5,8,1,10,0,-1],[40,31,12,5,1,6,0,-1],[42,-16,6,5,1,14,0,-1],[53,14,6,5,1,14,0,-1],[58,-33,5,12,1,6,0,-1]]
  ];
  const atlasLabel=i=>['',text('Песчаный рубеж','Sand line'),text('Промзона','Industrial park'),text('Цитадель','Citadel'),text('Арктика','Arctic'),text('Мегаполис','Metropolis'),text('Припять','Pripyat'),text('Вулкан','Volcano'),text('Литейный цех','Foundry')][i];
  const accents=['','#ffd38a','#ff944c','#d3b282','#9ceaff','#cb9bff','#a8d68c','#ff7553','#ffb868'];
  const atlasHead=el('div',null,'iron-head'),atlasGrid=el('div',null,'atlas-grid');
  const clock26=el('select');clock26.setAttribute('aria-label',text('Освещение','Lighting'));
  clock26.append(el('option',text('День','Day')),el('option',text('Ночь','Night')));
  const timeName=night=>night?text('Ночь','Night'):text('День','Day');
  atlasHead.append(el('h3',text('Семь рубежей  ·  10 × 10','Seven fronts  ·  10 vs 10')),clock26);
  cupStyle.textContent+=`
  .sw-lobby .atlas-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(148px,100%),1fr));gap:8px;margin:10px 0 20px}
  .sw-lobby .atlas-grid button{background:#0d1d23;color:#f3fffe;padding:9px;text-align:left;display:grid;gap:6px;border-radius:8px;border:1px solid #44615f;min-width:0;white-space:normal}
  .sw-lobby .atlas-grid button:hover,.sw-lobby .atlas-grid button:focus-visible{border-color:var(--mark);background:#223439}
  .sw-lobby .atlas-grid strong{font-size:14px;line-height:1.2}
  .sw-lobby .atlas-grid small{color:var(--mark);letter-spacing:.08em;font-size:10px}
  .sw-lobby .arena-view{width:100%;position:relative;height:clamp(79px,10vw,122px);overflow:hidden;border-radius:4px;background:#13242d}
  .sw-lobby .arena-view>img{display:block;width:100%;height:100%;object-fit:cover;object-position:center}
  .sw-lobby button .arena-view canvas.atlas-map{position:absolute;bottom:3px;right:3px;width:36%;max-width:80px;height:auto;max-height:60%;border-radius:3px;background:#03111fda;padding:3px;box-shadow:0 1px 3px #0005}
  @media(max-height:480px){.sw-lobby .arena-view{height:68px}}
  .sw-lobby canvas.atlas-map{width:100%;max-height:96px;object-fit:contain;display:block;position:static;pointer-events:none}
  `;
  const modeNames=[
    ['Захват флага','Capture the flag'],['Регби','Rugby'],['Осада','Siege'],['Командный джаггернаут','Team Juggernaut']
  ];
  const objectives=[
    ['Доставьте 3 флага противника. Свой флаг должен быть на базе.','Return 3 enemy flags while yours is at home.'],
    ['Заберите мяч в центре и довезите его до базы соперника. Игра до 3 голов.','Take the ball from the centre to the enemy base. First to 3 goals wins.'],
    ['Получите перевес в круге. Захват за 4 с, затем по очку в секунду. Цель — 60 очков.','Outnumber the enemy in the circle. Capture in 4 s, then score 1 point per second. Reach 60 to win.'],
    ['Защитите своего джаггернаута и уничтожьте вражеского 3 раза. При гибели роль переходит к союзнику.','Protect your juggernaut and destroy the enemy juggernaut 3 times. A teammate takes over after each loss.']
  ];
  const sectorNames=[
    ['Литейный цех','Foundry'],['Северный док','North Dock'],['Янтарный карьер','Amber Quarry'],['Нулевая орбита','Zero Orbit']
  ];
  const terrainHints=[
    ['Два попадания ломают ворота или мост.','Two hits destroy the gates or bridge.'],
    ['На льду тормозите до въезда на мост.','Brake before the icy crossing.'],
    ['На рыхлых обочинах гусеницы буксуют.','Expect track slip along the loose edges.'],
    ['При слабой гравитации прыжок длится дольше.','Low gravity keeps you airborne longer.']
  ];
  const caravanName=()=>text('Караван','Caravan');
  const caravanRules=()=>text('Караван · Удержите круг 4 с без врагов. Через 8 с цель сменится. Победа за 5 захватов. Вне лиги.',
    'Caravan · Clear and hold a zone for 4 s. The next zone opens in 8 s. First to 5 captures. Unranked.');
  const titanName=r=>text(...sectorNames[r.sector||0])+' · '+(r.caravan?caravanName():text(...modeNames[r.sport||0]));
  const roomName=r=>(r.atlas===8?titanName(r):atlasLabel(r.atlas))+' · '+timeName(r.night);
  const terrainColors=['#ffbb76','#88e9ff','#e6a248','#c6adff'];
  function landscape(n,sector=0,sport=0){
    const frame=el('div',null,'arena-view');
    const img=el('img');
    img.alt='';img.loading='lazy';img.decoding='async';
    img.src='media/fronts/'+(n===8?'Sector'+sector:'Atlas'+n)+'.webp';
    frame.append(img,plan26(n,sector,sport));
    return frame;
  }
  // One world projection for room thumbnails and the large briefing.
  function plan26(n,sector=0,sport=0,scale=1){
    const canvas=el('canvas',null,'atlas-map');
    canvas.width=320*scale;canvas.height=240*scale;
    canvas.setAttribute('role','img');
    canvas.setAttribute('aria-label',n===8?titanName({sector,sport}):atlasLabel(n));
    const pen=canvas.getContext('2d');if(!pen)return canvas;
    const tiles=n===8?titanLayouts[sector]:atlasLayouts[n-1];
    const accent=n===8?terrainColors[sector]:accents[n];
    const floor=n===8?['#503e35','#204557','#504126','#373457'][sector]:
      ['','#5a4935','#394044','#484134','#294858','#393753','#324538','#4f3433'][n];
    pen.scale(scale,scale);
    pen.fillStyle='#08131c';pen.fillRect(0,0,320,240);
    pen.translate(160,120);pen.scale(2.4,-2.4);
    for(const [x,z,w,d,k] of tiles){
      if(k!==0)continue;
      pen.fillStyle=floor;pen.fillRect(x-w/2,z-d/2,w,d);
    }
    // 10 metre reference grid. Draw roof and ramps before their supports.
    pen.fillStyle='rgba(200,234,255,.10)';
    for(let m=-60;m<=60;m+=10)pen.fillRect(m-.09,-48,.18,96);
    for(let m=-40;m<=40;m+=10)pen.fillRect(-64,m-.09,128,.18);
    const colors=['',accent,'#ff7547','#b4c9ca','#769898','#263b44','#ffcf57','#39ebd7','#a2b7bc'];
    for(const [x,z,w,d,k,h] of tiles){
      if(k===0)continue;
      const left=x-w/2,low=z-d/2;
      if(k===1||k===8||k===2){
        const shift=Math.min(2.2,h*.21);
        pen.fillStyle='#09151ca8';pen.fillRect(left+shift,low-shift,w,d);
      }
      pen.fillStyle=colors[k];pen.fillRect(left,low,w,d);
      pen.lineWidth=.38;pen.strokeStyle='#081820';pen.strokeRect(left,low,w,d);
      if(scale>1&&n===8&&sport===2&&[1,2,8].includes(k)){
        pen.save();pen.beginPath();pen.rect(left,low,w,d);pen.clip();
        pen.strokeStyle='#09121b';pen.lineWidth=.55;pen.beginPath();
        for(let j=-d;j<w;j+=1.8){pen.moveTo(left+j,low);pen.lineTo(left+j+d,low+d);}
        pen.stroke();pen.restore();
      }
      if(k===1||k===8){
        pen.fillStyle='#ffffff88';pen.fillRect(left,low+d-.56,w,.48);
      }else if(k===5||k===4){
        // A covered route stays open in the X direction.
        pen.fillStyle=k===5?'#b8d6dc':'#d1e7d9';
        for(const side of [-1,1])pen.fillRect(left,z+side*(d/2-.65)-.2,w,.4);
        if(k===4)for(let i=-2;i<=2;i++)pen.fillRect(x+3*i-.22,low+2,.44,d-4);
      }else if(k===6||k===7){
        pen.beginPath();
        if(k===7)pen.arc(x,z,1.85,0,Math.PI*2);
        else{
          const dir=x<0?1:-1;
          pen.moveTo(x-dir,z-1.35);pen.lineTo(x+dir,z);pen.lineTo(x-dir,z+1.35);
        }
        pen.lineWidth=.8;pen.strokeStyle='#122c30';pen.stroke();
      }
    }
    for(const s of [-1,1]){
      const x=s*46;
      pen.beginPath();pen.arc(x,0,4,0,2*Math.PI);
      pen.fillStyle=s<0?'#1984e8':'#e2384e';pen.fill();
      pen.lineWidth=.72;pen.strokeStyle='white';pen.stroke();
      if(scale>1){
        pen.save();pen.translate(x,0);pen.scale(1,-1);
        pen.fillStyle='white';pen.font='bold 4.8px sans-serif';pen.textAlign='center';
        pen.fillText(s<0?'A':'B',0,1.62);pen.restore();
      }
    }
    if(sport===1||sport===2){
      pen.beginPath();pen.arc(0,0,sport===1?4:8,0,2*Math.PI);
      pen.fillStyle=sport===1?'#ffe59b':'#ffba4844';pen.fill();
      pen.lineWidth=1.05;pen.strokeStyle='#fff3ba';pen.stroke();
    }
    return canvas;
  }
  for(let n=1;n<=7;n++){
    const b=el('button');b.type='button';b.dataset.atlas=n;b.style.setProperty('--mark',accents[n]);
    b.append(el('small','0'+n+'  /  '+text('ФЛАГИ','CTF')),landscape(n),el('strong',atlasLabel(n)));
    b.onclick=()=>call({action:'atlas',atlas:n,night:clock26.selectedIndex===1});atlasGrid.append(b);
  }
  const rigName=id=>id===2?text('Бастион','Bastion'):text('Шагоход','Walker');
  const titanPanel=el('section',null,'titans');
  const titanTitle=el('div',null,'iron-head');
  const titanClock=clock26.cloneNode(true);
  const titanHeading=el('h3');
  titanTitle.append(titanHeading,titanClock);
  let sport=0,sector=0,caravan=false;
  const modes=el('div',null,'titan-modes'),arenas=el('div',null,'titan-sectors');
  const objective=el('p',null,'titan-objective'),terrain=el('p',null,'titan-hint'),chooseRig=el('h4'),repair=el('p',null,'titan-hint');
  modes.setAttribute('role','group');arenas.setAttribute('role','group');
  objective.setAttribute('aria-live','polite');terrain.setAttribute('aria-live','polite');
  const symbols=[
    '<path d="M5 21V3h15l-4 5 4 5H5"/>',
    '<ellipse cx="12" cy="12" rx="11" ry="7" transform="rotate(-45 12 12)"/><path d="m9 15 6-6m-5 1 4 4"/>',
    '<circle cx="12" cy="12" r="8"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/><circle cx="12" cy="12" r="2"/>',
    '<path d="M3 5 12 2l9 3-1 9-8 8-8-8zM7 9l5 4 5-4M12 13v5"/>'
  ];
  for(let i=0;i<4;i++){
    const mode=button(modes,'',()=>{sport=i;caravan=false;updateTitans();});
    mode.dataset.sport=i;
    mode.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">'+symbols[i]+'</svg>';
    mode.append(el('span'));
    const arena=button(arenas,'',()=>{sector=i;updateTitans();});
    arena.dataset.sector=i;arena.style.setProperty('--terrain',terrainColors[i]);
  }
  const convoy=button(titanPanel,'',()=>{sport=2;caravan=true;updateTitans();});
  convoy.className='convoy-mode';
  const rigs=el('div',null,'rigs');
  const icons=[
    '<path d="M16 24 25 12H54L65 24 59 37 48 40 43 48H30L25 39 15 35Z"/><path d="M28 41 18 52 23 64H9L7 69H30L27 54 37 46M48 42 62 47 57 64H70L74 69H50L53 54 42 48"/><path d="M18 22 4 17 2 34 13 36M63 20 78 15 77 33 65 34M30 13 28 5M9 20V9M71 21V10"/><path fill="currentColor" d="M25 21H54L49 27H30Z"/><path d="M29 33H48M15 50 19 54M57 52 62 56"/>',
    '<path d="M6 46 18 34H47L71 38 78 48 68 64H11L2 55Z"/><path d="M18 34 22 23 46 20 55 26 59 36M50 23 78 12 80 16 54 29M20 24 16 12M32 22V15H41V20M16 36 62 41 73 48H13L5 53"/><path fill="currentColor" d="M17 40H29V44H15ZM58 43H65L68 45H58Z"/><circle cx="16" cy="56" r="5"/><circle cx="31" cy="56" r="5"/><circle cx="46" cy="56" r="5"/><circle cx="61" cy="56" r="5"/>'
  ];
  for(const rig of [1,2]){
    const b=el('button');b.type='button';b.dataset.rig=rig;
    b.innerHTML='<svg viewBox="0 0 82 76" fill="#0d1e21" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true">'+icons[rig-1]+'</svg>';
    b.append(el('div'));
    b.onclick=()=>call({action:'atlas',atlas:8,rig,sport,sector,...(caravan?{caravan:true}:{}),night:titanClock.selectedIndex===1});
    rigs.append(b);
  }
  // Monday 00:00 UTC. All clients see the same rotation. Each block of
  // four weeks visits every sector, all 16 pairings occur before a repeat.
  function weeklyOperation(now){
    const cycle=Math.floor((now-Date.UTC(2024,0,1))/604800000);
    const week=((cycle%16)+16)%16;
    return {sector:week%4,sport:(week+Math.floor(week/4))%4};
  }
  const scoutBar=el('div',null,'sw-scout-bar');
  const scoutOpen=button(scoutBar,'',()=>openRecon(sector));
  const weekly=button(scoutBar,'',()=>{
    ({sector,sport}=weeklyOperation(Date.now()));caravan=false;
    updateTitans();
    openRecon(sector);
  });
  scoutOpen.setAttribute('aria-haspopup','dialog');
  weekly.setAttribute('aria-haspopup','dialog');
  function updateRecon(){
    const op=weeklyOperation(Date.now());
    scoutOpen.textContent=text('Разведка карт','Map recon')+'  ·  31';
    weekly.textContent=text('Операция недели','Weekly operation')+'  /  '+titanName(op);
    for(const [i,b] of [...atlasGrid.children].entries()){
      b.lastChild.textContent=atlasLabel(i+1);
      b.querySelector('canvas').setAttribute('aria-label',atlasLabel(i+1));
    }
  }
  cupStyle.textContent+=`
    .sw-lobby .sw-scout-bar{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
    .sw-lobby .sw-scout-bar button{min-height:44px;max-width:100%;padding:8px 12px;white-space:normal;line-height:1.3;border:1px solid #518987;color:#ccfff6;background:#102428;border-radius:6px}
    .sw-lobby .sw-scout-bar button:first-child{background:#82ead0;color:#102428;font-weight:800}
    .sw-scout{box-sizing:border-box;width:min(94vw,840px);max-width:94vw;max-height:92vh;max-height:92dvh;padding:clamp(12px,2vw,22px);overflow:auto;overscroll-behavior:contain;border-radius:14px;border:1px solid #4c6c75;background:#0e1e26;color:#eef9f6;font:15px/1.4 system-ui,sans-serif;color-scheme:dark}
    .sw-scout::backdrop{background:#030b12d9}
    .sw-scout header,.sw-scout nav,.sw-scout footer{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .sw-scout header{justify-content:space-between;color:#8cead1;font-size:12px;letter-spacing:.12em;font-weight:750}
    .sw-scout nav{display:grid;grid-template-columns:44px minmax(0,1fr) 44px;margin:12px 0}
    .sw-scout button,.sw-scout select{min-width:0;max-width:100%;min-height:44px;background:#1b3540;color:#fff;border:1px solid #43616b;border-radius:7px;font:inherit;padding:6px;cursor:pointer}
    .sw-scout select{font-weight:650;text-overflow:ellipsis}
    .sw-scout button:hover,.sw-scout button:focus-visible,.sw-scout select:focus-visible{outline:2px solid #83ebd4;outline-offset:1px}
    .sw-scout figure{display:grid;place-items:center;background:#08131c;margin:0;border-radius:8px;overflow:hidden}
    .sw-scout figure img,.sw-scout figure canvas{display:block;width:100%;height:auto;max-height:50vh;object-fit:contain}
    .sw-scout p{margin:10px 0;color:#c4d9df}
    .sw-scout .sw-key{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:13px;margin-top:8px}
    .sw-scout footer button{flex:1 1 auto;padding:7px 12px}
    .sw-scout .use-sector{background:#82ead0;color:#102428;font-weight:750}
    @media(max-height:480px) and (orientation:landscape){
      .sw-scout{width:min(96vw,920px)}
      .sw-scout article{display:grid;grid-template-columns:1.35fr 1fr;gap:14px;align-items:start}
      .sw-scout figure canvas,.sw-scout figure img{max-height:64vh}
    }
  `;
  function openRecon(start){
    const entries=[
      ...sectorNames.map((names,i)=>({id:'Sector'+i,name:text(...names),n:8,zone:i})),
      ...Array.from({length:7},(_,i)=>({id:'Atlas'+(i+1),name:atlasLabel(i+1),n:i+1,zone:0})),
      ...Object.keys(maps).map(id=>({id,name:mapName(id)})),
      {id:'Level1',name:text('Полигон 1','Range 1')},
      {id:'Level2',name:text('Полигон 2','Range 2')}
    ];
    let current=start,preferPlan=true;
    const panel=el('dialog',null,'sw-scout'),head=el('header'),title=el('span');
    panel.setAttribute('aria-label',text('Разведка карт','Map recon'));
    title.setAttribute('aria-live','polite');head.append(title);
    const exit=button(head,text('Закрыть','Close'),()=>panel.close());
    exit.autofocus=true;
    const nav=el('nav'),picker=el('select'),body=el('article'),view=el('figure'),info=el('div');
    picker.setAttribute('aria-label',text('Локация','Location'));
    entries.forEach((entry,i)=>picker.append(el('option',String(i+1).padStart(2,'0')+'   '+entry.name)));
    picker.onchange=()=>show(picker.selectedIndex);
    const prev=button(nav,'←',()=>show(current-1));nav.append(picker);
    const next=button(nav,'→',()=>show(current+1));
    prev.setAttribute('aria-label',text('Предыдущая карта','Previous map'));
    next.setAttribute('aria-label',text('Следующая карта','Next map'));
    body.append(view,info);panel.append(head,nav,body);
    function show(i){
      current=(i+entries.length)%entries.length;
      const entry=entries[current],mode=entry.n===8?sport:0;
      picker.selectedIndex=current;
      title.textContent=text('РАЗВЕДКА','RECON')+'   /   '+(current+1)+' · '+entries.length;
      view.replaceChildren();info.replaceChildren();
      const tools=el('footer');
      if(entry.n&&preferPlan){
        view.append(plan26(entry.n,entry.zone,mode,2));
        const legend=el('div',null,'sw-key');
        for(const [color,ru,en] of [
          ['#ff946e','▥  Разрушаемая опора / ворота','▥  Breakable support / gate'],
          ['#ffcf57','▶  Трамплин','▶  Jump pad'],['#39ebd7','◎  Телепорт','◎  Teleporter'],
          ['#c4d9df','═  Крытый проезд внизу','═  Covered lane at bottom']
        ]){
          const label=el('span',text(ru,en));label.style.color=color;legend.append(label);
        }
        info.append(legend,el('p',text('Сетка 10 м. A и B — базы команд.','10 m grid. A and B mark team bases.')));
        if(mode===2)info.append(el('p',text('Штриховка отмечает стены и опоры, закрывающие обзор маяка. Разрушенные ворота освобождают обзор.','Hatching marks walls and supports blocking sight of the beacon. Destroying gates clears the view.')));
      }else{
        const photo=el('img');photo.alt=entry.name;photo.decoding='async';
        photo.onerror=()=>photo.replaceWith(el('p',text('Снимок недоступен','View unavailable')));
        photo.src='media/fronts/'+entry.id+'.webp';view.append(photo);
      }
      if(entry.n){
        info.append(el('strong',caravan?caravanName():text(...modeNames[mode])),el('p',caravan?caravanRules():text(...objectives[mode])));
        if(entry.n===8)info.append(el('p',text(...terrainHints[entry.zone])));
        const swap=button(tools,preferPlan?text('Посмотреть арену','Arena view'):text('Открыть схему','Tactical plan'),()=>{
          preferPlan=!preferPlan;show(current);info.querySelector('button').focus();
        });
        swap.className='swap';
        if(entry.n===8)button(tools,text('Выбрать сектор','Select sector'),()=>{
          sector=entry.zone;updateTitans();panel.close();
        }).className='use-sector';
        info.append(tools);
      }else{
        info.append(el('strong',entry.name),el('p',text('Вид на местность','Landscape view')));
      }
    }
    const dismiss=()=>panel.close();
    dialog.addEventListener('close',dismiss);
    panel.addEventListener('close',()=>{dialog.removeEventListener('close',dismiss);panel.remove();},{once:true});
    document.body.append(panel);show(start);panel.showModal();
  }
  function updateTitans(){
    updateRecon();
    titanHeading.textContent=text('Титаны  ·  6 × 6','Titans  ·  6 vs 6');
    titanClock.setAttribute('aria-label',text('Освещение арены','Arena lighting'));
    titanClock.options[0].textContent=timeName(false);titanClock.options[1].textContent=timeName(true);
    modes.setAttribute('aria-label',text('Режим боя','Battle mode'));
    arenas.setAttribute('aria-label',text('Арена','Arena'));
    [...modes.children].forEach((b,i)=>{
      b.lastChild.textContent=text(...modeNames[i]);
      b.setAttribute('aria-pressed',String(!caravan&&sport===i));
    });
    [...arenas.children].forEach((b,i)=>{
      if(!b.firstChild){
        const map=landscape(8,i,sport);map.setAttribute('aria-hidden','true');
        b.replaceChildren(map,el('span'));
      }else if(b.dataset.planMode!==String(sport)){
        b.firstChild.lastChild.replaceWith(plan26(8,i,sport));
      }
      b.dataset.planMode=String(sport);
      b.lastChild.textContent=text(...sectorNames[i]);
      b.setAttribute('aria-pressed',String(sector===i));
    });
    convoy.textContent='◇  '+caravanName()+text('  ·  Смена зон  /  вне лиги','  ·  Moving zones  /  unranked');
    convoy.setAttribute('aria-pressed',String(caravan));
    objective.textContent=caravan?caravanRules():text(...objectives[sport]);
    if(sport<=1)objective.textContent+=text(' Для паса наведите прицел на союзника в пределах 24 м.',' To pass, aim at an ally within 24 m.');
    terrain.textContent=text(...terrainHints[sector]);
    chooseRig.textContent=text('Выберите машину для боя','Choose your vehicle');
    repair.textContent=text('После 5 с без урона дрон чинит броню.','Your drone repairs armour after 5 seconds without taking damage.');
    if(sport<=1)repair.textContent+=text(' Во время доставки ремонт недоступен.',' Carrying the flag or ball stops repairs.');
    [...rigs.children].forEach((b,i)=>b.lastChild.replaceChildren(
      el('small',i===0?text('01   /   РАЗВЕДКА','01   /   SCOUT'):text('02   /   ТЯЖЁЛЫЙ ТАНК','02   /   HEAVY TANK')),
      el('strong',rigName(i+1)),el('span',i===0?text('+12% к скорости','+12% speed'):text('+55% брони  ·  −20% скорости','+55% armour  ·  −20% speed'))));
  }
  updateTitans();
  titanPanel.append(titanTitle,scoutBar,modes,convoy,objective,arenas,terrain,chooseRig,rigs,repair);
  cupBox.append(titanPanel);
  const fronts=el('div',null,'flag-grid');
  for(const [id,ru,en] of [
    ['AuroraBattle','Радар и ангары','Radar & hangars'],
    ['GlacierBattle','Промёрзший канал','Frozen canal'],
    ['StationBattle','Тормози до рельсов','Brake before the rails'],
    ['BreakwaterBattle','Выровняй корпус до моста','Line up before the bridge'],
    ['MesaBattle','Разгоняйся по центру','Build speed in the centre']
  ]){
    const btn=el('button');btn.type='button';btn.dataset.steel=id;
    btn.append(roomArt(id),el('strong',mapName(id)),el('small',text(ru,en)+'  →'));
    btn.onclick=()=>call({action:'cup',map:id});fronts.append(btn);
  }
  cupBox.append(el('h3',text('Полярный фронт  ·  10 на 10','Polar Front  ·  10 vs 10')),
    el('p',text('Доставьте три флага на свою базу. На льду и мокрых рельсах тормозите заранее.',
      'Return three flags to base. Brake early on ice and wet rails.')),fronts);
  fronts.style.marginBottom='22px';
  cupBox.append(atlasHead,el('p',text('Доставьте три флага. Золотые площадки перебрасывают через разлом, бирюзовые ведут в тыл. Выстрел в оранжевую опору обрушит верхний мост.','Capture three flags. Gold pads launch you across the gap, cyan pads lead behind enemy lines. Shoot an orange pier to drop the high bridge.')),atlasGrid);
  cupBox.append(ironHead,missions);
  const routes=el('div',null,'flag-grid');
  for(const id of Object.keys(fieldNames)){
    const btn=el('button');btn.type='button';btn.dataset.cup=id;
    btn.append(roomArt(id),el('strong',fieldNames[id]),el('small',text('Выбрать арену  →','Select arena  →')));
    btn.onclick=()=>call({action:'cup',map:id});routes.append(btn);
  }
  const board=el('details'),ranks=el('div');
  board.append(el('summary',text('Кубок недели и рейтинг сезона','Weekly cup and season rank')),ranks);
  cupBox.append(el('h3',text('Захват флага  ·  10 на 10','Capture the flag  ·  10 vs 10')),
    el('p',text('Доставьте 3 флага, пока свой на базе. Боты уступают места игрокам. Золотой груз даёт дрона на 14 секунд. За помощь в доставке флага — 7 XP.',
     'Return 3 flags while yours is home. Players replace bots. Gold drops grant a drone for 14 seconds. Flag delivery assists earn 7 XP.')),routes,board);
  function updateBoard(b){
    if(!b)return;
    ranks.replaceChildren(el('p',text('Для зачёта нужны игроки в обеих командах с активностью от 60 секунд. В кубке учитывается лучший результат на каждой арене.',
      'A human on each team must be active for 60 seconds. Your best score per arena counts for the cup.')));
    for(const [title,entries] of [[text('Кубок с ','Cup from ')+b.round,b.cup],[text('Сезон ','Season ')+b.month,b.rank]]){
      ranks.append(el('strong',title));
      const list=el('ol');
      for(const row of entries)list.append(el('li',row.name+'  ·  '+row.value+(row.maps?'  ·  '+row.maps+'/3':'')));
      ranks.append(entries.length?list:el('p',text('Пока нет результатов','No results yet')));
    }
  }
  const controls=el('div',null,'sw-lobby-controls');controls.append(select,quick,refresh);
  const status=el('p',null,'sw-lobby-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const server=el('div',null,'sw-server-info');
  const content=el('div');dialog.append(header,server,intro,controls,cupBox,guide,preview,status,content);document.body.append(tab,dialog);
  let busy=false,latest=null,refreshTimer,launchTimer,lastFocus,ticker,deadline=0,sequence=0,polling=false;
  let latency=null,expired=false,previousScroll=0;
  function serverInfo(){
    const ms=latency===null?'—':latency+text(' мс',' ms');
    server.textContent=location.host+' · '+text('В открытых боях ','In public battles ')+(latest?.online??'—')+
      ' · '+text('Отклик ','Response ')+ms;
  }
  function tick(){
    const timer=content.querySelector('.sw-countdown');
    if(!timer)return;
    const seconds=Math.max(0,Math.ceil((deadline-performance.now())/1000));
    timer.textContent=seconds?text('Место за вами ещё ','Seat held for ')+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):text('Бронь истекла','Hold expired');
    timer.classList.toggle('urgent',seconds<=15);
    const enter=content.querySelector('.sw-enter');
    enter.dataset.unavailable=String(!seconds);
    enter.disabled=busy||!seconds;
    if(!seconds&&!expired&&!busy){
      expired=true;quick.hidden=false;select.disabled=false;
      status.textContent=text('Бронь истекла. Выберите комнату.','Hold expired. Choose a room.');
      call({action:'list'},{silent:true});
    }
  }
  function ready(){return document.body.classList.contains('in-game')&&document.body.dataset.tankiScene==='Garage'&&!!window.tankiGarageTarget;}
  function visibility(){tab.hidden=!ready();tab.textContent=text('КОМНАТЫ','ROOMS');if(!ready()&&dialog.open)dialog.close();}
  function button(parent,label,action,disabled=false){const b=el('button',label);b.type='button';b.disabled=disabled;b.onclick=action;parent.append(b);return b;}
  function setBusy(value){busy=value;for(const b of routes.children)b.disabled=value;for(const b of titanPanel.querySelectorAll('button,select'))b.disabled=value;quick.disabled=refresh.disabled=value;select.disabled=value||quick.hidden;content.querySelectorAll('button').forEach(b=>{b.disabled=value||b.dataset.unavailable==='true';});}
  async function call(body,{silent=false}={}){
    if(busy||!ready()||(silent&&polling))return;
    const request=++sequence,start=performance.now();
    if(!silent&&['quick','cup','atlas','iron','join','accept'].includes(body.action))previousScroll=dialog.scrollTop;
    if(silent)polling=true;else setBusy(true);
    if(!silent)status.textContent=text('Подключение…','Connecting…');
    try{
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);let response,data;
      try{response=await fetch('/player/lobby',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal});data=await response.json();}finally{clearTimeout(timer);}
      if(request!==sequence||!dialog.open)return;
      if(!response.ok)throw Error(errors[data.error]?text(...errors[data.error]):text('Не удалось обновить комнаты. Повторите попытку.','Could not update rooms. Please try again.'));
      latency=Math.max(1,Math.round(performance.now()-start));
      const {serverTime,joined,...view}=data;
      const order=new Map((latest?.rooms||[]).map((r,i)=>[r.name,i]));
      view.rooms.sort((a,b)=>(order.get(a.name)??Infinity)-(order.get(b.name)??Infinity));
      deadline=view.reservation?performance.now()+view.reservation.expires-(serverTime??Date.now()):0;
      if(latest?.reservation&&!view.reservation&&silent)status.textContent=text('Бронь завершена. Выберите комнату.','Hold ended. Choose a room.');
      if(view.reservation)select.value=view.reservation.map;
      const first=!latest;latest=view;serverInfo();expired=false;if(first||!silent)mapView();
      if(!silent||JSON.stringify(view)!==content.dataset.snapshot){
        const focused=content.contains(document.activeElement)?document.activeElement.dataset.focus:null;
        const top=dialog.scrollTop;
        render(view);
        dialog.scrollTop=body.action==='leave'?previousScroll:top;
        if(view.reservation&&!silent&&body.action!=='invite'){
          guide.open=preview.open=false;
          content.querySelector('.sw-lobby-selected').scrollIntoView({block:'nearest'});
        }
        if(focused){
          const replacement=[...content.querySelectorAll('button')].find(b=>b.dataset.focus===focused&&!b.disabled);
          (replacement||select).focus({preventScroll:true});
        }
      }
      tick();
      if(!silent)status.textContent=body.action==='invite'?text('Приглашение отправлено. Друг увидит его в разделе «Комнаты».','Invitation sent. Your friend can find it under Rooms.'):body.action==='cup'||body.action==='quick'||body.action==='join'||body.action==='accept'?text('Комната выбрана. Можно пригласить друга или войти в бой.','Room selected. Invite a friend or enter the battle.'):'';
    }catch(e){if(request!==sequence||!dialog.open)return;latency=null;serverInfo();status.textContent=e.name==='AbortError'?text('Сервер не ответил. Повторите попытку.','The server did not respond. Try again.'):e.message;}finally{if(silent)polling=false;else setBusy(false);}
  }
  function render(data){
    quick.hidden=!!data.reservation;cupBox.hidden=quick.hidden;updateBoard(data.leaderboard);
    select.disabled=busy||quick.hidden;intro.hidden=quick.hidden;
    serverInfo();
    content.replaceChildren();content.dataset.snapshot=JSON.stringify(data);
    const selected=el('section',null,'sw-lobby-selected');content.append(selected);
    if(data.reservation){
      const r=data.reservation;selected.append(r.atlas?plan26(r.atlas,r.sector,r.sport):roomArt(r.map),el('h3',text('Ваша комната','Your room')),el('p',(r.atlas?roomName(r)+(r.atlas===8?' · 6 × 6 · '+rigName(r.rig):''):r.operation?text(...operations[r.operation-1])+' · '+mapName(r.map):r.room.startsWith('cup-')?(fieldNames[r.map]||mapName(r.map))+' · 10 × 10':mapName(r.map)+' · '+text('Каждый за себя','Deathmatch'))+' · '+r.room));
      const expiry=el('span',null,'sw-countdown');expiry.setAttribute('role','timer');selected.prepend(expiry);
      const enter=button(selected,text('Войти в бой','Enter battle'),()=>launch(r));enter.className='sw-enter';
      button(selected,text('Отменить выбор','Cancel selection'),()=>call({action:'leave'}));
    }
    if(data.privateMatch)content.append(el('p',mapName(data.privateMatch.map)+' · '+text('По приглашению · вход через отряд','Invite only · join via squad')));
    content.append(el('h3',text('Приглашения в бой','Battle invitations')));
    if(!data.invitations.length)content.append(el('p',text('Новых приглашений нет.','No new invitations.')));
    for(const i of data.invitations){const row=el('div',null,'sw-lobby-row');row.dataset.key='invite-'+i.id;row.append(el('span',i.from+' · '+(i.sport!==undefined?titanName(i):mapName(i.map))));button(row,text('Принять','Accept'),()=>call({action:'accept',id:i.id}));button(row,text('Отклонить','Decline'),()=>call({action:'decline',id:i.id}));content.append(row);}
    if(!data.reservation||data.rooms.some(r=>r.name!==data.reservation.room))content.append(el('h3',text('Доступные комнаты','Available rooms')));
    if(!data.rooms.length&&!data.reservation)content.append(el('p',text('Пока пусто. «Быстрый бой» создаст комнату.','No rooms yet. Quick match will create one.')));
    for(const r of data.rooms){
      const mine=r.name===data.reservation?.room;
      const row=mine?selected:el('div',null,'sw-lobby-row sw-match-card');
      row.dataset.key='room-'+r.name;
      const title=el('div',null,'sw-room-title');
      title.append(el('strong',r.atlas?roomName(r):r.front&&fieldNames[r.map]?fieldNames[r.map]:mapName(r.map)),el('small',(r.atlas===8?text('Титаны · 6 × 6','Titans · 6 vs 6'):r.front?text('Флаги · 10 × 10','CTF · 10 × 10'):text('Каждый за себя','Deathmatch'))+' · '+r.name));
      const seats=el('div',null,'sw-room-seats');
      const left=Math.max(0,Math.ceil(r.remaining||0));
      const time=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
      const state=r.started?text('В бою','In battle')+' · '+time:text('Ожидание','Waiting');
      const meter=el('meter');meter.max=r.capacity;meter.value=r.capacity-(r.free??r.available);
      meter.setAttribute('aria-label',text('Занято мест','Occupied seats'));
      const reserved=r.reserved?text(' · бронь ',' · held ')+r.reserved:'';
      seats.append(el('small',state),meter,el('span',r.players+'/'+r.capacity+reserved+text(' · свободно ',' · available ')+(r.free??r.available)));
      if(data.groupSize>1){
        const fits=r.free>=r.needed;
        seats.append(el('small',text('Отряд ','Squad ')+data.groupSize+' · '+(fits?
          text('мест хватает','enough seats'):text('не хватает мест','not enough seats'))));
      }
      if(mine){
        selected.classList.add('sw-match-card');
        selected.querySelector('h3').textContent=text('Вы здесь','You are here');
        selected.append(seats);continue;
      }
      row.append(r.atlas?plan26(r.atlas,r.sector,r.sport):roomArt(r.map),title,seats);
      if(r.atlas===8&&!mine){
        const choices=el('div',null,'sw-join-rigs');row.append(choices);
        for(const rig of [1,2]){
          const pick=button(choices,rigName(rig),()=>call({action:'join',room:r.name,rig,sport:r.sport,sector:r.sector,...(r.caravan?{caravan:true}:{})}),!r.available);
          pick.dataset.unavailable=String(!r.available);
        }
        content.append(row);continue;
      }
      const b=button(row,text('Выбрать','Select'),()=>call({action:'join',room:r.name}),!r.available);
      b.dataset.unavailable=String(!r.available);content.append(row);
    }
    content.append(el('h3',text('Пригласить друга','Invite a friend')));
    if(!data.friends.length)content.append(el('p',text('Добавьте друга и подтвердите заявку в разделе «Друзья».','Add a friend and accept the request under Friends.')));
    for(const f of data.friends){const row=el('div',null,'sw-lobby-row');row.dataset.key='friend-'+f.id;row.append(el('span',f.name+(f.busy?text(' · в бою',' · in battle'):'')));const b=button(row,text('Пригласить','Invite'),()=>call({action:'invite',friendId:f.id,map:select.value}),f.busy);b.dataset.unavailable=String(f.busy);content.append(row);}
    selected.dataset.key='seat';
    for(const row of content.querySelectorAll('[data-key]')){
      row.querySelectorAll('button').forEach((b,index)=>b.dataset.focus=row.dataset.key+'-'+index);
    }
  }
  // Keep the HTML room list responsive on machines using software WebGL.
  // Only suspend a garage that we can also resume, never a live battle.
  let pausedGarage=null;
  function pauseGarage(){
    const engine=window.unityInstance?.Module;
    if(pausedGarage||!dialog.open||!ready()||typeof engine?.pauseMainLoop!=='function'||typeof engine.resumeMainLoop!=='function')return;
    engine.pauseMainLoop();
    pausedGarage=engine;
  }
  function resumeGarage(){
    const engine=pausedGarage;
    pausedGarage=null;
    if(engine)engine.resumeMainLoop();
  }
  function launch(r){
    if(busy||!ready())return;
    if(performance.now()>=deadline){status.textContent=text('Место больше не удерживается. Выберите комнату снова.','The reservation expired. Select the room again.');call({action:'list'},{silent:true});return;}
    if(!window.unityInstance?.SendMessage){status.textContent=text('Дождитесь загрузки ангара.','Wait for the garage to load.');return;}
    resumeGarage();
    sequence++;setBusy(true);status.textContent=text('Переход в бой…','Entering battle…');
    launchTimer=setTimeout(()=>window.tankiLobbyResult(false,text('Ангар не ответил. Повторите попытку.','The garage did not respond. Try again.')),10000);
    // Several network arenas share one Unity host scene. Retain the chosen
    // view only for this transition; the server still selects the layout.
    window.wardenFront=r.atlas?{map:r.map,atlas:r.atlas,sector:r.sector}:null;
    try{window.unityInstance.SendMessage(window.tankiGarageTarget,'OnLobbyJoin',JSON.stringify(r));}catch{window.tankiLobbyResult(false,text('Не удалось открыть бой.','Could not open the battle.'));}
  }
  window.tankiLobbyResult=(success,message)=>{clearTimeout(launchTimer);setBusy(false);if(success){dialog.close();document.getElementById('unity-canvas')?.focus();}else{window.wardenFront=null;status.textContent=message;}};
  function open(){if(!ready())return;updateRecon();lastFocus=document.activeElement;if(!dialog.open)dialog.showModal();pauseGarage();clearInterval(ticker);ticker=setInterval(tick,500);call({action:'list'});clearInterval(refreshTimer);refreshTimer=setInterval(()=>{if(dialog.open&&!document.hidden)call({action:'list'},{silent:true});},5000);}
  window.openTankiLobby=open;tab.onclick=open;
  dialog.addEventListener('close',()=>{resumeGarage();clearInterval(refreshTimer);clearInterval(ticker);sequence++;clearTimeout(launchTimer);setBusy(false);if(lastFocus?.isConnected)lastFocus.focus();});
  window.addEventListener('tanki-garage-ready',visibility);window.addEventListener('tanki-scene',visibility);
  new MutationObserver(visibility).observe(document.body,{attributes:true,attributeFilter:['class','data-tanki-scene']});
  new MutationObserver(()=>{
    title.textContent=text('Сетевой бой','Online battle');close.textContent=text('Закрыть','Close');
    intro.textContent=text('Обычный бой — 2–8 игроков. Захват флага — 10 на 10. Бронь места на 2 минуты.','Standard rooms seat 2–8 players. Capture the flag is 10 vs 10. Seats are held for two minutes.');
    select.setAttribute('aria-label',text('Карта','Map'));for(const option of select.options)option.textContent=mapName(option.value);
    quick.textContent=text('Быстрый бой','Quick match');refresh.textContent=text('Обновить','Refresh');
    controlsGuide();updateTitans();mapView();if(latest&&!busy){render(latest);tick();}visibility();
  }).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  visibility();
})();
