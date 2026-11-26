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
