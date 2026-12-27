(() => {
  'use strict';
  let opened = false;
  const copy = {
    ru: {
      studio:'Осмотр в 3D',catalog:'3D-каталог · 63',update:'v39 · Кинематографическая графика',balance: 'Играйте без регистрации. Подключите друзей по адресу сервера и выберите одну карту в комнатах. Лига и кланы действуют на этом сервере до завершения сеанса.',
      modes: 'Режимы', garage: 'Твой танк', footage: 'Кадры игры', play: 'Играть',
      eyebrow: 'V39  /  СРАВНИТЬ ГРАФИКУ',
      intro: 'Четыре арены, четыре режима, две команды по шесть пилотов. Подними шагоход на реактивной тяге и передай мяч союзнику.',
      watch: 'Смотреть обзор', note: 'Сетевая игра без регистрации. Управляй касанием или с клавиатуры.',
      scene: '01 / СЕВЕРНАЯ СТАНЦИЯ', sceneNote: 'Реальный кадр локальной WebGL-сборки',
      modesTitle: 'У каждого боя — своя задача.', modesIntro: 'Начни с обучения, затем выбирай операцию и сложность.',
      operations: ['Зачистка', 'Три волны', 'Оборона', 'Командный бой', 'Захват точек'],
      descriptions: ['Уничтожь три танка противника за пять минут.', 'Отрази три волны. Между ними — короткий ремонт.', 'Удерживай базу 90 секунд и не подпускай противников.', 'Сражайся с ботами в командах 3 на 3. Цель — 10 уничтожений.', 'Захватывай A, B и C. Удерживай точки, чтобы набрать 100 очков.'],
      network: 'Сетевая игра · 6 на 6', networkText: 'В «Комнатах» открой «Титаны». Выбери захват флага, регби, осаду или охоту на джаггернаута. В мастерской есть девять серий для пушек, корпусов и модулей.',
      garageTitle: 'Собери свой танк', garageText: 'Лёгкий корпус или запас брони? Скорострельность или мощный выстрел? Сравни характеристики, выбери башню и дополни танк модулями.',
      garageCaption: '02 / АНГАР · Steel Warden v38.1', garageAction: 'Войти в ангар',
      footageTitle: 'Из ангара — в бой.', footageText: 'Северная станция и ещё две арены «Стального фронта».',
      montage: '14 секунд · Снимки из игры Steel Warden v35.',
      videoFallback: 'Ваш браузер не поддерживает видео.', download: 'Открыть MP4',
      finalTitle: 'Первый выезд начинается здесь.', finalText: 'Движение, прицеливание, стрельба и модули — шаг за шагом.',
      footer: 'Самостоятельный прототип в разработке. Не официальный клиент Tanki Online или Tanki X.',
      error: 'Не удалось загрузить вход в игру.', retry: 'Повторить',
      screenshotAlt: 'Бой танка на Северной станции', garageAlt: 'Танк в ангаре Steel Warden', languages: 'Язык', skip: 'К режимам игры',
    },
    en: {
      studio:'View in 3D',catalog:'3D gallery · 63',update:'v39 · Cinematic graphics',balance: 'Join the same server and select the same arena to play with friends. Rankings and clans are shared during this LAN session.',
      modes: 'Modes', garage: 'Your tank', footage: 'Game footage', play: 'Play',
      eyebrow: 'V39  /  COMPARE GRAPHICS',
      intro: 'Four arenas, four modes and two teams of six. Fire your jump jets, cross the gap and pass the ball.',
      watch: 'Watch overview', note: 'Network play. No account required. Touch controls or keyboard and mouse.',
      scene: '01 / NORTH STATION', sceneNote: 'Actual frame from a local WebGL build',
      modesTitle: 'Every battle has a purpose.', modesIntro: 'Start with training, then choose your operation and difficulty.',
      operations: ['Elimination', 'Three waves', 'Base defence', 'Team battle', 'Control points'],
      descriptions: ['Destroy three enemy tanks in five minutes.', 'Survive three waves with a short repair between them.', 'Hold the base for 90 seconds and keep enemies outside.', 'Fight bots in teams of three. Reach 10 eliminations.', 'Capture A, B and C. Hold them to reach 100 points.'],
      network: 'Share the arena', networkText: 'Open Rooms, then Titans. Pick Capture the Flag, Rugby, Siege or Juggernaut. Find nine finishes for guns, hulls and modules in the workshop.',
      garageTitle: 'Build your tank', garageText: 'A light hull or more armour? Rapid fire or a heavy shot? Compare equipment, choose a turret and complete your tank with modules.',
      garageCaption: '02 / GARAGE · Steel Warden v38.1', garageAction: 'Build your tank',
      footageTitle: 'From the garage to the arena.', footageText: 'North Station and two more Steel Front arenas.',
      montage: '14 seconds · Screenshots from Steel Warden v35.',
      videoFallback: 'Your browser does not support video.', download: 'Open MP4',
      finalTitle: 'Your first sortie starts here.', finalText: 'Movement, aiming, firing and modules — one step at a time.',
      footer: 'Independent prototype in development. Not an official Tanki Online or Tanki X client.',
      error: 'Could not load sign-in.', retry: 'Try again', screenshotAlt: 'Tank battle at North Station', garageAlt: 'Tank in the Steel Warden garage', languages: 'Language', skip: 'Skip to game modes',
    },
  };
  let language = 'ru';
  try { language = localStorage.getItem('tanki.language') === 'en' ? 'en' : 'ru'; } catch {}
  const background = ['unity-canvas', 'unity-loading-bar'].map(id => document.getElementById(id)).filter(Boolean);
  const restoreBackground = background.map(el => ({el, inert: el.inert, hidden: el.getAttribute('aria-hidden')}));
  background.forEach(el => { el.inert = true; el.setAttribute('aria-hidden', 'true'); });
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'landing.css?v=38.1-maps'; document.head.append(css);
  const page = document.createElement('main'); page.id = 'tanki-landing';
  page.innerHTML = `
    <a class="sw-skip" href="#sw-modes" data-copy="skip"></a>
    <header class="sw-header"><a class="sw-brand" href="#sw-home" aria-label="Steel Warden"><svg class="sw-mark" aria-hidden="true" viewBox="0 0 48 42"><path fill="currentColor" d="M0 3h10l10 17 4-7 4 7L38 3h10L28 38l-4-7-4 7zM15 3h18l-5 8h-8z"/></svg><span>STEEL<br>WARDEN</span></a>
      <nav class="sw-nav"><a href="#sw-modes" data-copy="modes"></a><a href="#sw-garage" data-copy="garage"></a><a href="#sw-footage" data-copy="footage"></a></nav>
      <div class="sw-languages"><button type="button" data-lang="ru">RU</button><button type="button" data-lang="en">EN</button></div>
    </header>
    <section class="sw-hero sw-wrap" id="sw-home"><div class="sw-hero-copy"><button type="button" class="sw-kicker sw39-link" aria-haspopup="dialog" data-copy="eyebrow"></button><h1>STEEL<br><span>WARDEN</span></h1><p class="sw-intro" data-copy="intro"></p>
      <div class="sw-actions"><button class="sw-button" type="button" data-play><span data-copy="play"></span><span class="sw-arrow" aria-hidden="true"></span></button><a class="sw-text-button" href="catalog/" data-copy="catalog"></a></div><div><a class="sw-text-button" href="#sw-footage"><span aria-hidden="true">▷</span> <span data-copy="watch"></span></a></div><p class="sw-note" data-copy="note"></p></div>
      <img class="sw-cover" src="media/titan37.webp?v=38.1-maps" alt="" fetchpriority="high">
    </section>
    <section class="sw-section sw-wrap" id="sw-modes" tabindex="-1"><div class="sw-section-heading"><p class="sw-kicker">01 / <span data-copy="modes"></span></p><h2 data-copy="modesTitle"></h2><p data-copy="modesIntro"></p></div>      <figure class="sw-hero-frame"><img src="media/sandbox.png" width="1280" height="720" data-alt="screenshotAlt" loading="lazy"><figcaption><b data-copy="scene"></b><span data-copy="sceneNote"></span></figcaption><span class="sw-cross" aria-hidden="true">+</span></figure><div class="sw-mode-grid"></div><div class="sw-network"><span class="sw-network-mark" aria-hidden="true">↗↗</span><div><h3 data-copy="network"></h3><p data-copy="networkText"></p></div><button class="sw-button sw-small" type="button" data-play data-copy="play"></button></div></section>
    <section class="sw-garage sw-wrap sw-section" id="sw-garage"><figure><img src="media/garage.png" width="1280" height="720" loading="lazy" data-alt="garageAlt"><figcaption data-copy="garageCaption"></figcaption></figure><div><p class="sw-kicker">02 / <span data-copy="garage"></span></p><h2 data-copy="garageTitle"></h2><p data-copy="garageText"></p><button class="sw-button" type="button" data-play data-copy="garageAction"></button><a href="media/studio.html" class="sw-studio" data-copy="studio"></a></div></section>
    <section class="sw-section sw-wrap" id="sw-footage"><p class="sw-kicker">03 / <span data-copy="footage"></span></p><h2 data-copy="footageTitle"></h2><p data-copy="footageText"></p><video controls playsinline preload="none" poster="media/sandbox.png" aria-describedby="sw-montage"><source src="media/overview.mp4" type="video/mp4"><span data-copy="videoFallback"></span></video><div class="sw-video-caption"><p id="sw-montage" data-copy="montage"></p><a href="media/overview.mp4" data-copy="download"></a></div></section>
    <section class="sw-final sw-wrap"><p class="sw-kicker">STEEL WARDEN</p><h2 data-copy="finalTitle"></h2><p data-copy="finalText"></p><button type="button" class="sw-button" data-play data-copy="play"></button><p class="sw-load-error" role="alert" hidden></p></section>
    <section class="sw-wrap"><h2 data-copy="update"></h2><p data-copy="balance"></p></section>
    <footer class="sw-footer sw-wrap"><strong>STEEL WARDEN / PROTOTYPE</strong><p data-copy="footer"></p></footer>`;
  document.body.append(page);
  function labels() {
    const t = copy[language]; document.documentElement.lang = language; document.title = 'Steel Warden — ' + t.play;
    page.querySelectorAll('[data-copy]').forEach(el => { el.textContent = t[el.dataset.copy]; });
    page.querySelectorAll('[data-alt]').forEach(el => { el.alt = t[el.dataset.alt]; });
    page.querySelector('.sw-languages').setAttribute('aria-label', t.languages);
    page.querySelector('video').setAttribute('aria-label', t.footageText);
    page.querySelectorAll('[data-lang]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.lang === language)));
    const grid = page.querySelector('.sw-mode-grid'); grid.replaceChildren();
    t.operations.forEach((title, i) => { const card = document.createElement('article'); const n = document.createElement('span'); n.className = 'sw-mode-number'; n.textContent = '0' + (i + 1); const h = document.createElement('h3'); h.textContent = title; const p = document.createElement('p'); p.textContent = t.descriptions[i]; card.append(n, h, p); grid.append(card); });
  }
  function openGame() {
    if (opened) return; opened = true;
    page.querySelector('video').pause();
    page.querySelectorAll('[data-play]').forEach(el => { el.disabled = true; });
    const script = document.createElement('script'); script.src = 'auth.js?v=38.1-field';
    script.onload = () => { restoreBackground.forEach(({el, inert, hidden}) => { el.inert = inert; if(hidden === null)el.removeAttribute('aria-hidden');else el.setAttribute('aria-hidden', hidden); }); document.dispatchEvent(new Event('tanki-landing-close')); page.remove(); };
    script.onerror = () => { opened = false; script.remove(); const error = page.querySelector('.sw-load-error'); error.hidden = false; error.textContent = copy[language].error + ' ' + copy[language].retry; page.querySelectorAll('[data-play]').forEach(el => { el.disabled = false; }); error.scrollIntoView({ block: 'center' }); };
    document.body.append(script);
  }
  page.querySelectorAll('[data-play]').forEach(el => el.addEventListener('click', openGame));
  page.querySelectorAll('[data-lang]').forEach(el => el.addEventListener('click', () => { language = el.dataset.lang; try { localStorage.setItem('tanki.language', language); } catch {} labels(); }));
  labels();
  const cinema = new URLSearchParams(location.search);
  page.querySelector('.sw39-link').onclick = () => window.wardenPilot.preview39('StationBattle');
  if (cinema.has('cinema') && !cinema.has('auth') && !window.wardenResumeGarage)
    window.wardenPilot.preview39(cinema.get('cinema'));
  if (window.wardenResumeGarage || new URLSearchParams(location.search).has('auth')) openGame();
})();
