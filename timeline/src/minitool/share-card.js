const CARD_WIDTH = 900;
const CARD_HEIGHT = 1200;

const SANS_FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
const SERIF_FONT = '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", "PingFang SC", serif';

const PALETTES = {
  light: {
    bg: '#F4EFE4',
    surface: '#FCF9F2',
    border: '#D5CBB8',
    innerBorder: '#E6DEC9',
    ink: '#152C4B',
    muted: '#3F5671',
    subtle: '#64768C',
    accent: '#A93228',
    accentSoft: '#F6E6E3',
    tagBg: '#EDF2F8',
    tagInk: '#214A7A',
    known: '#2C7A5B',
    fuzzy: '#B97C24',
    forgot: '#A93228',
    unrated: '#D9E2EC',
  },
  dark: {
    bg: '#091322',
    surface: '#112036',
    border: '#2B405D',
    innerBorder: '#1E324D',
    ink: '#EEF4FF',
    muted: '#C0CFE3',
    subtle: '#8EA4C0',
    accent: '#FFB5A4',
    accentSoft: '#2E222A',
    tagBg: '#192D49',
    tagInk: '#AECBF0',
    known: '#59B88E',
    fuzzy: '#E6B25E',
    forgot: '#FFB5A4',
    unrated: '#263A55',
  },
};

const MASTERY_LABELS = {
  known: '已掌握',
  fuzzy: '有印象',
  forgot: '需巩固',
};

function truncateChars(input, maxChars) {
  const text = String(input || '').trim();
  const chars = Array.from(text);
  if (chars.length <= maxChars) return text;
  if (maxChars <= 1) return chars.slice(0, Math.max(0, maxChars)).join('');
  return `${chars.slice(0, maxChars - 1).join('')}…`;
}

function normalizeRate(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

/**
 * Pure character-by-character text wrapper with maxLines ellipsis truncation.
 * Compatible with Chinese and mixed Latin copy on Chrome 61+.
 */
export function wrapTextLines(measureFn, text, maxWidth, maxLines) {
  const normalized = String(text == null ? '' : text).trim();
  if (!normalized) return [];
  if (!Number.isFinite(maxLines) || maxLines <= 0) return [];
  if (!Number.isFinite(maxWidth) || maxWidth <= 0) return [];

  const paragraphs = normalized.split(/\r?\n/);
  const lines = [];
  let truncated = false;

  for (let p = 0; p < paragraphs.length; p += 1) {
    const paragraph = paragraphs[p].trim();
    if (!paragraph) continue;

    const chars = Array.from(paragraph);
    let current = '';

    for (let i = 0; i < chars.length; i += 1) {
      const ch = chars[i];
      if (!current && ch === ' ') continue;
      const candidate = current + ch;
      if (measureFn(candidate) <= maxWidth || current.length === 0) {
        current = candidate;
      } else {
        lines.push(current);
        if (lines.length >= maxLines) {
          truncated = true;
          break;
        }
        current = ch === ' ' ? '' : ch;
      }
    }

    if (truncated) break;

    if (current) {
      lines.push(current);
      if (lines.length >= maxLines) {
        // Check whether any non-empty paragraph remains after this one.
        for (let k = p + 1; k < paragraphs.length; k += 1) {
          if (paragraphs[k].trim()) {
            truncated = true;
            break;
          }
        }
        break;
      }
    }
  }

  if (truncated && lines.length > 0) {
    let lastChars = Array.from(lines[lines.length - 1]);
    while (lastChars.length > 0 && measureFn(`${lastChars.join('')}…`) > maxWidth) {
      lastChars = lastChars.slice(0, -1);
    }
    lines[lines.length - 1] = `${lastChars.join('')}…`;
  }

  return lines.slice(0, maxLines);
}

/**
 * Build Xiaohongshu sharing metadata (title <= 20 chars, content <= 1000 chars, snapshot).
 */
export function buildCardMeta(spec) {
  const kind = spec?.kind || 'node';

  if (kind === 'compare') {
    const set = spec?.set || {};
    const items = Array.isArray(spec?.items) ? spec.items : [];
    const setTitle = set.title || '高频易混专题';
    const defaultTitle = truncateChars(`易混速记·${setTitle}`, 20);

    const lines = [
      `【史序 · 易混对比速记】${setTitle}`,
      set.subtitle ? `考点聚焦：${set.subtitle}` : '',
      '',
      ...items.slice(0, 6).map((item, idx) => {
        const cue = item?.cue || item?.title || `第${idx + 1}条`;
        const diff = item?.diff || '';
        return `${idx + 1}. ${cue}${diff ? `：${diff}` : ''}`;
      }),
      items.length > 6 ? `（还有 ${items.length - 6} 项对比已在时间轴专题内整理）` : '',
      '',
      '考研史纲最怕时间线与定位张冠李戴，对照记住关键词，做题稳稳避坑。',
      '#考研政治 #中国近现代史纲要 #史序时间轴 #学习打卡',
    ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''));

    const defaultContent = truncateChars(lines.join('\n'), 1000);
    const vol = set.scope === 'prc' ? 'prc' : 'modern';
    const snapshot = {
      vol,
      panel: 'compare',
      ...(set.id ? { setId: String(set.id) } : {}),
    };

    return { defaultTitle, defaultContent, snapshot };
  }

  if (kind === 'exam') {
    const stats = spec?.stats || {};
    const masteryCounts = spec?.masteryCounts || {};
    const practiced = Number.isFinite(stats.practiced) ? stats.practiced : 0;
    const total = Number.isFinite(stats.total) ? stats.total : 0;
    const firstRate = normalizeRate(stats.firstRate);
    const dueCount = Number.isFinite(stats.dueCount) ? stats.dueCount : 0;
    const known = Number.isFinite(masteryCounts.known) ? masteryCounts.known : 0;
    const fuzzy = Number.isFinite(masteryCounts.fuzzy) ? masteryCounts.fuzzy : 0;
    const forgot = Number.isFinite(masteryCounts.forgot) ? masteryCounts.forgot : 0;
    const totalEvents = Number.isFinite(masteryCounts.totalEvents) ? masteryCounts.totalEvents : 0;

    const defaultTitle = truncateChars(`史纲复测战报·首对率${firstRate}%`, 20);
    const lines = [
      '【史序 · 史纲复测打卡战报】',
      `已刷真题：${practiced} / ${total} 题 ｜ 首次正确率：${firstRate}%`,
      `当前待复习：${dueCount} 题`,
      `节点掌握度（共 ${totalEvents} 节点）：已掌握 ${known} · 有印象 ${fuzzy} · 需巩固 ${forgot}`,
      '',
      dueCount > 0
        ? `今天还有 ${dueCount} 道到期复测题，结合地图时间轴把时间点与关键词再过一遍。`
        : '今日到期复测已清零，继续保持日拱一卒的节奏！',
      '#考研政治 #史纲刷题 #学习打卡 #史序时间轴',
    ];

    const defaultContent = truncateChars(lines.join('\n'), 1000);
    const snapshot = { vol: 'modern', panel: 'exam' };
    return { defaultTitle, defaultContent, snapshot };
  }

  // Default: 'node'
  const event = spec?.event || {};
  const volumeId = spec?.volumeId === 'prc' ? 'prc' : 'modern';
  const chapterTitle = spec?.chapterTitle ? String(spec.chapterTitle).trim() : '';
  const masteryLevel = spec?.masteryLevel;
  const masteryText = masteryLevel && MASTERY_LABELS[masteryLevel] ? MASTERY_LABELS[masteryLevel] : '';

  const yearPrefix = event.year != null ? `${event.year} ` : '';
  const rawTitle = `${yearPrefix}${event.title || '历史节点档案'}`.trim();
  const defaultTitle = truncateChars(rawTitle, 20);

  const volumeLabel = volumeId === 'prc' ? '新中国史（1949—新时代）' : '中国近代史（1840—1949）';
  const summaryText = event.summary || (Array.isArray(event.original) ? event.original[0] : '') || '';
  const lines = [
    `【史序 · 节点档案】${event.dateLabel || yearPrefix.trim() || ''}${event.title ? ` ${event.title}` : ''}`.trim(),
    chapterTitle ? `所属专题：${volumeLabel} · ${chapterTitle}` : `所属专题：${volumeLabel}`,
    event.location ? `历史现场：${event.location}` : '',
    event.headline ? `核心定性：${event.headline}` : '',
    summaryText ? `要点梳理：${summaryText}` : '',
    masteryText ? `当前掌握度：${masteryText}` : '',
    '',
    '用空间地图串起时间坐标，历史脉络一目了然。',
    '#考研政治 #中国近现代史纲要 #史序时间轴 #学习打卡',
  ].filter(Boolean);

  const defaultContent = truncateChars(lines.join('\n'), 1000);
  const snapshot = {
    vol: volumeId,
    panel: 'detail',
    ...(event.id ? { event: String(event.id) } : {}),
  };

  return { defaultTitle, defaultContent, snapshot };
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function makeMeasure(ctx) {
  return (text) => ctx.measureText(text).width;
}

function drawPill(ctx, text, x, y, bgColor, textColor, fontSpec) {
  ctx.save();
  ctx.font = fontSpec;
  const textWidth = ctx.measureText(text).width;
  const padX = 18;
  const h = 38;
  const w = textWidth + padX * 2;
  drawRoundedRect(ctx, x, y, w, h, 19);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.fillStyle = textColor;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + padX, y + h / 2 + 1);
  ctx.restore();
  return w;
}

function drawHeader(ctx, palette, badgeText) {
  // Top crimson archival accent strip
  drawRoundedRect(ctx, 40, 40, CARD_WIDTH - 80, 10, 5);
  ctx.fillStyle = palette.accent;
  ctx.fill();

  // Brand emblem bar
  ctx.fillStyle = palette.accent;
  ctx.fillRect(84, 92, 6, 26);

  ctx.font = `600 22px ${SANS_FONT}`;
  ctx.fillStyle = palette.muted;
  ctx.textBaseline = 'middle';
  ctx.fillText('史序 · 中国近现代史时间轴', 104, 105);

  // Right badge
  ctx.font = `600 20px ${SANS_FONT}`;
  const badgeW = ctx.measureText(badgeText).width + 36;
  drawPill(ctx, badgeText, CARD_WIDTH - 84 - badgeW, 86, palette.accentSoft, palette.accent, `600 20px ${SANS_FONT}`);

  // Hairline rule
  ctx.strokeStyle = palette.innerBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(84, 148);
  ctx.lineTo(CARD_WIDTH - 84, 148);
  ctx.stroke();
}

function drawFooter(ctx, palette) {
  ctx.strokeStyle = palette.innerBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(84, 1084);
  ctx.lineTo(CARD_WIDTH - 84, 1084);
  ctx.stroke();

  ctx.font = `500 20px ${SANS_FONT}`;
  ctx.fillStyle = palette.subtle;
  ctx.textBaseline = 'middle';
  ctx.fillText('在小红书「史序」小工具查看动态地图讲解', 84, 1120);

  const sealText = '史序档案';
  ctx.font = `600 18px ${SERIF_FONT}`;
  const sealW = ctx.measureText(sealText).width + 24;
  drawRoundedRect(ctx, CARD_WIDTH - 84 - sealW, 1102, sealW, 34, 6);
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = palette.accent;
  ctx.fillText(sealText, CARD_WIDTH - 84 - sealW + 12, 1120);
}

function renderNodeBody(ctx, spec, palette) {
  const event = spec?.event || {};
  const volumeLabel = spec?.volumeId === 'prc' ? '新中国史' : '中国近代史';
  const chapterTitle = spec?.chapterTitle ? `${volumeLabel} · ${spec.chapterTitle}` : volumeLabel;
  const masteryLevel = spec?.masteryLevel;
  const masteryText = masteryLevel && MASTERY_LABELS[masteryLevel] ? MASTERY_LABELS[masteryLevel] : '';

  const left = 84;
  const maxWidth = CARD_WIDTH - 168;
  let y = 186;

  // Chapter line + mastery pill
  ctx.font = `500 21px ${SANS_FONT}`;
  ctx.fillStyle = palette.subtle;
  ctx.textBaseline = 'top';
  const chapterLines = wrapTextLines(makeMeasure(ctx), chapterTitle, maxWidth - 150, 1);
  if (chapterLines[0]) {
    ctx.fillText(chapterLines[0], left, y + 6);
  }
  if (masteryText) {
    ctx.font = `600 19px ${SANS_FONT}`;
    const mw = ctx.measureText(masteryText).width + 36;
    drawPill(ctx, masteryText, CARD_WIDTH - 84 - mw, y - 2, palette.tagBg, palette.tagInk, `600 19px ${SANS_FONT}`);
  }
  y += 58;

  // Year / dateLabel
  const dateText = String(event.dateLabel || (event.year != null ? `${event.year}年` : '历史节点'));
  ctx.font = `700 48px ${SERIF_FONT}`;
  ctx.fillStyle = palette.accent;
  ctx.fillText(dateText, left, y);
  y += 72;

  // Event Title (up to 2 lines)
  ctx.font = `700 42px ${SERIF_FONT}`;
  ctx.fillStyle = palette.ink;
  const titleLines = wrapTextLines(makeMeasure(ctx), event.title || '历史节点', maxWidth, 2);
  for (let i = 0; i < titleLines.length; i += 1) {
    ctx.fillText(titleLines[i], left, y);
    y += 58;
  }
  y += 10;

  // Location tag
  if (event.location) {
    drawPill(ctx, `历史现场 · ${event.location}`, left, y, palette.tagBg, palette.tagInk, `500 20px ${SANS_FONT}`);
    y += 58;
  }

  // Headline box
  if (event.headline) {
    ctx.font = `600 26px ${SANS_FONT}`;
    const headlineLines = wrapTextLines(makeMeasure(ctx), event.headline, maxWidth - 52, 2);
    const boxH = 34 + headlineLines.length * 40;
    drawRoundedRect(ctx, left, y, maxWidth, boxH, 12);
    ctx.fillStyle = palette.tagBg;
    ctx.fill();

    // Accent bar inside headline card
    drawRoundedRect(ctx, left, y, 8, boxH, 4);
    ctx.fillStyle = palette.accent;
    ctx.fill();

    ctx.fillStyle = palette.tagInk;
    for (let i = 0; i < headlineLines.length; i += 1) {
      ctx.fillText(headlineLines[i], left + 28, y + 20 + i * 40);
    }
    y += boxH + 34;
  } else {
    y += 12;
  }

  // Summary section
  const summarySource = event.summary || (Array.isArray(event.original) ? event.original[0] : '') || '';
  if (summarySource && y < 1020) {
    ctx.font = `600 21px ${SANS_FONT}`;
    ctx.fillStyle = palette.subtle;
    ctx.fillText('核心要点', left, y);
    y += 38;

    const remainingHeight = Math.max(44, 1052 - y);
    const maxSummaryLines = Math.max(1, Math.min(8, Math.floor(remainingHeight / 44)));
    ctx.font = `400 26px ${SANS_FONT}`;
    ctx.fillStyle = palette.muted;
    const summaryLines = wrapTextLines(makeMeasure(ctx), summarySource, maxWidth, maxSummaryLines);
    for (let i = 0; i < summaryLines.length; i += 1) {
      ctx.fillText(summaryLines[i], left, y + i * 44);
    }
  }
}

function renderCompareBody(ctx, spec, palette) {
  const set = spec?.set || {};
  const items = Array.isArray(spec?.items) ? spec.items : [];
  const left = 84;
  const maxWidth = CARD_WIDTH - 168;
  let y = 182;

  ctx.font = `600 20px ${SANS_FONT}`;
  ctx.fillStyle = palette.accent;
  ctx.textBaseline = 'top';
  ctx.fillText(`高频易混对比 · 共 ${items.length} 项`, left, y);
  y += 38;

  ctx.font = `700 38px ${SERIF_FONT}`;
  ctx.fillStyle = palette.ink;
  const titleLines = wrapTextLines(makeMeasure(ctx), set.title || '易混专题速记', maxWidth, 2);
  for (let i = 0; i < titleLines.length; i += 1) {
    ctx.fillText(titleLines[i], left, y);
    y += 52;
  }

  if (set.subtitle) {
    y += 4;
    ctx.font = `400 22px ${SANS_FONT}`;
    ctx.fillStyle = palette.subtle;
    const subLines = wrapTextLines(makeMeasure(ctx), set.subtitle, maxWidth, 2);
    for (let i = 0; i < subLines.length; i += 1) {
      ctx.fillText(subLines[i], left, y);
      y += 34;
    }
  }

  y += 22;

  const maxCards = 4;
  const visibleItems = items.slice(0, maxCards);
  for (let idx = 0; idx < visibleItems.length; idx += 1) {
    const item = visibleItems[idx] || {};
    if (y > 930) break;

    ctx.font = `600 22px ${SANS_FONT}`;
    const cueRaw = item.cue || item.title || `第 ${idx + 1} 项`;
    const cueLines = wrapTextLines(makeMeasure(ctx), cueRaw, maxWidth - 52, 1);

    ctx.font = `400 22px ${SANS_FONT}`;
    const diffLines = wrapTextLines(makeMeasure(ctx), item.diff || '', maxWidth - 48, 2);

    const cardH = 34 + 34 + Math.max(1, diffLines.length) * 34;
    drawRoundedRect(ctx, left, y, maxWidth, cardH, 12);
    ctx.fillStyle = palette.tagBg;
    ctx.fill();

    // Number marker
    ctx.beginPath();
    ctx.arc(left + 26, y + 32, 11, 0, Math.PI * 2);
    ctx.fillStyle = palette.accent;
    ctx.fill();

    ctx.font = `700 15px ${SANS_FONT}`;
    ctx.fillStyle = palette.surface;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(idx + 1), left + 26, y + 33);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    ctx.font = `600 22px ${SANS_FONT}`;
    ctx.fillStyle = palette.tagInk;
    if (cueLines[0]) {
      ctx.fillText(cueLines[0], left + 48, y + 20);
    }

    ctx.font = `400 22px ${SANS_FONT}`;
    ctx.fillStyle = palette.ink;
    for (let j = 0; j < diffLines.length; j += 1) {
      ctx.fillText(diffLines[j], left + 24, y + 58 + j * 34);
    }

    y += cardH + 18;
  }

  if (items.length > maxCards && y < 1038) {
    ctx.font = `500 20px ${SANS_FONT}`;
    ctx.fillStyle = palette.subtle;
    ctx.fillText(`其余 ${items.length - maxCards} 项专题对照可在小工具内展开`, left, y + 6);
  }
}

function renderExamBody(ctx, spec, palette) {
  const stats = spec?.stats || {};
  const masteryCounts = spec?.masteryCounts || {};
  const practiced = Number.isFinite(stats.practiced) ? stats.practiced : 0;
  const total = Number.isFinite(stats.total) ? stats.total : 0;
  const firstRate = normalizeRate(stats.firstRate);
  const dueCount = Number.isFinite(stats.dueCount) ? stats.dueCount : 0;

  const known = Number.isFinite(masteryCounts.known) ? masteryCounts.known : 0;
  const fuzzy = Number.isFinite(masteryCounts.fuzzy) ? masteryCounts.fuzzy : 0;
  const forgot = Number.isFinite(masteryCounts.forgot) ? masteryCounts.forgot : 0;
  const totalEvents = Math.max(
    known + fuzzy + forgot,
    Number.isFinite(masteryCounts.totalEvents) ? masteryCounts.totalEvents : 0,
  );
  const unrated = Math.max(0, totalEvents - known - fuzzy - forgot);

  const left = 84;
  const maxWidth = CARD_WIDTH - 168;
  let y = 186;

  ctx.font = `600 21px ${SANS_FONT}`;
  ctx.fillStyle = palette.accent;
  ctx.textBaseline = 'top';
  ctx.fillText('史纲刷题 · 阶段复盘报告', left, y);
  y += 40;

  ctx.font = `700 44px ${SERIF_FONT}`;
  ctx.fillStyle = palette.ink;
  ctx.fillText('今日史纲复测战报', left, y);
  y += 76;

  // 3 metric tiles
  const gap = 21;
  const tileW = (maxWidth - gap * 2) / 3;
  const tileH = 180;
  const metrics = [
    { label: '首次正确率', value: `${firstRate}%`, accent: true },
    { label: '已刷真题', value: `${practiced}/${total}`, accent: false },
    { label: '待复习题', value: `${dueCount} 题`, accent: false },
  ];

  for (let i = 0; i < metrics.length; i += 1) {
    const mx = left + i * (tileW + gap);
    const metric = metrics[i];
    drawRoundedRect(ctx, mx, y, tileW, tileH, 14);
    ctx.fillStyle = metric.accent ? palette.accentSoft : palette.tagBg;
    ctx.fill();

    ctx.font = `500 20px ${SANS_FONT}`;
    ctx.fillStyle = palette.subtle;
    ctx.fillText(metric.label, mx + 24, y + 32);

    ctx.font = `700 46px ${SERIF_FONT}`;
    ctx.fillStyle = metric.accent ? palette.accent : palette.ink;
    ctx.fillText(metric.value, mx + 24, y + 88);
  }
  y += tileH + 54;

  // Mastery progress bar
  ctx.font = `600 24px ${SANS_FONT}`;
  ctx.fillStyle = palette.ink;
  ctx.fillText(`历史节点掌握分布（共 ${totalEvents} 个节点）`, left, y);
  y += 46;

  const barH = 24;
  drawRoundedRect(ctx, left, y, maxWidth, barH, 12);
  ctx.fillStyle = palette.unrated;
  ctx.fill();

  const segments = [
    { count: known, color: palette.known },
    { count: fuzzy, color: palette.fuzzy },
    { count: forgot, color: palette.forgot },
  ];

  if (totalEvents > 0) {
    ctx.save();
    drawRoundedRect(ctx, left, y, maxWidth, barH, 12);
    ctx.clip();
    let offsetX = left;
    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i];
      if (seg.count <= 0) continue;
      const segW = (seg.count / totalEvents) * maxWidth;
      ctx.fillStyle = seg.color;
      ctx.fillRect(offsetX, y, segW, barH);
      offsetX += segW;
    }
    ctx.restore();
  }
  y += 54;

  // 3 mastery breakdown cards
  const breakdown = [
    { label: '已掌握', count: known, color: palette.known },
    { label: '有印象', count: fuzzy, color: palette.fuzzy },
    { label: '需巩固', count: forgot, color: palette.forgot },
  ];
  for (let i = 0; i < breakdown.length; i += 1) {
    const bx = left + i * (tileW + gap);
    const item = breakdown[i];
    drawRoundedRect(ctx, bx, y, tileW, 134, 12);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(bx + 32, y + 40, 8, 0, Math.PI * 2);
    ctx.fillStyle = item.color;
    ctx.fill();

    ctx.font = `500 21px ${SANS_FONT}`;
    ctx.fillStyle = palette.muted;
    ctx.fillText(item.label, bx + 50, y + 29);

    ctx.font = `700 36px ${SERIF_FONT}`;
    ctx.fillStyle = palette.ink;
    ctx.fillText(`${item.count}`, bx + 26, y + 72);
  }
  y += 174;

  // Summary advice box
  const advice = dueCount > 0
    ? `当前还有 ${dueCount} 道到期复测题待巩固，未评定节点 ${unrated} 个。建议结合时间轴回看错题对应历史现场。`
    : `当前到期复测已全部清空（未评定节点 ${unrated} 个）。建议切换易混对比专题继续强化细节记忆。`;
  ctx.font = `400 24px ${SANS_FONT}`;
  const adviceLines = wrapTextLines(makeMeasure(ctx), advice, maxWidth - 48, 3);
  const adviceH = 44 + adviceLines.length * 38;
  drawRoundedRect(ctx, left, y, maxWidth, adviceH, 12);
  ctx.fillStyle = palette.tagBg;
  ctx.fill();

  ctx.fillStyle = palette.tagInk;
  for (let i = 0; i < adviceLines.length; i += 1) {
    ctx.fillText(adviceLines[i], left + 24, y + 24 + i * 38);
  }
}

/**
 * Render an archival 900x1200 study card on an HTMLCanvasElement and export a PNG data URL.
 */
export function renderStudyCard(spec, { theme = 'light' } = {}) {
  const palette = theme === 'dark' ? PALETTES.dark : PALETTES.light;
  const meta = buildCardMeta(spec);

  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    throw new Error('当前环境不支持画布生成');
  }

  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('无法初始化画布上下文');
  }

  // Outer archival paper background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Inner card surface + border
  drawRoundedRect(ctx, 40, 40, CARD_WIDTH - 80, CARD_HEIGHT - 80, 20);
  ctx.fillStyle = palette.surface;
  ctx.fill();
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Inner archival hairline frame
  drawRoundedRect(ctx, 54, 54, CARD_WIDTH - 108, CARD_HEIGHT - 108, 14);
  ctx.strokeStyle = palette.innerBorder;
  ctx.lineWidth = 1;
  ctx.stroke();

  const kind = spec?.kind || 'node';
  const badgeMap = {
    node: '历史节点档案',
    compare: '易混专题速记',
    exam: '复测战报',
  };

  drawHeader(ctx, palette, badgeMap[kind] || '研习档案');

  if (kind === 'compare') {
    renderCompareBody(ctx, spec, palette);
  } else if (kind === 'exam') {
    renderExamBody(ctx, spec, palette);
  } else {
    renderNodeBody(ctx, spec, palette);
  }

  drawFooter(ctx, palette);

  const dataUrl = canvas.toDataURL('image/png');
  return {
    dataUrl,
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    defaultTitle: meta.defaultTitle,
    defaultContent: meta.defaultContent,
    snapshot: meta.snapshot,
  };
}
