# Game Launcher

[Русский](#ru) · [English](#en) · [中文](#zh)

**Создан Magifox163** · [GitHub](https://github.com/chivos38/game-launcher) · [GitCode](https://gitcode.com/Chivos123/game-launcher) · [Releases](https://github.com/chivos38/game-launcher/releases/latest)

---

<a id="ru"></a>
## Русский

**Game Launcher** — портативный лаунчер игр для Windows в стиле швейцарской модульной сетки. Один `.exe`, никакой установки и прав администратора: положил файл в удобную папку — и запускаешь Steam-игры, свои `.exe`, `.bat`, веб-ссылки и `steam://`-ссылки из одного минималистичного окна.

> **Скачать:** готовый [`GameLauncher-3.5.0-portable.zip`](https://github.com/chivos38/game-launcher/releases/latest) (зеркало: [GitCode Releases](https://gitcode.com/Chivos123/game-launcher/releases)). Распакуйте архив и запустите `GameLauncher-3.5.0.exe`.

### Скриншоты

| Библиотека | Светлая тема | Профили запуска |
| --- | --- | --- |
| ![Библиотека](docs/ui-library.png) | ![Светлая тема](docs/ui-library-light.png) | ![Профили](docs/ui-profiles.png) |

| Мастер первоначальной настройки | Сканирование программ связи | Готово |
| --- | --- | --- |
| ![Язык мастера](docs/ui-wizard-lang.png) | ![Связь и утилиты](docs/ui-wizard-apps.png) | ![Финиш мастера](docs/ui-wizard-finish.png) |

| Управление играми | Журнал ошибок | Система, кредит и обновления |
| --- | --- | --- |
| ![Управление](docs/ui-manage.png) | ![Журнал](docs/ui-journal-errors.png) | ![Система](docs/ui-update.png) |

Больше скриншотов: [English UI](docs/ui-library-en.png) · [中文界面](docs/ui-library-zh.png) · [English settings](docs/ui-settings-en.png) · [中文设置](docs/ui-settings-zh.png) · [Мастер на 中文](docs/ui-wizard-lang-zh.png) · [Скрытые игры](docs/ui-hidden.png) · [Поиск](docs/ui-search.png) · [Редактирование игры](docs/ui-edit.png) · [Закрытие запущенного](docs/ui-running.png) · [Обновление](docs/ui-update-check.png)

### Зачем нужен Game Launcher

Большинство лаунчеров решают одну задачу: запустить игру из своего магазина. Steam не умеет удобно собирать в одном месте сторонние `.exe`, моды, трейнеры, `steam://`-ссылки и веб-ссылки с задержками запуска; фирменные лаунчеры Epic, GOG, Battle.net и других привязаны каждый к своей платформе; Playnite — мощный комбайн для коллекционеров, но это устанавливаемое приложение с плагинами, темами и заметно большим порогом входа. Game Launcher занимает нишу между ними: **лёгкий портативный однофайловый лаунчер для ежедневного запуска ваших игр и всего, что запускается вместе с ними**.

| Критерий | Game Launcher | Steam | Playnite | Фирменные лаунчеры (Epic, GOG…) | Самописные `.bat` |
| --- | --- | --- | --- | --- | --- |
| Портативность без установки | ✅ один `.exe` | ❌ установка + аккаунт | ❌ установка + .NET | ❌ установка | ✅ |
| Единый список Steam и своих игр | ✅ | ⚠️ «добавить стороннюю игру» без цепочек | ✅ | ❌ только своя платформа | ❌ |
| Несколько пунктов запуска на игру (мод, трейнер, сервер, аргументы, задержки) | ✅ | ❌ | ⚠️ через плагины/скрипты | ❌ | ⚠️ вручную |
| Профили запуска и горячие клавиши | ✅ | ❌ | ⚠️ | ❌ | ❌ |
| Тёмная/светлая тема, RU/EN/中文, масштаб 80–140 % | ✅ | ⚠️ | ✅ | ⚠️ | ❌ |
| Учёт наигранного времени | ✅ | ✅ | ✅ | ✅ | ❌ |
| Нет аккаунта, телеметрии и облака | ✅ всё локально | ❌ | ✅ | ❌ | ✅ |
| Автопроверка новых версий | ✅ | ✅ | ✅ | ✅ | ❌ |
| Порог входа | минимальный | средний | высокий | средний | высокий |

*Сравнение отражает типичные возможности продуктов на 2026 год и не является рекламой или критикой конкурентов — у каждого свой сценарий. Game Launcher создан для тех, кому нужен быстрый, красивый и предсказуемый инструмент без лишних зависимостей.*

### Возможности

- **Единая картотека.** Игры Steam (`steam://rungameid/…`), обычные `.exe`, `.bat`/`.cmd`, веб-ссылки и любые другие протоколы — всё в одном списке. Поиск, фильтры «ВСЕ / STEAM / СВОИ / СКРЫТЫЕ», сортировка по порядку, имени, времени или дате добавления.
- **Скрытие игр.** Ненужную игру можно скрыть кнопкой «СКРЫТЬ» и вернуть в фильтре «СКРЫТЫЕ» — она не мешает списку, но остаётся в конфиге.
- **Составные запуски.** У каждой игры может быть сколько угодно пунктов запуска: сама игра, мод-менеджер, трейнер, ReShade, конфигуратор, отдельный сервер. Для каждого пункта задаются аргументы, задержка перед стартом, имя процесса и признак «включить по умолчанию». Пункты можно перетаскивать мышью, менять местами и временно выключать галочкой.
- **Ctrl+клик — запустить только один пункт** из цепочки, не трогая остальные.
- **Профили запуска.** Сохраняйте наборы пунктов для разных сценариев («Турнир», «Соло», «Запись») и запускайте весь набор одной кнопкой. Порядок пунктов в профиле тоже настраивается.
- **Учёт времени и запущенных процессов.** Лаунчер видит только то, что запустил сам: показывает активные игры, считает наигранные часы, позволяет выбрать и закрыть запущенные процессы.
- **Журнал запуска.** Все события с отметками времени; ошибки подсвечиваются оранжевой полосой на всю строку, их можно копировать по одной или все сразу.
- **Мастер первоначальной настройки.** При первом запуске или после сброса настроек: выбор языка с предпросмотром (Русский / English / 中文), импорт Steam-библиотеки или добавление своих `.exe` (можно выбрать несколько файлов сразу), автосканирование 9 популярных программ для связи (WeChat, QQ, Discord, TeamSpeak, Mumble, KOOK, KakaoTalk, LINE, Telegram) по стандартным папкам и ярлыкам, затем создание ярлыков на рабочем столе, в меню «Пуск», на панели задач и автозапуск с Windows.
- **Steam-импорт.** Находит установленные библиотеки Steam и добавляет выбранные игры в картотеку без повторного скачивания.
- **Настройка интерфейса.** Тёмная и светлая темы, плавные переходы, три языка интерфейса и журнала, масштаб 80–140 %, компактное окно без рамки.
- **Горячие клавиши.** `Ctrl+R` — запуск выбранного, `Ctrl+F` — поиск, `Ctrl+клик` — запуск только пункта, `Ctrl+,` — настройки, `Esc` — назад/закрыть, стрелки — навигация по картотеке.
- **Трей и автозапуск.** Закрытие окна сворачивает лаунчер в трей; можно запускать свёрнутым вместе с Windows.
- **Экспорт и импорт данных.** Резервная копия игр, путей, аргументов, задержек, часов, скрытых игр и профилей одним JSON-файлом; при импорте старый конфиг сохраняется копией.
- **Проверка обновлений.** Лаунчер сам сверяет версию с последним релизом на GitHub (с запасным зеркалом GitCode) и показывает баннер «Доступна новая версия» с кнопкой скачивания; есть ручная кнопка «Проверить обновления». Тихая установка не выполняется — решение всегда за вами.
- **Закрепление на панели задач.** Отдельная кнопка в настройках и пункт мастера: создаёт ярлык с AppUserModelID и добавляет его в список закреплённых Windows.
- **Локальность и приватность.** Нет аккаунтов, телеметрии и облачной синхронизации. Все данные лежат рядом в `config.ini`, `settings.ini`, `profiles.json`, `stats.json`. Единственный сетевой запрос — проверка обновлений на GitHub/GitCode (только версия релиза, без передачи ваших данных).

### Установка и запуск

1. Скачайте `GameLauncher-3.5.0-portable.zip` со страницы релизов.
2. Распакуйте в любую папку (например, `D:\Apps\Game Launcher`).
3. Запустите `GameLauncher-3.5.0.exe`. Права администратора не нужны; для игр, требующих UAC, лаунчер предложит повышение по запросу.
4. Пройдите мастер из 4 шагов — или пропустите импорт и добавьте игры позже.

**Требования:** Windows 10 или Windows 11 (x64). Для закрепления на панели задач используется встроенный PowerShell 5.1.

### Сборка из исходников

```bash
npm install
npm start               # запуск в Electron
npm run portable        # сборка портативного exe через electron-builder
```

Структура: `src/main.js` — главный процесс и IPC, `src/core/*` — конфиг, Steam, профили, автозапуск процессов, сканирование программ, проверка обновлений, `src/renderer/*` — интерфейс на чистом HTML/CSS/JS, `src/helpers/pin-taskbar.ps1` — помощник закрепления на панели задач, `docs/` — скриншоты.

### Лицензия и кредиты

- **Автор идеи и разработчик: Magifox163.**
- Исходный код: [github.com/chivos38/game-launcher](https://github.com/chivos38/game-launcher) · зеркало: [gitcode.com/Chivos123/game-launcher](https://gitcode.com/Chivos123/game-launcher)
- Лицензия: [MIT](LICENSE).

---

<a id="en"></a>
## English

**Game Launcher** is a portable game launcher for Windows built around a Swiss modular grid. One `.exe`, no installation and no administrator rights: drop it into any folder and launch Steam games, your own `.exe` files, `.bat` scripts, web links and `steam://` links from a single minimal window.

> **Download:** [`GameLauncher-3.5.0-portable.zip`](https://github.com/chivos38/game-launcher/releases/latest) (mirror: [GitCode Releases](https://gitcode.com/Chivos123/game-launcher/releases)). Unzip and run `GameLauncher-3.5.0.exe`.

### Screenshots

| Library | Light theme | Launch profiles |
| --- | --- | --- |
| ![Library](docs/ui-library-en.png) | ![Light theme](docs/ui-library-light.png) | ![Profiles](docs/ui-profiles.png) |

| Onboarding wizard | App auto-scan | Finish |
| --- | --- | --- |
| ![Wizard language](docs/ui-wizard-lang-en.png) | ![Apps](docs/ui-wizard-apps.png) | ![Wizard finish](docs/ui-wizard-finish.png) |

| Game editor | Error journal | System, credits & updates |
| --- | --- | --- |
| ![Manage](docs/ui-manage.png) | ![Journal](docs/ui-journal-errors.png) | ![System](docs/ui-settings-en.png) |

More: [Русский интерфейс](docs/ui-library.png) · [中文界面](docs/ui-library-zh.png) · [中文设置](docs/ui-settings-zh.png) · [中文向导](docs/ui-wizard-lang-zh.png) · [Hidden games](docs/ui-hidden.png) · [Search](docs/ui-search.png) · [Edit game](docs/ui-edit.png) · [Close running](docs/ui-running.png) · [Update banner](docs/ui-update-check.png)

### Why Game Launcher exists

Most launchers solve one problem: starting a game from their own store. Steam has no convenient way to group third-party `.exe` files, mods, trainers, `steam://` links and web links with launch delays in one place. Vendor launchers (Epic, GOG, Battle.net and others) are tied to their own ecosystems. Playnite is a powerful library manager, but it is an installed application with plugins, themes and a steeper setup. Game Launcher sits in between: **a lightweight, portable, single-file launcher for your everyday games and everything that should start with them**.

| Criterion | Game Launcher | Steam | Playnite | Vendor launchers (Epic, GOG…) | Hand-made `.bat` |
| --- | --- | --- | --- | --- | --- |
| Portable, no install | ✅ one `.exe` | ❌ install + account | ❌ install + .NET | ❌ install | ✅ |
| One list for Steam and own games | ✅ | ⚠️ “add non-Steam game”, no chains | ✅ | ❌ own store only | ❌ |
| Multiple launch items per game (mod, trainer, server, args, delays) | ✅ | ❌ | ⚠️ via plugins/scripts | ❌ | ⚠️ by hand |
| Launch profiles and hotkeys | ✅ | ❌ | ⚠️ | ❌ | ❌ |
| Dark/light theme, RU/EN/中文, 80–140 % scale | ✅ | ⚠️ | ✅ | ⚠️ | ❌ |
| Playtime tracking | ✅ | ✅ | ✅ | ✅ | ❌ |
| No account, no telemetry, no cloud | ✅ all local | ❌ | ✅ | ❌ | ✅ |
| Built-in update check | ✅ | ✅ | ✅ | ✅ | ❌ |
| Learning curve | minimal | medium | high | medium | high |

*The table reflects typical product capabilities as of 2026 and is not an advertisement or criticism — every tool has its use case. Game Launcher is for people who want a fast, good-looking and predictable launcher without extra dependencies.*

### Features

- **One catalogue.** Steam games (`steam://rungameid/…`), plain `.exe`, `.bat`/`.cmd`, web links and other protocols in one list. Search, filters “ALL / STEAM / OWN / HIDDEN”, sorting by order, name, playtime or date added.
- **Hide games.** Hide an unwanted game with the “HIDE” button and bring it back through the “HIDDEN” filter — it stays in the config without cluttering the list.
- **Chained launches.** Any number of launch items per game: the game itself, a mod manager, a trainer, ReShade, a configurator, a dedicated server. Each item supports arguments, launch delay, process name and a “default on” flag. Items can be reordered by drag and toggled with a checkbox.
- **Ctrl+click** launches only that single item from the chain.
- **Launch profiles.** Save sets of items for different scenarios (“Tournament”, “Solo”, “Recording”) and start the whole set with one button. Entry order inside a profile is configurable too.
- **Playtime and running processes.** The launcher only sees what it started: it shows active games, counts playtime and lets you pick and close launched processes.
- **Launch journal.** Timestamped events; errors get a full-width orange highlight and can be copied individually or all at once.
- **Onboarding wizard.** On first run or after resetting settings: language picker with live preview (Русский / English / 中文), Steam library import or adding your own `.exe` files (multi-select supported), background auto-scan of 9 popular communication apps (WeChat, QQ, Discord, TeamSpeak, Mumble, KOOK, KakaoTalk, LINE, Telegram) across standard folders and shortcuts, then desktop / Start menu / taskbar shortcuts and Windows startup.
- **Steam import.** Detects installed Steam libraries and adds selected games to the catalogue without re-downloading.
- **Interface options.** Dark and light themes, section transitions, three interface and journal languages, 80–140 % scale, compact frameless window.
- **Hotkeys.** `Ctrl+R` launch selection, `Ctrl+F` search, `Ctrl+click` launch only one item, `Ctrl+,` settings, `Esc` back/close, arrows to move through the catalogue.
- **Tray and autostart.** Closing the window hides it to the tray; the launcher can start minimised with Windows.
- **Export & import.** Back up games, paths, arguments, delays, playtime, hidden games and profiles into one JSON file; importing keeps a backup copy of the previous config.
- **Update checker.** Compares the installed version with the latest GitHub release (GitCode mirror as fallback) and shows a “New version available” banner with a download button; manual “Check for updates” is also available. Nothing is installed silently — you decide.
- **Taskbar pinning.** A button in settings and an option in the wizard create a shortcut with an AppUserModelID and register it in the Windows pinned list.
- **Local and private.** No accounts, no telemetry, no cloud sync. Everything lives in `config.ini`, `settings.ini`, `profiles.json`, `stats.json`. The only network request is the update check against GitHub/GitCode (release version only, no personal data).

### Install & run

1. Download `GameLauncher-3.5.0-portable.zip` from Releases.
2. Unzip anywhere (for example `D:\Apps\Game Launcher`).
3. Run `GameLauncher-3.5.0.exe`. No admin rights required; for games that need UAC the launcher offers elevation on demand.
4. Complete the 4-step wizard or skip importing and add games later.

**Requirements:** Windows 10 or Windows 11 (x64). Taskbar pinning relies on the built-in Windows PowerShell 5.1.

### Build from source

```bash
npm install
npm start               # run in Electron
npm run portable        # build the portable exe with electron-builder
```

Layout: `src/main.js` — main process and IPC, `src/core/*` — config, Steam, profiles, process runtime, app scanner, update checker, `src/renderer/*` — plain HTML/CSS/JS UI, `src/helpers/pin-taskbar.ps1` — taskbar pin helper, `docs/` — screenshots.

### License & credits

- **Created by Magifox163.**
- Source: [github.com/chivos38/game-launcher](https://github.com/chivos38/game-launcher) · mirror: [gitcode.com/Chivos123/game-launcher](https://gitcode.com/Chivos123/game-launcher)
- License: [MIT](LICENSE).

---

<a id="zh"></a>
## 中文

**Game Launcher** 是一款采用瑞士模块化网格风格的 Windows 便携式游戏启动器。单个 `.exe`，无需安装，也无需管理员权限：放到任意文件夹即可从同一个极简窗口启动 Steam 游戏、自己的 `.exe`、`.bat` 脚本、网页链接以及 `steam://` 链接。

> **下载：** [`GameLauncher-3.5.0-portable.zip`](https://github.com/chivos38/game-launcher/releases/latest)（镜像：[GitCode Releases](https://gitcode.com/Chivos123/game-launcher/releases)）。解压后运行 `GameLauncher-3.5.0.exe`。

### 截图

| 游戏库 | 浅色主题 | 启动配置 |
| --- | --- | --- |
| ![游戏库](docs/ui-library-zh.png) | ![浅色主题](docs/ui-library-light.png) | ![启动配置](docs/ui-profiles.png) |

| 初始设置向导 | 自动扫描通讯软件 | 完成 |
| --- | --- | --- |
| ![向导语言](docs/ui-wizard-lang-zh.png) | ![扫描程序](docs/ui-wizard-apps-zh.png) | ![向导完成](docs/ui-wizard-finish.png) |

| 游戏管理 | 错误日志 | 系统、致谢与更新 |
| --- | --- | --- |
| ![管理](docs/ui-manage.png) | ![日志](docs/ui-journal-errors.png) | ![系统](docs/ui-settings-zh.png) |

更多截图：[Русский 界面](docs/ui-library.png) · [English UI](docs/ui-library-en.png) · [English settings](docs/ui-settings-en.png) · [隐藏的游戏](docs/ui-hidden.png) · [搜索](docs/ui-search.png) · [编辑游戏](docs/ui-edit.png) · [关闭已启动程序](docs/ui-running.png) · [更新提示](docs/ui-update-check.png)

### 为什么选择 Game Launcher

大多数启动器只解决一个问题：启动自家商店的游戏。Steam 不方便把第三方 `.exe`、模组管理器、修改器、`steam://` 链接和网页链接连同启动延迟统一管理；Epic、GOG、战网等官方启动器各自绑定自己的平台；Playnite 功能强大，但属于需要安装、依赖 .NET 并带有插件和主题体系的重量级方案。Game Launcher 介于两者之间：**一个轻量、便携、单文件的启动器，用于日常启动游戏以及随游戏一起启动的一切**。

| 对比项 | Game Launcher | Steam | Playnite | 官方启动器（Epic、GOG…） | 手写 `.bat` |
| --- | --- | --- | --- | --- | --- |
| 便携免安装 | ✅ 单个 `.exe` | ❌ 需安装和账号 | ❌ 需安装 + .NET | ❌ 需安装 | ✅ |
| Steam 与自有游戏统一列表 | ✅ | ⚠️ 可添加非 Steam 游戏，但不支持启动链 | ✅ | ❌ 仅限自家平台 | ❌ |
| 每个游戏多个启动项（模组、修改器、服务器、参数、延迟） | ✅ | ❌ | ⚠️ 依赖插件/脚本 | ❌ | ⚠️ 手动 |
| 启动配置与快捷键 | ✅ | ❌ | ⚠️ | ❌ | ❌ |
| 深/浅主题、俄/英/中三语、80–140% 缩放 | ✅ | ⚠️ | ✅ | ⚠️ | ❌ |
| 游戏时长统计 | ✅ | ✅ | ✅ | ✅ | ❌ |
| 无账号、无遥测、无云端 | ✅ 全部本地 | ❌ | ✅ | ❌ | ✅ |
| 内置版本更新检查 | ✅ | ✅ | ✅ | ✅ | ❌ |
| 上手难度 | 极低 | 中等 | 较高 | 中等 | 较高 |

*以上对比反映截至 2026 年的常见产品能力，并非广告或贬低——每种工具都有自己的适用场景。Game Launcher 面向希望获得快速、美观、可预期且没有额外依赖的启动器的玩家。*

### 功能

- **统一游戏库。** Steam 游戏（`steam://rungameid/…`）、普通 `.exe`、`.bat`/`.cmd`、网页链接和其他协议全部集中在一个列表。支持搜索、「全部 / STEAM / 自有 / 隐藏」筛选，以及按顺序、名称、时长或添加日期排序。
- **隐藏游戏。** 点击「隐藏」可将不需要的游戏隐藏，并在「隐藏」筛选中恢复；游戏仍保留在配置中，不会干扰列表。
- **组合启动。** 每个游戏可以拥有任意数量的启动项：游戏本体、模组管理器、修改器、ReShade、配置工具、独立服务器等。每项支持启动参数、延迟时间、进程名和「默认启用」标记。启动项可拖拽排序，也可用复选框临时关闭。
- **Ctrl+单击** 只启动链条中的该启动项。
- **启动配置。** 可为不同场景（「比赛」「单人」「录制」）保存启动项组合，一键启动整套配置；配置内条目的顺序也可调整。
- **时长与进程管理。** 启动器只管理自己启动的程序：显示正在运行的游戏、统计游玩时长，并可按选择关闭已启动的进程。
- **启动日志。** 所有事件带时间戳；错误行以整行橙色高亮显示，可单条复制或一键复制全部错误。
- **初始设置向导。** 首次启动或重置设置后出现：语言选择并即时预览（Русский / English / 中文）；导入 Steam 库或添加本地 `.exe`（支持一次选择多个文件）；后台自动扫描 9 款常用通讯软件（WeChat、QQ、Discord、TeamSpeak、Mumble、KOOK、KakaoTalk、LINE、Telegram）的常见安装目录与快捷方式；最后可创建桌面、开始菜单、任务栏快捷方式并设置随 Windows 启动。
- **Steam 导入。** 自动发现已安装的 Steam 游戏库，将所选游戏加入游戏库，无需重新下载。
- **界面设置。** 深色/浅色主题、分区切换过渡动画、三语界面与日志、80–140% 界面缩放、紧凑无边框窗口。
- **快捷键。** `Ctrl+R` 启动所选、`Ctrl+F` 搜索、`Ctrl+单击` 仅启动单个启动项、`Ctrl+,` 设置、`Esc` 返回/关闭、方向键切换游戏。
- **托盘与自启动。** 关闭窗口时最小化到托盘；可设置为随 Windows 最小化启动。
- **数据导出与导入。** 将游戏、路径、参数、延迟、时长、隐藏游戏和启动配置备份为一个 JSON 文件；导入时旧配置会保留备份。
- **更新检查。** 自动与 GitHub 最新 Release 比对版本（GitCode 作为备用镜像），有新版本时显示「有新版本可用」横幅及下载按钮；也可手动点击「检查更新」。不会静默安装，由用户决定是否下载。
- **固定到任务栏。** 设置中有独立按钮，向导中也有对应选项：创建带 AppUserModelID 的快捷方式并写入 Windows 固定列表。
- **本地与隐私。** 无账号、无遥测、无云同步。所有数据保存在 `config.ini`、`settings.ini`、`profiles.json`、`stats.json`。唯一的网络请求是向 GitHub/GitCode 检查新版本（仅获取版本信息，不上传任何个人数据）。

### 安装与运行

1. 从 Releases 下载 `GameLauncher-3.5.0-portable.zip`。
2. 解压到任意文件夹（例如 `D:\Apps\Game Launcher`）。
3. 运行 `GameLauncher-3.5.0.exe`。无需管理员权限；遇到需要 UAC 的游戏时，启动器会按需请求提权。
4. 完成 4 步设置向导，或跳过导入稍后再添加游戏。

**系统要求：** Windows 10 或 Windows 11（x64）。固定到任务栏使用系统自带的 Windows PowerShell 5.1。

### 从源码构建

```bash
npm install
npm start               # 在 Electron 中运行
npm run portable        # 使用 electron-builder 构建便携版 exe
```

目录结构：`src/main.js` — 主进程与 IPC；`src/core/*` — 配置、Steam、启动配置、进程运行时、程序扫描、更新检查；`src/renderer/*` — 原生 HTML/CSS/JS 界面；`src/helpers/pin-taskbar.ps1` — 任务栏固定助手；`docs/` — 截图。

### 许可证与致谢

- **作者：Magifox163。**
- 源码：[github.com/chivos38/game-launcher](https://github.com/chivos38/game-launcher) · 镜像：[gitcode.com/Chivos123/game-launcher](https://gitcode.com/Chivos123/game-launcher)
- 许可证：[MIT](LICENSE)。
