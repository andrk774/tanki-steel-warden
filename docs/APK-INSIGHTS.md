# Проверка изменений по APK-наблюдениям

Мобильный pad освобождает pointer capture и собственное состояние при потере фокуса. Старый pointermove не возвращает управление; новое касание работает. Unity Sandbox ставит бой на паузу при OnApplicationPause. Аудит упаковки ресурсов проверен существующим набором; чужие текстуры/шейдеры не переносились.

## Проверено локально

- npm test: 356 passed
- Pad regression executes actual production function with pointer/capture fixture

## Границы проверки

- Required Unity 2021.3.21f1 is not installed; C# editor build untested
- Actual GPU profiling, reconnect on device and graphics optimization remain pending

Декомпилированный проприетарный код, графика и звук не копировались. Изменения пока находятся в локальной feature-ветке; публикация и установка не выполнялись.
