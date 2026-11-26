import { useEffect, useMemo, useState } from 'react';
import {
  ChatCircleText,
  DownloadSimple,
  NotePencil,
  PaperPlaneTilt,
} from '@phosphor-icons/react';
import { ModalSheet } from '../SheetChrome.jsx';
import { renderStudyCard } from './share-card.js';

const SHEET_TITLES = {
  node: '历史档案卡',
  compare: '易混速记卡',
  exam: '复测战报卡',
};

/**
 * Bottom sheet for previewing and sharing/saving generated archival study cards
 * inside the Xiaohongshu MiniTool container.
 */
export function CardShareSheet({
  open,
  onClose,
  spec,
  theme = 'light',
  capabilities = {},
  actions = {},
  onNotify,
}) {
  const [busyAction, setBusyAction] = useState('');
  const [status, setStatus] = useState(null);

  useEffect(() => {
    setBusyAction('');
    setStatus(null);
  }, [open, spec, theme]);

  const cardResult = useMemo(() => {
    if (!open || !spec) return { card: null, error: null };
    try {
      return { card: renderStudyCard(spec, { theme }), error: null };
    } catch {
      return { card: null, error: '学习卡片生成失败，请稍后重试' };
    }
  }, [open, spec, theme]);

  const card = cardResult.card;
  const renderError = cardResult.error;

  const runAction = async (key, executor) => {
    if (busyAction || !card?.dataUrl || typeof executor !== 'function') return;
    setBusyAction(key);
    setStatus(null);
    try {
      const result = await executor();
      if (result?.ok) {
        actions?.triggerHaptic?.('light');
      }
      const message = result?.message || (result?.ok ? '操作已完成' : '操作未能完成，请稍后重试');
      setStatus({ ok: Boolean(result?.ok), message });
      onNotify?.(message);
    } catch {
      const message = '操作未能完成，请稍后重试';
      setStatus({ ok: false, message });
      onNotify?.(message);
    } finally {
      setBusyAction('');
    }
  };

  const sheetTitle = SHEET_TITLES[spec?.kind] || '学习档案卡';
  const hasAnyCapability = Boolean(
    capabilities?.saveImage ||
    capabilities?.share ||
    capabilities?.postNote ||
    capabilities?.comment,
  );

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={sheetTitle}
      titleId="card-share-sheet-title"
      closeLabel="关闭卡片分享"
      className="card-share-sheet"
      captureEscape
    >
      <div className="card-share-preview-wrap">
        {card?.dataUrl ? (
          <img
            src={card.dataUrl}
            alt="学习卡片预览"
            className="card-share-preview"
          />
        ) : (
          <p className="card-share-status is-error">
            {renderError || '正在准备学习卡片…'}
          </p>
        )}
      </div>

      {status?.message && (
        <p className={`card-share-status ${status.ok ? 'is-ok' : 'is-error'}`} role="status">
          {status.message}
        </p>
      )}

      {!hasAnyCapability && (
        <p className="card-share-status">
          当前容器版本暂不支持直接保存或分享，请升级小红书客户端后重试。
        </p>
      )}

      <div className="card-share-actions">
        {capabilities?.saveImage && (
          <button
            type="button"
            className="minitool-card-trigger"
            disabled={Boolean(busyAction) || !card?.dataUrl}
            onClick={() => runAction('save', () => actions?.saveCardToAlbum?.(card.dataUrl))}
          >
            <DownloadSimple size={16} aria-hidden="true" />
            <span>{busyAction === 'save' ? '保存中…' : '保存到相册'}</span>
          </button>
        )}

        {capabilities?.share && (
          <button
            type="button"
            className="minitool-card-trigger"
            disabled={Boolean(busyAction) || !card?.dataUrl}
            onClick={() => runAction('share', () => actions?.shareMiniToolImage?.(card.dataUrl))}
          >
            <PaperPlaneTilt size={16} aria-hidden="true" />
            <span>{busyAction === 'share' ? '准备中…' : '发给研友'}</span>
          </button>
        )}

        {capabilities?.postNote && (
          <button
            type="button"
            className="minitool-card-trigger"
            disabled={Boolean(busyAction) || !card?.dataUrl}
            onClick={() => runAction('note', () => actions?.postCardAsNote?.({
              dataUrl: card.dataUrl,
              title: card.defaultTitle,
              content: card.defaultContent,
            }))}
          >
            <NotePencil size={16} aria-hidden="true" />
            <span>{busyAction === 'note' ? '打开中…' : '发打卡笔记'}</span>
          </button>
        )}

        {capabilities?.comment && (
          <button
            type="button"
            className="minitool-card-trigger"
            disabled={Boolean(busyAction) || !card?.dataUrl}
            onClick={() => runAction('comment', () => actions?.commentWithCard?.({
              dataUrl: card.dataUrl,
              content: card.defaultContent,
              snapshot: card.snapshot,
            }))}
          >
            <ChatCircleText size={16} aria-hidden="true" />
            <span>{busyAction === 'comment' ? '跳转中…' : '去评论区打卡'}</span>
          </button>
        )}
      </div>
    </ModalSheet>
  );
}
