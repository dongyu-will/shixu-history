# timeline/scripts/lib

## Overview
Pure-calculation helper utilities shared across the timeline audio rendering scripts to allocate and time-fit spoken narration segments into fixed-duration map scenes without clipping speech.

## Interface
- `[audio-timing.mjs:fitEventSegments(durations, seconds, sampleRate = 44100, maximumTempo = 1.75)]` — Computes per-segment sample counts and playback tempo across `durations` to fit within `seconds`, returning `{ nativeDuration, tempo, samples, totalSamples }`.

## Invariants
- `[audio-timing.mjs:fitEventSegments]` Throws `Error('Invalid spoken segment duration')` if `durations` is empty, contains any non-finite or non-positive (`<= 0`) value, or if `seconds` is non-finite or non-positive (`<= 0`).
- `[audio-timing.mjs:fitEventSegments]` Reserves `gap = 0.12` s between consecutive clips and `tail = 0.18` s at the end of the scene (`available = seconds - gap * (durations.length - 1) - tail`), throwing `Error('Scene has no room for complete narration')` if `available <= 0`.
- `[audio-timing.mjs:fitEventSegments]` Computes `tempo = Math.max(1, nativeDuration / available)` and throws if `tempo > maximumTempo` (default `1.75`).
- `[audio-timing.mjs:fitEventSegments]` Verifies `count / sampleRate >= duration / tempo + 0.02` for every segment (throwing `Error('Segment would cut off speech')`) and assigns the final segment the remaining samples so `samples` sums exactly to `totalSamples = Math.round(seconds * sampleRate)`.

## Side Effects
- None (pure calculation).

## Verification
- Run: `cd timeline && node --test tests/audio-timing.test.mjs`
