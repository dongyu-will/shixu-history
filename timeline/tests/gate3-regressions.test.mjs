import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  getFocusableElements,
  isModalSheetOpen,
  supportsPopoverApi,
  trapFocusOnTab,
} from '../src/top-layer.js';
import {
  convertClientDeltaToSvg,
  shouldCancelPointerMoveDrag,
  shouldClearDragOnPointerLeave,
} from '../src/map-pan.js';

const layoutPolishCss = readFileSync(new URL('../src/layout-polish.css', import.meta.url), 'utf8');
const studyCss = readFileSync(new URL('../src/study.css', import.meta.url), 'utf8');
const stageCinemaCss = readFileSync(new URL('../src/stage-cinema.css', import.meta.url), 'utf8');
const uiMotionCss = readFileSync(new URL('../src/ui-motion.css', import.meta.url), 'utf8');
const appJsx = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const sheetChromeJsx = readFileSync(new URL('../src/SheetChrome.jsx', import.meta.url), 'utf8');
const examPracticeJsx = readFileSync(new URL('../src/ExamPractice.jsx', import.meta.url), 'utf8');
const mapSceneJsx = readFileSync(new URL('../src/MapScene.jsx', import.meta.url), 'utf8');

test('1. mobile .sheet-backdrop is re-enabled inside layout-polish.css @media (max-width: 760px)', () => {
  const mobileBlockStart = layoutPolishCss.indexOf('@media (max-width: 760px)');
  assert.ok(mobileBlockStart > 0, 'layout-polish.css should contain mobile media query');
  const mobileSection = layoutPolishCss.slice(mobileBlockStart);
  assert.match(mobileSection, /\.sheet-backdrop\s*\{[^}]*display:\s*block\s*;/);
});

test('2. Popover API feature detection and fallback popover controls work cleanly', () => {
  assert.equal(supportsPopoverApi(null), false);
  assert.equal(supportsPopoverApi({}), false);
  assert.equal(supportsPopoverApi({ popover: '' }), false);
  assert.equal(supportsPopoverApi({ popover: '', showPopover() {} }), true);

  assert.match(appJsx, /supportsPopoverApi\(/);
  assert.match(appJsx, /prefs-popover-backdrop/);
  assert.match(appJsx, /is-fallback/);
  assert.match(appJsx, /triggerEl\.focus\(\{\s*preventScroll:\s*true\s*\}\)/);
  assert.match(layoutPolishCss, /\.prefs-popover\.is-fallback:not\(\.is-open\)\s*\{[^}]*display:\s*none\s*;/);
  assert.match(
    layoutPolishCss,
    /\.prefs-popover\.is-fallback\s*\{[^}]*max-height:\s*calc\([^}]*overflow-y:\s*auto\s*;/,
  );
  assert.match(layoutPolishCss, /\.prefs-popover\.is-open\s*\{[^}]*display:\s*flex\s*;/);
  assert.match(uiMotionCss, /\.prefs-popover\.is-open\s*\{[^}]*opacity:\s*1\s*;/);
});

test('3. mobile cinema stage viewport uses non-shrinking content flex sizing', () => {
  const mobileBlockStart = stageCinemaCss.indexOf('@media (max-width: 760px)');
  assert.ok(mobileBlockStart > 0, 'stage-cinema.css should contain mobile media query');
  const mobileSection = stageCinemaCss.slice(mobileBlockStart);
  assert.match(
    mobileSection,
    /\.narrated-experience\s+\.map-viewport\.has-cinema-stage\s*\{[^}]*flex:\s*0\s+0\s+auto\s*;/,
  );
});

test('4. ModalSheet focus trap wraps Tab/Shift+Tab and callers suspend background shortcuts', () => {
  const focused = [];
  const makeBtn = (name, opts = {}) => ({
    name,
    hidden: Boolean(opts.hidden),
    getAttribute: (attr) => (attr === 'aria-hidden' ? opts.ariaHidden ?? null : null),
    closest: () => (opts.inertAncestor ? {} : null),
    focus: () => focused.push(name),
  });

  const btn1 = makeBtn('close');
  const btn2 = makeBtn('middle');
  const btn3 = makeBtn('last');
  const hiddenBtn = makeBtn('hidden', { hidden: true });
  const ariaHiddenBtn = makeBtn('aria-hidden', { ariaHidden: 'true' });

  const container = {
    querySelectorAll: () => [btn1, hiddenBtn, btn2, ariaHiddenBtn, btn3],
    contains: (el) => [container, btn1, btn2, btn3].includes(el),
    focus: () => focused.push('container'),
  };

  assert.deepEqual(
    getFocusableElements(container).map((b) => b.name),
    ['close', 'middle', 'last'],
  );

  const makeTabEvent = (shiftKey = false) => {
    const ev = { key: 'Tab', shiftKey, prevented: false, preventDefault() { this.prevented = true; } };
    return ev;
  };

  // Forward Tab from container moves to first focusable.
  let ev = makeTabEvent(false);
  assert.equal(trapFocusOnTab(ev, container, { activeElement: container }), true);
  assert.equal(ev.prevented, true);
  assert.equal(focused.at(-1), 'close');

  // Backward Shift+Tab from container wraps to last focusable.
  ev = makeTabEvent(true);
  assert.equal(trapFocusOnTab(ev, container, { activeElement: container }), true);
  assert.equal(ev.prevented, true);
  assert.equal(focused.at(-1), 'last');

  // Forward Tab from last wraps to first.
  ev = makeTabEvent(false);
  assert.equal(trapFocusOnTab(ev, container, { activeElement: btn3 }), true);
  assert.equal(ev.prevented, true);
  assert.equal(focused.at(-1), 'close');

  // Shift+Tab from first wraps to last.
  ev = makeTabEvent(true);
  assert.equal(trapFocusOnTab(ev, container, { activeElement: btn1 }), true);
  assert.equal(ev.prevented, true);
  assert.equal(focused.at(-1), 'last');

  // Forward Tab from middle lets browser move naturally.
  ev = makeTabEvent(false);
  assert.equal(trapFocusOnTab(ev, container, { activeElement: btn2 }), false);
  assert.equal(ev.prevented, false);

  // Empty container keeps focus on container.
  const emptyContainer = {
    querySelectorAll: () => [],
    contains: (el) => el === emptyContainer,
    focus: () => focused.push('empty'),
  };
  ev = makeTabEvent(false);
  assert.equal(trapFocusOnTab(ev, emptyContainer, { activeElement: emptyContainer }), true);
  assert.equal(ev.prevented, true);
  assert.equal(focused.at(-1), 'empty');

  assert.equal(isModalSheetOpen({ querySelector: () => ({}) }), true);
  assert.equal(isModalSheetOpen({ querySelector: () => null }), false);

  assert.match(sheetChromeJsx, /previousFocusRef/);
  assert.match(sheetChromeJsx, /trapFocusOnTab/);
  assert.match(sheetChromeJsx, /data-modal-sheet="open"/);
  assert.match(appJsx, /moreOpen\s*\|\|\s*prefsOpen\s*\|\|\s*isModalSheetOpen\(\)/);
  assert.match(examPracticeJsx, /backupOpen/);
  assert.match(examPracticeJsx, /isModalSheetOpen\(\)/);
});

test('5. map pan converts pointer deltas via inverse screen CTM and clears uncaptured drags', () => {
  const viewBox = { x: 0, y: 0, width: 1440, height: 790 };

  // Primary path: SVG inverse screen CTM with uniform 0.25 screen scale (4 SVG units per CSS px).
  const ctmSvg = {
    getScreenCTM: () => ({
      inverse: () => ({ a: 4, b: 0, c: 0, d: 4, e: -100, f: -50 }),
    }),
    createSVGPoint: () => ({
      x: 0,
      y: 0,
      matrixTransform(m) {
        return { x: m.a * this.x + m.c * this.y + m.e, y: m.b * this.x + m.d * this.y + m.f };
      },
    }),
  };
  assert.deepEqual(convertClientDeltaToSvg(ctmSvg, 10, 20, 35, 50, viewBox, 'meet'), {
    dx: 100,
    dy: 120,
  });

  // Fallback path when getScreenCTM is unavailable: letterboxed tall phone (360x400) with meet uses uniform max scale (1440/360 = 4).
  const letterboxedSvg = {
    getScreenCTM: () => null,
    getBoundingClientRect: () => ({ width: 360, height: 400 }),
  };
  assert.deepEqual(convertClientDeltaToSvg(letterboxedSvg, 0, 0, 10, 10, viewBox, 'meet'), {
    dx: 40,
    dy: 40,
  });

  // Slice fallback uses uniform min scale (790/400 = 1.975).
  assert.deepEqual(convertClientDeltaToSvg(letterboxedSvg, 0, 0, 10, 20, viewBox, 'slice'), {
    dx: 19.75,
    dy: 39.5,
  });

  // Uncaptured drag clearing rules.
  const uncapturedDrag = { pointerId: 1, captured: false };
  const capturedDrag = { pointerId: 1, captured: true };
  assert.equal(shouldClearDragOnPointerLeave(uncapturedDrag, { pointerId: 1 }), true);
  assert.equal(shouldClearDragOnPointerLeave(capturedDrag, { pointerId: 1 }), false);
  assert.equal(shouldClearDragOnPointerLeave(uncapturedDrag, { pointerId: 2 }), false);

  assert.equal(
    shouldCancelPointerMoveDrag(uncapturedDrag, { pointerId: 1, pointerType: 'mouse', buttons: 0 }),
    true,
  );
  assert.equal(
    shouldCancelPointerMoveDrag(uncapturedDrag, { pointerId: 1, pointerType: 'mouse', buttons: 1 }),
    false,
  );
  assert.equal(
    shouldCancelPointerMoveDrag(uncapturedDrag, { pointerId: 1, pointerType: 'touch', buttons: 0 }),
    false,
  );

  assert.match(mapSceneJsx, /onPointerLeave=\{handlePointerLeave\}/);
  assert.match(mapSceneJsx, /Math\.hypot\(dx,\s*dy\)\s*<\s*5/);
});

test('6. mobile sheet slide-up animations respect prefers-reduced-motion', () => {
  assert.match(
    layoutPolishCss,
    /@media\s*\(max-width:\s*760px\)\s+and\s+\(prefers-reduced-motion:\s*no-preference\)\s*\{[^}]*\.mobile-sheet\s*\{[^}]*animation:\s*sheet-slide-up/,
  );
  assert.match(
    studyCss,
    /@media\s*\(max-width:\s*760px\)\s+and\s+\(prefers-reduced-motion:\s*no-preference\)\s*\{[^}]*\.collapsible-study-filters\.is-open\s*\{[^}]*animation:\s*sheet-slide-up/,
  );
  // Ensure no un-gated sheet-slide-up animation remains outside no-preference queries.
  const strippedLayout = layoutPolishCss.replace(
    /@media\s*\(max-width:\s*760px\)\s+and\s+\(prefers-reduced-motion:\s*no-preference\)\s*\{[\s\S]*?\n\}/g,
    '',
  );
  assert.doesNotMatch(strippedLayout, /animation:\s*sheet-slide-up/);
  const strippedStudy = studyCss.replace(
    /@media\s*\(max-width:\s*760px\)\s+and\s+\(prefers-reduced-motion:\s*no-preference\)\s*\{[\s\S]*?\n\}/g,
    '',
  );
  assert.doesNotMatch(strippedStudy, /animation:\s*sheet-slide-up/);

  const reduceBlockStart = uiMotionCss.indexOf('@media (prefers-reduced-motion: reduce)');
  assert.ok(reduceBlockStart > 0);
  const reduceSection = uiMotionCss.slice(reduceBlockStart);
  assert.match(reduceSection, /\.mobile-sheet\b/);
  assert.match(reduceSection, /\.collapsible-study-filters\.is-open\b/);
});
