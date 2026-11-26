import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

// Allow Node to import Vite's bare & named JSON imports in src/minitool/platform.js cleanly.
registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('.json')) {
      const data = JSON.parse(readFileSync(fileURLToPath(url), 'utf8'));
      const named = data && typeof data === 'object' && !Array.isArray(data)
        ? Object.keys(data)
            .filter((k) => /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k))
            .map((k) => `export const ${k} = _data[${JSON.stringify(k)}];`)
            .join('\n')
        : '';
      return {
        format: 'module',
        source: `const _data = ${JSON.stringify(data)};\nexport default _data;\n${named}\n`,
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});

if (typeof globalThis.window === 'undefined') {
  globalThis.window = {
    dispatchEvent() {},
    addEventListener() {},
  };
}
if (typeof globalThis.Event === 'undefined') {
  globalThis.Event = class Event {
    constructor(type) {
      this.type = type;
    }
  };
}

const web = await import('../src/platform.js');
const minitool = await import('../src/minitool/platform.js');

async function resetMockXhs(xhs, { initialize = false } = {}) {
  globalThis.window.xhs = xhs;
  if (initialize) {
    await minitool.initializeStorage();
  }
}

function makeFullTool(overrides = {}) {
  return {
    getStorage: async () => ({ errMsg: 'getStorage:ok', data: null }),
    setStorage: async () => ({ errMsg: 'setStorage:ok' }),
    setKeepScreenOn: async () => ({ errMsg: 'setKeepScreenOn:ok' }),
    vibrateShort: async () => ({ errMsg: 'vibrateShort:ok' }),
    share: async () => ({ errMsg: 'share:ok' }),
    writeTempFile: async () => ({ errMsg: 'writeTempFile:ok', filePath: 'xhs://tmp/card.png' }),
    saveImageToPhotosAlbum: async () => ({ errMsg: 'saveImageToPhotosAlbum:ok' }),
    postNote: async () => ({ errMsg: 'postNote:ok' }),
    interactionOpenApi: async () => ({ errMsg: 'interactionOpenApi:ok', routed: true, savedToAlbum: true }),
    getLocation: async () => ({ errMsg: 'getLocation:ok', latitude: 23.1291, longitude: 113.2644 }),
    ...overrides,
  };
}

test('web platform.js preserves existing exports and provides safe no-op bridge exports', async () => {
  assert.equal(web.isMiniTool, false);
  assert.equal(web.getPackagedCues('modern'), null);
  assert.equal(typeof web.getStorage, 'function');
  assert.equal(typeof web.loadJson, 'function');

  assert.deepEqual(web.getMiniToolCapabilities(), {
    keepScreenOn: false,
    vibrate: false,
    share: false,
    saveImage: false,
    postNote: false,
    comment: false,
    location: false,
  });
  assert.equal(web.readInitialSnapshot(), null);
  assert.equal(web.buildSnapshotInfo({ vol: 'modern', event: 'e-1' }), undefined);
  assert.equal(await web.setKeepScreenOn(true), false);
  assert.doesNotThrow(() => web.triggerHaptic('medium'));

  assert.deepEqual(await web.shareMiniToolCard(), { ok: false, reason: 'unsupported' });
  assert.deepEqual(await web.shareMiniToolImage('data:image/png;base64,AA=='), { ok: false, reason: 'unsupported' });
  assert.deepEqual(await web.saveCardToAlbum('data:image/png;base64,AA=='), { ok: false, reason: 'unsupported' });
  assert.deepEqual(await web.postCardAsNote({ dataUrl: 'data:image/png;base64,AA==', title: 't', content: 'c' }), {
    ok: false,
    reason: 'unsupported',
  });
  assert.deepEqual(await web.commentWithCard({ dataUrl: 'data:image/png;base64,AA==', content: 'c' }), {
    ok: false,
    reason: 'unsupported',
  });
  const loc = await web.requestLocation();
  assert.equal(loc.ok, false);
  assert.equal(loc.reason, 'unsupported');
});

test('minitool getMiniToolCapabilities enforces exact clientVersion thresholds and method checks', async () => {
  const fullTool = makeFullTool();

  await resetMockXhs({ launchOptions: { miniToolEnv: { buildVersion: 9489999 } }, miniTool: fullTool }, { initialize: true });
  assert.deepEqual(minitool.getMiniToolCapabilities(), {
    keepScreenOn: false,
    vibrate: false,
    share: false,
    saveImage: true,
    postNote: true,
    comment: false,
    location: false,
  });

  await resetMockXhs({ launchOptions: { miniToolEnv: { buildVersion: 9490000 } }, miniTool: fullTool });
  assert.deepEqual(minitool.getMiniToolCapabilities(), {
    keepScreenOn: false,
    vibrate: false,
    share: false,
    saveImage: true,
    postNote: true,
    comment: true,
    location: true,
  });

  await resetMockXhs({ launchOptions: { miniToolEnv: { buildVersion: 9500000 } }, miniTool: fullTool });
  assert.deepEqual(minitool.getMiniToolCapabilities(), {
    keepScreenOn: false,
    vibrate: true,
    share: false,
    saveImage: true,
    postNote: true,
    comment: true,
    location: true,
  });

  await resetMockXhs({ launchOptions: { miniToolEnv: { buildVersion: 9530000 } }, miniTool: fullTool });
  assert.deepEqual(minitool.getMiniToolCapabilities(), {
    keepScreenOn: false,
    vibrate: true,
    share: true,
    saveImage: true,
    postNote: true,
    comment: true,
    location: true,
  });

  await resetMockXhs({ launchOptions: { miniToolEnv: { buildVersion: 9550001 } }, miniTool: fullTool });
  assert.deepEqual(minitool.getMiniToolCapabilities(), {
    keepScreenOn: true,
    vibrate: true,
    share: true,
    saveImage: true,
    postNote: true,
    comment: true,
    location: true,
  });

  // comment requires writeTempFile in addition to interactionOpenApi
  await resetMockXhs({
    launchOptions: { miniToolEnv: { buildVersion: 9550001 } },
    miniTool: makeFullTool({ writeTempFile: undefined }),
  });
  assert.equal(minitool.getMiniToolCapabilities().comment, false);
});

test('initializeStorage caches async launchOptions before storage version gate or storage failure', async () => {
  // Case 1: version < 9460 (aborts storage restore) still resolves launchOptions for capabilities & snapshot
  await resetMockXhs({
    miniTool: makeFullTool({
      getLaunchOptions: async () => ({
        miniToolEnv: { buildVersion: 9450001 },
        miniToolSnapshotInfo: JSON.stringify({ vol: 'prc', event: 'prc-m-8', panel: 'detail' }),
      }),
      getStorage: async () => {
        throw new Error('should not be called below 9460');
      },
    }),
  }, { initialize: true });

  assert.deepEqual(minitool.getMiniToolCapabilities(), {
    keepScreenOn: false,
    vibrate: false,
    share: false,
    saveImage: true,
    postNote: true,
    comment: false,
    location: false,
  });
  assert.deepEqual(minitool.readInitialSnapshot(), { vol: 'prc', event: 'prc-m-8', panel: 'detail' });

  // Case 2: getStorage throws an error, yet launchOptions was already cached
  await resetMockXhs({
    miniTool: makeFullTool({
      getLaunchOptions: async () => ({
        miniToolEnv: { buildVersion: 9550002 },
        query: { miniToolSnapshotInfo: { vol: 'modern', event: 'e-27', panel: 'exam', questionId: '2022-10' } },
      }),
      getStorage: async () => ({ errMsg: 'getStorage:fail disk error' }),
    }),
  }, { initialize: true });

  assert.equal(minitool.getMiniToolCapabilities().keepScreenOn, true);
  assert.deepEqual(minitool.readInitialSnapshot(), {
    vol: 'modern',
    event: 'e-27',
    panel: 'exam',
    questionId: '2022-10',
  });
});

test('readInitialSnapshot parses strings/objects across all 4 slots and filters invalid data', async () => {
  await resetMockXhs({
    launchOptions: {
      miniToolSnapshotInfo: '{bad-json',
      query: { miniToolSnapshotInfo: JSON.stringify(['not', 'an', 'object']) },
      extra: {
        miniToolSnapshotInfo: JSON.stringify({
          vol: 'invalid-vol',
          event: 'land-75',
          panel: 'compare',
          setId: 'set-3',
          unknown: 'drop-me',
        }),
      },
    },
  });
  assert.deepEqual(minitool.readInitialSnapshot(), {
    event: 'land-75',
    panel: 'compare',
    setId: 'set-3',
  });

  await resetMockXhs({
    launchOptions: {
      miniToolEnv: {
        miniToolSnapshotInfo: { vol: 'prc', panel: 'bogus', event: '   ' },
      },
    },
  });
  assert.deepEqual(minitool.readInitialSnapshot(), { vol: 'prc' });

  await resetMockXhs(undefined);
  assert.equal(minitool.readInitialSnapshot(), null);
});

test('buildSnapshotInfo enforces whitelist, <= 2048 UTF-8 bytes, progressive stripping, and TextEncoder fallback', () => {
  const compact = minitool.buildSnapshotInfo({
    vol: 'modern',
    event: 'e-27',
    panel: 'compare',
    setId: 'set-1',
    questionId: 'q-9',
    secret: 'should-not-leak',
  });
  assert.equal(compact, '{"vol":"modern","event":"e-27","panel":"compare","setId":"set-1","questionId":"q-9"}');
  assert.equal(Buffer.byteLength(compact, 'utf8') <= 2048, true);

  // Oversized optional fields get progressively stripped
  const stripped = minitool.buildSnapshotInfo({
    vol: 'modern',
    event: 'e-27',
    panel: 'exam',
    setId: 's'.repeat(1200),
    questionId: 'q'.repeat(1200),
  });
  assert.ok(stripped);
  assert.equal(Buffer.byteLength(stripped, 'utf8') <= 2048, true);
  assert.deepEqual(JSON.parse(stripped), {
    vol: 'modern',
    event: 'e-27',
    panel: 'exam',
    setId: 's'.repeat(1200),
  });

  // Multi-byte UTF-8 overflow (Chinese chars = 3 bytes each)
  const overUtf8 = minitool.buildSnapshotInfo({
    event: '史'.repeat(700),
  });
  assert.equal(overUtf8, undefined);

  // Fallback UTF-8 measurement when TextEncoder is unavailable
  const OriginalTextEncoder = globalThis.TextEncoder;
  try {
    globalThis.TextEncoder = undefined;
    assert.equal(minitool.buildSnapshotInfo({ event: '史'.repeat(700) }), undefined);
    const okUtf8 = minitool.buildSnapshotInfo({ vol: 'prc', event: '史'.repeat(600) });
    assert.ok(okUtf8);
    assert.equal(Buffer.byteLength(okUtf8, 'utf8') <= 2048, true);
  } finally {
    globalThis.TextEncoder = OriginalTextEncoder;
  }
});

test('setKeepScreenOn deduplicates state transitions and recovers cleanly on error', async () => {
  const calls = [];
  await resetMockXhs({
    launchOptions: { miniToolEnv: { buildVersion: 9550000 } },
    miniTool: makeFullTool({
      setKeepScreenOn: async (arg) => {
        calls.push(arg);
        if (calls.length === 2) throw new Error('bridge fail');
        return { errMsg: 'setKeepScreenOn:ok' };
      },
    }),
  }, { initialize: true });

  // Initial state is false -> calling false is a no-op
  assert.equal(await minitool.setKeepScreenOn(false), false);
  assert.equal(calls.length, 0);

  // Transition false -> true succeeds
  assert.equal(await minitool.setKeepScreenOn(true), true);
  assert.deepEqual(calls, [{ keepScreenOn: true }]);

  // Repeated true is deduped
  assert.equal(await minitool.setKeepScreenOn(true), false);
  assert.equal(calls.length, 1);

  // Transition true -> false fails on 2nd bridge call and reverts lastKeepScreenOn back to true
  assert.equal(await minitool.setKeepScreenOn(false), false);
  assert.equal(calls.length, 2);

  // Retrying false now invokes the bridge again because state stayed true
  assert.equal(await minitool.setKeepScreenOn(false), true);
  assert.deepEqual(calls, [{ keepScreenOn: true }, { keepScreenOn: false }, { keepScreenOn: false }]);
});

test('triggerHaptic validates type, gates on 9.50+, and swallows sync/async errors', async () => {
  const calls = [];
  await resetMockXhs({
    launchOptions: { miniToolEnv: { buildVersion: 9490000 } },
    miniTool: makeFullTool({ vibrateShort: (arg) => calls.push(arg) }),
  });
  minitool.triggerHaptic('heavy');
  assert.equal(calls.length, 0);

  await resetMockXhs({
    launchOptions: { miniToolEnv: { buildVersion: 9500000 } },
    miniTool: makeFullTool({
      vibrateShort: (arg) => {
        calls.push(arg);
        if (calls.length === 2) return Promise.reject(new Error('async fail'));
        if (calls.length === 3) throw new Error('sync fail');
      },
    }),
  });
  minitool.triggerHaptic('medium');
  minitool.triggerHaptic('invalid-type');
  minitool.triggerHaptic('heavy');
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(calls, [{ type: 'medium' }, { type: 'light' }, { type: 'heavy' }]);
});

test('shareMiniToolCard and shareMiniToolImage handle temp files and map XHS error codes', async () => {
  const shareCalls = [];
  let shareBehavior = async () => ({ errMsg: 'share:ok' });
  let writeTempBehavior = async () => ({ errMsg: 'writeTempFile:ok', filePath: 'xhs://tmp/share.png' });

  await resetMockXhs({
    launchOptions: { miniToolEnv: { buildVersion: 9530000 } },
    miniTool: makeFullTool({
      writeTempFile: (arg) => writeTempBehavior(arg),
      share: (arg) => {
        shareCalls.push(arg);
        return shareBehavior(arg);
      },
    }),
  });

  assert.deepEqual(await minitool.shareMiniToolCard(), { ok: true });
  assert.deepEqual(shareCalls[0], { type: 'card' });

  shareBehavior = async () => {
    const err = { errCode: 15502, errMsg: 'share:fail' };
    throw err;
  };
  assert.deepEqual(await minitool.shareMiniToolCard(), {
    ok: false,
    message: '当前容器暂不支持或需全屏打开',
    errCode: 15502,
  });

  shareBehavior = async () => ({ errCode: 15503, errMsg: 'share:fail' });
  assert.deepEqual(await minitool.shareMiniToolCard(), {
    ok: false,
    message: '今日分享次数已达上限，明天再试',
    errCode: 15503,
  });

  shareBehavior = async () => ({ errMsg: 'share:ok' });
  assert.deepEqual(await minitool.shareMiniToolImage('data:image/png;base64,AAAA'), { ok: true });
  assert.deepEqual(shareCalls[3], { type: 'image', image_resource: 'xhs://tmp/share.png' });

  // Fallback to dataUrl when writeTempFile fails
  writeTempBehavior = async () => {
    throw new Error('tmp write failed');
  };
  assert.deepEqual(await minitool.shareMiniToolImage('data:image/png;base64,BBBB'), { ok: true });
  assert.deepEqual(shareCalls[4], { type: 'image', image_resource: 'data:image/png;base64,BBBB' });

  shareBehavior = async () => ({ errCode: 15501, errMsg: 'share:fail' });
  assert.deepEqual(await minitool.shareMiniToolImage('data:image/png;base64,CCCC'), {
    ok: false,
    message: '图片处理失败，请重试',
    errCode: 15501,
  });
});

test('saveCardToAlbum and postCardAsNote pass temp filePath and enforce text limits', async () => {
  const albumCalls = [];
  const noteCalls = [];

  await resetMockXhs({
    launchOptions: { miniToolEnv: { buildVersion: 9480000 } },
    miniTool: makeFullTool({
      writeTempFile: async () => ({ errMsg: 'writeTempFile:ok', filePath: 'xhs://tmp/card-1.png' }),
      saveImageToPhotosAlbum: async (arg) => {
        albumCalls.push(arg);
        return { errMsg: 'saveImageToPhotosAlbum:ok' };
      },
      postNote: async (arg) => {
        noteCalls.push(arg);
        return { errMsg: 'postNote:ok' };
      },
    }),
  });

  assert.deepEqual(await minitool.saveCardToAlbum('data:image/png;base64,AA=='), {
    ok: true,
    message: '已保存到系统相册',
  });
  assert.deepEqual(albumCalls, [{ filePath: 'xhs://tmp/card-1.png' }]);

  const longTitle = '标'.repeat(30);
  const longContent = '文'.repeat(1200);
  const noteRes = await minitool.postCardAsNote({
    dataUrl: 'data:image/png;base64,AA==',
    title: longTitle,
    content: longContent,
  });
  assert.equal(noteRes.ok, true);
  assert.equal(noteCalls.length, 1);
  assert.equal(noteCalls[0].title.length, 20);
  assert.equal(noteCalls[0].content.length, 1000);
  assert.equal(noteCalls[0].pageType, 'photo_publish');
  assert.deepEqual(noteCalls[0].mediaInfo, { image_resources: [{ url: 'xhs://tmp/card-1.png' }] });
});

test('commentWithCard strictly requires temp fileHandle (never data URI) and forwards snapshot', async () => {
  const openApiCalls = [];
  let writeTempBehavior = async () => {
    throw new Error('disk full');
  };

  await resetMockXhs({
    launchOptions: { miniToolEnv: { buildVersion: 9490000 } },
    miniTool: makeFullTool({
      writeTempFile: (arg) => writeTempBehavior(arg),
      interactionOpenApi: async (arg) => {
        openApiCalls.push(arg);
        return { errMsg: 'interactionOpenApi:ok', routed: true, savedToAlbum: true };
      },
    }),
  });

  // Fail when writeTempFile fails; interactionOpenApi MUST NOT be called
  assert.deepEqual(
    await minitool.commentWithCard({
      dataUrl: 'data:image/png;base64,AA==',
      content: '打卡',
      snapshot: { vol: 'modern', event: 'e-27', panel: 'detail' },
    }),
    { ok: false, message: '图片准备失败，请重试' },
  );
  assert.equal(openApiCalls.length, 0);

  // Fail if writeTempFile returns a data: URI
  writeTempBehavior = async () => ({ errMsg: 'writeTempFile:ok', filePath: 'data:image/png;base64,AA==' });
  assert.deepEqual(
    await minitool.commentWithCard({
      dataUrl: 'data:image/png;base64,AA==',
      content: '打卡',
    }),
    { ok: false, message: '图片准备失败，请重试' },
  );
  assert.equal(openApiCalls.length, 0);

  // Succeed when writeTempFile returns a container file path
  writeTempBehavior = async () => ({ errMsg: 'writeTempFile:ok', filePath: 'xhs://tmp/comment-1.png' });
  const res = await minitool.commentWithCard({
    dataUrl: 'data:image/png;base64,AA==',
    content: '一起复习！',
    snapshot: { vol: 'modern', event: 'e-27', panel: 'detail' },
  });
  assert.equal(res.ok, true);
  assert.equal(res.routed, true);
  assert.equal(res.savedToAlbum, true);
  assert.equal(openApiCalls.length, 1);
  assert.equal(openApiCalls[0].saveToAlbum, true);
  assert.equal(openApiCalls[0].payload.action, 'post_comment');
  assert.equal(openApiCalls[0].payload.content, '一起复习！');
  assert.deepEqual(openApiCalls[0].payload.media_bean, [
    { media_type: 'image', cover_image_url: 'xhs://tmp/comment-1.png' },
  ]);
  assert.equal(
    openApiCalls[0].payload.miniToolSnapshotInfo,
    '{"vol":"modern","event":"e-27","panel":"detail"}',
  );
});

test('requestLocation enforces 9.49+, accepts 0 coordinates, rejects non-finite, and never logs coordinates', async () => {
  const locationCalls = [];
  let locResult = { errMsg: 'getLocation:ok', latitude: 0, longitude: 0 };

  const logged = [];
  const origLog = console.log;
  console.log = (...args) => logged.push(args.join(' '));

  try {
    await resetMockXhs({
      launchOptions: { miniToolEnv: { buildVersion: 9480000 } },
      miniTool: makeFullTool({
        getLocation: async (arg) => {
          locationCalls.push(arg);
          return locResult;
        },
      }),
    });
    const tooOld = await minitool.requestLocation();
    assert.equal(tooOld.ok, false);
    assert.equal(locationCalls.length, 0);

    await resetMockXhs({
      launchOptions: { miniToolEnv: { buildVersion: 9490000 } },
      miniTool: makeFullTool({
        getLocation: async (arg) => {
          locationCalls.push(arg);
          return locResult;
        },
      }),
    });
    const zeroCoords = await minitool.requestLocation();
    assert.deepEqual(zeroCoords, { ok: true, latitude: 0, longitude: 0 });
    assert.deepEqual(locationCalls, [{ type: 'gcj02' }]);

    locResult = { errMsg: 'getLocation:ok', latitude: 23.1291, longitude: NaN };
    const invalidCoords = await minitool.requestLocation();
    assert.equal(invalidCoords.ok, false);

    assert.equal(logged.length, 0);
  } finally {
    console.log = origLog;
  }
});
