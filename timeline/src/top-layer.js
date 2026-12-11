let supportsDisplayTransitionCache;

/**
 * Runtime probe for discrete `display` transition support.
 * Uses the transition shorthand intentionally so browsers without full support
 * (e.g. Firefox < bug 1882408 fix) drop the declaration cleanly.
 */
export function canTransitionDisplay() {
  if (supportsDisplayTransitionCache !== undefined) return supportsDisplayTransitionCache;
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
    !document.body
  ) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransitionCache = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransitionCache;
}

export function supportsPopoverApi(
  proto = typeof HTMLElement !== 'undefined' ? HTMLElement.prototype : null,
) {
  return Boolean(proto && 'popover' in proto && typeof proto.showPopover === 'function');
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export function getFocusableElements(container) {
  if (!container || typeof container.querySelectorAll !== 'function') return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.hidden || el.getAttribute?.('aria-hidden') === 'true') return false;
    if (typeof el.closest === 'function' && el.closest('[hidden], [inert], [aria-hidden="true"]')) {
      return false;
    }
    if (typeof globalThis.getComputedStyle === 'function') {
      try {
        const style = globalThis.getComputedStyle(el);
        if (style?.display === 'none' || style?.visibility === 'hidden') return false;
      } catch {
        // Ignore mock elements in non-DOM test environments.
      }
    }
    return true;
  });
}

export function trapFocusOnTab(
  event,
  container,
  doc = typeof document !== 'undefined' ? document : null,
) {
  if (!event || event.key !== 'Tab' || !container) return false;
  const focusables = getFocusableElements(container);
  if (focusables.length === 0) {
    event.preventDefault();
    container.focus?.({ preventScroll: true });
    return true;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = doc?.activeElement ?? null;
  const inside = Boolean(active && typeof container.contains === 'function' && container.contains(active));

  if (event.shiftKey) {
    if (!inside || active === container || active === first) {
      event.preventDefault();
      last.focus?.();
      return true;
    }
    return false;
  }

  if (!inside || active === container || active === last) {
    event.preventDefault();
    first.focus?.();
    return true;
  }
  return false;
}

export function isModalSheetOpen(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || typeof doc.querySelector !== 'function') return false;
  return Boolean(doc.querySelector('[data-modal-sheet="open"]'));
}

export function supportsTopLayerExit() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.CSS?.supports?.('overlay', 'auto')) && canTransitionDisplay();
}

export function cancelTopLayerClose(element) {
  if (!element) return;
  element.removeAttribute('data-closing');
}

/**
 * Close a modal <dialog> with animated exit support even on browsers
 * lacking native `overlay` + discrete `display` exit transitions.
 * Interruptible if reopened before animations settle.
 */
export async function closeTopLayer(element, onAfterClose) {
  if (!element || !element.open) return;
  if (!supportsTopLayerExit()) {
    element.setAttribute('data-closing', '');
    const animations =
      typeof element.getAnimations === 'function' ? element.getAnimations({ subtree: true }) : [];
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((resolve) => setTimeout(resolve, 420)),
      ]);
    }
    if (!element.hasAttribute('data-closing')) return;
    element.removeAttribute('data-closing');
  }
  if (element.open) {
    element.close();
  }
  onAfterClose?.();
}
