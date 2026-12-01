(()=>{
 'use strict';
 let opened=false;
 function openGame(){
  if(opened)return;opened=true;
  document.dispatchEvent(new Event('tanki-landing-close'));
  document.getElementById('tanki-landing')?.remove();
  const script=document.createElement('script');script.src='auth.js';
  script.onerror=()=>{const box=document.getElementById('error');box.style.display='block';box.textContent='Не удалось загрузить вход в игру. Обновите страницу. / Could not load sign-in. Reload the page.';};
  document.body.append(script);
 }
 // Explicit sign-in/logout links keep their original behavior, including referrals.
 if(new URLSearchParams(location.search).has('auth')){openGame();return;}
 const css=document.createElement('link');css.rel='stylesheet';css.href='landing.css';document.head.append(css);
 const hero=document.createElement('main');hero.id='tanki-landing';
 hero.innerHTML='<nav class="landing-language" aria-label="Language / Язык"><button type="button" data-lang="ru">RU</button><button type="button" data-lang="en">EN</button></nav><div class="landing-content"><div class="landing-logo"><canvas width="464" height="380" aria-hidden="true"></canvas><img src="landing/logo.png" alt="Tanki X" width="2400" height="2000"></div><h1></h1><p class="landing-tagline"></p><button class="landing-play" type="button"></button><div class="landing-footer"><span>STEEL WARDEN · <span data-disclaimer></span></span><button class="landing-motion" type="button"></button></div></div>';
 document.body.append(hero);
 let language='ru';try{language=localStorage.getItem('tanki.language')==='en'?'en':'ru';}catch{}
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');let animate=!reduced.matches,frame=0,last=0,failed=false;
 const video=document.createElement('video');video.muted=true;video.loop=true;video.playsInline=true;video.preload='none';
 const buffer=document.createElement('canvas');buffer.width=464;buffer.height=760;
 const ctx=buffer.getContext('2d',{willReadFrequently:true}),output=hero.querySelector('canvas').getContext('2d');
 const motion=hero.querySelector('.landing-motion');
 function labels(){const en=language==='en';document.documentElement.lang=language;document.title=en?'Tanki — Play':'Танки — Играть';hero.querySelector('h1').textContent=en?'New mechanics — modules!':'Новая механика — модули!';hero.querySelector('.landing-tagline').textContent=en?'Let the battle begin!':'Да будет жесть!';hero.querySelector('.landing-play').textContent=en?'PLAY':'ИГРАТЬ';hero.querySelector('[data-disclaimer]').textContent=en?'Unofficial prototype':'Неофициальный прототип';motion.textContent=failed?(en?'Static logo':'Статичный логотип'):animate?(en?'Pause animation':'Остановить анимацию'):(en?'Animate logo':'Оживить логотип');motion.setAttribute('aria-pressed',String(animate));hero.querySelectorAll('[data-lang]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lang===language)));}
 hero.querySelectorAll('[data-lang]').forEach(b=>b.onclick=()=>{language=b.dataset.lang;try{localStorage.setItem('tanki.language',language);}catch{}labels();});
 function fallback(){failed=true;animate=false;cancelAnimationFrame(frame);video.pause();output?.clearRect(0,0,464,380);motion.disabled=true;labels();}
 function draw(now){
  if(opened||!animate||document.hidden||failed)return;
  if(video.readyState>=2&&now-last>=1000/24){
   try{
    ctx.drawImage(video,0,0,464,760);
    const color=ctx.getImageData(0,0,464,380),mask=ctx.getImageData(0,380,464,380).data;
    for(let i=3;i<color.data.length;i+=4)color.data[i]=mask[i-1];
    output.putImageData(color,0,0);last=now;
   }catch{fallback();return;}
  }
  frame=requestAnimationFrame(draw);
 }
 function update(){
  cancelAnimationFrame(frame);
  if(!animate||document.hidden||opened||failed){video.pause();return;}
  if(!video.src)video.src='landing/fire.mp4';
  video.play().then(()=>{if(!opened&&animate&&!document.hidden){cancelAnimationFrame(frame);frame=requestAnimationFrame(draw);}}).catch(()=>{animate=false;labels();});
 }
 video.addEventListener('error',fallback);
 motion.onclick=()=>{animate=!animate;labels();update();};
 const visibility=()=>update(),preference=()=>{animate=!reduced.matches;labels();update();};
 document.addEventListener('visibilitychange',visibility);reduced.addEventListener('change',preference);
 document.addEventListener('tanki-landing-close',()=>{cancelAnimationFrame(frame);video.pause();video.removeAttribute('src');video.load();document.removeEventListener('visibilitychange',visibility);reduced.removeEventListener('change',preference);},{once:true});
 hero.querySelector('.landing-play').onclick=openGame;
 labels();if(ctx&&output)update();else fallback();
})();
