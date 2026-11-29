# Electron + Tailwind CSS

Стартовое десктоп-приложение на **Electron** со стилизацией через **Tailwind CSS v4**.

## Структура проекта

```
├── package.json
├── src/
│   ├── main/
│   │   ├── main.js        # Основной процесс Electron (создание окна, IPC)
│   │   └── preload.js     # Безопасный мост между main и renderer (contextBridge)
│   └── renderer/
│       ├── index.html     # Разметка интерфейса (классы Tailwind)
│       ├── input.css      # Точка входа Tailwind (@import "tailwindcss")
│       ├── renderer.js    # Логика интерфейса
│       └── styles.css     # Сгенерированный CSS (не редактировать вручную)
```

## Установка зависимостей

```bash
npm install
```

## Запуск

```bash
# Сборка CSS + запуск приложения
npm start

# Режим разработки (с DevTools и watch-режимом Tailwind в отдельном терминале)
npm run dev        # запуск с открытыми DevTools
npm run watch:css  # пересборка стилей при изменениях
```

## Скрипты

| Скрипт          | Описание                                            |
|-----------------|-----------------------------------------------------|
| `build:css`     | Компиляция Tailwind из `input.css` в `styles.css`   |
| `watch:css`     | Наблюдение за классами в HTML/JS и пересборка CSS   |
| `start`         | Сборка стилей и запуск Electron                     |
| `dev`           | То же + открытые DevTools (`NODE_ENV=development`)  |

## Как это работает

1. **Tailwind v4** подключается через `@tailwindcss/cli`: утилита сканирует
   `src/renderer/index.html` и `renderer.js`, находит использованные классы
   и генерирует оптимизированный `styles.css`.
2. **main.js** создаёт `BrowserWindow` с `contextIsolation: true` и
   `nodeIntegration: false` (безопасная конфигурация по умолчанию).
3. **preload.js** через `contextBridge` exposes объект `window.api` —
   renderer получает данные (например, версию Electron) через IPC,
   не имея прямого доступа к Node.js.

## Системные требования для запуска GUI

Для запуска Electron с графическим интерфейсом в Linux требуются библиотеки:

```bash
# Debian/Ubuntu
sudo apt-get install -y libgtk-3-0 libnss3 libasound2 libxss1 libgbm1 xauth xvfb
```

В headless-среде (CI/сервер без дисплея) запускайте так:

```bash
xvfb-run -a npm start
```
