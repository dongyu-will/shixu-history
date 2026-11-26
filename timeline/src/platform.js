import { sitePath } from './site-path.js';

export const isMiniTool = false;
export const getPackagedCues = () => null;
export function getStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export async function loadJson(path, options) {
  const response = await fetch(sitePath(path), options);
  if (!response.ok) throw new Error(`无法载入 ${path}`);
  return response.json();
}

export function getMiniToolCapabilities() {
  return {
    keepScreenOn: false,
    vibrate: false,
    share: false,
    saveImage: false,
    postNote: false,
    comment: false,
    location: false,
  };
}

export function readInitialSnapshot() {
  return null;
}

export function buildSnapshotInfo() {
  return undefined;
}

export function setKeepScreenOn() {
  return Promise.resolve(false);
}

export function triggerHaptic() {}

export function shareMiniToolCard() {
  return Promise.resolve({ ok: false, reason: 'unsupported' });
}

export function shareMiniToolImage() {
  return Promise.resolve({ ok: false, reason: 'unsupported' });
}

export function saveCardToAlbum() {
  return Promise.resolve({ ok: false, reason: 'unsupported' });
}

export function postCardAsNote() {
  return Promise.resolve({ ok: false, reason: 'unsupported' });
}

export function commentWithCard() {
  return Promise.resolve({ ok: false, reason: 'unsupported' });
}

export function requestLocation() {
  return Promise.resolve({ ok: false, reason: 'unsupported', message: '当前环境暂不支持定位' });
}
