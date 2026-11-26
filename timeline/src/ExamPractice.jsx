import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClockCounterClockwise,
  DownloadSimple,
  Eye,
  EyeSlash,
  Image,
  Trash,
  UploadSimple,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import {
  REVIEW_DAYS,
  dueQuestionIds,
  firstAttemptFor,
  latestAttemptFor,
  nextDueTimestamp,
} from './study-store.js';
import { volumeIdForEvent } from './volumes.js';
import { FilterSheet, ModalSheet, handleTablistKeyDown } from './SheetChrome.jsx';

function shortAnalysisTitle(title) {
  const clean = String(title || '').replace(/[“”《》「」]/g, '');
  if (clean.length <= 9) return clean;
  return `${clean.slice(0, 8)}…`;
}

function formatDueRelative(timestamp, now = Date.now()) {
  if (!timestamp) return '';
  const diffHours = Math.round((timestamp - now) / (60 * 60 * 1000));
  if (diffHours <= 1) return '约 1 小时内';
  if (diffHours < 24) return `约 ${diffHours} 小时后`;
  const days = Math.ceil(diffHours / 24);
  return `${days} 天后`;
}

export function ExamPractice({
  questions,
  analysisQuestions = [],
  loading,
  error,
  chapters,
  events,
  studyState,
  onRecordAttempt,
  onInspectMap,
  onExportBackup,
  onImportBackup,
  onResetStudy,
  onRetryExam = null,
  initialView = null,
  initialVolume = 'all',
  initialChapter = 'all',
  initialQuestionId = null,
  initialAnalysisId = null,
  submittedByQuestion: controlledSubmitted = null,
  onSubmittedChange = null,
  examState: controlledExamState = null,
  onExamStateChange = null,
  onOpenReportCard = null,
}) {
  const eventById = useMemo(() => Object.fromEntries(events.map((e) => [e.id, e])), [events]);
  const dueIds = useMemo(() => dueQuestionIds(studyState, questions), [studyState, questions]);
  const [sessionDueIds, setSessionDueIds] = useState(() => dueQuestionIds(studyState, questions));
  const [localExamState, setLocalExamState] = useState(() => ({
    view: initialView || (dueIds.length > 0 ? 'due' : 'chapters'),
    volFilter: initialVolume,
    chapter: initialChapter,
    activeId: initialQuestionId,
    analysisId: initialAnalysisId || analysisQuestions[analysisQuestions.length - 1]?.id || null,
    selected: [],
    assistedIds: {},
  }));
  const examState = controlledExamState ?? localExamState;
  const updateExamState = (updater) => {
    const apply = (prev) => (typeof updater === 'function' ? updater(prev) : { ...prev, ...updater });
    if (onExamStateChange) onExamStateChange(apply);
    else setLocalExamState(apply);
  };
  const {
    view = dueIds.length > 0 ? 'due' : 'chapters',
    volFilter = 'all',
    chapter = 'all',
    activeId = null,
    analysisId: rawAnalysisId = null,
    selected = [],
    assistedIds = {},
  } = examState;
  const analysisId = rawAnalysisId || analysisQuestions[analysisQuestions.length - 1]?.id || null;

  const setAnalysisId = (next) => updateExamState({ analysisId: next });
  const setSelected = (nextOrFn) =>
    updateExamState((prev) => ({
      ...prev,
      selected: typeof nextOrFn === 'function' ? nextOrFn(prev.selected || []) : nextOrFn,
    }));
  const setAssistedIds = (nextOrFn) =>
    updateExamState((prev) => ({
      ...prev,
      assistedIds: typeof nextOrFn === 'function' ? nextOrFn(prev.assistedIds || {}) : nextOrFn,
    }));

  const [skeletonRevealed, setSkeletonRevealed] = useState({});
  const [localSubmitted, setLocalSubmitted] = useState({});
  const submittedByQuestion = controlledSubmitted ?? localSubmitted;
  const setSubmittedByQuestion = onSubmittedChange ?? setLocalSubmitted;
  const [backupMessage, setBackupMessage] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [analysisPickerOpen, setAnalysisPickerOpen] = useState(false);
  const fileInputRef = useRef(null);
  const dotsRowRef = useRef(null);
  const questionsLoadedRef = useRef(questions.length > 0);

  // Initialize session queue once questions arrive (without shrinking mid-session).
  useEffect(() => {
    if (!questionsLoadedRef.current && questions.length > 0) {
      questionsLoadedRef.current = true;
      setSessionDueIds(dueIds);
    }
  }, [questions.length, dueIds]);

  const switchView = (nextView) => {
    if (nextView === 'due') {
      setSessionDueIds(dueIds);
    }
    updateExamState({ view: nextView, selected: [] });
  };

  const visibleChapters = useMemo(() => {
    return chapters
      .map((ch, idx) => ({ ...ch, globalIndex: ch.globalIndex ?? idx }))
      .filter((ch) => volFilter === 'all' || (ch.volume || (ch.globalIndex >= 5 ? 'prc' : 'modern')) === volFilter);
  }, [chapters, volFilter]);

  const scopedQuestions = useMemo(() => {
    if (volFilter === 'all') return questions;
    return questions.filter((q) => (q.volume || (q.chapter >= 5 ? 'prc' : 'modern')) === volFilter);
  }, [questions, volFilter]);

  const visibleQuestions = useMemo(() => {
    if (view === 'due') {
      const dueSet = new Set(sessionDueIds);
      return questions.filter((q) => dueSet.has(q.id));
    }
    if (chapter === 'all') return scopedQuestions;
    return scopedQuestions.filter((q) => q.chapter === Number(chapter));
  }, [view, chapter, sessionDueIds, questions, scopedQuestions]);

  const currentIndex = useMemo(() => {
    if (!visibleQuestions.length) return -1;
    const idx = visibleQuestions.findIndex((q) => q.id === activeId);
    return idx >= 0 ? idx : 0;
  }, [visibleQuestions, activeId]);

  const question = currentIndex >= 0 ? visibleQuestions[currentIndex] : null;
  const submitted = question ? submittedByQuestion[question.id] || null : null;
  const firstAttempt = question ? firstAttemptFor(studyState, question.id) : null;
  const schedule = question ? studyState.schedules[question.id] : null;

  const activeAnalysis = useMemo(() => {
    if (!analysisQuestions.length) return null;
    return analysisQuestions.find((a) => a.id === analysisId) || analysisQuestions[analysisQuestions.length - 1];
  }, [analysisQuestions, analysisId]);

  const stats = useMemo(() => {
    const practiced = new Set();
    let firstCorrect = 0;
    for (const q of questions) {
      const first = firstAttemptFor(studyState, q.id);
      if (first) {
        practiced.add(q.id);
        if (first.correct) firstCorrect += 1;
      }
    }
    return {
      practiced: practiced.size,
      total: questions.length,
      modernCount: questions.filter((q) => (q.volume || (q.chapter >= 5 ? 'prc' : 'modern')) === 'modern').length,
      prcCount: questions.filter((q) => (q.volume || (q.chapter >= 5 ? 'prc' : 'modern')) === 'prc').length,
      firstRate: practiced.size ? Math.round((firstCorrect / practiced.size) * 100) : null,
    };
  }, [studyState, questions]);

  const masteryCounts = useMemo(() => {
    let known = 0;
    let fuzzy = 0;
    let forgot = 0;
    const masteryMap = studyState?.mastery || {};
    Object.keys(masteryMap).forEach((id) => {
      const level = masteryMap[id]?.level;
      if (level === 'known') known += 1;
      else if (level === 'fuzzy') fuzzy += 1;
      else if (level === 'forgot') forgot += 1;
    });
    return { known, fuzzy, forgot, totalEvents: events.length };
  }, [studyState?.mastery, events.length]);

  const selectQuestion = (id) => {
    updateExamState({ activeId: id, selected: [] });
  };

  // Keep active question dot centered in view when navigating through 72 questions.
  useEffect(() => {
    const activeDot = dotsRowRef.current?.querySelector('.question-dot.is-current');
    activeDot?.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [question?.id]);

  // Desktop keyboard shortcuts: A-D to pick options, Enter to submit or advance.
  useEffect(() => {
    if (loading || error || view === 'analysis' || !question) return undefined;
    const onKeyDown = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const key = e.key.toUpperCase();
      if (['A', 'B', 'C', 'D'].includes(key) && !submitted) {
        const hasLetter = question.options.some(([letter]) => letter === key);
        if (hasLetter) {
          e.preventDefault();
          toggleOption(key);
        }
        return;
      }
      if (e.key === 'Enter' && tag !== 'BUTTON' && tag !== 'A') {
        if (!submitted && selected.length > 0) {
          e.preventDefault();
          handleSubmit();
        } else if (submitted && currentIndex < visibleQuestions.length - 1) {
          e.preventDefault();
          selectQuestion(visibleQuestions[currentIndex + 1].id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const toggleOption = (letter) => {
    if (!question || submitted) return;
    if (question.type === 'single') {
      setSelected([letter]);
    } else {
      setSelected((prev) =>
        prev.includes(letter) ? prev.filter((item) => item !== letter) : [...prev, letter].sort(),
      );
    }
  };

  const handleSubmit = () => {
    if (!question || !selected.length) return;
    const answer = [...selected].sort().join('');
    const kind = view === 'due' ? 'review' : 'practice';
    const assisted = Boolean(assistedIds[question.id]);
    const recorded = onRecordAttempt(question, answer, { kind, assisted });
    setSubmittedByQuestion((prev) => ({
      ...prev,
      [question.id]: {
        answer,
        correct: answer === question.answer,
        recorded,
      },
    }));
  };

  const handleRetry = () => {
    if (!question) return;
    setSubmittedByQuestion((prev) => {
      const next = { ...prev };
      delete next[question.id];
      return next;
    });
    setSelected([]);
  };

  const jumpToMap = (targetEventId, customLabel = '返回真题复测') => {
    if (view !== 'analysis' && question && !submitted) {
      setAssistedIds((prev) => ({ ...prev, [question.id]: true }));
    }
    onInspectMap(targetEventId, {
      panel: 'exam',
      label: customLabel,
      examState: {
        view,
        volFilter,
        chapter,
        activeId: question?.id || null,
        analysisId: activeAnalysis?.id || null,
        selected,
        assistedIds,
      },
    });
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const summary = onImportBackup(text);
      if (summary?.state) setSessionDueIds(dueQuestionIds(summary.state, questions));
      setBackupMessage(
        `已合并记录：新增 ${summary?.addedAttempts ?? 0} 次作答、更新 ${summary?.updatedMastery ?? 0} 条掌握度。`,
      );
    } catch (err) {
      setBackupMessage(err.message || '无法识别该文件，请选择之前从「史序」导出的备份文件。');
    }
  };

  const nextDue = useMemo(() => nextDueTimestamp(studyState, questions), [studyState, questions]);
  const primaryViews = analysisQuestions.length ? ['due', 'chapters', 'analysis'] : ['due', 'chapters'];
  const chapterIds = ['all', ...visibleChapters.map((c) => String(c.globalIndex))];
  const analysisOrdered = useMemo(() => [...analysisQuestions].reverse(), [analysisQuestions]);
  const analysisIds = analysisOrdered.map((a) => a.id);

  return (
    <div className="study-panel exam-panel">
      <div className="study-header">
        <h2 id="dialog-title">真题复测（2017—2026）</h2>
        <div className="study-summary-row">
          <span>
            已练 <strong>{stats.practiced}</strong> / {stats.total} 题
          </span>
          {stats.firstRate !== null && (
            <span>
              首次正确率 <strong>{stats.firstRate}%</strong>
            </span>
          )}
          {onOpenReportCard && (
            <button
              type="button"
              className="minitool-card-trigger"
              onClick={() =>
                onOpenReportCard({
                  kind: 'exam',
                  stats: { ...stats, dueCount: dueIds.length },
                  masteryCounts,
                })
              }
            >
              <Image size={15} />
              <span>战报卡</span>
            </button>
          )}
        </div>
      </div>

      <div className="detail-tabs study-tabs" role="tablist" aria-label="真题视图">
        <button
          id="exam-tab-due"
          type="button"
          role="tab"
          aria-selected={view === 'due'}
          tabIndex={view === 'due' ? 0 : -1}
          className={view === 'due' ? 'active' : ''}
          onKeyDown={(e) =>
            handleTablistKeyDown(e, primaryViews, view, switchView)
          }
          onClick={() => switchView('due')}
        >
          今日待复习（{dueIds.length}）
        </button>
        <button
          id="exam-tab-chapters"
          type="button"
          role="tab"
          aria-selected={view === 'chapters'}
          tabIndex={view === 'chapters' ? 0 : -1}
          className={view === 'chapters' ? 'active' : ''}
          onKeyDown={(e) =>
            handleTablistKeyDown(e, primaryViews, view, switchView)
          }
          onClick={() => switchView('chapters')}
        >
          选择题库（{questions.length}）
        </button>
        {analysisQuestions.length > 0 && (
          <button
            id="exam-tab-analysis"
            type="button"
            role="tab"
            aria-selected={view === 'analysis'}
            tabIndex={view === 'analysis' ? 0 : -1}
            className={view === 'analysis' ? 'active' : ''}
            onKeyDown={(e) =>
              handleTablistKeyDown(e, primaryViews, view, switchView)
            }
            onClick={() => switchView('analysis')}
          >
            第36题分析题（{analysisQuestions.length}）
          </button>
        )}
      </div>

      {loading && <p className="study-empty">正在载入真题库…</p>}
      {error && (
        <div className="study-empty">
          <h3>真题库暂时加载失败</h3>
          <p>网络波动或资源加载中断，请检查网络后重试。</p>
          {onRetryExam && (
            <button type="button" className="reveal-button" onClick={onRetryExam}>
              重新加载
            </button>
          )}
        </div>
      )}

      {!loading && !error && view === 'analysis' && activeAnalysis && (
        <div className="analysis-panel" role="tabpanel" aria-labelledby="exam-tab-analysis">
          <FilterSheet
            open={analysisPickerOpen}
            onToggle={() => setAnalysisPickerOpen((v) => !v)}
            onClose={() => setAnalysisPickerOpen(false)}
            summary={`${activeAnalysis.year}年 · 第36题（共 ${analysisOrdered.length} 年）`}
            buttonLabel="切换年份"
            sheetTitle="选择第36题年份"
            closeLabel="关闭年份选择"
          >
            <div className="set-chips set-chips-scroll" role="tablist" aria-label="选择第36题年份">
              {analysisOrdered.map((item) => {
                const isSelected = item.id === activeAnalysis.id;
                return (
                  <button
                    key={item.id}
                    id={`analysis-tab-${item.id}`}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    tabIndex={isSelected ? 0 : -1}
                    className={isSelected ? 'active' : ''}
                    title={`${item.year}年 · ${item.title}`}
                    onKeyDown={(e) =>
                      handleTablistKeyDown(e, analysisIds, activeAnalysis.id, (next) => {
                        setAnalysisId(next);
                        setSkeletonRevealed({});
                      })
                    }
                    onClick={(e) => {
                      setAnalysisId(item.id);
                      setSkeletonRevealed({});
                      setAnalysisPickerOpen(false);
                      e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                    }}
                  >
                    {item.year}年 · {shortAnalysisTitle(item.title)}
                  </button>
                );
              })}
            </div>
          </FilterSheet>

          {(() => {
            const blockKeys = activeAnalysis.skeleton.map((_, idx) => `${activeAnalysis.id}-${idx}`);
            const allBlocksOpen = blockKeys.length > 0 && blockKeys.every((k) => Boolean(skeletonRevealed[k]));
            return (
              <article className="question-card analysis-card" role="tabpanel" aria-labelledby={`analysis-tab-${activeAnalysis.id}`}>
                <div className="question-nav">
                  <span className="question-meta">
                    <strong>{activeAnalysis.year}年 · 第36题分析题</strong>
                    <span className="scope-tag">跨篇分析题 · 自主核对</span>
                  </span>
                  <button
                    type="button"
                    className={`pill-toggle ${!allBlocksOpen ? 'is-active' : ''}`}
                    aria-pressed={!allBlocksOpen}
                    onClick={() => {
                      const nextValue = !allBlocksOpen;
                      setSkeletonRevealed((prev) => {
                        const next = { ...prev };
                        blockKeys.forEach((k) => {
                          next[k] = nextValue;
                        });
                        return next;
                      });
                    }}
                  >
                    {allBlocksOpen ? <EyeSlash size={15} /> : <Eye size={15} />}
                    <span>{allBlocksOpen ? '隐藏要点自测' : '展开全部要点'}</span>
                  </button>
                </div>

                <h3 className="analysis-title">{activeAnalysis.title}</h3>
                <ol className="analysis-prompts">
                  {activeAnalysis.prompts.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ol>

                <section className="analysis-section">
                  <h4>一、跨篇因果链（点击任一史事直达画面）</h4>
                  <ol className="analysis-chain">
                    {activeAnalysis.chain.map((node, i) => {
                      const targetEvent = eventById[node.eventId];
                      const isPrc = volumeIdForEvent(node.eventId) === 'prc';
                      return (
                        <li key={`${node.eventId}-${i}`} className="analysis-chain-item">
                          <div className="analysis-chain-head">
                            <span className="analysis-step-badge">{node.step}</span>
                            <em className={`vol-badge ${isPrc ? 'is-prc' : ''}`}>{isPrc ? '下篇' : '上篇'}</em>
                            <strong>{node.label}</strong>
                            {targetEvent && (
                              <button
                                type="button"
                                className="text-button replay-link"
                                onClick={() => jumpToMap(node.eventId, '返回第36题分析题')}
                              >
                                播放「{targetEvent.title}」
                              </button>
                            )}
                          </div>
                          <p>{node.summary}</p>
                        </li>
                      );
                    })}
                  </ol>
                </section>

                <section className="analysis-section">
                  <h4>二、论证答题要点（先口头复述，再点击展开核对）</h4>
                  <div className="analysis-skeleton-grid">
                    {activeAnalysis.skeleton.map((block, idx) => {
                      const key = `${activeAnalysis.id}-${idx}`;
                      const isOpen = Boolean(skeletonRevealed[key]);
                      return (
                        <div key={key} className={`skeleton-block ${isOpen ? 'is-open' : 'is-masked'}`}>
                          <button
                            type="button"
                            className="skeleton-toggle"
                            aria-expanded={isOpen}
                            onClick={() =>
                              setSkeletonRevealed((prev) => ({ ...prev, [key]: !prev[key] }))
                            }
                          >
                            <strong>{block.heading}</strong>
                            <span>{isOpen ? '点击收起' : '点击核对要点'}</span>
                          </button>
                          <div className="skeleton-content">
                            <div className="skeleton-content-inner">
                              {isOpen ? (
                                <ul>
                                  {block.points.map((pt, j) => (
                                    <li key={j}>{pt}</li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="skeleton-placeholder">先试着自己说出该层论证的 {block.points.length} 个核心要点…</p>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {activeAnalysis.caution && (
                  <p className="scope-note analysis-caution">
                    <WarningCircle size={15} />
                    <span>{activeAnalysis.caution}</span>
                  </p>
                )}
              </article>
            );
          })()}
        </div>
      )}

      {!loading && !error && view !== 'analysis' && (
        <div role="tabpanel" aria-labelledby={view === 'due' ? 'exam-tab-due' : 'exam-tab-chapters'}>
          {view === 'chapters' && (
            <FilterSheet
              open={mobileFiltersOpen}
              onToggle={() => setMobileFiltersOpen((v) => !v)}
              onClose={() => setMobileFiltersOpen(false)}
              summary={`${
                volFilter === 'all' ? '全部' : volFilter === 'modern' ? '上篇 · 近代史' : '下篇 · 新中国史'
              } · ${
                chapter === 'all'
                  ? `全部章节（${scopedQuestions.length}）`
                  : visibleChapters.find((c) => String(c.globalIndex) === String(chapter))?.title || '全部章节'
              }`}
              buttonLabel="筛选章节"
              sheetTitle="筛选真题章节"
              closeLabel="关闭章节筛选"
            >
              <div className="scope-filter-row" role="group" aria-label="按篇幅筛选真题">
                {[
                  { id: 'all', label: `全部（${questions.length}）` },
                  { id: 'modern', label: `上篇 · 近代史（${stats.modernCount}）` },
                  { id: 'prc', label: `下篇 · 新中国史（${stats.prcCount}）` },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`scope-pill ${volFilter === opt.id ? 'is-active' : ''}`}
                    aria-pressed={volFilter === opt.id}
                    onClick={() => {
                      updateExamState({ volFilter: opt.id, chapter: 'all', activeId: null, selected: [] });
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="set-chips set-chips-scroll" role="tablist" aria-label="按历史时期筛选真题">
                <button
                  type="button"
                  role="tab"
                  aria-selected={chapter === 'all'}
                  tabIndex={chapter === 'all' ? 0 : -1}
                  className={chapter === 'all' ? 'active' : ''}
                  onKeyDown={(e) =>
                    handleTablistKeyDown(e, chapterIds, String(chapter), (next) => {
                      updateExamState({ chapter: next, activeId: null, selected: [] });
                    })
                  }
                  onClick={(e) => {
                    updateExamState({ chapter: 'all', activeId: null, selected: [] });
                    setMobileFiltersOpen(false);
                    e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                  }}
                >
                  全部（{scopedQuestions.length}）
                </button>
                {visibleChapters.map((ch) => {
                  const gIdx = ch.globalIndex;
                  const count = scopedQuestions.filter((q) => q.chapter === gIdx).length;
                  const isSelected = String(chapter) === String(gIdx);
                  return (
                    <button
                      key={`${ch.volume || 'modern'}-${ch.title}`}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      tabIndex={isSelected ? 0 : -1}
                      className={isSelected ? 'active' : ''}
                      onKeyDown={(e) =>
                        handleTablistKeyDown(e, chapterIds, String(chapter), (next) => {
                          updateExamState({ chapter: next, activeId: null, selected: [] });
                        })
                      }
                      onClick={(e) => {
                        updateExamState({ chapter: String(gIdx), activeId: null, selected: [] });
                        setMobileFiltersOpen(false);
                        e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                      }}
                    >
                      {ch.title}（{count}）
                    </button>
                  );
                })}
              </div>
            </FilterSheet>
          )}

          {!question && (
            <div className="study-empty">
              <ClockCounterClockwise size={28} weight="light" />
              <h3>{view === 'due' ? '今日暂无待复习题目' : '当前筛选下没有题目'}</h3>
              <p>
                {nextDue
                  ? `下次复习在 ${formatDueRelative(nextDue)}，现在也可以先去题库刷几道新题。`
                  : '做过题目后，系统会按 1 / 3 / 7 天自动提醒你复习。'}
              </p>
              {view === 'due' && (
                <button
                  type="button"
                  className="reveal-button"
                  onClick={() => switchView('chapters')}
                >
                  浏览全部真题 <ArrowRight size={16} />
                </button>
              )}
            </div>
          )}

          {question && (
            <article className="question-card">
              <div className="question-nav">
                <span className="question-meta">
                  <strong>
                    {question.year}年 · 第{question.number}题
                  </strong>
                  <em className={`vol-badge ${question.volume === 'prc' ? 'is-prc' : ''}`}>
                    {question.volume === 'prc' ? '下篇' : '上篇'}
                  </em>
                  <span>{question.type === 'single' ? '单选题' : '多选题'}</span>
                  <span>{question.topic}</span>
                  {question.crossSubject && <em className="scope-tag">跨科延伸</em>}
                  {question.coverage === 'partial' && <em className="scope-tag">含拓展要点</em>}
                </span>
                <div className="question-pager">
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="上一题"
                    disabled={currentIndex <= 0}
                    onClick={() => selectQuestion(visibleQuestions[currentIndex - 1].id)}
                  >
                    <ArrowLeft size={16} />
                  </button>
                  <span>
                    {currentIndex + 1} / {visibleQuestions.length}
                  </span>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="下一题"
                    disabled={currentIndex >= visibleQuestions.length - 1}
                    onClick={() => selectQuestion(visibleQuestions[currentIndex + 1].id)}
                  >
                    <ArrowRight size={16} />
                  </button>
                </div>
              </div>

              <div ref={dotsRowRef} className="question-dots" aria-label="题号速跳">
                {visibleQuestions.map((item, idx) => {
                  const latest = latestAttemptFor(studyState, item.id);
                  const stateClass = latest ? (latest.correct ? 'is-pass' : 'is-miss') : '';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`question-dot ${item.id === question.id ? 'is-current' : ''} ${stateClass}`}
                      aria-current={item.id === question.id ? 'step' : undefined}
                      aria-label={`第 ${idx + 1} 题：${item.year}年第${item.number}题 ${item.topic}`}
                      onClick={() => selectQuestion(item.id)}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <p className="question-stem">{question.stem}</p>

              <fieldset className="question-options">
                <legend className="sr-only">
                  {question.type === 'single' ? '选择唯一正确选项' : '选择所有正确选项'}
                </legend>
                {question.options.map(([letter, text]) => {
                  const checked = submitted ? submitted.answer.includes(letter) : selected.includes(letter);
                  const isRight = question.answer.includes(letter);
                  let optionState = '';
                  if (submitted) {
                    if (isRight) optionState = 'is-correct';
                    else if (checked) optionState = 'is-wrong';
                  }
                  return (
                    <label key={letter} className={`question-option ${checked ? 'is-picked' : ''} ${optionState}`}>
                      <input
                        type={question.type === 'single' ? 'radio' : 'checkbox'}
                        name={`q-${question.id}`}
                        value={letter}
                        checked={checked}
                        disabled={Boolean(submitted)}
                        onChange={() => toggleOption(letter)}
                      />
                      <span className="option-badge">{letter}</span>
                      <span className="option-text">{text}</span>
                    </label>
                  );
                })}
              </fieldset>

              {!submitted ? (
                <div className="question-actions">
                  <button
                    type="button"
                    className="reveal-button"
                    disabled={selected.length === 0}
                    onClick={handleSubmit}
                  >
                    提交答案 <Check size={16} />
                  </button>
                  <span className="question-hint">
                    {question.type === 'multiple' ? '多选题需全部选对才计正确' : '请先独立回忆再提交'}
                  </span>
                </div>
              ) : (
                <div className="question-feedback" role="status">
                  <div className={`verdict-banner ${submitted.correct ? 'is-correct' : 'is-wrong'}`}>
                    <strong>
                      {submitted.correct ? (
                        <>
                          <Check size={16} /> 回答正确
                        </>
                      ) : (
                        <>
                          <X size={16} /> 你选了 {submitted.answer}，正确答案：{question.answer}
                        </>
                      )}
                    </strong>
                    <span>
                      {firstAttempt ? `首次：${firstAttempt.correct ? '对' : '错'}` : ''}
                      {schedule ? ` · 下次复习：${REVIEW_DAYS[schedule.step]} 天后` : ''}
                    </span>
                  </div>

                  <p className="question-explanation">{question.explanation}</p>
                  {question.scopeNote && <p className="scope-note">{question.scopeNote}</p>}

                  <ul className="option-notes">
                    {question.options.map(([letter]) => {
                      const targetId = question.optionReplay?.[letter];
                      const targetEvent = targetId ? eventById[targetId] : null;
                      const isAnswer = question.answer.includes(letter);
                      const isTargetPrc = targetEvent ? volumeIdForEvent(targetEvent.id) === 'prc' : false;
                      return (
                        <li key={letter} className={isAnswer ? 'is-answer' : ''}>
                          <div>
                            <strong>{letter} 项：</strong>
                            <span>{question.notes?.[letter]}</span>
                          </div>
                          {targetEvent && (
                            <button
                              type="button"
                              className="text-button replay-link"
                              onClick={() => jumpToMap(targetEvent.id)}
                            >
                              {isTargetPrc ? '下篇 · ' : '上篇 · '}播放「{targetEvent.title}」
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>

                  <div className="question-footer-actions">
                    {eventById[question.replay] && (
                      <button
                        type="button"
                        className="jump-button inline-jump"
                        onClick={() => jumpToMap(question.replay)}
                      >
                        播放本题「{eventById[question.replay].title}」
                        <ArrowRight size={16} />
                      </button>
                    )}
                    <div className="question-next-row">
                      <button type="button" className="text-button" onClick={handleRetry}>
                        重做此题
                      </button>
                      {currentIndex < visibleQuestions.length - 1 && (
                        <button
                          type="button"
                          className="reveal-button"
                          onClick={() => selectQuestion(visibleQuestions[currentIndex + 1].id)}
                        >
                          下一题 <ArrowRight size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </article>
          )}
        </div>
      )}

      <button
        type="button"
        className="study-backup-trigger"
        onClick={() => {
          setConfirmReset(false);
          setBackupOpen(true);
        }}
      >
        <span>{onExportBackup ? '备份与管理学习记录' : '管理学习记录'}</span>
        <small>
          {studyState.attempts.length} 次作答 · {Object.keys(studyState.mastery).length} 条掌握
        </small>
      </button>

      <ModalSheet
        open={backupOpen}
        onClose={() => setBackupOpen(false)}
        title={onExportBackup ? '备份与管理学习记录' : '管理学习记录'}
        titleId="study-backup-title"
        closeLabel="关闭学习记录弹窗"
        className="study-backup-sheet"
        bodyClassName="backup-body"
        captureEscape
      >
        <p>
          {onExportBackup ? '当前保存在本机浏览器' : '当前学习记录'}：共 {studyState.attempts.length} 次真题作答、
          {Object.keys(studyState.mastery).length} 条史事掌握度标记。
        </p>
        <div className="backup-actions">
          {onExportBackup && (
            <>
              <button
                type="button"
                onClick={() => {
                  onExportBackup();
                  setBackupMessage('已保存记录备份文件，可在其他设备导入恢复。');
                }}
              >
                <DownloadSimple size={15} />
                导出记录备份
              </button>
              <button type="button" onClick={() => fileInputRef.current?.click()}>
                <UploadSimple size={15} />
                从备份恢复（自动合并）
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={handleFileChange}
              />
            </>
          )}
          {!confirmReset ? (
            <button
              type="button"
              className="danger-button"
              onClick={() => setConfirmReset(true)}
            >
              <Trash size={15} />
              清空全部记录
            </button>
          ) : (
            <div className="reset-confirm-box" role="alert">
              <p className="reset-confirm-warn">
                将永久清除本机 {studyState.attempts.length} 次作答与{' '}
                {Object.keys(studyState.mastery).length} 条掌握度标记（清空后 8 秒内可撤销）。
              </p>
              <span className="reset-confirm">
                {onExportBackup && (
                  <button
                    type="button"
                    onClick={() => {
                      onExportBackup();
                      setBackupMessage('已先为你导出记录备份。');
                    }}
                  >
                    先导出备份
                  </button>
                )}
                <button
                  type="button"
                  className="danger-button"
                  onClick={() => {
                    onResetStudy();
                    setSessionDueIds([]);
                    setSubmittedByQuestion({});
                    setSelected([]);
                    setConfirmReset(false);
                    setBackupMessage('已清空本机学习记录。');
                  }}
                >
                  永久清空
                </button>
                <button type="button" onClick={() => setConfirmReset(false)}>
                  取消
                </button>
              </span>
            </div>
          )}
        </div>
        {backupMessage && (
          <p className="backup-status" role="status">
            {backupMessage}
          </p>
        )}
      </ModalSheet>
    </div>
  );
}
