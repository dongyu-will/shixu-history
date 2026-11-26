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

async function getLaunchOptions() {
  const xhs = window.xhs;
  return xhs?.launchOptions ?? await xhs?.miniTool?.getLaunchOptions?.();
}

const clientVersion = (options) => Math.floor(Number(options?.miniToolEnv?.buildVersion) / 1000);

async function restoreStorage() {
  const tool = window.xhs?.miniTool;
  if (typeof tool?.getStorage !== 'function' || typeof tool.setStorage !== 'function') return;
  if (!(clientVersion(await getLaunchOptions()) >= 9460)) return;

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
  const top = Math.max(safeArea.top, 0, ...buttons.map((button) => button.bottom));
  const root = document.documentElement.style;
  root.setProperty('--shixu-container-top', `${top}px`);
  if (Number.isFinite(windowHeight) && Number.isFinite(safeArea.bottom)) {
    root.setProperty('--shixu-container-bottom', `${Math.max(windowHeight - safeArea.bottom, 0)}px`);
  }
  if (Number.isFinite(windowWidth) && Number.isFinite(safeArea.left) && Number.isFinite(safeArea.right)) {
    root.setProperty('--shixu-container-left', `${Math.max(safeArea.left, 0)}px`);
    root.setProperty('--shixu-container-right', `${Math.max(windowWidth - safeArea.right, 0)}px`);
  }
}

export function observeContainerWindow() {
  applyWindowInfo(window.xhs?.launchOptions?.miniToolEnv?.windowInfo);
  const refresh = async () => {
    try {
      const tool = window.xhs?.miniTool;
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
