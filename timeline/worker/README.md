# timeline/worker

## Overview
Static asset and single-page application (SPA) fallback worker for the `timeline` Sites deployment. Delegates incoming requests to the `env.ASSETS` fetcher and rewrites unmatched HTML navigation requests to `/index.html`.

## Interface
- `default` (`[index.js:default]`): Default-exported worker object implementing the `fetch` handler.
- `fetch(request, env)` (`[index.js:fetch]`): Async request handler that forwards requests to `env.ASSETS.fetch(request)` and falls back to `/index.html` on eligible HTML 404 responses.

## Invariants
- Non-404 responses, requests whose `accept` header does not include `"text/html"`, and methods other than `"GET"` or `"HEAD"` must return the initial `env.ASSETS.fetch(request)` response verbatim without fallback (`[index.js:fetch]`).
- When falling back to the SPA shell, the rewritten URL must set `pathname = "/index.html"` and clear `search = ""` while wrapping the original `request` via `new Request(indexUrl, request)` (`[index.js:fetch]`).

## Side Effects
- Performs outbound asset-binding fetch calls via `env.ASSETS.fetch(request)` and, on SPA HTML 404 fallback, a second `env.ASSETS.fetch(new Request(indexUrl, request))` call (`[index.js:fetch]`).

## Verification
- Run: `cd timeline && npm run test:sites`
