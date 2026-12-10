import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { getWidgetState, setWidgetState } from '../core/db';
import {
  isNativeAndroidApp,
  syncHomeScreenMemoWidget,
} from '../core/nativeWidgetBridge';
import { copyToClipboardSafe } from '../core/androidAlarmBridge';

function getDateKey(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDateKeyLabel(dateKey) {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function normalizeItem(entry, index = 0) {
  if (typeof entry === 'string') {
    return {
      id: `memo-${Date.now()}-${index}`,
      text: entry,
      done: false,
    };
  }
  return {
    id: entry?.id || `memo-${Date.now()}-${index}`,
    text: String(entry?.text || ''),
    done: Boolean(entry?.done),
  };
}

const STARTER_LINES = [
  'Current Affairs - Technology',
  'Photo - laptop lamp light',
  'Build my money app fully offline.',
  'Health advice',
  'Ai cert',
  'Github profile',
  'Reading',
  'RD account',
  'To do list - daily tracker.',
  'Llm sql',
];

export function createDailyMemoDefaultState() {
  const todayKey = getDateKey(0);
  return {
    selectedDate: todayKey,
    pinnedDate: todayKey,
    hideCompletedOnWidget: false,
    listsByDate: {
      [todayKey]: {
        items: STARTER_LINES.map((text, idx) => ({
          id: `starter-${idx}`,
          text,
          done: false,
        })),
        updatedAt: Date.now(),
      },
    },
  };
}

export const DAILY_MEMO_DEFAULT_STATE = createDailyMemoDefaultState();

function normalizeState(saved) {
  const todayKey = getDateKey(0);
  if (!saved || typeof saved !== 'object') {
    return createDailyMemoDefaultState();
  }

  // Migrate legacy { lines: [...], updatedAt } structure cleanly
  if (Array.isArray(saved.lines) && !saved.listsByDate) {
    return {
      selectedDate: todayKey,
      pinnedDate: todayKey,
      hideCompletedOnWidget: false,
      listsByDate: {
        [todayKey]: {
          items: saved.lines.map(normalizeItem).filter((i) => i.text.trim()),
          updatedAt: saved.updatedAt || Date.now(),
        },
      },
    };
  }

  const listsByDate = {};
  for (const [key, list] of Object.entries(saved.listsByDate || {})) {
    listsByDate[key] = {
      items: Array.isArray(list?.items)
        ? list.items.map(normalizeItem).filter((i) => i.text.trim())
        : [],
      updatedAt: list?.updatedAt || Date.now(),
    };
  }

  if (!listsByDate[todayKey]) {
    listsByDate[todayKey] = { items: [], updatedAt: Date.now() };
  }

  return {
    selectedDate: saved.selectedDate || todayKey,
    pinnedDate: saved.pinnedDate || todayKey,
    hideCompletedOnWidget: Boolean(saved.hideCompletedOnWidget),
    listsByDate,
  };
}

export default function DailyMemoWidget({
  widgetId = 'daily-memo',
  onUpdateSummary,
}) {
  const [state, setState] = useState(() => createDailyMemoDefaultState());
  const [loaded, setLoaded] = useState(false);

  const [newLine, setNewLine] = useState('');
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [copied, setCopied] = useState(false);
  const [syncBanner, setSyncBanner] = useState('');

  const todayKey = getDateKey(0);
  const tomorrowKey = getDateKey(1);
  const isNative = useMemo(() => isNativeAndroidApp(), []);

  const activeDateKey = state.selectedDate || todayKey;
  const activeList = state.listsByDate[activeDateKey] || {
    items: [],
    updatedAt: Date.now(),
  };
  const dateLabel = formatDateKeyLabel(activeDateKey);
  const pinnedDateKey = state.pinnedDate || todayKey;

  useEffect(() => {
    let active = true;
    getWidgetState(widgetId, DAILY_MEMO_DEFAULT_STATE).then((saved) => {
      if (!active) return;
      const normalized = normalizeState(saved);
      setState(normalized);
      const currentItems =
        normalized.listsByDate[normalized.selectedDate]?.items || [];
      setBulkText(currentItems.map((i) => i.text).join('\n'));
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [widgetId]);

  useEffect(() => {
    if (!loaded) return;
    setWidgetState(widgetId, state);

    const todayItems = state.listsByDate[todayKey]?.items || [];
    const tomorrowItems = state.listsByDate[tomorrowKey]?.items || [];
    const pendingToday = todayItems.filter((i) => !i.done).length;

    if (typeof onUpdateSummary === 'function') {
      onUpdateSummary({
        badge: `${pendingToday} left today`,
        detail:
          tomorrowItems.length > 0
            ? `${tomorrowItems.length} planned next day`
            : formatDateKeyLabel(todayKey),
        highlight: tomorrowItems.length > 0,
      });
    }

    const pinnedList = state.listsByDate[pinnedDateKey] || { items: [] };
    const widgetLines = pinnedList.items
      .filter((item) => !(state.hideCompletedOnWidget && item.done))
      .map((item) => (item.done ? `✓ ${item.text}` : item.text));

    syncHomeScreenMemoWidget({
      lines: widgetLines,
      dateLabel: formatDateKeyLabel(pinnedDateKey),
      widgetId,
    }).then((res) => {
      if (res.synced) {
        setSyncBanner(
          `Home widget synced (${formatDateKeyLabel(pinnedDateKey)})`
        );
      }
    });
  }, [
    loaded,
    state,
    todayKey,
    tomorrowKey,
    pinnedDateKey,
    widgetId,
    onUpdateSummary,
  ]);

  const updateActiveItems = (updater, targetDateKey = activeDateKey) => {
    setState((prev) => {
      const current = prev.listsByDate[targetDateKey]?.items || [];
      const nextItems = updater(current);
      return {
        ...prev,
        listsByDate: {
          ...prev.listsByDate,
          [targetDateKey]: {
            items: nextItems,
            updatedAt: Date.now(),
          },
        },
      };
    });
  };

  const handleSelectDate = (nextDateKey) => {
    setBulkMode(false);
    setState((prev) => {
      const existing = prev.listsByDate[nextDateKey];
      const nextLists = existing
        ? prev.listsByDate
        : {
            ...prev.listsByDate,
            [nextDateKey]: { items: [], updatedAt: Date.now() },
          };
      const items = nextLists[nextDateKey].items;
      setBulkText(items.map((i) => i.text).join('\n'));
      return {
        ...prev,
        selectedDate: nextDateKey,
        listsByDate: nextLists,
      };
    });
  };

  const handleCreateNextDayList = ({ carryUnfinished = false } = {}) => {
    setBulkMode(false);
    setState((prev) => {
      const todayItems = prev.listsByDate[todayKey]?.items || [];
      const existingTomorrow = prev.listsByDate[tomorrowKey]?.items || [];

      let nextTomorrowItems;
      if (carryUnfinished) {
        const existingTexts = new Set(
          existingTomorrow.map((i) => i.text.toLowerCase())
        );
        const carried = todayItems
          .filter((i) => !i.done && !existingTexts.has(i.text.toLowerCase()))
          .map((i, idx) => ({
            id: `next-${Date.now()}-${idx}`,
            text: i.text,
            done: false,
          }));
        nextTomorrowItems = [...existingTomorrow, ...carried];
      } else {
        nextTomorrowItems = [];
      }

      setBulkText(nextTomorrowItems.map((i) => i.text).join('\n'));
      return {
        ...prev,
        selectedDate: tomorrowKey,
        listsByDate: {
          ...prev.listsByDate,
          [tomorrowKey]: {
            items: nextTomorrowItems,
            updatedAt: Date.now(),
          },
        },
      };
    });

    setSyncBanner(
      carryUnfinished
        ? `Moved unfinished items into ${formatDateKeyLabel(tomorrowKey)}`
        : `Created fresh Next-Day list for ${formatDateKeyLabel(tomorrowKey)}`
    );
  };

  const handleAddLine = (e) => {
    e.preventDefault();
    const clean = newLine.trim();
    if (!clean) return;
    updateActiveItems((items) => [
      ...items,
      {
        id: `memo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: clean,
        done: false,
      },
    ]);
    setNewLine('');
  };

  const handleToggleItem = (id) => {
    updateActiveItems((items) =>
      items.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item
      )
    );
  };

  const handleDeleteItem = (id) => {
    updateActiveItems((items) => items.filter((item) => item.id !== id));
  };

  const handleClearCompleted = () => {
    updateActiveItems((items) => items.filter((item) => !item.done));
  };

  const handleSaveBulk = () => {
    const rawLines = bulkText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    updateActiveItems((prevItems) => {
      const doneMap = new Map(
        prevItems.map((i) => [i.text.toLowerCase(), i.done])
      );
      return rawLines.map((text, idx) => ({
        id: `memo-${Date.now()}-${idx}`,
        text,
        done: doneMap.get(text.toLowerCase()) || false,
      }));
    });
    setBulkMode(false);
  };

  const handleCopyAll = async () => {
    const formatted = activeList.items
      .map((i) => `${i.done ? '[x]' : '[ ]'} ${i.text}`)
      .join('\n');
    const ok = await copyToClipboardSafe(`${formatted}\n\n${dateLabel}`);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  const completedCount = activeList.items.filter((i) => i.done).length;
  const totalCount = activeList.items.length;
  const todayUnfinishedCount = (state.listsByDate[todayKey]?.items || []).filter(
    (i) => !i.done
  ).length;
  const tomorrowCount = (state.listsByDate[tomorrowKey]?.items || []).length;

  return (
    <div className="space-y-4">
      {/* Native Home Widget Sync Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#e5e7eb] bg-[#ffffff] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5 text-xs text-[#6b7280]">
          <Smartphone className="h-4 w-4 shrink-0 text-[#c2410c]" />
          <span className="truncate">
            {syncBanner ||
              (isNative
                ? `Home widget pinned to ${formatDateKeyLabel(pinnedDateKey)}`
                : 'Tap any line to complete, or plan Next Day in advance.')}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              setState((prev) => ({
                ...prev,
                hideCompletedOnWidget: !prev.hideCompletedOnWidget,
              }))
            }
            title="Toggle showing completed lines on Android Home Widget"
            className="inline-flex items-center gap-1 rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-2.5 py-1.5 text-[11px] font-semibold text-[#111827] hover:border-[#111827] cursor-pointer"
          >
            {state.hideCompletedOnWidget ? (
              <EyeOff className="h-3.5 w-3.5 text-[#c2410c]" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
            {state.hideCompletedOnWidget ? 'Hiding Done' : 'Show Done'}
          </button>

          <button
            type="button"
            onClick={handleCopyAll}
            className="inline-flex items-center gap-1 rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-2.5 py-1.5 text-[11px] font-semibold text-[#111827] hover:border-[#111827] cursor-pointer"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#15803d]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      {/* Day Switcher & Next-Day Prior Planner */}
      <div className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-3 space-y-2.5">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => handleSelectDate(todayKey)}
            className={`min-h-[40px] rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer ${
              activeDateKey === todayKey
                ? 'border-[#c2410c] bg-[#c2410c] text-[#ffffff]'
                : 'border-[#e5e7eb] bg-[#f8f9fa] text-[#111827]'
            }`}
          >
            Today ({formatDateKeyLabel(todayKey).split(',')[0]})
          </button>

          <button
            type="button"
            onClick={() => handleSelectDate(tomorrowKey)}
            className={`min-h-[40px] rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer ${
              activeDateKey === tomorrowKey
                ? 'border-[#c2410c] bg-[#c2410c] text-[#ffffff]'
                : 'border-[#e5e7eb] bg-[#f8f9fa] text-[#111827]'
            }`}
          >
            Next Day ({tomorrowCount})
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {todayUnfinishedCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  handleCreateNextDayList({ carryUnfinished: true })
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-2.5 text-[11px] font-semibold text-[#111827] hover:border-[#c2410c] hover:text-[#c2410c] cursor-pointer"
              >
                <ArrowRight className="h-3.5 w-3.5 text-[#c2410c]" />
                Carry {todayUnfinishedCount} Pending to Next Day
              </button>
            )}

            <button
              type="button"
              onClick={() => handleCreateNextDayList({ carryUnfinished: false })}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-2.5 text-[11px] font-semibold text-[#111827] hover:border-[#111827] cursor-pointer"
            >
              <CalendarPlus className="h-3.5 w-3.5 text-[#c2410c]" />
              New Next-Day List
            </button>
          </div>

          {pinnedDateKey !== activeDateKey && (
            <button
              type="button"
              onClick={() =>
                setState((prev) => ({ ...prev, pinnedDate: activeDateKey }))
              }
              className="rounded-lg border border-[#c2410c] bg-[#c2410c]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#c2410c] cursor-pointer"
            >
              Pin to Home Widget
            </button>
          )}
        </div>
      </div>

      {/* Editorial Pinboard Card with Click-to-Complete */}
      <div className="rounded-2xl border border-[#e5e7eb] bg-[#ffffff] p-5">
        <div className="mb-3 flex items-center justify-between border-b border-[#e5e7eb] pb-2.5">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6b7280]">
              {activeDateKey === tomorrowKey
                ? 'Next-Day Pinboard'
                : 'Today Pinboard'}
            </span>
            <span className="mono-numeric text-[11px] font-semibold text-[#c2410c]">
              {completedCount}/{totalCount}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {completedCount > 0 && !bulkMode && (
              <button
                type="button"
                onClick={handleClearCompleted}
                className="text-xs font-medium text-[#6b7280] hover:text-[#c2410c] cursor-pointer"
              >
                Clear Done
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setBulkText(activeList.items.map((i) => i.text).join('\n'));
                setBulkMode((v) => !v);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#c2410c] cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5" />
              {bulkMode ? 'Cancel' : 'Edit Lines'}
            </button>
          </div>
        </div>

        {bulkMode ? (
          <div className="space-y-3">
            <textarea
              rows={Math.max(8, activeList.items.length + 1)}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder="One memo / to-do item per line..."
              className="w-full rounded-xl border border-[#e5e7eb] bg-[#f8f9fa] p-3.5 text-sm leading-relaxed text-[#111827] focus:border-[#c2410c] focus:bg-[#ffffff] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSaveBulk}
              className="w-full min-h-[42px] rounded-lg bg-[#c2410c] text-xs font-semibold text-[#ffffff] hover:opacity-95 cursor-pointer"
            >
              Save {dateLabel} List
            </button>
          </div>
        ) : (
          <div className="space-y-1.5">
            {activeList.items.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#6b7280]">
                No items yet for {dateLabel}. Add items below to plan ahead.
              </p>
            ) : (
              activeList.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-transparent px-1.5 py-1 hover:border-[#e5e7eb] hover:bg-[#f8f9fa] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => handleToggleItem(item.id)}
                    className="flex min-w-0 flex-1 min-h-[36px] items-center gap-3 text-left cursor-pointer"
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                        item.done
                          ? 'border-[#c2410c] bg-[#c2410c] text-[#ffffff]'
                          : 'border-[#6b7280] bg-[#ffffff]'
                      }`}
                    >
                      {item.done && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                    </span>
                    <span
                      className={`text-[15px] leading-snug transition-all ${
                        item.done
                          ? 'line-through text-[#6b7280] opacity-75'
                          : 'text-[#111827]'
                      }`}
                    >
                      {item.text}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteItem(item.id)}
                    aria-label="Remove item"
                    className="shrink-0 p-1.5 text-[#6b7280] hover:text-[#c2410c] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}

            <div className="pt-4 text-right">
              <span className="mono-numeric text-xs font-medium text-[#6b7280]">
                {dateLabel}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Quick Line Append */}
      <form
        onSubmit={handleAddLine}
        className="flex items-center gap-2 rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-3"
      >
        <input
          type="text"
          value={newLine}
          onChange={(e) => setNewLine(e.target.value)}
          placeholder={
            activeDateKey === tomorrowKey
              ? `Add item for ${dateLabel}...`
              : 'Add item to pinboard...'
          }
          className="min-w-0 flex-1 min-h-[42px] rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-3.5 text-sm text-[#111827] placeholder:text-[#6b7280] focus:border-[#c2410c] focus:bg-[#ffffff] focus:outline-none"
        />
        <button
          type="submit"
          disabled={!newLine.trim()}
          className="flex h-[42px] shrink-0 items-center gap-1.5 rounded-lg bg-[#c2410c] px-4 text-xs font-semibold text-[#ffffff] hover:opacity-95 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          <Plus className="h-4 w-4" />
          Add
        </button>
      </form>
    </div>
  );
}
