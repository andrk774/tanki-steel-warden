# От карты до итогов боя

В каталоге 194 записи [общедоступной ленты Steam](https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=607200&count=200&maxlength=0&format=json&feeds=steam_community_announcements) для приложения 607200 с 20 апреля 2017 года по 23 сентября 2019 года. Все 194 идентификатора уникальны. Для каждой записи обработан текст, затем по содержанию и заголовку выбрана одна основная тема для Steel Warden. Даты по UTC взяты из ленты, они иногда отличаются от даты патча в заголовке. Видеозаписи и вложения в этот подсчёт не входят.

## Что попробовать в игре

- **Комнаты → Титаны → Захват флага.** Если флаг команды украден, стрелка ведёт к нему. Когда чужой флаг у вас и свой потерян, появится «Сдача закрыта». После возврата своего флага стрелка переключится на базу. При падении флага счётчик берётся с сервера. Если флаг несёт союзник, указатель помогает его прикрыть. В регби, осаде и режиме джаггернаута остаются свои цели.
- **Мастерская → Мои стили.** Выберите слот 01–03 и нажмите «Записать». «Примерить» меняет черновик. «Применить» подтверждает облик, «Отмена» возвращает предыдущий. Облик включает доступные модели, краски, отделку частей и модулей, номер, наклейку, герб и ангар. Права на предметы и вооружение не меняются.
- **Профиль в ангаре → Журнал и задачи дня.** Журнал сохраняет до восьми завершённых матчей, показывает захваты, лучшую наблюдаемую серию за одну жизнь и KDA. Формула KDA равна сумме уничтожений и помощи, делённой на максимум из числа потерь и единицы. При подключении в середине боя серия отсчитывается с первого полученного состояния. Зрители не попадают в журнал.
- **Личные цели.** Уничтожьте три машины, дважды помогите команде или выполните захват. Каждая цель засчитывается по лучшему результату за один завершённый бой. Цели независимы. Новый день начинается в 00:00 UTC по часам устройства. Дубликаты итогового пакета не суммируются. Очков рейтинга и игровых денег за это нет.
- **Пульт пилота → Графика.** «Серии и готовность модулей» управляет уведомлением о серии и короткой подсветкой при готовности. При нулевой яркости вспышек или системном ограничении движения подсветка отключена.
- **Снимок.** На телефоне нажмите камеру рядом с оптикой, на клавиатуре используйте Shift + K, затем «Сохранить снимок PNG». В кадр попадает игровой холст без наложенного браузерного интерфейса. Микрофон, камера устройства и снимок рабочего стола не используются. Нужна поддержка захвата видео с canvas. Клавиша K отдельно по-прежнему записывает WebM.

Стили и журнал хранятся в браузере на данном устройстве. Если хранилище недоступно, игра продолжается. Журнал можно очистить вместе с личным прогрессом дня. Снимки сохраняются только по действию игрока.

## Как связаны источники и изменения

В [публикации о KDA](https://www.instagram.com/playtankix/p/Bp7WYAvArCZ/) описано соревнование, а [в подборке снимков](https://www.instagram.com/playtankix/p/BpkOip7ABOL/) показан формат конкурса. В Steel Warden для этих идей есть локальный журнал и самостоятельная съёмка. [Раздельная отделка](https://www.instagram.com/playtankix/p/BpzT3Rugff6/) учитывается при записи стиля. Публикации в соцсети и платные интеграции отсутствуют. Ресурсы и код Tanki X в обновление не включены.

| Тема | Записей | Решение | Применение |
|---|---:|---|---|
| Флаг | 2 | Внедрено | Указатель цели и приоритет возврата своего флага в 6×6 и 10×10. |
| Сигналы | 5 | Внедрено | Готовность модуля, подсветка без вспышек экрана, учёт настройки движения. |
| Серия | 3 | Внедрено | Серия за одну жизнь и личная статистика. Без дополнительных серверных очков. |
| Результат | 5 | Внедрено | Сводка завершённых боёв, помощи и захватов. Защита от повторных итоговых пакетов. |
| Задачи | 5 | Внедрено | Три личные цели с обновлением в полночь UTC. Без платежей и выдачи предметов. |
| Стили | 5 | Внедрено | Три слота облика в мастерской. Игрок примеряет вариант перед применением. |
| Кадр | 2 | Внедрено | Сохранение PNG игрового кадра на своём устройстве. Отправка остаётся за автором. |
| Оптимизация | 4 | Внедрено частично | Переиспользование меню боя. Кэш часов в Unity требует новой сборки. |
| События | 18 | Уже есть | Операция недели по UTC, все 16 сочетаний сектора и режима. Без повторения чужих наград. |
| Карты | 11 | Уже есть | Разведка 31 локации, схемы по данным сервера, отдельные небо и дальний план. Копии карт не нужны. |
| Связь | 9 | Уже есть | Комнаты, сигналы команды, отряды, проверка повторного подключения. |
| Техника | 6 | Уже есть | Профили графики, помощь при перевороте, индикатор направления урона и эффекты разного уровня. |
| Обучение | 2 | Уже есть | Управление, разминка и тренировочные задания. В журнал попадает только завершённый матч. |
| Баланс | 13 | Изучено | Урон, сопротивление, откаты и физика зависят от конкретного оружия. Числа требуют статистики Steel Warden. |
| Лиги | 12 | Изучено | Рейтинги, сезонные сбросы, санкции и поздние входы требуют собственной выборки матчей. |
| Исправления | 8 | Изучено | Проверять жизненный цикл эффектов, экранов и управления. Отчёт другой игры сам по себе не подтверждает ошибку здесь. |
| Дневник | 11 | Контекст | История развития, сводки и планы. Для реализации использованы отдельные описания механик. |
| Сообщество | 5 | Контекст | Обратная связь, опросы и анонсы эфиров. Персональные данные не собираются. |
| Сервис | 7 | Контекст | Запуск, обслуживание, доступ, платежи и закрытие сервиса. Интеграции не переносятся. |
| Магазин | 61 | Исключено | Акции, косметические товары, скидки и экономика. Покупок и изменений цен нет. |

## Проверка и сборка

В корне проекта выполните `npm test`, `npm run test:landing` и `npm run test:lobby`. Браузерная проверка использует подмену вызовов Unity. Для PNG она рисует контрольный прямоугольник на холсте, декодирует сохранённый файл и сравнивает размер и цвет. Она не измеряет FPS графического движка.

Для настоящего WebGL требуется Unity 2021.3.21f1 с лицензией и модулем WebGL Build Support, Git LFS, Node 24, npm и Chromium для Playwright. После загрузки LFS-объектов укажите путь к редактору в `UNITY_EDITOR` и запустите `npm run build:game`. Скрипт создаст изолированный каталог под `Builds`. В него также копируется `size-webgl.cjs`. Перед упаковкой скрипт сверяет подтверждение редактора, отчёт об ошибках, 16 игровых проверок, наличие страницы, загрузчика, кода и данных одного комплекта. `VERIFIED.txt` появляется только после проверок собранной игры.

Публикация браузерной части отдельно от Unity сохраняет поле `unitySourceCommit` в `version.json`. Обновление WebGL следует проверять по полям `release`, `unitySourceCommit` и контрольным суммам файлов Build.

## Каталог публикаций

Оригинальные названия служат ссылками на записи. Тема описывает выбранное направление применения. Дневники часто затрагивают несколько направлений. Пометка «Исключено» относится только к коммерческим условиям.

| № | Дата | Публикация Steam | Тема |
|---:|---|---|---|
| 1 | 2019-09-23 | [Tanki X is discontinued in the end of 2019](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2406534841143267460) | Сервис |
| 2 | 2018-12-13 | [Tanki X news, episode #4](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/3244179105159343416) | Баланс |
| 3 | 2018-10-26 | [Halloween 2018!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2403127338432034239) | События |
| 4 | 2018-10-19 | [Patch Notes 19.10.2018](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2403126706519822540) | Сервис |
| 5 | 2018-10-04 | [Patch Notes 04.10.2018 - Season of the Ghost, changes to the gameplay, and more!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2447035533293842353) | Лиги |
| 6 | 2018-09-13 | [Patch Notes 13.09.2018 - New Skins, Battle Streak, and More!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2454914931398197006) | Результат |
| 7 | 2018-08-31 | [The Battle of Corporations!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2447032361191656046) | События |
| 8 | 2018-08-30 | [TX News: Episode #3](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2447032361188035394) | Дневник |
| 9 | 2018-08-29 | [Patch Notes 29.08.2018 - Gold Boxes and the Tanki in Town pack!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2447032361184405560) | События |
| 10 | 2018-08-28 | [Changes to the Privacy Policy and the Licence Agreement!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2444779293805846985) | Сервис |
| 11 | 2018-08-14 | [Unexpected Maintenance!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2454911758758936486) | Сервис |
| 12 | 2018-08-14 | [Patch Notes 14.08.2018 - Bug fixes and garage changes!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2454911758758158595) | Стили |
| 13 | 2018-08-06 | [Update: Rarity System and Squads!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2451533424648488335) | Связь |
| 14 | 2018-07-27 | [Special Offer - Double X-crystals!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2462791699373574299) | Магазин |
| 15 | 2018-07-20 | [TX News: Episode #2](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2412125660638108770) | Дневник |
| 16 | 2018-07-02 | [Patch Notes 02.07.2018 - Bug fixes!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2499943313669125258) | Исправления |
| 17 | 2018-06-29 | [Discount on X-crystals and Cashback on containers!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2499943313658148117) | Магазин |
| 18 | 2018-06-22 | [2018 Steam Summer Sale!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2499943313634142794) | Магазин |
| 19 | 2018-06-22 | [Patch Notes 022.06.2018 - Modules balance changes!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2499943313632816366) | Баланс |
| 20 | 2018-06-15 | [50% Discount on Premium!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2842216343263220242) | Магазин |
| 21 | 2018-06-08 | [Patch Notes 08.06.2018 - New map and paints](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2431262152937413385) | Карты |
| 22 | 2018-05-31 | [Patch Notes 31.05.2018 - Season of the Tiger](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2396358621997006800) | Лиги |
| 23 | 2018-05-25 | [Special Offer – Double X-crystals!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2394106369047670055) | Магазин |
| 24 | 2018-05-22 | [Tanki X Development Roadmap for 2018!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2391853754554055905) | Дневник |
| 25 | 2018-05-17 | [Patch Notes 16.05.2018 - Spy's Blueprints Container](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2391853754534499708) | Магазин |
| 26 | 2018-05-11 | [Patch Notes 11.05.2018](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/3822871998312686563) | Связь |
| 27 | 2018-05-01 | [May holidays in Tanki X!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2394103650905264166) | События |
| 28 | 2018-04-28 | [30% discount on smuggler's blueprints containers!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2394103650894505823) | Магазин |
| 29 | 2018-04-27 | [The "Freedom" paint - available only until April 30th.](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2394103650891111212) | Магазин |
| 30 | 2018-04-26 | ["Weekend Rush" - In-game Contest!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2394103650888553802) | События |
| 31 | 2018-04-24 | [Patch Notes 24.04.2018 - Rewards for daily visit!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2758894130329965407) | Задачи |
| 32 | 2018-04-20 | [Tanki X Steam release anniversary!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2758894130316645532) | События |
| 33 | 2018-04-19 | [TX News: Episode #1](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2758894130311889700) | Дневник |
| 34 | 2018-04-19 | [Patch Notes 19.04.2018 - Season of Heroes!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2758894130311553205) | Оптимизация |
| 35 | 2018-04-12 | [Season of Heroes - the first announcement!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2394102381817601186) | Лиги |
| 36 | 2018-04-12 | [Cosmonautics Day 2018 - April 12-16th!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2394102381816611367) | События |
| 37 | 2018-04-06 | [Spring Holidays + Update!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2394101748801440206) | События |
| 38 | 2018-04-02 | [Patch Notes 2.04.2018 - Interface, warm-up, weekly sale, bug fixes!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2383968106583166337) | Сигналы |
| 39 | 2018-04-01 | [Get ready for a fantastic April!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2383968106580395543) | События |
| 40 | 2018-03-24 | [30% discount on X-crystals during this weekend!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2365952982535407049) | Магазин |
| 41 | 2018-03-22 | [Patch Notes 22.03.2018 - Season of the Crow, interface update, and more.](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2365952982529541733) | Лиги |
| 42 | 2018-03-17 | [St. Patrick's Day Celebration!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2982945658358188664) | События |
| 43 | 2018-03-13 | [Tanki X has been officially released!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2363699913388201268) | Дневник |
| 44 | 2018-03-11 | [Developer's Diary #46 \[Text version\]](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2363699913382195921) | Дневник |
| 45 | 2018-03-08 | [International Women's Day Celebration!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2363699913370626989) | События |
| 46 | 2018-03-07 | [Patch Notes 7.03.2018 (Introducing pre-battle warm-up)](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2363699913367380891) | Обучение |
| 47 | 2018-03-06 | [Weekly Sale: March 5-12th!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2363699280674432217) | Магазин |
| 48 | 2018-03-01 | [Payment safety!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2363699280657351508) | Сервис |
| 49 | 2018-02-23 | [Warrior's Glory Days 2018!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2361446846768991905) | События |
| 50 | 2018-02-22 | [Patch Notes 22.02.2018 - Battle interface v.2](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2361446846765508956) | Сигналы |
| 51 | 2018-02-16 | [Patch Notes 16.02.2018 - The Hydra season](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/3263292131055153483) | Лиги |
| 52 | 2018-02-14 | [Developer's Diary #45](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2363698013321442509) | Сигналы |
| 53 | 2018-02-14 | [Valentine's Day in Tanki X!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2363698013320466984) | События |
| 54 | 2018-02-12 | [Patch Notes 12.02.2018 - New Battle interface and Missions](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2363697377463873368) | Задачи |
| 55 | 2018-02-08 | [Breaking news! The duration of the current season was extended!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2363697377449820823) | Лиги |
| 56 | 2018-02-07 | [Weekly Sale: February 5-12th!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2363697377445812687) | Магазин |
| 57 | 2018-02-01 | [The “Black Widow” Pack!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2363696743800285878) | Магазин |
| 58 | 2018-01-31 | [Patch Notes 31.01.2018 - New loading screens and bug fixes](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2363696743795639764) | Карты |
| 59 | 2018-01-30 | [Patch Notes 30.01.2018](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2356940714999392851) | Исправления |
| 60 | 2018-01-29 | [Weekly Sale: January 29th - February 5th!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2356940714996045525) | Магазин |
| 61 | 2018-01-24 | [The "Hydra Squad" pack is now available!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2356940714977496579) | Магазин |
| 62 | 2018-01-23 | [Patch Notes 23.01.2018](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2356940080960067089) | Баланс |
| 63 | 2018-01-22 | [Weekly Sale: January 22nd-29th!!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2356940080957072821) | Магазин |
| 64 | 2018-01-22 | [Patch Notes 22.01.2018](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2356940080956810255) | Баланс |
| 65 | 2018-01-19 | [Patch Notes 19.01.2018 - Radioactive weekend!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2356940080945171580) | События |
| 66 | 2018-01-18 | [Developer's Diary #44](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2356940080942574496) | Сигналы |
| 67 | 2018-01-18 | [Patch Notes 18.01.2018 - Reputation and Squads](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2356940080941867229) | Связь |
| 68 | 2018-01-18 | [The "Alpha" Squad - Special Offer!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2356940080941826819) | Магазин |
| 69 | 2018-01-17 | [Weekly Sale: January 15th-22nd!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2356940080939368981) | Магазин |
| 70 | 2018-01-17 | [Patch Notes 17.01.2018](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2356940080938254940) | Баланс |
| 71 | 2018-01-16 | [Survey - December Updates!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2747626897948985984) | Сообщество |
| 72 | 2018-01-15 | [Patch Notes 15.01.2018](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2747626897944426553) | Баланс |
| 73 | 2018-01-12 | [Patch Notes 12.01.2018](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2747626897933629912) | Связь |
| 74 | 2018-01-11 | [Patch Notes 11.01.2018](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2298392651779357932) | Результат |
| 75 | 2018-01-08 | [Weekly Sale: January 8-15th!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2284879949571268151) | Магазин |
| 76 | 2018-01-07 | [Special Offer - Double X-crystals!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2284879949568277181) | Магазин |
| 77 | 2018-01-03 | [Upgrade 50% faster during holidays!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2284879949554350552) | Магазин |
| 78 | 2018-01-03 | [Weekly Sale: January 1-8th!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2284879949554323101) | Магазин |
| 79 | 2018-01-03 | [50% discount on nickname change!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2284879949554277001) | Магазин |
| 80 | 2017-12-29 | [Developer's Diary #43](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2284879949535995695) | Карты |
| 81 | 2017-12-29 | [Patch Notes 29.12.2017 - Interface update](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2284879949535285726) | Стили |
| 82 | 2017-12-27 | [Patch Notes 27.12.2017 - Premium accounts, daily quest changes, and more.](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2284879949528387445) | Задачи |
| 83 | 2017-12-25 | [Winter Holidays in Tanki X!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2284879949520545466) | События |
| 84 | 2017-12-19 | [Weekly Sale: December 18-25th!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2442505391489642949) | Магазин |
| 85 | 2017-12-15 | [Patch Notes 15.12.2017 - General Chat](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2442505391476372523) | Связь |
| 86 | 2017-12-12 | [Contest Avalanche!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2163281492535453392) | Кадр |
| 87 | 2017-12-07 | [Developer's DIary #42](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2163281492517970174) | Сигналы |
| 88 | 2017-12-07 | [Patch Notes 07.12.2017 - Kill series and bug fixes](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2163281492517618365) | Серия |
| 89 | 2017-12-06 | [Tanki X: November Updates](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2163281492514867651) | Серия |
| 90 | 2017-12-04 | [Patch Notes 4.12.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2152021858910538851) | Исправления |
| 91 | 2017-12-01 | [Patch Notes 1.12.2017 - Changes to CTF and more](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2152021858899476829) | Флаг |
| 92 | 2017-11-30 | [Patch Notes 30.11.2017 - Squads and more](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2152021858896224926) | Флаг |
| 93 | 2017-11-28 | [Patch Notes 28.11.2017 - Daily Bonuses](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2149769425932126731) | Задачи |
| 94 | 2017-11-27 | [Patch Notes 27.11.2017 - Season two and balance changes](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2149769425928818452) | Баланс |
| 95 | 2017-11-23 | [Developer's Diary #41](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2149769425914799930) | Карты |
| 96 | 2017-11-22 | [Patch Notes 22.11.2017 - Map Balance](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2149769425910389972) | Карты |
| 97 | 2017-11-20 | [Tanki X: Steam Pack - with brand new items!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2486412956115642364) | Магазин |
| 98 | 2017-11-20 | [Weekly Sale: November 20-27th!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2486412956115488640) | Магазин |
| 99 | 2017-11-16 | [Patch Notes 16.11.2017 - Matchmaking Ranges](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2486412956101027027) | Связь |
| 100 | 2017-11-15 | [Tanki X Live DevBriefing #9](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2143013295368289063) | Сообщество |
| 101 | 2017-11-13 | [Weekly Sale: November 13-20th!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2143012757625130025) | Магазин |
| 102 | 2017-11-13 | [Patch Notes 13.11.2017 - Battle Effects](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2143012757624797955) | Техника |
| 103 | 2017-11-11 | [The Hell Hounds Squad - Special Offer!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2143012757617234052) | Магазин |
| 104 | 2017-11-10 | [Tanki X Survey: October Updates](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2143012757613752522) | Сообщество |
| 105 | 2017-11-09 | [Developer's Diary #40](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2143012757610870598) | Техника |
| 106 | 2017-11-08 | [Weekly Sale: November 6-13th!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2143012757606900013) | Магазин |
| 107 | 2017-11-01 | [Patch Notes 01.11.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2140760316585973320) | Исправления |
| 108 | 2017-10-31 | [Patch Notes 31.10.2017 - New tank destruction animation](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2140759684360576990) | Техника |
| 109 | 2017-10-30 | [Weekly Sale: October 30th - November 6th!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2140759684357036779) | Магазин |
| 110 | 2017-10-27 | [Halloween sale - 13% off the price of every DLC](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2140759684345868258) | Магазин |
| 111 | 2017-10-27 | [Halloween 2017!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2140759684345745512) | События |
| 112 | 2017-10-26 | [Developer's Diary #39](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2140759684342657006) | Дневник |
| 113 | 2017-10-26 | [Summing up Season Zero!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2140759684342191257) | Лиги |
| 114 | 2017-10-25 | [Patch Notes 25.10.2017 - New Season and Balance Changes](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2140759684338674358) | Баланс |
| 115 | 2017-10-24 | [Patch Notes 24.10.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/3111284858388210579) | Лиги |
| 116 | 2017-10-23 | [Weekly Sale: October 23-30th!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/3111284858384948412) | Магазин |
| 117 | 2017-10-16 | [Weekly Sale: October 16-23rd!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2139632606731710179) | Магазин |
| 118 | 2017-10-13 | [YouTube Contest!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2139632606721236621) | Кадр |
| 119 | 2017-10-13 | [Patch Notes 13.10.2017 - Wasp XT](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2139632606720576193) | Магазин |
| 120 | 2017-10-13 | [Developer's Diary #38](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2139632606720397357) | Дневник |
| 121 | 2017-10-12 | [Patch Notes 12.10.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2139632606716874054) | Связь |
| 122 | 2017-10-11 | [Weekly Sale: October 9-16th!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2145261379805481526) | Магазин |
| 123 | 2017-10-06 | [Patch Notes 06.10.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2145261379787154095) | Исправления |
| 124 | 2017-10-04 | [Patch Notes 04.10.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2145261379780007856) | Исправления |
| 125 | 2017-10-02 | [Weekly Sale!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2175660043478775490) | Магазин |
| 126 | 2017-09-27 | [Patch Notes 27.09.2017 - Bug Fixes](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2175660043460267580) | Исправления |
| 127 | 2017-09-26 | [Patch Notes 26.09.2017 - The Arms Race](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2149763711108402191) | Лиги |
| 128 | 2017-09-20 | [Weekly Sale!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2149763711086378130) | Магазин |
| 129 | 2017-09-15 | [Happy Anniversary - A Look Back!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/3136051487767048370) | Дневник |
| 130 | 2017-09-10 | [Tanker's Day and Tanki X Anniversary - Let's Celebrate!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2127244540329683592) | События |
| 131 | 2017-09-07 | [Developer's Diary #36](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2127244540319303912) | Лиги |
| 132 | 2017-09-05 | [Patch Notes 05.09.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2095718613783712287) | Результат |
| 133 | 2017-08-28 | [Weekly sale!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2094592080082053746) | Магазин |
| 134 | 2017-08-25 | [Game updates: automatic registration in the Steam](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2094592080070758985) | Сервис |
| 135 | 2017-08-17 | [Developer's Diary #35](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2709332890270833257) | Связь |
| 136 | 2017-08-17 | [Patch Notes 17.08.2017 - Battle Ending Sscreen](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2709332890270191600) | Результат |
| 137 | 2017-08-16 | [Weekly Sale!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2093465546036205166) | Магазин |
| 138 | 2017-08-09 | [Double funds, until August 14th!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2093464278178251988) | Магазин |
| 139 | 2017-08-07 | [Patch Notes 07.08.2017 - Deserters and bug fixes](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2093464278172097328) | Лиги |
| 140 | 2017-08-03 | [Developer's Diary #34](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2093464278157458583) | Техника |
| 141 | 2017-08-03 | [Patch Notes 03.08.2017 - Matchmaking](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2093464278156437703) | Связь |
| 142 | 2017-08-01 | [Survey: July Updates](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2093463643469672424) | Сообщество |
| 143 | 2017-07-31 | [Weekly Sale!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2093463643465599798) | Магазин |
| 144 | 2017-07-28 | [Patch Notes 28.07.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2093463643454895306) | Магазин |
| 145 | 2017-07-26 | [Patch Notes 26.07.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2093463643448017069) | Баланс |
| 146 | 2017-07-25 | [Patch Notes 25.07.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2079952210086036003) | Исправления |
| 147 | 2017-07-24 | [Weekly Sale: July 24-31!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2079952210081977332) | Магазин |
| 148 | 2017-07-21 | [Patch Notes 21.07.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2079952210071134992) | Техника |
| 149 | 2017-07-20 | [Developer's Diary #33](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2079952210068371869) | Карты |
| 150 | 2017-07-13 | [Patch Notes 13.07.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2472890725395302543) | Оптимизация |
| 151 | 2017-07-07 | [Patch Notes 07.07.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2078825132634878132) | Магазин |
| 152 | 2017-07-06 | [Developer's Diary #32](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2078825132632258415) | Дневник |
| 153 | 2017-07-06 | [Operation "Anti-Flipping"](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2078825132631666006) | Техника |
| 154 | 2017-07-04 | [Weekly Sale - July 3-10th](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2564086801878653360) | Магазин |
| 155 | 2017-07-03 | [Patch Notes 03.07.2017 - Weaponry Balance](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2564086801874832908) | Баланс |
| 156 | 2017-06-26 | [Weekly Sale!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2564086801849530380) | Магазин |
| 157 | 2017-06-23 | [Summer Sale!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2564086801839757457) | Магазин |
| 158 | 2017-06-23 | [Patch Notes 23.06.2017 - New Map](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2564086801838626820) | Карты |
| 159 | 2017-06-22 | [Developer's Diary #31](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1980870483555936319) | Карты |
| 160 | 2017-06-21 | [Patch Notes 21.06.2017 - Advanced graphic settings](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1980870483551406275) | Оптимизация |
| 161 | 2017-06-19 | [Weekly Sale!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/3044845282401660990) | Магазин |
| 162 | 2017-06-16 | [Patch Notes 16.06.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/3044845282390172686) | Результат |
| 163 | 2017-06-15 | [Patch Notes 15.06.2017 - Titan XT](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/3044845282386299187) | Магазин |
| 164 | 2017-06-12 | [Weekly Sale!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1967358417048287091) | Магазин |
| 165 | 2017-06-09 | [Patch Notes 09.06.2017 - Game Balance](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1967358417037303132) | Баланс |
| 166 | 2017-06-08 | [Developer's Diary #30](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1967358417034735193) | Оптимизация |
| 167 | 2017-06-08 | [Patch Notes 08.06.2017 - Presets](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1967358417033589000) | Стили |
| 168 | 2017-06-06 | [Attention, tankers!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1904307386973593111) | Лиги |
| 169 | 2017-06-06 | [Weekly Sale!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1904307386972328233) | Магазин |
| 170 | 2017-06-05 | [Patch Notes 05.06.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1904307386968208668) | Задачи |
| 171 | 2017-06-03 | [Patch Notes 03.06.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1904307386961077875) | Баланс |
| 172 | 2017-06-02 | [Survey - May Updates](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1904307386958785826) | Сообщество |
| 173 | 2017-05-31 | [Patch Notes 31.05.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1904307386950153506) | Баланс |
| 174 | 2017-05-29 | [Weekly Sale!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1904306757825794657) | Магазин |
| 175 | 2017-05-25 | [Developer's Diary #29](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1904306757812303934) | Карты |
| 176 | 2017-05-23 | [New Container - Tanki 2.0](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1904306376105180032) | Магазин |
| 177 | 2017-05-22 | [New DLCs - Now Available on our Store Page!!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1904306376102652378) | Магазин |
| 178 | 2017-05-22 | [Weekly Sale!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1904306376101770414) | Магазин |
| 179 | 2017-05-16 | [Patch Notes 16.05.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2423345440422608619) | Карты |
| 180 | 2017-05-15 | [Weekly Sale!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2423345440419038921) | Магазин |
| 181 | 2017-05-12 | [Patch Notes 12.05.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2423345440408054966) | Стили |
| 182 | 2017-05-11 | [Developer's Diary #28](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2423345440405359183) | Карты |
| 183 | 2017-05-10 | [Скидки недели!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1876157984141860886) | Магазин |
| 184 | 2017-05-08 | [Weekly Sale](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1869401952309557370) | Магазин |
| 185 | 2017-05-07 | [72% more funds for 3 days!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1869401952306293216) | Магазин |
| 186 | 2017-05-02 | [Weekly Sale](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1858142318045091941) | Магазин |
| 187 | 2017-05-01 | [Patch Notes 01.05.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1858142318041114493) | События |
| 188 | 2017-04-27 | [Developer's Diary #27](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1858142318027695062) | Дневник |
| 189 | 2017-04-27 | [25% more X-crystals on every purchase until May 1st!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1858142318026852760) | Магазин |
| 190 | 2017-04-27 | [Patch Notes 27.04.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1858142318026775018) | Стили |
| 191 | 2017-04-24 | [Patch Notes 24.04.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1858141774317274046) | Магазин |
| 192 | 2017-04-22 | [Patch Notes 22.04.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1858141774310234169) | Обучение |
| 193 | 2017-04-21 | [Patch Notes 21.04.2017](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1858141774306531987) | Серия |
| 194 | 2017-04-20 | [We have officially launched on Steam!](https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1858141774304143105) | Сервис |
