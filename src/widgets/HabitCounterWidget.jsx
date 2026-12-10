import React, { useEffect, useMemo, useState } from 'react';
import {
  Minus,
  Plus,
  RotateCcw,
  Smartphone,
  Target,
  Trash2,
} from 'lucide-react';
import { getWidgetState, setWidgetState } from '../core/db';
import {
  isNativeAndroidApp,
  readNativeCounterState,
  syncHomeScreenCounterWidget,
} from '../core/nativeWidgetBridge';
import { getLocalDateKey, reconcileCounterState } from '../core/widgetSync';

export const HABIT_COUNTER_DEFAULT_STATE = {
  lastResetDate: getLocalDateKey(0),
  pinnedId: 'c-water',
  counters: [
    { id: 'c-water', label: 'Hydration', current: 3, target: 8, unit: 'cups' },
    { id: 'c-pages', label: 'Reading', current: 12, target: 25, unit: 'pages' },
    { id: 'c-sql', label: 'LLM / SQL Reps', current: 1, target: 3, unit: 'sets' },
  ],
};

export default function HabitCounterWidget({
  widgetId = 'habit-counter',
  onUpdateSummary,
}) {
  const [state, setState] = useState(HABIT_COUNTER_DEFAULT_STATE);
  const [loaded, setLoaded] = useState(false);

  const [newLabel, setNewLabel] = useState('');
  const [newTarget, setNewTarget] = useState(5);
  const [newUnit, setNewUnit] = useState('');

  const isNative = useMemo(() => isNativeAndroidApp(), []);

  useEffect(() => {
    let active = true;
    const syncFromStorageAndNative = () => {
      Promise.all([
        getWidgetState(widgetId, HABIT_COUNTER_DEFAULT_STATE),
        readNativeCounterState(),
      ]).then(([saved, nativeCounter]) => {
        if (!active) return;
        const todayKey = getLocalDateKey(0);
        const base =
          saved && Array.isArray(saved.counters) && saved.counters.length > 0
            ? saved
            : HABIT_COUNTER_DEFAULT_STATE;

        const reconciled = reconcileCounterState(
          {
            lastResetDate: base.lastResetDate || todayKey,
            pinnedId: base.pinnedId || base.counters[0].id,
            counters: base.counters,
          },
          nativeCounter,
          todayKey
        );

        setState(reconciled.state);
        setLoaded(true);
      });
    };

    syncFromStorageAndNative();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncFromStorageAndNative();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', syncFromStorageAndNative);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', syncFromStorageAndNative);
    };
  }, [widgetId]);

  const pinnedCounter = useMemo(() => {
    return (
      state.counters.find((c) => c.id === state.pinnedId) ||
      state.counters[0] ||
      HABIT_COUNTER_DEFAULT_STATE.counters[0]
    );
  }, [state]);

  useEffect(() => {
    if (!loaded) return;
    setWidgetState(widgetId, state);

    if (typeof onUpdateSummary === 'function') {
      onUpdateSummary({
        badge: `${pinnedCounter.current}/${pinnedCounter.target} ${pinnedCounter.unit}`.trim(),
        detail: pinnedCounter.label,
        highlight: pinnedCounter.current >= pinnedCounter.target,
      });
    }

    syncHomeScreenCounterWidget({
      id: pinnedCounter.id,
      label: pinnedCounter.label,
      current: pinnedCounter.current,
      target: pinnedCounter.target,
      unit: pinnedCounter.unit,
      dateKey: getLocalDateKey(0),
      updatedAt: Number(pinnedCounter.updatedAt || Date.now()),
      widgetId,
    });
  }, [loaded, state, pinnedCounter, widgetId, onUpdateSummary]);

  const adjustCounter = (id, delta) => {
    const now = Date.now();
    setState((prev) => ({
      ...prev,
      counters: prev.counters.map((c) =>
        c.id === id
          ? { ...c, current: Math.max(0, c.current + delta), updatedAt: now }
          : c
      ),
    }));
  };

  const resetCounter = (id) => {
    const now = Date.now();
    setState((prev) => ({
      ...prev,
      counters: prev.counters.map((c) =>
        c.id === id ? { ...c, current: 0, updatedAt: now } : c
      ),
    }));
  };

  const deleteCounter = (id) => {
    if (state.counters.length <= 1) return;
    setState((prev) => {
      const next = prev.counters.filter((c) => c.id !== id);
      return {
        ...prev,
        pinnedId: prev.pinnedId === id ? next[0].id : prev.pinnedId,
        counters: next,
      };
    });
  };

  const handleAddCounter = (e) => {
    e.preventDefault();
    const clean = newLabel.trim();
    if (!clean) return;
    const item = {
      id: `c-${Date.now()}`,
      label: clean,
      current: 0,
      target: Math.max(1, Number(newTarget) || 1),
      unit: newUnit.trim(),
    };
    setState((prev) => ({
      ...prev,
      pinnedId: item.id,
      counters: [item, ...prev.counters],
    }));
    setNewLabel('');
    setNewUnit('');
    setNewTarget(5);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 rounded-xl border border-[#e5e7eb] bg-[#ffffff] px-4 py-3 text-xs text-[#6b7280]">
        <Smartphone className="h-4 w-4 shrink-0 text-[#c2410c]" />
        <span>
          {isNative
            ? `Pinned "${pinnedCounter.label}" to your 2×2 Android Counter widget (with +1 tap).`
            : 'Pinned tracker syncs to the 2×2 Android Home Counter widget in APK.'}
        </span>
      </div>

      {/* Counter Cards */}
      <div className="space-y-3">
        {state.counters.map((counter) => {
          const pct = Math.min(
            100,
            Math.round((counter.current / Math.max(1, counter.target)) * 100)
          );
          const isPinned = counter.id === pinnedCounter.id;
          const reached = counter.current >= counter.target;

          return (
            <div
              key={counter.id}
              className={`rounded-xl border bg-[#ffffff] p-4 space-y-3 ${
                isPinned ? 'border-[#c2410c]/70' : 'border-[#e5e7eb]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[#111827]">
                      {counter.label}
                    </span>
                    {isPinned && (
                      <span className="rounded bg-[#c2410c]/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#c2410c]">
                        Home Widget
                      </span>
                    )}
                  </div>
                  <p className="mono-numeric mt-0.5 text-xs text-[#6b7280]">
                    {counter.current} / {counter.target} {counter.unit} · {pct}%
                  </p>
                </div>

                <div className="flex items-center gap-1">
                  {!isPinned && (
                    <button
                      type="button"
                      onClick={() =>
                        setState((prev) => ({ ...prev, pinnedId: counter.id }))
                      }
                      className="rounded-md border border-[#e5e7eb] px-2 py-1 text-[11px] font-semibold text-[#111827] hover:border-[#c2410c] cursor-pointer"
                    >
                      Pin
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => resetCounter(counter.id)}
                    aria-label="Reset counter"
                    className="rounded-md p-1.5 text-[#6b7280] hover:text-[#111827] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                  {state.counters.length > 1 && (
                    <button
                      type="button"
                      onClick={() => deleteCounter(counter.id)}
                      aria-label="Delete counter"
                      className="rounded-md p-1.5 text-[#6b7280] hover:text-[#c2410c] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Progress Rule */}
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e5e7eb]">
                <div
                  className={`h-full transition-all duration-200 ${
                    reached ? 'bg-[#15803d]' : 'bg-[#c2410c]'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              {/* Controls */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => adjustCounter(counter.id, -1)}
                  className="flex h-10 w-12 items-center justify-center rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] text-[#111827] hover:border-[#111827] cursor-pointer"
                >
                  <Minus className="h-4 w-4" />
                </button>

                <span className="mono-numeric text-2xl font-semibold text-[#111827]">
                  {counter.current}
                </span>

                <button
                  type="button"
                  onClick={() => adjustCounter(counter.id, 1)}
                  className="flex h-10 flex-1 max-w-[140px] items-center justify-center gap-1 rounded-lg bg-[#c2410c] text-xs font-semibold text-[#ffffff] hover:opacity-95 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  Add 1
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add New Counter */}
      <form
        onSubmit={handleAddCounter}
        className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-4 space-y-2.5"
      >
        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
          <Target className="h-3.5 w-3.5 text-[#c2410c]" />
          New Daily Tracker
        </div>
        <input
          type="text"
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder="Habit or tally name (e.g. Steps, Workouts, Water)..."
          className="w-full min-h-[40px] rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-3 text-sm text-[#111827] placeholder:text-[#6b7280] focus:border-[#c2410c] focus:bg-[#ffffff] focus:outline-none"
        />
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={1}
            value={newTarget}
            onChange={(e) => setNewTarget(e.target.value)}
            placeholder="Goal"
            className="mono-numeric w-20 min-h-[40px] rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-2.5 text-xs text-[#111827] focus:border-[#c2410c] focus:outline-none"
          />
          <input
            type="text"
            value={newUnit}
            onChange={(e) => setNewUnit(e.target.value)}
            placeholder="Unit (optional)"
            className="min-w-0 flex-1 min-h-[40px] rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-3 text-xs text-[#111827] placeholder:text-[#6b7280] focus:border-[#c2410c] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newLabel.trim()}
            className="h-[40px] shrink-0 rounded-lg bg-[#111827] px-4 text-xs font-semibold text-[#ffffff] hover:opacity-95 disabled:opacity-40 cursor-pointer"
          >
            Create
          </button>
        </div>
      </form>
    </div>
  );
}
