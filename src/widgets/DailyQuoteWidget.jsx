import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Plus,
  Quote,
  Shuffle,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { getWidgetState, setWidgetState } from '../core/db';
import {
  isNativeAndroidApp,
  syncHomeScreenQuoteWidget,
} from '../core/nativeWidgetBridge';
import { copyToClipboardSafe } from '../core/androidAlarmBridge';

const STARTER_QUOTES = [
  { id: 'q-1', text: 'Nothing but Creativity', author: 'Daily Mantra' },
  {
    id: 'q-2',
    text: 'Clarity comes from action, not thought.',
    author: 'Marie Forleo',
  },
  {
    id: 'q-3',
    text: 'Build offline first. Own your tools.',
    author: 'PocketVault',
  },
  {
    id: 'q-4',
    text: 'Small consistent steps compound fast.',
    author: 'Daily Focus',
  },
];

export const DAILY_QUOTE_DEFAULT_STATE = {
  activeId: 'q-1',
  quotes: STARTER_QUOTES,
};

export default function DailyQuoteWidget({
  widgetId = 'daily-quote',
  onUpdateSummary,
}) {
  const [state, setState] = useState(DAILY_QUOTE_DEFAULT_STATE);
  const [loaded, setLoaded] = useState(false);

  const [newText, setNewText] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [copied, setCopied] = useState(false);

  const isNative = useMemo(() => isNativeAndroidApp(), []);

  useEffect(() => {
    let active = true;
    getWidgetState(widgetId, DAILY_QUOTE_DEFAULT_STATE).then((saved) => {
      if (!active) return;
      const quotes =
        saved && Array.isArray(saved.quotes) && saved.quotes.length > 0
          ? saved.quotes
          : STARTER_QUOTES;
      const activeId = saved?.activeId || quotes[0].id;
      setState({ activeId, quotes });
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [widgetId]);

  const activeQuote = useMemo(() => {
    return (
      state.quotes.find((q) => q.id === state.activeId) ||
      state.quotes[0] ||
      STARTER_QUOTES[0]
    );
  }, [state]);

  useEffect(() => {
    if (!loaded) return;
    setWidgetState(widgetId, state);

    if (typeof onUpdateSummary === 'function') {
      const preview =
        activeQuote.text.length > 26
          ? `${activeQuote.text.slice(0, 26)}…`
          : activeQuote.text;
      onUpdateSummary({
        badge: `"${preview}"`,
        detail: activeQuote.author || 'Sticker Quote',
        highlight: false,
      });
    }

    syncHomeScreenQuoteWidget({
      quote: activeQuote.text,
      author: activeQuote.author,
      widgetId,
    });
  }, [loaded, state, activeQuote, widgetId, onUpdateSummary]);

  const handleShuffle = () => {
    if (state.quotes.length <= 1) return;
    const others = state.quotes.filter((q) => q.id !== activeQuote.id);
    const next = others[Math.floor(Math.random() * others.length)];
    setState((prev) => ({ ...prev, activeId: next.id }));
  };

  const handleAddQuote = (e) => {
    e.preventDefault();
    const cleanText = newText.trim();
    if (!cleanText) return;
    const item = {
      id: `q-${Date.now()}`,
      text: cleanText,
      author: newAuthor.trim() || 'Personal',
    };
    setState((prev) => ({
      activeId: item.id,
      quotes: [item, ...prev.quotes],
    }));
    setNewText('');
    setNewAuthor('');
  };

  const handleDeleteQuote = (id) => {
    if (state.quotes.length <= 1) return;
    setState((prev) => {
      const nextQuotes = prev.quotes.filter((q) => q.id !== id);
      const nextActive =
        prev.activeId === id ? nextQuotes[0].id : prev.activeId;
      return { activeId: nextActive, quotes: nextQuotes };
    });
  };

  const handleCopy = async () => {
    const ok = await copyToClipboardSafe(
      `"${activeQuote.text}" — ${activeQuote.author}`
    );
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 rounded-xl border border-[#e5e7eb] bg-[#ffffff] px-4 py-3 text-xs text-[#6b7280]">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 shrink-0 text-[#c2410c]" />
          <span>
            {isNative
              ? 'Synced to PocketVault Sticker Quote (2×2) home widget'
              : '2×2 Sticker Quote card — syncs to Android home widget in APK.'}
          </span>
        </div>
      </div>

      {/* Editorial 2x2 Sticker Quote Card Preview */}
      <div className="mx-auto max-w-xs rounded-2xl border border-[#e5e7eb] bg-[#ffffff] p-6 space-y-5">
        <div className="flex items-center justify-between">
          <Quote className="h-5 w-5 text-[#c2410c]" />
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy quote"
              className="rounded-md border border-[#e5e7eb] p-1.5 text-[#6b7280] hover:text-[#111827] cursor-pointer"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-[#15803d]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={handleShuffle}
              aria-label="Shuffle quote"
              className="inline-flex items-center gap-1 rounded-md border border-[#e5e7eb] bg-[#f8f9fa] px-2.5 py-1 text-[11px] font-semibold text-[#111827] hover:border-[#c2410c] cursor-pointer"
            >
              <Shuffle className="h-3 w-3 text-[#c2410c]" />
              Next
            </button>
          </div>
        </div>

        <div className="py-4 text-center">
          <p className="text-xl font-bold leading-snug tracking-tight text-[#111827]">
            {activeQuote.text}
          </p>
          {activeQuote.author && (
            <p className="mono-numeric mt-3 text-[11px] font-medium uppercase tracking-wider text-[#6b7280]">
              {activeQuote.author}
            </p>
          )}
        </div>
      </div>

      {/* Add Custom Mantra / Quote */}
      <form
        onSubmit={handleAddQuote}
        className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-4 space-y-2.5"
      >
        <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
          Add Custom Sticker Quote
        </span>
        <input
          type="text"
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          placeholder="Short quote or daily reminder..."
          className="w-full min-h-[42px] rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-3.5 text-sm text-[#111827] placeholder:text-[#6b7280] focus:border-[#c2410c] focus:bg-[#ffffff] focus:outline-none"
        />
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newAuthor}
            onChange={(e) => setNewAuthor(e.target.value)}
            placeholder="Tag or author (optional)"
            className="min-w-0 flex-1 min-h-[40px] rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-3.5 text-xs text-[#111827] placeholder:text-[#6b7280] focus:border-[#c2410c] focus:bg-[#ffffff] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newText.trim()}
            className="inline-flex h-[40px] shrink-0 items-center gap-1.5 rounded-lg bg-[#c2410c] px-4 text-xs font-semibold text-[#ffffff] hover:opacity-95 disabled:opacity-40 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Pin Quote
          </button>
        </div>
      </form>

      {/* Saved Quotes Picker */}
      <div className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-4 space-y-2">
        <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
          Saved Stickers ({state.quotes.length})
        </span>
        <div className="space-y-1.5">
          {state.quotes.map((q) => {
            const selected = q.id === activeQuote.id;
            return (
              <div
                key={q.id}
                className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 transition-colors ${
                  selected
                    ? 'border-[#c2410c] bg-[#c2410c]/5'
                    : 'border-[#e5e7eb] bg-[#f8f9fa]'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setState((prev) => ({ ...prev, activeId: q.id }))
                  }
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <p className="truncate text-xs font-semibold text-[#111827]">
                    {q.text}
                  </p>
                  <p className="text-[10px] text-[#6b7280]">{q.author}</p>
                </button>
                {state.quotes.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteQuote(q.id)}
                    aria-label="Delete quote"
                    className="p-1 text-[#6b7280] hover:text-[#c2410c] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
