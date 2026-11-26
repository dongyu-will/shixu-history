# minitool

## Overview
`timeline/src/minitool` implements the Xiaohongshu (XHS) MiniTool runtime adapter, bootstrap entry, offline packaged asset loader, study-card canvas renderer, share sheet UI, and nearby-event geolocation utilities for the `timeline` web app when bundled as a container mini-tool.

## Interface

### Platform Bridge & Packaged Data (`platform.js`)
- `[platform.js:isMiniTool]` — Exported boolean constant (`true`) identifying the MiniTool runtime build.
- `[platform.js:getPackagedCues]` — `(volume) => cues` returning `prcCues` when `volume === 'prc'`, otherwise `modernCues`.
- `[platform.js:loadJson]` — `async (path) => data` resolving packaged JSON assets from the in-bundle `assets` map.
- `[platform.js:getStorage]` — `() => storage` returning the synchronous `getItem(key)` / `setItem(key, value)` adapter backed by an in-memory `Map` and native bridge persistence.
- `[platform.js:initializeStorage]` — `async () => void` caching `launchOptions` and hydrating in-memory storage from native storage within a 1500 ms timeout.
- `[platform.js:observeContainerWindow]` — `() => void` applying safe-area and capsule CSS custom properties from `xhs.miniTool.getWindowInfo()` on initial animation frame and window `resize`.
- `[platform.js:getMiniToolCapabilities]` — `() => { keepScreenOn, vibrate, share, saveImage, postNote, comment, location }` returning client-version- and method-gated boolean capability flags.
- `[platform.js:readInitialSnapshot]` — `() => snapshot | null` parsing and validating `miniToolSnapshotInfo` from cached/live launch options.
- `[platform.js:buildSnapshotInfo]` — `(payload) => snapshot | undefined` validating and size-bounding snapshot metadata for sharing/commenting.
- `[platform.js:setKeepScreenOn]` — `async (enabled) => boolean` toggling screen keep-awake via `xhs.miniTool.setKeepScreenOn`.
- `[platform.js:triggerHaptic]` — `(type = 'light') => void` invoking `xhs.miniTool.vibrateShort` when supported.
- `[platform.js:shareMiniToolCard]` — `async () => result` sharing the MiniTool card via `xhs.miniTool.share({ type: 'card' })`.
- `[platform.js:shareMiniToolImage]` — `async (dataUrl) => result` writing a temporary image file and sharing it via `xhs.miniTool.share({ type: 'image', image_resource })`.
- `[platform.js:saveCardToAlbum]` — `async (dataUrl) => result` writing a temporary image file and saving it via `xhs.miniTool.saveImageToPhotosAlbum`.
- `[platform.js:postCardAsNote]` — `async ({ dataUrl, title, content } = {}) => result` writing a temporary image file and opening note creation via `xhs.miniTool.postNote`.
- `[platform.js:commentWithCard]` — `async ({ dataUrl, content, snapshot } = {}) => result` writing a temporary image file and posting an image comment via `xhs.miniTool.interactionOpenApi`.
- `[platform.js:requestLocation]` — `async () => result` requesting `gcj02` coordinates via `xhs.miniTool.getLocation`.

### Geolocation & Nearby Events (`nearby.js`)
- `[nearby.js:haversineKm]` — `(lat1, lng1, lat2, lng2) => number` computing great-circle distance in kilometers.
- `[nearby.js:formatDistanceKm]` — `(km) => string` formatting kilometer distances into localized Chinese distance labels.
- `[nearby.js:findNearestEvents]` — `(events, origin, { limit = 3 } = {}) => Array` returning the nearest valid events sorted ascending by `distanceKm`.

### Study Card Rendering & Share UI (`share-card.js`, `CardShareSheet.jsx`)
- `[share-card.js:wrapTextLines]` — `(measureFn, text, maxWidth, maxLines) => string[]` wrapping text character-by-character up to `maxLines` with `'…'` truncation.
- `[share-card.js:buildCardMeta]` — `(spec) => { defaultTitle, defaultContent, snapshot }` building bounded share titles, post copy, and snapshots for `spec.kind` (`'compare' | 'exam' | 'node'`).
- `[share-card.js:renderStudyCard]` — `(spec, { theme = 'light' } = {}) => { dataUrl, width, height, defaultTitle, defaultContent, snapshot }` rendering a 900x1200 PNG study card on an HTML5 2D canvas.
- `[CardShareSheet.jsx:CardShareSheet]` — `({ open, onClose, spec, theme = 'light', capabilities = {}, actions = {}, onNotify }) => JSX.Element` React `ModalSheet` component for previewing and dispatching card save/share/note/comment actions.

### Entry, Polyfills & Shell (`compat.js`, `main.jsx`, `index.html`)
- `[compat.js:provide]` — Side-effect-only polyfill module (no module exports) imported first by `main.jsx`.
- `[main.jsx:root]` — MiniTool application entry script (no module exports) wiring error handling, window observation, storage initialization, theme setup, and React root mounting.
- `[index.html:root]` — HTML shell defining `<div id="root"></div>`, fallback `.shixu-loading` container (`.shixu-status`, `.shixu-retry`, `<noscript>`), `./style.css`, and deferred `./app.js`.

## Invariants
- `[platform.js:assets]` — Only four packaged JSON paths exist in `assets` (`/data/china-d3.json`, `/data/history.json`, `/data/history-prc.json`, `/data/exam-questions.json`); `loadJson` throws `'包内缺少资料 <path>'` for any other path.
- `[platform.js:storageKey]` — Native storage uses fixed key `'shixu-local-v1'`; `restoreStorage` retains only string-valued entries; `storage.setItem` throws `'小工具存储暂不可用'` when the bridge is missing and no-ops if `values.get(key) === value`.
- `[platform.js:clientVersion]` — Client version is derived as `Math.floor((Number(options?.miniToolEnv?.buildVersion) || 0) / 1000)` and enforces minimum versions: `>= 9460` for storage (`restoreStorage`), `>= 9490` for `getWindowInfo` (`observeContainerWindow`), `comment`, and `location`, `>= 9500` for `vibrate`, `>= 9530` for `share`, and `>= 9550` for `keepScreenOn` (`getMiniToolCapabilities`).
- `[platform.js:initializeStorage]` — Races `restoreStorage()` against a 1500 ms timeout and catches restore errors without overwriting native storage.
- `[platform.js:pickSnapshotFields]` — Snapshot `vol` must be in `VALID_VOLUMES` (`['modern', 'prc']`), `panel` in `VALID_PANELS` (`['detail', 'compare', 'exam']`), and `event`/`setId`/`questionId` must be non-empty trimmed strings.
- `[platform.js:buildSnapshotInfo]` — Serialized snapshot JSON must not exceed `MAX_SNAPSHOT_BYTES` (2048 UTF-8 bytes); overflow strips fields in `SNAPSHOT_STRIP_ORDER` (`['questionId', 'setId', 'panel', 'event', 'vol']`) or returns `undefined`.
- `[platform.js:setKeepScreenOn]` — Tracks `lastKeepScreenOn` (reset to `false` in `initializeStorage`), skips duplicate transitions, and reverts `lastKeepScreenOn` on error or non-ok bridge response.
- `[platform.js:triggerHaptic]` — Haptic `level` defaults to `'light'` unless included in `VALID_HAPTICS` (`['light', 'medium', 'heavy']`).
- `[platform.js:postCardAsNote]` — Requires a non-empty string `dataUrl` and truncates `title` to 20 characters and `content` to 1000 characters.
- `[platform.js:commentWithCard]` — Requires a non-empty string `dataUrl` and a temporary `filePath` from `writeTempFile` that does not start with `'data:'`.
- `[platform.js:requestLocation]` — Requests `type: 'gcj02'` and requires finite numeric `res.latitude` and `res.longitude`.
- `[nearby.js:haversineKm]` — Uses `EARTH_RADIUS_KM = 6371`, returns `NaN` for any non-finite coordinate, and clamps the intermediate `a` term to `[0, 1]`.
- `[nearby.js:formatDistanceKm]` — Returns `''` for non-finite or negative `km`; formats `< 1` km in 50 m increments with a 100 m floor, `< 10` km with 1 decimal place, and `>= 10` km as rounded integer kilometers.
- `[nearby.js:findNearestEvents]` — Assumes `event.coordinates` is GeoJSON `[longitude, latitude]`, skips malformed/non-finite entries, defaults `limit` to `3` (floored at `>= 0`), and sorts ascending by `distanceKm`.
- `[share-card.js:CARD_WIDTH,CARD_HEIGHT]` — Rendered card dimensions are fixed at `900` x `1200`.
- `[share-card.js:wrapTextLines]` — Returns `[]` when normalized text is empty or `maxLines <= 0` / `maxWidth <= 0` / non-finite; output length never exceeds `maxLines`, and truncated lines append `'…'` within `maxWidth`.
- `[share-card.js:buildCardMeta]` — Truncates `defaultTitle` to 20 chars and `defaultContent` to 1000 chars (`truncateChars`), clamps `stats.firstRate` to integer `[0, 100]` (`normalizeRate`), caps compare content items at 6, and restricts `snapshot.vol` to `'prc'` or `'modern'`.
- `[share-card.js:renderCompareBody]` — Draws at most 4 item cards (`maxCards = 4`) and stops if vertical cursor `y > 930`.
- `[share-card.js:renderExamBody]` — Enforces `totalEvents >= known + fuzzy + forgot` with `unrated >= 0`.
- `[share-card.js:renderStudyCard]` — Throws if `document`/`document.createElement` is unavailable or `canvas.getContext('2d')` is falsy; selects `PALETTES.dark` only when `theme === 'dark'`, otherwise `PALETTES.light`.
- `[CardShareSheet.jsx:CardShareSheet]` — Resets `busyAction` and `status` when `open`, `spec`, or `theme` changes; only invokes `renderStudyCard` when `open && spec` are truthy; guards `runAction` against concurrent execution or missing `card?.dataUrl`; renders action buttons only when matching `capabilities` flags (`saveImage`, `share`, `postNote`, `comment`) are truthy.
- `[compat.js:provide]` — Installs polyfills only when `target[key] === undefined`, with `writable: true` and `configurable: true`; `[compat.js:randomUUID]` enforces RFC 4122 v4 version/variant bits on `crypto.getRandomValues` output.
- `[main.jsx:initializeStorage]` — Waits for `initializeStorage()` to settle before reading/applying stored theme and mounting `<App />`.
- `[index.html:shixu-loading]` — Inline CSS hides `.shixu-loading` once `#root:not(:empty)` and reveals `.shixu-retry` only on `#root:empty ~ .shixu-loading[data-error]`.

## Side Effects
- `[platform.js:storage]` — `setItem` mutates the in-memory `values` `Map`, serializes writes onto `pendingWrite` via `bridge.setStorage({ key: 'shixu-local-v1', data })`, and dispatches `window` event `'shixu-storage-error'` on failure.
- `[platform.js:restoreStorage]` — Calls `xhs.miniTool.getLaunchOptions()` and `xhs.miniTool.getStorage({ key: 'shixu-local-v1' })`.
- `[platform.js:applyWindowInfo]` — Mutates `document.documentElement.style` CSS variables (`--shixu-container-top`, `--shixu-safe-top`, `--shixu-container-bottom`, `--shixu-container-left`, `--shixu-container-right`, `--shixu-capsule-height`, `--shixu-capsule-left`, `--shixu-capsule-right`, `--shixu-capsule-sym`) and toggles `document.documentElement.dataset.xhsCapsuleRow`.
- `[platform.js:observeContainerWindow]` — Schedules `requestAnimationFrame` calling `tool.getWindowInfo()` and registers a `window` `'resize'` listener.
- `[platform.js:setKeepScreenOn]` — Calls `xhs.miniTool.setKeepScreenOn({ keepScreenOn })` and mutates module-level `lastKeepScreenOn`.
- `[platform.js:triggerHaptic]` — Calls `xhs.miniTool.vibrateShort({ type: level })`.
- `[platform.js:shareMiniToolCard]` — Calls `xhs.miniTool.share({ type: 'card' })`.
- `[platform.js:shareMiniToolImage]` — Calls `xhs.miniTool.writeTempFile({ data })` and `xhs.miniTool.share({ type: 'image', image_resource })`.
- `[platform.js:saveCardToAlbum]` — Calls `xhs.miniTool.writeTempFile({ data })` and `xhs.miniTool.saveImageToPhotosAlbum({ filePath })`.
- `[platform.js:postCardAsNote]` — Calls `xhs.miniTool.writeTempFile({ data })` and `xhs.miniTool.postNote(...)`.
- `[platform.js:commentWithCard]` — Calls `xhs.miniTool.writeTempFile({ data })` and `xhs.miniTool.interactionOpenApi(...)`.
- `[platform.js:requestLocation]` — Calls `xhs.miniTool.getLocation({ type: 'gcj02' })`.
- `[share-card.js:renderStudyCard]` — Creates a `<canvas>` via `document.createElement('canvas')`, renders 2D drawing commands, and exports a PNG data URL via `canvas.toDataURL('image/png')`.
- `[CardShareSheet.jsx:CardShareSheet]` — Triggers `renderStudyCard` in `useMemo`, invokes async host action callbacks (`actions.saveCardToAlbum`, `actions.shareMiniToolImage`, `actions.postCardAsNote`, `actions.commentWithCard`), calls `actions.triggerHaptic('light')` on success, updates component state (`setBusyAction`, `setStatus`), and calls `onNotify(message)`.
- `[compat.js:provide]` — Conditionally defines globals/prototypes (`window.globalThis`, `window.queueMicrotask`, `Array.prototype.{at,findLastIndex,flatMap}`, `Object.fromEntries`, `Promise.prototype.finally`, `Promise.allSettled`, `crypto.randomUUID`); `[compat.js:syncViewport]` sets `--minitool-height` on `document.documentElement.style` and registers a `window` `'resize'` listener.
- `[main.jsx:showStartupError]` — Registers a capturing `window` `'error'` listener setting `data-error=""` on `.shixu-loading`; `[main.jsx:observeContainerWindow]` invokes `observeContainerWindow()`, `initializeStorage()`, `applyTheme(readStoredTheme())`, and `createRoot(...).render(<App />)` on `#root`.
- `[index.html:app.js]` — Loads `./style.css` and executes deferred `./app.js` on page load.

## Verification
- Run: `cd timeline && node --test tests/minitool-bridge.test.mjs tests/minitool-card-geo.test.mjs`
