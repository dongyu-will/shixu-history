function transformScreenPoint(svg, inverse, x, y) {
  if (typeof svg?.createSVGPoint === 'function') {
    const pt = svg.createSVGPoint();
    pt.x = x;
    pt.y = y;
    return pt.matrixTransform(inverse);
  }
  if (typeof globalThis.DOMPoint === 'function') {
    try {
      return new globalThis.DOMPoint(x, y).matrixTransform(inverse);
    } catch {
      // Fall through to direct 2D affine matrix transform.
    }
  }
  return {
    x: inverse.a * x + inverse.c * y + inverse.e,
    y: inverse.b * x + inverse.d * y + inverse.f,
  };
}

/**
 * Convert pointer screen-space movement into SVG user-space deltas using the
 * SVG's inverse screen CTM, falling back to uniform meet/slice viewBox scaling.
 */
export function convertClientDeltaToSvg(
  svg,
  startX,
  startY,
  clientX,
  clientY,
  viewBoxRect,
  aspectMode = 'meet',
) {
  const ctm = typeof svg?.getScreenCTM === 'function' ? svg.getScreenCTM() : null;
  let inverse = null;
  if (ctm && typeof ctm.inverse === 'function') {
    try {
      inverse = ctm.inverse();
    } catch {
      inverse = null;
    }
  }
  if (inverse) {
    const startPt = transformScreenPoint(svg, inverse, startX, startY);
    const endPt = transformScreenPoint(svg, inverse, clientX, clientY);
    if (
      Number.isFinite(startPt?.x) &&
      Number.isFinite(startPt?.y) &&
      Number.isFinite(endPt?.x) &&
      Number.isFinite(endPt?.y)
    ) {
      return { dx: endPt.x - startPt.x, dy: endPt.y - startPt.y };
    }
  }

  const rect = typeof svg?.getBoundingClientRect === 'function' ? svg.getBoundingClientRect() : null;
  const width = Math.max(1, rect?.width || viewBoxRect.width);
  const height = Math.max(1, rect?.height || viewBoxRect.height);
  const scaleX = viewBoxRect.width / width;
  const scaleY = viewBoxRect.height / height;
  const scale = aspectMode === 'slice' ? Math.min(scaleX, scaleY) : Math.max(scaleX, scaleY);
  return {
    dx: (clientX - startX) * scale,
    dy: (clientY - startY) * scale,
  };
}

export function shouldCancelPointerMoveDrag(drag, event) {
  if (!drag || !event || drag.pointerId !== event.pointerId) return false;
  return event.pointerType === 'mouse' && event.buttons === 0;
}

export function shouldClearDragOnPointerLeave(drag, event) {
  if (!drag || !event || drag.pointerId !== event.pointerId) return false;
  return !drag.captured;
}
