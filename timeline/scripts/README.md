# timeline/scripts

## Overview
Offline data-extraction, exam-curation, voice-cloning/TTS audio rendering, ASR auditing, and deployment/packaging scripts for the `timeline` application.

## Interface

### Child Contracts
- `./lib`: [./lib/README.md](./lib/README.md) — Exports `[audio-timing.mjs:fitEventSegments(durations, seconds, sampleRate=44100, maximumTempo=1.75)]`.

### Data Extraction & Exam Curation
- `[extract-history.py:SHIXU_SOURCE_PDF]`, `[extract-history.py:SOURCE]`, `[extract-history.py:ROOT]` — Volume I (1840–1949) PyMuPDF extraction script (runs at top level with no CLI flags or `__main__` guard); optional `SHIXU_SOURCE_PDF` overrides `ROOT / 'public/sources/history.pdf'`.
- `[extract-history.py:compact]`, `[extract-history.py:text]`, `[extract-history.py:event]`, `[extract-history.py:crop]` — Helpers to strip whitespace, merge paragraph lines, construct event records into `[extract-history.py:events]`, and crop right-column text blocks (`x >= 249`).
- `[extract-prc-history.py:ROOT]`, `[extract-prc-history.py:SOURCE]`, `[extract-prc-history.py:OUT]` — Volume II (post-1949 PRC) PyMuPDF extraction script (runs at top level with no CLI flags or `__main__` guard), reading `public/sources/history.pdf` and writing `public/data/history-prc.json`.
- `[extract-prc-history.py:compact]`, `[extract-prc-history.py:split_paragraphs]`, `[extract-prc-history.py:take_meeting]`, `[extract-prc-history.py:take_land]`, `[extract-prc-history.py:node]`, `[extract-prc-history.py:PLACES]`, `[extract-prc-history.py:EVENTS]`, `[extract-prc-history.py:CHAPTERS]` — Helpers and constants mapping extracted meetings/land policies and 8 `PLACES` into 36 `EVENTS` across 4 `CHAPTERS`.
- `[build-exam-questions.mjs:root]`, `[build-exam-questions.mjs:history]`, `[build-exam-questions.mjs:historyPrc]`, `[build-exam-questions.mjs:raw]`, `[build-exam-questions.mjs:output]`, `[build-exam-questions.mjs:dest]` — Standalone Node script (no module exports or CLI flags) merging `public/data/history.json`, `public/data/history-prc.json`, and `../output/exam-papers-2017-2026/history-questions.json` with `[build-exam-questions.mjs:CURATED]` and `[build-exam-questions.mjs:ANALYSIS_QUESTIONS]` into `public/data/exam-questions.json` (`{ version: 2, scope, count, analysisCount, questions, analysisQuestions }`).

### Voice Profile, Synthesis, Repair & Audio Rendering
- `[approved-voice.json:id,engine,model,speakerLabel,referenceSource,referenceHash,promptHash,approvedAuditionHash,parameters,disclosure]` — Canonical voice-profile JSON (`GPT-SoVITS`, `v2ProPlus`, `textSplitMethod: 'cut2'`, `speedFactor: 0.92`, `topK: 15`, `topP: 0.9`, `temperature: 1`).
- `[render-cloned-voice.py:--backend,--plan,--work,--reference,--prompt,--audition,--only,--seed]` — CLI entrypoint for offline CPU GPT-SoVITS clip synthesis (required `--backend`, `--plan`, `--work`, `--reference`, `--prompt`, `--audition`; optional `--only`, `--seed` defaulting to `42`).
- `[apply-context-voice-repairs.py:sha,norm]` — Top-level repair splitter (no CLI flags or exports) splitting scene-level repair WAVs into individual clip WAVs.
- `[render-timeline-audio.mjs:--publish-only,SHIXU_GPT_SOVITS_DIR,SHIXU_VOICE_PYTHON]` — Cloned-voice orchestrator for the 720s Volume I timeline (`snapshot()`, `vttTime(seconds)`, `publish()`); supports `--publish-only`.
- `[render-prc-audio.mjs:--publish-only,SHIXU_GPT_SOVITS_DIR,SHIXU_VOICE_PYTHON]` — Cloned-voice orchestrator for the 480s PRC timeline (`snapshot()`, `vttTime(seconds)`, `publish()`); supports `--publish-only`.
- `[render-road-cloned-audio.mjs:--publish-only,SHIXU_GPT_SOVITS_DIR,SHIXU_VOICE_PYTHON]` — Cloned-voice orchestrator for the 90s road lesson (`publish()`); supports `--publish-only`.
- `[render-system-timeline-audio.mjs:vttTime]` — Top-level macOS `/usr/bin/say` fallback TTS renderer (no CLI flags or exports) with helper `vttTime(seconds)`.

### ASR Auditing
- `[audit-cloned-voice.py:--work,--wait,--expected-events]` — CLI entrypoint for per-clip `faster-whisper` auditing (`--work` required, `--wait`, `--expected-events` default `100`; helpers `normalize(text)`, `ratio(x,y)`, `save(path,value)`).
- `[audit-cloned-context.py:norm]` — Top-level concatenated scene-context Whisper recheck script (no CLI flags or exports).
- `[audit-cloned-mandarin.py:norm]` — Top-level prompt-free FunASR `paraformer` Mandarin recheck script (no CLI flags or exports).

### Build, Packaging & Media Verification
- `[prepare-geography.mjs:source,target]` — Top-level GeoJSON winding normalizer (no CLI flags or exports).
- `[package-minitool.mjs:entryFiles]` — Top-level minitool archive builder (no CLI flags or exports) targeting `['app.js', 'index.html', 'style.css']`.
- `[prepare-pages-build.mjs:SHIXU_MEDIA_ORIGIN,SHIXU_MEDIA_LAYOUT]` — Top-level Cloudflare Pages packager configured via `SHIXU_MEDIA_ORIGIN` (default `'https://media.example.com/shixu'`) and `SHIXU_MEDIA_LAYOUT` (`'hashed'` or `'flat'`, default `'hashed'`).
- `[prepare-sites-build.mjs:index,worker,hosting]` — Top-level Sites build copier (no CLI flags or exports) staging `dist/client/index.html`, `worker/index.js`, and `.openai/hosting.json`.
- `[package-server-release.mjs:SHIXU_DEPLOY_HOST,SHIXU_SITE_URL]` — Top-level release packager configured via `SHIXU_DEPLOY_HOST` (default `'app-server'`) and `SHIXU_SITE_URL` (default `'https://example.com/'`), emitting `release.json` (`{ version, id, createdAt, host, url, duration, events, cues, scriptHash, files, publicAudio, objects }`).
- `[verify-pages-media.py:verify,base,--files,--direct,--media-host,--flat,SHIXU_MEDIA_HOST]` — Exposes `verify(base, files, direct=False, media_host=None, flat=False)` and CLI flags positional `base`, `--files` (default `../dist/client`), `--direct`, `--media-host`, `--flat` (or `SHIXU_MEDIA_HOST`).

## Invariants
- `[extract-history.py:text]` / `[extract-prc-history.py:split_paragraphs]` — Assert `compact(''.join(out)) == compact(''.join(parts))` so paragraph merging preserves all non-whitespace characters.
- `[extract-history.py:rows,meetings,lands,writings,summaries,events]` — Asserts `len(rows) == 47` (PDF pages 61–80), filters meetings and land policies to `<= 1949`, requires non-empty writing crops, raises `ValueError` if any non-writing title is missing from `summaries`, and asserts unique IDs and non-empty `original`/`summary`/`pages`.
- `[extract-prc-history.py:raw_meetings,raw_lands,take_meeting,take_land,node,EVENTS]` — Asserts `len(raw_meetings) == 22` (pages 14–20) and `len(raw_lands) == 4` (pages 45–46, excluding `'1947'`), raises `KeyError` on missing titles in `take_meeting`/`take_land`, indexes `PLACES[placeKey]`, and asserts `len(EVENTS) == 36` with unique IDs.
- `[build-exam-questions.mjs:selected,eventById,questions,ANALYSIS_QUESTIONS,cleanText]` — Includes only `single`/`multiple` questions not in `EXCLUDED` with a `CURATED[id]` entry; throws if `spec.replay`, any `spec.optionReplay` target, or any `ANALYSIS_QUESTIONS` `step.eventId` is absent from `eventById`; requires non-empty deduplicated `[A-D]` `answer` (length `1` for `single`); sets `volume`/`coverage` for `chapter >= 5`; sorts by `(chapter asc, year desc, number asc)`; normalizes typography via `cleanText`.
- `[render-cloned-voice.py:15-16,35-38,49-54]` — Pins `GPT-SoVITS` `v2ProPlus` CPU parameters (`speedFactor=0.92`, `cut2`, `topK=15`, `topP=0.9`, `temperature=1.0`, `seed=42` default); reuses `context` clips only when `recipeHash` and `audioHash` match and ID is not in `--only`; raises `RuntimeError` on empty synthesis, out-of-range duration (`< 0.25s` or `> max(20, event['duration']*2)`), non-finite samples, or `RMS < 0.001`.
- `[apply-context-voice-repairs.py:11,15-17]` — Asserts `raw['recipe'] == repairs['recipe']`, `''.join(event['lines']) == replacement['lines'][0]`, matching `expected`/`actual`/`check['timestamp']` lengths, and pinyin `SequenceMatcher(..., autojunk=False).ratio() >= 0.99`; cuts within `±0.09s` at minimum 15-ms RMS window.
- `[render-timeline-audio.mjs:25-37,53,58-59,73-74]` / `[render-prc-audio.mjs:39-81,132,145-155,230-235]` / `[render-road-cloned-audio.mjs:46-51,92,104-106,159-161]` — Enforce exact plan/event/line alignment, fit clips via `[audio-timing.mjs:fitEventSegments]` (`44100` Hz) to exact total samples (`720s` timeline, `PRC_PLAYBACK_SECONDS` PRC, `LESSON_SECONDS` road), verify tracked sources are unchanged, and under `--publish-only` require matching `approved-voice.json` parameters/hashes (for timeline/PRC) and a clean `audit.json` (`unresolved` empty).
- `[render-system-timeline-audio.mjs:25-26,42]` — Computes `tempo = Math.max(1, nativeDuration / (event.duration - 0.18 - 0.12 * (raw.length - 1)))` and throws if `tempo > 1.75` or `|audioDuration - globalSample / 44100| > 0.01`.
- `[audit-cloned-voice.py:12,23-24,37-41,47-54]` / `[audit-cloned-context.py:9,19-25]` / `[audit-cloned-mandarin.py:11,24-26]` — Run offline local ASR (`WhisperModel('small', device='cpu', compute_type='int8', local_files_only=True)` or FunASR `paraformer`), enforce polarity token parity (`不`,`未`,`没有`,`只有`) and length/phonetic/text thresholds, and (in `audit-cloned-voice.py`) require `len(raw['events']) == expected_events` before completing without `--wait`.
- `[prepare-geography.mjs:12-18]` — Reverses polygon rings when `geoArea` exceeds `2 * Math.PI` and throws `'Invalid geographic winding'` if final `geoArea(collection) > 2 * Math.PI`.
- `[package-minitool.mjs:10-13,20]` — Asserts `dist/minitool` contains exact sorted files `['app.js', 'index.html', 'style.css']` and archive size `<= 10 * 1024 * 1024` bytes.
- `[prepare-pages-build.mjs:11-14]` — Rejects `SHIXU_MEDIA_LAYOUT` values other than `'hashed'` or `'flat'`.
- `[prepare-sites-build.mjs:12-14]` — Throws if `dist/client/index.html`, `worker/index.js`, or `.openai/hosting.json` is missing.
- `[package-server-release.mjs:13-14,19-26]` — Packages an explicit file allowlist and derives release `id` from the first 20 hex chars of the SHA-256 of sorted file hashes.
- `[verify-pages-media.py:34-64]` — Asserts `HEAD` returns `200` with exact `Content-Length`, `Accept-Ranges: bytes`, `Content-Type: audio/*`, and expected redirect location; verifies 5 `Range`/`If-Range` `206` responses, `416` unsatisfiable range with `Content-Range: bytes */<len>`, and full-body SHA-256 match.

## Side Effects
- `[extract-history.py:doc,places,out,SOURCE,events]` — Opens PDF via `fitz.open`, reads `public/data/places.json`, writes `public/data/history.json`, copies `SOURCE` to `public/sources/history.pdf`, and prints extraction counts.
- `[extract-prc-history.py:doc,OUT,EVENTS]` — Opens `public/sources/history.pdf`, writes `public/data/history-prc.json`, and prints extraction counts.
- `[build-exam-questions.mjs:history,historyPrc,raw,dest,byChapter]` — Synchronously reads `history.json`, `history-prc.json`, and `../output/exam-papers-2017-2026/history-questions.json`; writes `public/data/exam-questions.json`; logs chapter counts.
- `[render-cloned-voice.py:9,12,16-17,24,42-60]` — Changes cwd to `--backend`, creates `fast_langdetect` and `{work}/raw`, invokes `git rev-parse HEAD`, appends `{work}/synthesis.log`, and writes `PCM_16` WAVs plus `{work}/raw-manifest.json` atomically.
- `[apply-context-voice-repairs.py:28-33]` — Reads `output/voice-timeline/{raw-manifest.json,repair-context/*}`, writes split `PCM_16` WAVs under `output/voice-timeline/raw/`, atomically replaces `raw-manifest.json`, and prints status.
- `[render-timeline-audio.mjs:20-22,38-42,46-79]` / `[render-prc-audio.mjs:83-94,104-262]` / `[render-road-cloned-audio.mjs:31-56,64-169]` — Create `staged`/`backup`/`fitted` directories under `../output/*`, write `plan.json`, spawn `render-cloned-voice.py` and `ffmpeg`/`ffprobe`, write staged `.m4a`/`.vtt`/`manifest.json`, and (under `--publish-only`) back up and atomically update `public/audio/`.
- `[render-system-timeline-audio.mjs:10-49]` — Creates and deletes a temp directory in `os.tmpdir()`, executes `/usr/bin/say`, `ffprobe`, and `ffmpeg`, and writes `public/audio/timeline-zh.{m4a,json,vtt}`.
- `[audit-cloned-voice.py:11,19-20,43,46,51-52]` / `[audit-cloned-context.py:15-16,26-27]` / `[audit-cloned-mandarin.py:20,30-32]` — Run local Whisper/FunASR inference (plus `ffmpeg` concatenation in `audit-cloned-context.py`), write `audit-cache.json`/`audit.json`/`context-audit.json`/`mandarin-audit.json`/`audit-review.json`, and print JSON output.
- `[prepare-geography.mjs:8,19-20]` — Reads `public/data/china.json`, writes `public/data/china-d3.json`, and logs feature count.
- `[package-minitool.mjs:8,15-26]` — Copies `src/minitool/index.html` into `dist/minitool/`, runs `zip -q -X` in a temp directory, moves `dist/shixu-minitool.zip`, cleans temp directory, and logs size.
- `[prepare-pages-build.mjs:25-81]` — Recreates `dist/pages`, copies static/data/caption assets from `dist/client`, writes `_redirects`, `_headers`, and `404.html`, and logs summary.
- `[prepare-sites-build.mjs:16-21]` — Creates `dist/server` and `dist/.openai`, copies `worker/index.js` and `.openai/hosting.json`, and logs completion.
- `[package-server-release.mjs:27-32]` — Writes `../output/server-releases/{id}/` (`site/`, `objects/`, `public-audio/<sha256>/`, `deploy/`, `release.json`) and logs JSON.
- `[verify-pages-media.py:24,29-66]` — Reads local files under `--files`, sends live HTTP/HTTPS `HEAD`/`GET` (`Range`/`If-Range`) requests to `base`, and prints JSON verification results.

## Verification
- Run: `cd timeline && npm run test:narration && node --test tests/audio-timing.test.mjs tests/pages-build.test.mjs tests/sites-worker.test.mjs`
