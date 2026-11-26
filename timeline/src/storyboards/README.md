# Storyboards

## Overview
Provides editorially authored visual storyboard catalogs, coordinate lookup tables, and PRC duration-allocation logic for the timeline application. Covers both the 96 process storyboards for pre-1949 history (consumed by `timeline/src/stories.js` to build `AUTHORED_STORIES`) and the 36 post-1949 PRC storyboards, along with DataV coordinate lookups for geographic and anchor-centered scenes.

## Interface
- `[catalog.js:PROCESS_STORIES]`: Exported plain object mapping 96 storyboard IDs (`'e-1'`..`'e-26'`, `'e-30'`..`'e-47'`, `'meeting-48'`..`'meeting-49'`, `'meeting-51'`..`'meeting-69'`, `'land-70'`..`'land-79'`, `'writing-80'`..`'writing-100'`) to process storyboard objects with base shape `{ kind: 'process', mode, duration, center, scale, sources, evidence, beats, ...visual }`, where `beats` is `Array<{ short, title, text, at }>` and `mode` is one of `'chain'`, `'fork'`, `'union'`, `'debate'`, `'cycle'`, `'geography'`, `'land'`, `'rendezvous'`, `'strategy'`, `'seats'`, or `'fronts'`.
- `[places.js:PROCESS_PLACES]`: Exported plain object mapping 35 Chinese place, region, and administrative-center names (`'全国'` through `'兴国县'`) to `[longitude, latitude]` coordinate pairs.
- `[prc-places.js:PRC_PLACES]`: Exported plain object mapping 29 post-1949 place and schematic anchor names (`'全国'` through `'雄安示意'`) to `[longitude, latitude]` coordinate pairs.
- `[prc-catalog.js:PRC_HERO_IDS]`: Exported `Set<string>` of 6 hero event IDs (`'prc-e-1'`, `'prc-e-5'`, `'prc-e-6'`, `'prc-m-6'`, `'prc-e-9'`, `'prc-m-19'`).
- `[prc-catalog.js:PRC_STORIES]`: Exported plain object mapping 36 PRC node IDs (`'prc-m-1'`..`'prc-m-19'`, `'prc-e-1'`..`'prc-e-10'`, `'prc-l-1'`..`'prc-l-4'`, `'prc-w-1'`..`'prc-w-3'`) to storyboard objects `{ kind: 'process', mode, duration, center, scale, sources, evidence, beats, ...visual }` across modes `'fork'`, `'land'`, `'geography'`, `'seats'`, `'chain'`, `'union'`, `'cycle'`, and `'debate'`.
- `[prc-catalog.js:PRC_PLAYBACK_SECONDS]`: Exported numeric constant equal to `8 * 60` (`480`).
- `[prc-catalog.js:storyboardPrcEvents]`: Exported function `storyboardPrcEvents(events, targetSeconds = PRC_PLAYBACK_SECONDS)` taking an array of event objects (with `id`) and an optional target duration in seconds, returning a new array of shallow-cloned objects `{ ...event, duration: ticks[i] / 10 }`.
- Subdirectories: None.

## Invariants
- `[catalog.js:make]` & `[prc-catalog.js:make]`: Beat timestamps and total storyboard durations follow fixed 7-second intervals (`at: i * 7`, `duration: steps.length * 7`), with default `center: [104, 32]`, `scale: 730`, `sources: []`, and `evidence: []`. In `PROCESS_STORIES`, all 96 entries have 3 steps (`duration: 21`); in `PRC_STORIES`, the 6 `PRC_HERO_IDS` entries have 4 steps (`duration: 28`) and the remaining 30 entries have 3 steps (`duration: 21`).
- `[catalog.js:PROCESS_STORIES]` & `[places.js:PROCESS_PLACES]`: Every `anchor` and `geography`/`rendezvous` `locations[i].place` name in `PROCESS_STORIES` must exist as a key in `PROCESS_PLACES`.
- `[prc-catalog.js:PRC_STORIES]` & `[prc-places.js:PRC_PLACES]`: Every story in `RAW_PRC_STORIES` with a truthy `anchor` resolves `center` to `PRC_PLACES[story.anchor]` and sets `scale: 2200` during `PRC_STORIES` construction; every `anchor` and `geography` `locations[i].place` name in `PRC_STORIES` must exist as a key in `PRC_PLACES`.
- `[catalog.js:map]` & `[prc-catalog.js:map]`: Every `geography` edge is a 4-tuple `[fromIndex, toIndex, phaseThreshold, label]` whose `fromIndex` and `toIndex` are valid 0-based indices into that entry's `locations` array.
- `[places.js:PROCESS_PLACES]` & `[prc-places.js:PRC_PLACES]`: Every place entry maps to a 2-element numeric coordinate array `[longitude, latitude]`.
- `[prc-catalog.js:PRC_KEY_EVENTS]` & `[prc-catalog.js:PRC_HERO_IDS]`: `PRC_KEY_EVENTS` spreads `...PRC_HERO_IDS`, keeping `PRC_HERO_IDS` as a strict 6-element subset of the 19-element `PRC_KEY_EVENTS` set.
- `[prc-catalog.js:storyboardPrcEvents]`: Weight selection uses strict precedence `PRC_HERO_IDS` (`16.5`) > `PRC_BRIEF_EVENTS` (`9.2`) > `PRC_RICH_EVENTS` (`14.5`) > `PRC_KEY_EVENTS` (`13.5`) > fallback (`12.2`). Durations are allocated via largest-remainder quantization on `Math.round(targetSeconds * 10)` tenth-second ticks so returned durations are in `0.1`s increments summing to `Math.round(targetSeconds * 10) / 10`.

## Side Effects
- `[prc-catalog.js:PRC_STORIES]`: Performs synchronous module-level initialization reading `PRC_PLACES` from `./prc-places.js` to transform `RAW_PRC_STORIES` into `PRC_STORIES` and instantiate module-level `Set` instances (`PRC_HERO_IDS`, `PRC_KEY_EVENTS`, `PRC_BRIEF_EVENTS`, `PRC_RICH_EVENTS`).
- `[catalog.js:PROCESS_STORIES]`, `[places.js:PROCESS_PLACES]`, `[prc-places.js:PRC_PLACES]`: Pure synchronous module-level object initialization; no I/O, network, DOM, storage, or external mutations.
- `[prc-catalog.js:storyboardPrcEvents]`: Pure function with no I/O or input mutation; returns newly allocated shallow-cloned event objects.

## Verification
- Run: `cd timeline && npm run test:storyboards && node --test tests/prc-volume.test.mjs`
