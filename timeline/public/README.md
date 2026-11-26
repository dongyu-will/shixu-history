# timeline/public

## Overview
Static public assets and early-boot browser scripts served by Vite for the `timeline` web application. Contains the synchronous pre-render theme initialization script (`theme-init.js`) alongside static media and dataset directories.

## Interface
- `[theme-init.js:IIFE]`: Self-executing classic browser script loaded synchronously from `timeline/index.html` (`<script src="/theme-init.js"></script>`); exports no ES module symbols.
- Non-code asset directories (no contract `README.md`):
  - `audio/`
  - `data/`

## Invariants
- `[theme-init.js:theme]`: Any stored value in `localStorage` under key `'shixu-theme'` other than `'light'` or `'dark'` (including missing or blocked storage) defaults to `'light'`.
- `[theme-init.js:theme-color]`: Execution assumes `<meta name="theme-color">` is already present in the DOM (`document.querySelector('meta[name="theme-color"]').content = ...`), mapping `'light'` to `'#ffffff'` and `'dark'` to `'#0c1829'`.

## Side Effects
- `[theme-init.js:localStorage.getItem('shixu-theme')]`: Reads `'shixu-theme'` from browser `localStorage` inside a `try/catch` block.
- `[theme-init.js:document.documentElement.dataset.theme]`: Mutates `document.documentElement.dataset.theme` to `'light'` or `'dark'`.
- `[theme-init.js:meta[name="theme-color"].content]`: Mutates the `content` property of `meta[name="theme-color"]` to `'#ffffff'` or `'#0c1829'`.

## Verification
- Run: `cd timeline && npm run test:theme`
