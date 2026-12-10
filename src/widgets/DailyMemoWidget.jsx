import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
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

function formatEditorialDate(ts = Date.now()) {
  return new Date(ts).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const DAILY_MEMO_DEFAULT_STATE = {
  lines: [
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
  ],
  updatedAt: Date.now(),
};

export default function DailyMemoWidget({
  widgetId = 'daily-memo',
  onUpdateSummary,
}) {
  const [state, setState] = useState(DAILY_MEMO_DEFAULT_STATE);
  const [loaded, setLoaded] = useState(false);

  const [newLine, setNewLine] = useState('');
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [copied, setCopied] = useState(false);
  const [syncStatus, setSyncStatus] = useState('');

  const isNative = useMemo(() => isNativeAndroidApp(), []);
  const dateLabel = useMemo(
    () => formatEditorialDate(state.updatedAt || Date.now()),
    [state.updatedAt]
  );

  useEffect(() => {
    let active = true;
    getWidgetState(widgetId, DAILY_MEMO_DEFAULT_STATE).then((saved) => {
      if (!active) return;
      const normalized =
        saved && Array.isArray(saved.lines)
          ? saved
          : DAILY_MEMO_DEFAULT_STATE;
      setState(normalized);
      setBulkText(normalized.lines.join('\n'));
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [widgetId]);

  useEffect(() => {
    if (!loaded) return;
    setWidgetState(widgetId, state);

    if (typeof onUpdateSummary === 'function') {
      onUpdateSummary({
        badge: `${state.lines.length} ${
          state.lines.length === 1 ? 'line' : 'lines'
        }`,
        detail: dateLabel,
        highlight: false,
      });
    }

    syncHomeScreenMemoWidget({
      lines: state.lines,
      dateLabel,
      widgetId,
    }).then((res) => {
      if (res.synced) {
        setSyncStatus('Synced to Android home widget');
      }
    });
  }, [loaded, state, dateLabel, widgetId, onUpdateSummary]);

  const handleAddLine = (e) => {
    e.preventDefault();
    const clean = newLine.trim();
    if (!clean) return;
    const nextLines = [...state.lines, clean];
    setState({ lines: nextLines, updatedAt: Date.now() });
    setBulkText(nextLines.join('\n'));
    setNewLine('');
  };

  const handleDeleteLine = (index) => {
    const nextLines = state.lines.filter((_, i) => i !== index);
    setState({ lines: nextLines, updatedAt: Date.now() });
    setBulkText(nextLines.join('\n'));
  };

  const handleSaveBulk = () => {
    const nextLines = bulkText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    setState({ lines: nextLines, updatedAt: Date.now() });
    setBulkMode(false);
  };

  const handleCopyAll = async () => {
    const payload = `${state.lines.join('\n')}\n\n${dateLabel}`;
    const ok = await copyToClipboardSafe(payload);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <div className="space-y-4">
      {/* Native Home Widget Sync Status */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-[#e5e7eb] bg-[#ffffff] px-4 py-3">
        <div className="flex items-center gap-2.5 text-xs text-[#6b7280]">
          <Smartphone className="h-4 w-4 shrink-0 text-[#c2410c]" />
          <span>
            {isNative
              ? syncStatus || 'Connected to Android Home Screen Widget'
              : 'Home-screen card preview — syncs automatically inside the Android APK build.'}
          </span>
        </div>
        <button
          type="button"
          onClick={handleCopyAll}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-2.5 py-1.5 text-xs font-semibold text-[#111827] hover:border-[#111827] cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#15803d]" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy
            </>
          )}
        </button>
      </div>

      {/* Editorial Home-Screen Style Card Preview */}
      <div className="rounded-2xl border border-[#e5e7eb] bg-[#ffffff] p-5">
        <div className="mb-3 flex items-center justify-between border-b border-[#e5e7eb] pb-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6b7280]">
            Pinboard Card
          </span>
          <button
            type="button"
            onClick={() => {
              setBulkText(state.lines.join('\n'));
              setBulkMode((v) => !v);
            }}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#c2410c] cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5" />
            {bulkMode ? 'Done' : 'Edit Lines'}
          </button>
        </div>

        {bulkMode ? (
          <div className="space-y-3">
            <textarea
              rows={Math.max(8, state.lines.length + 1)}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder="One memo line per row..."
              className="w-full rounded-xl border border-[#e5e7eb] bg-[#f8f9fa] p-3.5 text-sm leading-relaxed text-[#111827] focus:border-[#c2410c] focus:bg-[#ffffff] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSaveBulk}
              className="w-full min-h-[42px] rounded-lg bg-[#c2410c] text-xs font-semibold text-[#ffffff] hover:opacity-95 cursor-pointer"
            >
              Save Pinboard Lines
            </button>
          </div>
        ) : (
          <div className="space-y-1.5">
            {state.lines.length === 0 ? (
              <p className="py-4 text-sm text-[#6b7280]">
                No memo lines yet. Add your first line below.
              </p>
            ) : (
              state.lines.map((line, idx) => (
                <div
                  key={`${idx}-${line}`}
                  className="group flex items-start justify-between gap-2 rounded-lg px-1 py-0.5 hover:bg-[#f8f9fa]"
                >
                  <p className="text-[15px] leading-snug text-[#111827]">
                    {line}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleDeleteLine(idx)}
                    aria-label={`Remove line ${idx + 1}`}
                    className="shrink-0 p-1 text-[#6b7280] opacity-60 hover:text-[#c2410c] hover:opacity-100 cursor-pointer"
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
          placeholder="Add a line to your home widget..."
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
