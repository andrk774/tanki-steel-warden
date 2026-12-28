(()=>{
 'use strict';
 const copy={ru:{kicker:'Личный ангар / доступ пилота',story:'Собери свой танк. Выбери оснащение. Выходи на арену.',login:'Вход в игру',register:'Создать аккаунт',username:'Логин',password:'Пароль',submit:'Войти',create:'Зарегистрироваться',existing:'У меня есть аккаунт',hint:'Логин: 3–24 латинские буквы, цифры или _. Пароль: от 10 символов.',logout:'Выйти из аккаунта',connection:'Нет связи с сервером. Повторите попытку.',loading:'Подготовка ангара',platform:'ПЛАТФОРМА 01',failure:'Не удалось запустить игру. Обновите страницу.'},en:{kicker:'Personal hangar / pilot access',story:'Build your tank. Choose your equipment. Enter the arena.',login:'Sign in',register:'Create an account',username:'Username',password:'Password',submit:'Sign in',create:'Create account',existing:'I already have an account',hint:'Username: 3–24 Latin letters, numbers or _. Password: at least 10 characters.',logout:'Sign out',connection:'Cannot connect to the server. Please try again.',loading:'Preparing the hangar',platform:'PLATFORM 01',failure:'Unable to start the game. Please reload the page.'}};
 const errors={'Неверный логин или пароль':'Incorrect username or password','Этот логин недоступен':'This username is unavailable','Слишком много попыток. Подождите минуту.':'Too many attempts. Please wait a minute.','Не удалось обработать запрос':'Unable to process the request','Логин: 3–24 латинские буквы, цифры или _. Пароль: 10–128 символов.':'Username: 3–24 Latin letters, numbers or _. Password: 10–128 characters.','Войдите в аккаунт':'Please sign in'};
 let language='ru';try{language=localStorage.getItem('tanki.language')==='en'?'en':'ru';}catch{}
 window.tankiText=key=>copy[language][key]||key;
 const hangar=document.createElement('script');hangar.src='hangar.js?v=39.0.1';document.head.append(hangar);
 const skin=document.createElement('link');skin.rel='stylesheet';skin.href='hangar.css?v=39.0.1';document.head.append(skin);
 const style=document.createElement('link');style.rel='stylesheet';style.href='squad.css?v=39.0.1';document.head.append(style);
 const lobby=document.createElement('script');lobby.src='lobby.js?v=39.0.1';document.head.append(lobby);
 const css=document.createElement('link');css.rel='stylesheet';css.href='auth.css?v=39.0.1';document.head.append(css);
document.body.classList.add('in-game');
window.wardenProfile=guestPilot;
window.dispatchEvent(new CustomEvent('tanki-profile',{detail:guestPilot}));
window.startTanki();
})();