# Авторские окраски: Arctic, Desert, Urban

Стартовая точка: `main`, коммит `041bc70`. Цель первой итерации — три
повторяющиеся цветовые текстуры танков. Геометрия, normal, metallic, masks,
emission, освещение сцен и остальные 27 окрасок не перерисовываются.

## Фактический статус на 14 декабря 2026

| Этап | Результат |
| --- | --- |
| Реализовано в исходниках | Отдельные авторские источники, проверка PNG до перезаписи каталога, сохранение путей и GUID игровых текстур, ограничение WebGL до 512 px. Обычная браузерная сборка обновляет каталог. |
| Проверено подключение | Запрос списка моделей Gemini API вернул HTTP 200; в списке есть `gemini-nano-banana-3`. Это не проверка доступной квоты генерации. |
| Локальные проверки | `npm test`: 10/10, без пропусков. Проверка репозитория и `git diff --check` прошли. Эти проверки не исполняют C# и не подтверждают импорт текстур. |
| Генерация | Один запрос Arctic вернул HTTP 429 `RESOURCE_EXHAUSTED`. Изображение не получено. Desert и Urban не запрашивались. Причина ограничения внутри проекта Google не установлена. |
| Unity | Редактор и C#-компилятор в Cloud не обнаружены. Компиляция, импорт, повторный запуск каталога, рендер и WebGL-сборка не проверены. |
| Установлено | Новый клиент не собран и не установлен; рабочий сервер не обновлялся. |

Ключ не входит в репозиторий, документы или журналы. Для следующих задач
используйте секрет среды `GEMINI_API_KEY`. Запросы должны передавать ключ
заголовком `x-goog-api-key`, а не параметром URL. Проверять квоту и оплату нужно
в Google AI Studio для проекта этого ключа. У Nano Banana 3 нет бесплатного
тарифа. После 429 автоматические повторные запросы не выполнялись.

## Как работают авторские источники

Разместите одобренные изображения в каталоге:

```text
Assets/TankiIntegration/Art/Paints/Arctic.png
Assets/TankiIntegration/Art/Paints/Desert.png
Assets/TankiIntegration/Art/Paints/Urban.png
```

Имена чувствительны к регистру и должны совпадать с именами каталога окрасок.
Источник: настоящий непрозрачный PNG, квадрат 512×512 или 1024×1024, до 8 МиБ.
Неверное имя, текстовый LFS-указатель, повреждённое изображение, неподходящий
размер или прозрачные пиксели останавливают установку до изменения текстур
и карточек. Проверяются все источники, а не только первая найденная окраска.

`Tanki → Install paint catalog` копирует пиксели источника в существующий
`Assets/TankiIntegration/Generated/PaintsV2/<имя>.png`, сохраняя его `.meta`
и ссылки `SkinCard`. Авторский источник не изменяется. При отсутствии
источника используется прежний процедурный генератор 256×256; количество,
порядок, имена и цены 30 окрасок сохранены.

У игровых текстур включены sRGB, Repeat, mipmaps и bilinear-фильтрация,
выключены Read/Write и использование alpha. Для авторских окрасок установлен
предел 512 px, для процедурных — 256 px, включая явную настройку WebGL.
PNG 1024×1024 остаётся исходником; уменьшение выполняет импортёр Unity.
Normal/metallic-карты продолжают задавать свойства поверхности отдельно.

`BrowserBuild.Build` запускает установку каталога перед сборкой, поэтому
новый источник не останется незамеченным при обычной сборке из README.
Удаление авторского источника и повторная установка возвращают процедурный
вариант с прежним GUID. Исходные изображения и `.meta` нужно хранить в Git;
PNG уже покрываются правилами Git LFS проекта.

## Задание для Gemini

Модель: `gemini-nano-banana-3`, REST `generateContent`, один PNG на запрос,
`responseModalities: ["IMAGE"]`, `imageConfig: {aspectRatio: "1:1", imageSize: "1K"}`.
Референс — соответствующий PNG из `Generated/PaintsV2` на стартовом коммите,
предварительно скачанный через Git LFS. Отправлять текстовый LFS-указатель нельзя.

Общее задание для каждого варианта:

> Redesign the attached procedural tank paint into a refined game camouflage
> tile for Steel Warden. Use its colour palette and pattern density as reference,
> replacing the repetitive rounded blobs with a distinctive authored pattern.
> Output one square seamless repeating albedo/base-colour texture, 1024×1024,
> fully opaque, flat orthographic 2D, edge to edge. Match opposing edges both
> horizontally and vertically, including contours of patches crossing the edges.
> Distribute medium shapes evenly, about 6–9 patches across the width. Keep a
> restrained three-tone palette and readable contrast at 256 px. Use subtle
> non-directional matte paint grain. No baked lighting, shadows, ambient occlusion,
> bevels, holes, scratches or metallic reflections: the game shader supplies
> surface relief. No vehicle, scene, perspective, text, logo, symbol, border,
> palette swatches or central motif. Suitable for repeating 2× and 3× on armour.

| Окраска | Дополнение к заданию |
| --- | --- |
| Arctic | Icy blue `#B7D3DF`, cold slate `#667D88`, deep blue-grey `#35454D`. Fractured ice floes, angular broken patches, a few thin blue-grey fissures. No snow illustration. |
| Desert | Warm sand `#BE9D68`, muted sandstone `#8A704B`, dark umber `#493B26`. Wind-carved angular interlocking dunes and irregular rock-slab patches. No landscape or saturated orange. |
| Urban | Blue-grey `#798694`, concrete `#535E69`, graphite `#292F36`. Asymmetric stepped patches, clipped corners, interrupted short diagonal strips. No buildings or road markings. |

По тарифу Google на дату проверки выход одного изображения 1K стоит $0,0336,
трёх — $0,1008. Входные данные и текст/обдумывание тарифицируются отдельно.
Это оценка по прайсу, а не отчёт о фактическом списании.

Источники: [карточка модели](https://ai.google.dev/gemini-api/docs/models/gemini-nano-banana-3),
[тарифы](https://ai.google.dev/gemini-api/docs/pricing#gemini-nano-banana-3).

## Оставшаяся приёмка

1. Восстановить доступную квоту проекта Google и повторить только явно выбранные
   запросы. Не повторять автоматически запрос после тайм-аута с неизвестным исходом.
2. Сохранить кандидаты вне `Assets`, записать модель, задание, настройки,
   время и SHA-256 изображений без ключа и HTTP-заголовков.
3. Проверить фактические размеры, непрозрачность и декодирование. Просмотреть
   повторение 3×3 и переходы на четырёх границах: просьба о бесшовности в промпте
   сама по себе не доказывает отсутствие швов. Не принимать рамки, надписи,
   направленный свет и потерю читаемости после уменьшения.
4. Перенести принятые источники в `Art/Paints`, импортировать Unity 2021.3.21f1,
   запустить каталог дважды. Проверить неизменность SHA-256 источников и GUID
   игровых PNG; сравнить игровые PNG с источниками. Проверить 30 карточек,
   цены, порядок и отсутствие потерянных ссылок.
5. В отдельном checkout проверить отклонение LFS-указателя, повреждённого PNG,
   неверного размера, неизвестного имени и прозрачного PNG. Убедиться, что
   ошибка не меняет остальные игровые текстуры и карточки.
6. Собрать WebGL и проверить окраски в гараже и бою, при повторении UV 2×/3×,
   вблизи/вдали и на слабом устройстве. Отдельно записать размер сборки и
   использование памяти; лимит импортёра не заменяет измерение.
7. Публиковать принятые изображения и обновлять установленный клиент только
   после этих проверок. До этого подготовка импорта не означает готовые текстуры.
