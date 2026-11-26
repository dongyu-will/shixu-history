import geography from '../../public/data/china-d3.json';
import modern from '../../public/data/history.json';
import prc from '../../public/data/history-prc.json';
import exam from '../../public/data/exam-questions.json';
import { cues as modernCues } from '../../public/audio/timeline-zh.json';
import { cues as prcCues } from '../../public/audio/timeline-prc-zh.json';

export const isMiniTool = true;
export const getPackagedCues = (volume) => volume === 'prc' ? prcCues : modernCues;

const assets = new Map([
  ['/data/china-d3.json', geography],
  ['/data/history.json', modern],
  ['/data/history-prc.json', prc],
  ['/data/exam-questions.json', exam],
]);

export async function loadJson(path) {
  if (!assets.has(path)) throw new Error(`包内缺少资料 ${path}`);
  return assets.get(path);
}

const storageKey = 'shixu-local-v1';
let values = new Map();
let bridge;
let pendingWrite = Promise.resolve();
let cachedLaunchOptions = null;
let lastKeepScreenOn = false;

const storage = {
  getItem(key) {
    return values.has(key) ? values.get(key) : null;
  },
  setItem(key, value) {
    if (!bridge) {
      values.set(key, value);
      throw new Error('小工具存储暂不可用');
    }
    if (values.get(key) === value) return;
    values.set(key, value);
    pendingWrite = pendingWrite.then(async () => {
      const data = JSON.stringify(Object.fromEntries(values));
      const result = await bridge.setStorage({ key: storageKey, data });
      if (result?.errMsg !== 'setStorage:ok') throw new Error('小工具存储写入失败');
    }).catch(() => {
      window.dispatchEvent(new Event('shixu-storage-error'));
    });
  },
};

export const getStorage = () => storage;

function getXhs() {
  return typeof window !== 'undefined' ? window.xhs : undefined;
}

function getCurrentLaunchOptions() {
  const xhs = getXhs();
  if (!xhs) return null;
  if (!cachedLaunchOptions && xhs.launchOptions) {
    cachedLaunchOptions = xhs.launchOptions;
  }
  return xhs.launchOptions ?? cachedLaunchOptions;
}

async function getLaunchOptions() {
  const xhs = getXhs();
  if (xhs?.launchOptions) {
    cachedLaunchOptions = xhs.launchOptions;
    return cachedLaunchOptions;
  }
  try {
    const options = await xhs?.miniTool?.getLaunchOptions?.();
    cachedLaunchOptions = options ?? null;
    return cachedLaunchOptions;
  } catch {
    cachedLaunchOptions = null;
    return null;
  }
}

const clientVersion = (options) => Math.floor((Number(options?.miniToolEnv?.buildVersion) || 0) / 1000);

async function restoreStorage() {
  // Always resolve and cache launchOptions before any version gate or storage call can abort.
  const options = await getLaunchOptions();
  const tool = getXhs()?.miniTool;
  if (typeof tool?.getStorage !== 'function' || typeof tool.setStorage !== 'function') return;
  if (!(clientVersion(options) >= 9460)) return;

  const result = await tool.getStorage({ key: storageKey });
  if (result?.errMsg !== 'getStorage:ok') throw new Error('小工具存储读取失败');
  if (result.data == null || result.data === '') return { tool, restored: new Map() };

  const snapshot = JSON.parse(result.data);
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    throw new Error('无法读取原有学习记录');
  }
  return { tool, restored: new Map(Object.entries(snapshot).filter(([, value]) => typeof value === 'string')) };
}

export async function initializeStorage() {
  lastKeepScreenOn = false;
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(resolve, 1500);
  });
  try {
    const result = await Promise.race([restoreStorage(), timeout]);
    if (result) {
      values = result.restored;
      bridge = result.tool;
    }
  } catch {
    // Keep existing native data untouched when reading it fails.
  } finally {
    clearTimeout(timer);
  }
}

function applyWindowInfo(info) {
  const { safeArea, menuButtons = {}, windowHeight, windowWidth } = info ?? {};
  if (!safeArea || !Number.isFinite(safeArea.top)) return;
  const visible = (rect) => rect?.width > 0 && rect.height > 0 && Number.isFinite(rect.bottom);
  const buttons = visible(menuButtons.capsule)
    ? [menuButtons.capsule]
    : [menuButtons.back, menuButtons.me, menuButtons.share].filter(visible);
  const safeTop = Math.max(safeArea.top, 0);
  const top = Math.max(safeTop, ...buttons.map((button) => button.bottom));
  const rootEl = document.documentElement;
  const root = rootEl.style;
  root.setProperty('--shixu-container-top', `${top}px`);
  root.setProperty('--shixu-safe-top', `${safeTop}px`);

  const safeLeft = Number.isFinite(safeArea.left) ? Math.max(safeArea.left, 0) : 0;
  const safeRight = Number.isFinite(windowWidth) && Number.isFinite(safeArea.right)
    ? Math.max(windowWidth - safeArea.right, 0)
    : 0;
  if (Number.isFinite(windowHeight) && Number.isFinite(safeArea.bottom)) {
    root.setProperty('--shixu-container-bottom', `${Math.max(windowHeight - safeArea.bottom, 0)}px`);
  }
  if (Number.isFinite(windowWidth) && Number.isFinite(safeArea.left) && Number.isFinite(safeArea.right)) {
    root.setProperty('--shixu-container-left', `${safeLeft}px`);
    root.setProperty('--shixu-container-right', `${safeRight}px`);
  }

  const topButtons = buttons.filter((b) => Number.isFinite(b.top) && b.top >= safeTop - 4 && b.bottom > safeTop);
  if (topButtons.length > 0 && Number.isFinite(windowWidth)) {
    const leftButtons = topButtons.filter((b) => (b.left + b.width / 2) < windowWidth / 2);
    const rightButtons = topButtons.filter((b) => (b.left + b.width / 2) >= windowWidth / 2);
    const leftInset = leftButtons.length
      ? Math.max(safeLeft, ...leftButtons.map((b) => b.right + 8))
      : safeLeft;
    const rightInset = rightButtons.length
      ? Math.max(safeRight, ...rightButtons.map((b) => windowWidth - b.left + 8))
      : safeRight;
    const capsuleMinTop = Math.min(...topButtons.map((b) => b.top));
    const capsuleMaxBottom = Math.max(...topButtons.map((b) => b.bottom));
    const capsuleHeight = Math.max(36, Math.round((capsuleMaxBottom - safeTop) + Math.max(0, capsuleMinTop - safeTop)));
    const symInset = Math.max(leftInset, rightInset);

    root.setProperty('--shixu-capsule-height', `${capsuleHeight}px`);
    root.setProperty('--shixu-capsule-left', `${leftInset}px`);
    root.setProperty('--shixu-capsule-right', `${rightInset}px`);
    root.setProperty('--shixu-capsule-sym', `${symInset}px`);

    if ((windowWidth - leftInset - rightInset) >= 165) {
      rootEl.dataset.xhsCapsuleRow = '1';
    } else {
      delete rootEl.dataset.xhsCapsuleRow;
    }
  } else {
    delete rootEl.dataset.xhsCapsuleRow;
  }
}

export function observeContainerWindow() {
  applyWindowInfo(getXhs()?.launchOptions?.miniToolEnv?.windowInfo);
  const refresh = async () => {
    try {
      const tool = getXhs()?.miniTool;
      if (typeof tool?.getWindowInfo === 'function' && clientVersion(await getLaunchOptions()) >= 9490) {
        applyWindowInfo(await tool.getWindowInfo());
      }
    } catch {
      // The CSS environment insets remain available when window info is unavailable.
    }
  };
  requestAnimationFrame(refresh);
  window.addEventListener('resize', refresh);
}

const VALID_VOLUMES = ['modern', 'prc'];
const VALID_PANELS = ['detail', 'compare', 'exam'];
const VALID_HAPTICS = ['light', 'medium', 'heavy'];
const SNAPSHOT_STRIP_ORDER = ['questionId', 'setId', 'panel', 'event', 'vol'];
const MAX_SNAPSHOT_BYTES = 2048;

export function getMiniToolCapabilities() {
  const tool = getXhs()?.miniTool;
  const version = clientVersion(getCurrentLaunchOptions());
  return {
    keepScreenOn: version >= 9550 && typeof tool?.setKeepScreenOn === 'function',
    vibrate: version >= 9500 && typeof tool?.vibrateShort === 'function',
    share: version >= 9530 && typeof tool?.share === 'function',
    saveImage: typeof tool?.saveImageToPhotosAlbum === 'function',
    postNote: typeof tool?.postNote === 'function',
    comment: version >= 9490 && typeof tool?.interactionOpenApi === 'function' && typeof tool?.writeTempFile === 'function',
    location: version >= 9490 && typeof tool?.getLocation === 'function',
  };
}

function pickSnapshotFields(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const snapshot = {};
  if (VALID_VOLUMES.indexOf(raw.vol) !== -1) snapshot.vol = raw.vol;
  if (typeof raw.event === 'string' && raw.event.trim()) snapshot.event = raw.event.trim();
  if (VALID_PANELS.indexOf(raw.panel) !== -1) snapshot.panel = raw.panel;
  if (typeof raw.setId === 'string' && raw.setId.trim()) snapshot.setId = raw.setId.trim();
  if (typeof raw.questionId === 'string' && raw.questionId.trim()) snapshot.questionId = raw.questionId.trim();
  return Object.keys(snapshot).length > 0 ? snapshot : null;
}

function parseSnapshotCandidate(raw) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      return pickSnapshotFields(JSON.parse(trimmed));
    } catch {
      return null;
    }
  }
  return pickSnapshotFields(raw);
}

export function readInitialSnapshot() {
  const launchOptions = getCurrentLaunchOptions();
  if (!launchOptions || typeof launchOptions !== 'object') return null;
  const candidates = [
    launchOptions.miniToolSnapshotInfo,
    launchOptions.query?.miniToolSnapshotInfo,
    launchOptions.extra?.miniToolSnapshotInfo,
    launchOptions.miniToolEnv?.miniToolSnapshotInfo,
  ];
  for (let i = 0; i < candidates.length; i += 1) {
    const parsed = parseSnapshotCandidate(candidates[i]);
    if (parsed) return parsed;
  }
  return null;
}

function utf8ByteLength(str) {
  if (typeof TextEncoder === 'function') {
    return new TextEncoder().encode(str).length;
  }
  let bytes = 0;
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        i += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

export function buildSnapshotInfo(payload) {
  const candidate = pickSnapshotFields(payload);
  if (!candidate) return undefined;

  let json = JSON.stringify(candidate);
  if (utf8ByteLength(json) <= MAX_SNAPSHOT_BYTES) return json;

  for (let i = 0; i < SNAPSHOT_STRIP_ORDER.length; i += 1) {
    const key = SNAPSHOT_STRIP_ORDER[i];
    if (!Object.prototype.hasOwnProperty.call(candidate, key)) continue;
    delete candidate[key];
    if (Object.keys(candidate).length === 0) return undefined;
    json = JSON.stringify(candidate);
    if (utf8ByteLength(json) <= MAX_SNAPSHOT_BYTES) return json;
  }
  return undefined;
}

function extractErrCode(value) {
  const raw = value?.errCode ?? value?.code;
  if (raw === undefined || raw === null || raw === '') return undefined;
  const num = Number(raw);
  return Number.isFinite(num) && num !== 0 ? num : undefined;
}

function isErrorResponse(res) {
  if (!res || typeof res !== 'object') return false;
  if (extractErrCode(res) !== undefined) return true;
  if (typeof res.errMsg === 'string' && !/:ok$/i.test(res.errMsg.trim())) return true;
  return false;
}

function shareErrorMessage(errCode, { allowImageError = false } = {}) {
  if (allowImageError && errCode === 15501) return '图片处理失败，请重试';
  if (errCode === 15502) return '当前容器暂不支持或需全屏打开';
  if (errCode === 15503) return '今日分享次数已达上限，明天再试';
  return '分享未能完成，请稍后重试';
}

function failResult(message, errOrRes) {
  const errCode = extractErrCode(errOrRes);
  return errCode !== undefined ? { ok: false, message, errCode } : { ok: false, message };
}

async function resolveTempImagePath(tool, dataUrl) {
  if (typeof tool?.writeTempFile !== 'function') return dataUrl;
  try {
    const res = await tool.writeTempFile({ data: dataUrl });
    if (!isErrorResponse(res) && typeof res?.filePath === 'string' && res.filePath) {
      return res.filePath;
    }
  } catch {
    // Fall back to the data URI when writeTempFile fails for APIs that accept data URIs.
  }
  return dataUrl;
}

export async function setKeepScreenOn(enabled) {
  const next = Boolean(enabled);
  if (!getMiniToolCapabilities().keepScreenOn) return false;
  if (next === lastKeepScreenOn) return false;

  const prev = lastKeepScreenOn;
  lastKeepScreenOn = next;
  try {
    const res = await getXhs().miniTool.setKeepScreenOn({ keepScreenOn: next });
    if (isErrorResponse(res)) {
      if (lastKeepScreenOn === next) lastKeepScreenOn = prev;
      return false;
    }
    return true;
  } catch {
    if (lastKeepScreenOn === next) lastKeepScreenOn = prev;
    return false;
  }
}

export function triggerHaptic(type = 'light') {
  if (!getMiniToolCapabilities().vibrate) return;
  const level = VALID_HAPTICS.indexOf(type) !== -1 ? type : 'light';
  try {
    Promise.resolve(getXhs().miniTool.vibrateShort({ type: level })).catch(() => {});
  } catch {
    // Best-effort tactile feedback should never disrupt UI flows.
  }
}

export async function shareMiniToolCard() {
  if (!getMiniToolCapabilities().share) {
    return { ok: false, message: '当前容器暂不支持或需全屏打开' };
  }
  try {
    const res = await getXhs().miniTool.share({ type: 'card' });
    if (isErrorResponse(res)) {
      return failResult(shareErrorMessage(extractErrCode(res)), res);
    }
    return { ok: true };
  } catch (error) {
    return failResult(shareErrorMessage(extractErrCode(error)), error);
  }
}

export async function shareMiniToolImage(dataUrl) {
  if (!getMiniToolCapabilities().share) {
    return { ok: false, message: '当前容器暂不支持或需全屏打开' };
  }
  if (typeof dataUrl !== 'string' || !dataUrl) {
    return { ok: false, message: '图片处理失败，请重试' };
  }
  try {
    const tool = getXhs().miniTool;
    const imageResource = await resolveTempImagePath(tool, dataUrl);
    const res = await tool.share({ type: 'image', image_resource: imageResource });
    if (isErrorResponse(res)) {
      return failResult(shareErrorMessage(extractErrCode(res), { allowImageError: true }), res);
    }
    return { ok: true };
  } catch (error) {
    return failResult(shareErrorMessage(extractErrCode(error), { allowImageError: true }), error);
  }
}

export async function saveCardToAlbum(dataUrl) {
  if (!getMiniToolCapabilities().saveImage) {
    return { ok: false, message: '当前容器暂不支持保存到相册' };
  }
  if (typeof dataUrl !== 'string' || !dataUrl) {
    return { ok: false, message: '图片准备失败，请重试' };
  }
  try {
    const tool = getXhs().miniTool;
    const filePath = await resolveTempImagePath(tool, dataUrl);
    const res = await tool.saveImageToPhotosAlbum({ filePath });
    if (isErrorResponse(res)) {
      return failResult('保存失败，请检查相册权限后重试', res);
    }
    return { ok: true, message: '已保存到系统相册' };
  } catch (error) {
    return failResult('保存失败，请检查相册权限后重试', error);
  }
}

export async function postCardAsNote({ dataUrl, title, content } = {}) {
  if (!getMiniToolCapabilities().postNote) {
    return { ok: false, message: '当前容器暂不支持发布笔记' };
  }
  if (typeof dataUrl !== 'string' || !dataUrl) {
    return { ok: false, message: '图片准备失败，请重试' };
  }
  const safeTitle = typeof title === 'string' ? title.slice(0, 20) : '';
  const safeContent = typeof content === 'string' ? content.slice(0, 1000) : '';
  try {
    const tool = getXhs().miniTool;
    const url = await resolveTempImagePath(tool, dataUrl);
    const res = await tool.postNote({
      title: safeTitle,
      content: safeContent,
      pageType: 'photo_publish',
      mediaInfo: {
        image_resources: [{ url }],
      },
    });
    if (isErrorResponse(res)) {
      return failResult('未能打开发布页，请稍后重试', res);
    }
    return { ok: true, message: '已打开发布页' };
  } catch (error) {
    return failResult('未能打开发布页，请稍后重试', error);
  }
}

export async function commentWithCard({ dataUrl, content, snapshot } = {}) {
  if (!getMiniToolCapabilities().comment) {
    return { ok: false, message: '当前版本暂不支持评论区打卡' };
  }
  if (typeof dataUrl !== 'string' || !dataUrl) {
    return { ok: false, message: '图片准备失败，请重试' };
  }
  const tool = getXhs().miniTool;
  let filePath;
  try {
    const tempRes = await tool.writeTempFile({ data: dataUrl });
    if (!isErrorResponse(tempRes) && typeof tempRes?.filePath === 'string' && tempRes.filePath) {
      filePath = tempRes.filePath;
    }
  } catch {
    filePath = undefined;
  }
  if (!filePath || filePath.indexOf('data:') === 0) {
    return { ok: false, message: '图片准备失败，请重试' };
  }

  const snapshotStr = snapshot ? buildSnapshotInfo(snapshot) : undefined;
  try {
    const res = await tool.interactionOpenApi({
      payload: {
        action: 'post_comment',
        content: typeof content === 'string' ? content : '',
        media_bean: [{ media_type: 'image', cover_image_url: filePath }],
        ...(snapshotStr ? { miniToolSnapshotInfo: snapshotStr } : {}),
      },
      saveToAlbum: true,
    });
    if (isErrorResponse(res) || res?.routed === false) {
      const errCode = extractErrCode(res);
      return {
        ok: false,
        ...(typeof res?.routed === 'boolean' ? { routed: res.routed } : {}),
        ...(typeof res?.savedToAlbum === 'boolean' ? { savedToAlbum: res.savedToAlbum } : {}),
        message: '未能调起评论区，请稍后重试',
        ...(errCode !== undefined ? { errCode } : {}),
      };
    }
    const routed = typeof res?.routed === 'boolean' ? res.routed : true;
    const savedToAlbum = typeof res?.savedToAlbum === 'boolean' ? res.savedToAlbum : undefined;
    return {
      ok: true,
      routed,
      ...(savedToAlbum !== undefined ? { savedToAlbum } : {}),
      message: savedToAlbum === false ? '已唤起评论区（图片未同步到相册）' : '已唤起评论区',
    };
  } catch (error) {
    return failResult('未能调起评论区，请稍后重试', error);
  }
}

export async function requestLocation() {
  if (!getMiniToolCapabilities().location) {
    return { ok: false, message: '当前版本暂不支持定位功能' };
  }
  try {
    const res = await getXhs().miniTool.getLocation({ type: 'gcj02' });
    if (isErrorResponse(res) || !Number.isFinite(res?.latitude) || !Number.isFinite(res?.longitude)) {
      return failResult('未能获取当前位置，请检查定位权限后重试', res);
    }
    return { ok: true, latitude: res.latitude, longitude: res.longitude };
  } catch (error) {
    return failResult('未能获取当前位置，请检查定位权限后重试', error);
  }
}
