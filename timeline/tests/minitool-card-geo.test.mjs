import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  findNearestEvents,
  formatDistanceKm,
  haversineKm,
} from '../src/minitool/nearby.js';
import {
  buildCardMeta,
  renderStudyCard,
  wrapTextLines,
} from '../src/minitool/share-card.js';

const modernData = JSON.parse(
  readFileSync(new URL('../public/data/history.json', import.meta.url), 'utf8'),
);
const prcData = JSON.parse(
  readFileSync(new URL('../public/data/history-prc.json', import.meta.url), 'utf8'),
);
const allEvents = [...modernData.events, ...prcData.events];

test('haversineKm computes expected distances and handles 0 and invalid inputs', () => {
  assert.equal(haversineKm(0, 0, 0, 0), 0);
  // Guangzhou (23.1291, 113.2644) to Sanyuanli dataset point (23.125178, 113.280637) ~ 1.7 km
  const gzDist = haversineKm(23.1291, 113.2644, 23.125178, 113.280637);
  assert.ok(gzDist > 1.2 && gzDist < 2.2, `unexpected Guangzhou distance: ${gzDist}`);

  // Beijing to Shanghai ~ 1068 km
  const bjSh = haversineKm(39.9042, 116.4074, 31.2304, 121.4737);
  assert.ok(bjSh > 1040 && bjSh < 1100, `unexpected BJ-SH distance: ${bjSh}`);

  assert.ok(Number.isNaN(haversineKm(NaN, 113, 23, 113)));
});

test('formatDistanceKm formats sub-km, 1-10 km, and >= 10 km thresholds accurately', () => {
  assert.equal(formatDistanceKm(0.02), '约 100 米');
  assert.equal(formatDistanceKm(0.43), '约 450 米');
  assert.equal(formatDistanceKm(0.99), '约 1000 米');
  assert.equal(formatDistanceKm(1.0), '约 1.0 公里');
  assert.equal(formatDistanceKm(1.72), '约 1.7 公里');
  assert.equal(formatDistanceKm(9.94), '约 9.9 公里');
  assert.equal(formatDistanceKm(10.4), '约 10 公里');
  assert.equal(formatDistanceKm(128.6), '约 129 公里');
});

test('findNearestEvents finds Guangzhou & Beijing events from real history datasets and skips invalid coordinates', () => {
  const gzMatches = findNearestEvents(allEvents, { latitude: 23.1291, longitude: 113.2644 }, { limit: 3 });
  assert.equal(gzMatches.length, 3);
  assert.ok(gzMatches.every((m) => m.event.location.includes('广州')));
  assert.ok(gzMatches.some((m) => m.event.title.includes('广州三元里人民的抗英斗争')));
  assert.ok(gzMatches[0].distanceKm <= gzMatches[1].distanceKm);
  assert.ok(gzMatches[1].distanceKm <= gzMatches[2].distanceKm);
  assert.match(gzMatches[0].distanceLabel, /^约 .* 公里$/);

  const bjMatches = findNearestEvents(allEvents, { latitude: 39.904989, longitude: 116.405285 }, { limit: 3 });
  assert.equal(bjMatches.length, 3);
  assert.ok(bjMatches.every((m) => m.event.location.includes('北京')));
  assert.equal(bjMatches[0].distanceLabel, '约 100 米');
});

test('findNearestEvents preserves valid 0-coordinates and safely skips malformed entries', () => {
  const sample = [
    { id: 'bad-null', title: '无坐标', coordinates: null },
    { id: 'bad-short', title: '缺纬度', coordinates: [113.2] },
    { id: 'bad-str', title: '字符串坐标', coordinates: ['113.2', '23.1'] },
    { id: 'bad-nan', title: 'NaN坐标', coordinates: [NaN, 23.1] },
    { id: 'zero-island', title: '零度原点', coordinates: [0, 0] },
    { id: 'far', title: '远点', coordinates: [10, 10] },
  ];

  const fromZero = findNearestEvents(sample, { latitude: 0, longitude: 0 }, { limit: 5 });
  assert.equal(fromZero.length, 2);
  assert.equal(fromZero[0].event.id, 'zero-island');
  assert.equal(fromZero[0].distanceKm, 0);
  assert.equal(fromZero[0].distanceLabel, '约 100 米');
  assert.equal(fromZero[1].event.id, 'far');

  assert.deepEqual(findNearestEvents(sample, { latitude: NaN, longitude: 0 }), []);
  assert.deepEqual(findNearestEvents(null, { latitude: 0, longitude: 0 }), []);
});

test('wrapTextLines wraps Chinese characters accurately and truncates overflow with ellipsis', () => {
  const monoMeasure = (str) => Array.from(str).length * 20;

  const exact = wrapTextLines(monoMeasure, '广州三元里抗英', 80, 3);
  assert.deepEqual(exact, ['广州三元', '里抗英']);

  const truncated = wrapTextLines(monoMeasure, '一二三四五六七八九十甲乙丙', 80, 2);
  assert.equal(truncated.length, 2);
  assert.equal(truncated[0], '一二三四');
  assert.equal(truncated[1], '五六七…');
  assert.ok(monoMeasure(truncated[1]) <= 80);

  const multiline = wrapTextLines(monoMeasure, '第一行\n第二行内容超长需要截断处理', 80, 2);
  assert.equal(multiline.length, 2);
  assert.equal(multiline[0], '第一行');
  assert.ok(multiline[1].endsWith('…'));
  assert.ok(monoMeasure(multiline[1]) <= 80);

  assert.deepEqual(wrapTextLines(monoMeasure, '', 100, 2), []);
});

test('buildCardMeta generates bounded title/content and valid snapshots for node, compare, and exam', () => {
  const nodeMeta = buildCardMeta({
    kind: 'node',
    event: {
      id: 'e-2',
      year: 1841,
      dateLabel: '1841年',
      title: '广州三元里人民的抗英斗争与近代反侵略开端超长标题测试',
      location: '广州市',
      headline: '人民自发的反侵略斗争',
      summary: '中国近代史上中国人民第一次大规模的反侵略武装斗争。',
    },
    volumeId: 'modern',
    chapterTitle: '反侵略斗争',
    masteryLevel: 'known',
  });
  assert.ok(Array.from(nodeMeta.defaultTitle).length <= 20);
  assert.ok(Array.from(nodeMeta.defaultContent).length <= 1000);
  assert.deepEqual(nodeMeta.snapshot, { vol: 'modern', panel: 'detail', event: 'e-2' });

  const compareMeta = buildCardMeta({
    kind: 'compare',
    set: {
      id: 'three-resolutions',
      scope: 'prc',
      title: '中国共产党三个历史决议专题全览与对比速记',
      subtitle: '1945、1981、2021 三个历史决议',
    },
    items: [
      { cue: '1945 · 第一个历史决议', title: '六届七中全会', diff: '为七大统一全党思想。' },
      { cue: '1981 · 第二个历史决议', title: '十一届六中全会', diff: '完成指导思想拨乱反正。' },
    ],
  });
  assert.ok(Array.from(compareMeta.defaultTitle).length <= 20);
  assert.ok(Array.from(compareMeta.defaultContent).length <= 1000);
  assert.deepEqual(compareMeta.snapshot, { vol: 'prc', panel: 'compare', setId: 'three-resolutions' });

  const examMeta = buildCardMeta({
    kind: 'exam',
    stats: { practiced: 24, total: 60, firstRate: 83.4, dueCount: 5 },
    masteryCounts: { known: 30, fuzzy: 12, forgot: 4, totalEvents: 136 },
  });
  assert.ok(Array.from(examMeta.defaultTitle).length <= 20);
  assert.ok(Array.from(examMeta.defaultContent).length <= 1000);
  assert.match(examMeta.defaultContent, /83%/);
  assert.deepEqual(examMeta.snapshot, { vol: 'modern', panel: 'exam' });
});

test('renderStudyCard renders 900x1200 PNG dataUrl for all 3 card variants in light and dark themes', () => {
  const prevDoc = globalThis.document;
  const drawnTexts = [];
  const noop = () => {};
  const mockCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save: noop,
    restore: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arcTo: noop,
    arc: noop,
    fill: noop,
    stroke: noop,
    clip: noop,
    fillRect: noop,
    measureText: (txt) => ({ width: Array.from(String(txt || '')).length * 14 }),
    fillText: (txt) => { drawnTexts.push(String(txt)); },
  };
  const mockCanvas = {
    width: 0,
    height: 0,
    getContext: (type) => (type === '2d' ? mockCtx : null),
    toDataURL: (mime) => `data:${mime};base64,MOCKPNG`,
  };
  globalThis.document = {
    createElement: (tag) => (tag === 'canvas' ? mockCanvas : null),
  };

  try {
    const nodeCard = renderStudyCard(
      {
        kind: 'node',
        event: {
          id: 'e-2',
          year: 1841,
          dateLabel: '1841年',
          title: '广州三元里人民的抗英斗争',
          location: '广州市',
          headline: '人民自发的反侵略斗争',
          summary: '中国近代史上中国人民第一次大规模的反侵略武装斗争。',
        },
        volumeId: 'modern',
        chapterTitle: '反侵略斗争',
        masteryLevel: 'known',
      },
      { theme: 'light' },
    );
    assert.equal(nodeCard.width, 900);
    assert.equal(nodeCard.height, 1200);
    assert.equal(nodeCard.dataUrl, 'data:image/png;base64,MOCKPNG');
    assert.ok(drawnTexts.some((t) => t.includes('史序 · 中国近现代史时间轴')));
    assert.ok(drawnTexts.some((t) => t.includes('在小红书「史序」小工具查看动态地图讲解')));

    const compareCard = renderStudyCard(
      {
        kind: 'compare',
        set: { id: 'road-army', title: '道路探索与建军四关键', subtitle: '高频考点对比' },
        items: [
          { cue: '1927.8.1 · 南昌起义', title: '南昌起义', diff: '打响武装反抗第一枪。' },
          { cue: '1927.8.7 · 八七会议', title: '八七会议', diff: '确定土地革命和武装起义方针。' },
        ],
      },
      { theme: 'dark' },
    );
    assert.equal(compareCard.width, 900);
    assert.equal(compareCard.height, 1200);
    assert.equal(compareCard.snapshot.panel, 'compare');

    const examCard = renderStudyCard(
      {
        kind: 'exam',
        stats: { practiced: 15, total: 50, firstRate: 80, dueCount: 3 },
        masteryCounts: { known: 20, fuzzy: 10, forgot: 5, totalEvents: 136 },
      },
      { theme: 'dark' },
    );
    assert.equal(examCard.width, 900);
    assert.equal(examCard.height, 1200);
    assert.equal(examCard.snapshot.panel, 'exam');
  } finally {
    globalThis.document = prevDoc;
  }
});
