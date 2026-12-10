import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  Check,
  CheckSquare,
  Copy,
  FileText,
  Pin,
  Plus,
  Search,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { getWidgetState, setWidgetState } from '../core/db';
import { syncHomeScreenMemoWidget } from '../core/nativeWidgetBridge';
import { buildChecklistCardMemoPayload } from '../core/widgetSync';

export const NOTES_DEFAULT_STATE = {
  cards: [
    {
      id: 'note-welcome',
      type: 'checklist',
      title: 'Offline Field Kit',
      tag: 'General',
      pinned: true,
      body: '',
      items: [
        { id: 'i-1', text: 'Install PocketVault to Home Screen', done: false },
        { id: 'i-2', text: 'Export JSON vault backup before travel', done: false },
      ],
      updatedAt: Date.now() - 1800_000,
    },
  ],
};

const TAGS = ['General', 'Work', 'Ideas', 'Errands'];

function formatTimestamp(ts) {
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export default function QuickVaultNotesWidget({
  widgetId = 'quick-vault-notes',
  onUpdateSummary,
}) {
  const [state, setState] = useState(NOTES_DEFAULT_STATE);
  const [loaded, setLoaded] = useState(false);

  const [cardType, setCardType] = useState('note');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [checklistDraft, setChecklistDraft] = useState('');
  const [tag, setTag] = useState('General');
  const [pinned, setPinned] = useState(false);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [copiedId, setCopiedId] = useState(null);
  const [addingItemCardId, setAddingItemCardId] = useState(null);
  const [newCardItemText, setNewCardItemText] = useState('');

  useEffect(() => {
    let active = true;
    getWidgetState(widgetId, NOTES_DEFAULT_STATE).then((saved) => {
      if (!active) return;
      const normalized =
        saved && Array.isArray(saved.cards) ? saved : NOTES_DEFAULT_STATE;
      setState(normalized);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [widgetId]);

  useEffect(() => {
    if (!loaded) return;
    setWidgetState(widgetId, state);

    const syncedChecklist = (state.cards || []).find(
      (c) => c.type === 'checklist' && c.syncToHomeWidget
    );
    if (syncedChecklist) {
      syncHomeScreenMemoWidget(buildChecklistCardMemoPayload(syncedChecklist));
    }

    if (typeof onUpdateSummary === 'function') {
      const cards = Array.isArray(state.cards) ? state.cards : [];
      const pinnedCount = cards.filter((c) => c.pinned).length;
      onUpdateSummary({
        badge: `${cards.length} ${cards.length === 1 ? 'Card' : 'Cards'}`,
        detail: pinnedCount > 0 ? `${pinnedCount} pinned` : 'IndexedDB vault',
        highlight: false,
      });
    }
  }, [loaded, state, widgetId, onUpdateSummary]);

  const handleCreateCard = (e) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    const lines = checklistDraft
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (cardType === 'note' && !cleanTitle && !cleanBody) return;
    if (cardType === 'checklist' && !cleanTitle && lines.length === 0) return;

    const newCard = {
      id: `card-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: cardType,
      title: cleanTitle || (cardType === 'checklist' ? 'Checklist' : 'Untitled Note'),
      tag,
      pinned,
      body: cardType === 'note' ? cleanBody : '',
      items:
        cardType === 'checklist'
          ? lines.map((line, idx) => ({
              id: `ci-${Date.now()}-${idx}`,
              text: line,
              done: false,
            }))
          : [],
      updatedAt: Date.now(),
    };

    setState((prev) => ({
      ...prev,
      cards: [newCard, ...prev.cards],
    }));

    setTitle('');
    setBody('');
    setChecklistDraft('');
    setPinned(false);
  };

  const togglePin = (id) => {
    setState((prev) => ({
      ...prev,
      cards: prev.cards.map((c) =>
        c.id === id ? { ...c, pinned: !c.pinned, updatedAt: Date.now() } : c
      ),
    }));
  };

  const toggleSyncToHomeWidget = (id) => {
    setState((prev) => ({
      ...prev,
      cards: prev.cards.map((c) => {
        if (c.id === id) {
          return {
            ...c,
            syncToHomeWidget: !c.syncToHomeWidget,
            updatedAt: Date.now(),
          };
        }
        return c.syncToHomeWidget ? { ...c, syncToHomeWidget: false } : c;
      }),
    }));
  };

  const deleteCard = (id) => {
    setState((prev) => ({
      ...prev,
      cards: prev.cards.filter((c) => c.id !== id),
    }));
  };

  const toggleChecklistItem = (cardId, itemId) => {
    setState((prev) => ({
      ...prev,
      cards: prev.cards.map((c) => {
        if (c.id !== cardId) return c;
        return {
          ...c,
          updatedAt: Date.now(),
          items: c.items.map((item) =>
            item.id === itemId ? { ...item, done: !item.done } : item
          ),
        };
      }),
    }));
  };

  const addChecklistItem = (cardId) => {
    const clean = newCardItemText.trim();
    if (!clean) return;
    setState((prev) => ({
      ...prev,
      cards: prev.cards.map((c) => {
        if (c.id !== cardId) return c;
        return {
          ...c,
          updatedAt: Date.now(),
          items: [
            ...c.items,
            { id: `ci-${Date.now()}`, text: clean, done: false },
          ],
        };
      }),
    }));
    setNewCardItemText('');
    setAddingItemCardId(null);
  };

  const updateNoteBody = (cardId, nextBody) => {
    setState((prev) => ({
      ...prev,
      cards: prev.cards.map((c) =>
        c.id === cardId ? { ...c, body: nextBody, updatedAt: Date.now() } : c
      ),
    }));
  };

  const handleCopyCard = async (card) => {
    const content =
      card.type === 'checklist'
        ? `${card.title}\n${card.items
            .map((i) => `[${i.done ? 'x' : ' '}] ${i.text}`)
            .join('\n')}`
        : `${card.title}\n${card.body}`;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(card.id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard error
    }
  };

  const createNextDayChecklistCard = (sourceCard) => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowShort = tomorrow.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    const cleanBaseTitle = sourceCard.title.replace(/\s+—\s+[A-Z][a-z]{2}\s+\d{1,2}$/, '');
    const nextCard = {
      id: `card-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'checklist',
      title: `${cleanBaseTitle} — ${tomorrowShort}`,
      tag: sourceCard.tag || 'General',
      pinned: true,
      body: '',
      items: (sourceCard.items || []).map((item, idx) => ({
        id: `ci-${Date.now()}-${idx}`,
        text: item.text,
        done: false,
      })),
      updatedAt: Date.now(),
    };

    setState((prev) => ({
      ...prev,
      cards: [nextCard, ...prev.cards],
    }));
  };

  const visibleCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...state.cards]
      .filter((c) => {
        if (filter === 'pinned' && !c.pinned) return false;
        if (filter === 'checklist' && c.type !== 'checklist') return false;
        if (filter === 'note' && c.type !== 'note') return false;
        if (!q) return true;
        const inTitle = c.title.toLowerCase().includes(q);
        const inBody = (c.body || '').toLowerCase().includes(q);
        const inItems = (c.items || []).some((i) =>
          i.text.toLowerCase().includes(q)
        );
        return inTitle || inBody || inItems;
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
  }, [state.cards, search, filter]);

  return (
    <div className="space-y-4">
      {/* Capture Card */}
      <form
        onSubmit={handleCreateCard}
        className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] p-0.5">
            <button
              type="button"
              onClick={() => setCardType('note')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                cardType === 'note'
                  ? 'bg-[#ffffff] text-[#111827] shadow-2xs'
                  : 'text-[#6b7280]'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Note
            </button>
            <button
              type="button"
              onClick={() => setCardType('checklist')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                cardType === 'checklist'
                  ? 'bg-[#ffffff] text-[#111827] shadow-2xs'
                  : 'text-[#6b7280]'
              }`}
            >
              <CheckSquare className="h-3.5 w-3.5" />
              Checklist
            </button>
          </div>

          <button
            type="button"
            onClick={() => setPinned((p) => !p)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
              pinned
                ? 'border-[#c2410c] bg-[#c2410c]/10 text-[#c2410c]'
                : 'border-[#e5e7eb] bg-[#ffffff] text-[#6b7280]'
            }`}
          >
            <Pin className="h-3.5 w-3.5" />
            {pinned ? 'Pinned' : 'Pin'}
          </button>
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Card title..."
          className="w-full min-h-[42px] rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-3.5 py-2 text-sm font-semibold text-[#111827] placeholder:font-normal placeholder:text-[#6b7280] focus:border-[#c2410c] focus:bg-[#ffffff] focus:outline-none"
        />

        {cardType === 'note' ? (
          <textarea
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write an offline scratchpad note..."
            className="w-full rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#6b7280] focus:border-[#c2410c] focus:bg-[#ffffff] focus:outline-none resize-y"
          />
        ) : (
          <textarea
            rows={3}
            value={checklistDraft}
            onChange={(e) => setChecklistDraft(e.target.value)}
            placeholder="One checklist item per line..."
            className="w-full rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#6b7280] focus:border-[#c2410c] focus:bg-[#ffffff] focus:outline-none resize-y"
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {TAGS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTag(t)}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                  tag === t
                    ? 'border-[#111827] bg-[#111827] text-[#ffffff]'
                    : 'border-[#e5e7eb] bg-[#f8f9fa] text-[#6b7280]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <button
            type="submit"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#c2410c] px-4 text-xs font-semibold text-[#ffffff] hover:opacity-95 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Save Card
          </button>
        </div>
      </form>

      {/* Search & Filter */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b7280]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search offline vault notes..."
            className="w-full min-h-[40px] rounded-lg border border-[#e5e7eb] bg-[#ffffff] pl-9 pr-3 text-sm text-[#111827] placeholder:text-[#6b7280] focus:border-[#c2410c] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          {[
            { key: 'all', label: 'All' },
            { key: 'pinned', label: 'Pinned' },
            { key: 'checklist', label: 'Checklists' },
            { key: 'note', label: 'Notes' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`min-h-[32px] rounded-full border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                filter === tab.key
                  ? 'border-[#c2410c] bg-[#c2410c] text-[#ffffff]'
                  : 'border-[#e5e7eb] bg-[#ffffff] text-[#6b7280] hover:text-[#111827]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Cards List */}
      <div className="space-y-3">
        {visibleCards.length === 0 ? (
          <div className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] px-4 py-8 text-center">
            <p className="text-sm font-medium text-[#111827]">
              No matching vault cards
            </p>
            <p className="mt-1 text-xs text-[#6b7280]">
              Create a note or checklist above—all edits persist offline.
            </p>
          </div>
        ) : (
          visibleCards.map((card) => {
            const doneCount =
              card.type === 'checklist'
                ? card.items.filter((i) => i.done).length
                : 0;
            const totalItems =
              card.type === 'checklist' ? card.items.length : 0;

            return (
              <div
                key={card.id}
                className={`rounded-xl border bg-[#ffffff] p-4 space-y-3 ${
                  card.pinned ? 'border-[#c2410c]/60' : 'border-[#e5e7eb]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded border border-[#e5e7eb] bg-[#f8f9fa] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
                        {card.tag}
                      </span>
                      <span className="mono-numeric text-[11px] text-[#6b7280]">
                        {formatTimestamp(card.updatedAt)}
                      </span>
                      {card.type === 'checklist' && (
                        <span className="mono-numeric text-[11px] font-medium text-[#c2410c]">
                          {doneCount}/{totalItems}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 text-base font-semibold text-[#111827]">
                      {card.title}
                    </h3>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {card.type === 'checklist' && (
                      <button
                        type="button"
                        onClick={() => toggleSyncToHomeWidget(card.id)}
                        aria-label={
                          card.syncToHomeWidget
                            ? 'Synced to Home Widget'
                            : 'Sync checklist to Home Widget'
                        }
                        title={
                          card.syncToHomeWidget
                            ? 'Synced to Android Home Widget'
                            : 'Send this checklist to Android Home Widget'
                        }
                        className={`rounded-md p-1.5 hover:bg-[#f8f9fa] cursor-pointer ${
                          card.syncToHomeWidget
                            ? 'text-[#c2410c]'
                            : 'text-[#6b7280]'
                        }`}
                      >
                        <Smartphone className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopyCard(card)}
                      aria-label="Copy card text"
                      className="rounded-md p-1.5 text-[#6b7280] hover:bg-[#f8f9fa] hover:text-[#111827] cursor-pointer"
                    >
                      {copiedId === card.id ? (
                        <Check className="h-4 w-4 text-[#15803d]" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePin(card.id)}
                      aria-label={card.pinned ? 'Unpin card' : 'Pin card'}
                      className={`rounded-md p-1.5 hover:bg-[#f8f9fa] cursor-pointer ${
                        card.pinned ? 'text-[#c2410c]' : 'text-[#6b7280]'
                      }`}
                    >
                      <Pin className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteCard(card.id)}
                      aria-label="Delete card"
                      className="rounded-md p-1.5 text-[#6b7280] hover:bg-[#f8f9fa] hover:text-[#c2410c] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {card.type === 'note' ? (
                  <textarea
                    rows={Math.max(2, Math.min(6, (card.body || '').split('\n').length))}
                    value={card.body}
                    onChange={(e) => updateNoteBody(card.id, e.target.value)}
                    className="w-full rounded-lg border border-transparent bg-[#f8f9fa] px-3 py-2 text-sm leading-relaxed text-[#111827] focus:border-[#e5e7eb] focus:bg-[#ffffff] focus:outline-none resize-y"
                  />
                ) : (
                  <div className="space-y-1.5">
                    {card.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleChecklistItem(card.id, item.id)}
                        className="flex w-full min-h-[38px] items-center gap-2.5 rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-3 py-1.5 text-left transition-colors hover:border-[#111827] cursor-pointer"
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            item.done
                              ? 'border-[#c2410c] bg-[#c2410c] text-[#ffffff]'
                              : 'border-[#6b7280] bg-[#ffffff]'
                          }`}
                        >
                          {item.done && <Check className="h-3 w-3 stroke-[2.5]" />}
                        </span>
                        <span
                          className={`text-sm ${
                            item.done
                              ? 'line-through text-[#6b7280]'
                              : 'text-[#111827]'
                          }`}
                        >
                          {item.text}
                        </span>
                      </button>
                    ))}

                    {addingItemCardId === card.id ? (
                      <div className="flex items-center gap-1.5 pt-1">
                        <input
                          type="text"
                          value={newCardItemText}
                          onChange={(e) => setNewCardItemText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addChecklistItem(card.id);
                            }
                          }}
                          placeholder="New item..."
                          autoFocus
                          className="flex-1 min-h-[36px] rounded-lg border border-[#e5e7eb] bg-[#ffffff] px-2.5 text-xs text-[#111827] focus:border-[#c2410c] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => addChecklistItem(card.id)}
                          className="min-h-[36px] rounded-lg bg-[#111827] px-3 text-xs font-semibold text-[#ffffff] cursor-pointer"
                        >
                          Add
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAddingItemCardId(null);
                            setNewCardItemText('');
                          }}
                          className="p-2 text-[#6b7280] cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setAddingItemCardId(card.id);
                            setNewCardItemText('');
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#6b7280] hover:text-[#c2410c] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add item
                        </button>

                        <button
                          type="button"
                          onClick={() => createNextDayChecklistCard(card)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                            totalItems > 0 && doneCount === totalItems
                              ? 'border-[#c2410c] bg-[#c2410c] text-[#ffffff]'
                              : 'border-[#e5e7eb] bg-[#f8f9fa] text-[#111827] hover:border-[#c2410c] hover:text-[#c2410c]'
                          }`}
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                          {totalItems > 0 && doneCount === totalItems
                            ? 'Completed · New Next-Day List'
                            : 'Next-Day Copy'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
