import { useEffect } from 'react';
import { ArrowLeft, X } from '@phosphor-icons/react';

/**
 * Keyboard navigation for WAI-ARIA tablists (Left/Right/Home/End) with automatic focus and scroll into view.
 */
export function handleTablistKeyDown(event, ids, currentId, onSelect) {
  const idx = ids.indexOf(currentId);
  if (idx < 0) return;
  let nextIdx = -1;
  if (event.key === 'ArrowRight') nextIdx = (idx + 1) % ids.length;
  else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + ids.length) % ids.length;
  else if (event.key === 'Home') nextIdx = 0;
  else if (event.key === 'End') nextIdx = ids.length - 1;
  if (nextIdx >= 0) {
    event.preventDefault();
    onSelect(ids[nextIdx]);
    const container = event.currentTarget.parentElement;
    const buttons = container?.querySelectorAll('[role="tab"]');
    const target = buttons?.[nextIdx];
    target?.focus();
    target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

/**
 * Shared sub-page dialog top bar: desktop shows right-aligned × close button,
 * mobile (<= 760px) shows left-aligned ← back button followed by the page title.
 */
export function DialogTopBar({ title, onClose, closeLabel = '返回' }) {
  return (
    <div className="dialog-top">
      <span className="dialog-top-title">{title}</span>
      <button
        type="button"
        className="icon-button nav-back-btn"
        aria-label={closeLabel}
        onClick={onClose}
      >
        <ArrowLeft size={18} className="nav-icon-back" aria-hidden="true" />
        <X size={17} className="nav-icon-close" aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * Unified modal / bottom-sheet container (centered modal on desktop, bottom sheet on mobile)
 * with consistent drag handle, header, close button, and optional Escape interception.
 */
export function ModalSheet({
  open,
  onClose,
  title,
  titleId,
  closeLabel = '关闭',
  className = '',
  bodyClassName = '',
  role = 'dialog',
  ariaLabel,
  captureEscape = false,
  children,
}) {
  useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (captureEscape) {
        e.preventDefault();
        e.stopPropagation();
      }
      onClose();
    };
    window.addEventListener('keydown', onKeyDown, captureEscape);
    return () => window.removeEventListener('keydown', onKeyDown, captureEscape);
  }, [open, onClose, captureEscape]);

  if (!open) return null;

  return (
    <>
      <div className="mobile-sheet-backdrop" aria-hidden="true" onClick={onClose} />
      <div
        className={`mobile-sheet ${className}`.trim()}
        tabIndex={-1}
        role={role}
        aria-modal={role === 'dialog' ? 'true' : undefined}
        aria-labelledby={titleId}
        aria-label={ariaLabel}
      >
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-header">
          <h3 id={titleId}>{title}</h3>
          <button
            type="button"
            className="icon-button sheet-close"
            aria-label={closeLabel}
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>
        <div className={`sheet-body ${bodyClassName}`.trim()}>{children}</div>
      </div>
    </>
  );
}

/**
 * Inline filter strip on desktop (> 760px) that collapses into a compact summary bar +
 * unified Bottom Sheet picker on mobile (<= 760px).
 */
export function FilterSheet({
  open,
  onToggle,
  onClose,
  summary,
  buttonLabel,
  isFiltered = false,
  sheetTitle,
  closeLabel = '关闭筛选',
  className = '',
  footer = null,
  children,
}) {
  useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  return (
    <>
      <div className="mobile-filter-bar">
        <span className="mobile-filter-summary">{summary}</span>
        <button
          type="button"
          className={`mobile-filter-toggle ${isFiltered ? 'is-filtered' : ''}`.trim()}
          aria-expanded={open}
          onClick={onToggle}
        >
          {buttonLabel}
        </button>
      </div>
      {open && <div className="sheet-backdrop" aria-hidden="true" onClick={onClose} />}
      <div className={`collapsible-study-filters ${className} ${open ? 'is-open' : ''}`.trim()}>
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-header">
          <h3>{sheetTitle}</h3>
          <button
            type="button"
            className="icon-button sheet-close"
            aria-label={closeLabel}
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>
        <div className="collapsible-inner sheet-body">{children}</div>
        {footer && <div className="sheet-footer">{footer}</div>}
      </div>
    </>
  );
}
