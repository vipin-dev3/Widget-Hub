import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getWidgetState, setWidgetState } from '../core/db';
import { playChime, sendLocalNotification } from '../core/androidAlarmBridge';

const PRESETS = {
  focus: { label: 'Focus', minutes: 25 },
  break: { label: 'Short Break', minutes: 5 },
  deep: { label: 'Deep Work', minutes: 50 },
};

export const FOCUS_DEFAULT_STATE = {
  mode: 'focus',
  customMinutes: 15,
  sessionLabel: 'Deep Editorial Work',
  isRunning: false,
  remainingSeconds: 25 * 60,
  targetEndTime: null,
  soundEnabled: true,
  autoAdvance: false,
  completedRounds: 0,
  totalFocusedMinutes: 0,
  history: [],
};

function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function FocusCadenceWidget({
  widgetId = 'focus-timer',
  onUpdateSummary,
}) {
  const [state, setState] = useState(FOCUS_DEFAULT_STATE);
  const [loaded, setLoaded] = useState(false);
  const [displaySeconds, setDisplaySeconds] = useState(
    FOCUS_DEFAULT_STATE.remainingSeconds
  );
  const completedRef = useRef(false);

  const modeDurationSeconds = useMemo(() => {
    if (state.mode === 'custom') {
      return Math.max(1, Number(state.customMinutes) || 15) * 60;
    }
    return (PRESETS[state.mode]?.minutes || 25) * 60;
  }, [state.mode, state.customMinutes]);

  useEffect(() => {
    let active = true;
    getWidgetState(widgetId, FOCUS_DEFAULT_STATE).then((saved) => {
      if (!active) return;
      const merged = { ...FOCUS_DEFAULT_STATE, ...(saved || {}) };
      if (merged.isRunning && merged.targetEndTime) {
        const left = Math.max(
          0,
          Math.round((merged.targetEndTime - Date.now()) / 1000)
        );
        merged.remainingSeconds = left;
        if (left <= 0) {
          merged.isRunning = false;
          merged.targetEndTime = null;
        }
      }
      setState(merged);
      setDisplaySeconds(merged.remainingSeconds);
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
      const rounds = Number(state.completedRounds || 0);
      if (state.isRunning && state.targetEndTime) {
        const left = Math.max(
          0,
          Math.ceil((state.targetEndTime - Date.now()) / 1000)
        );
        onUpdateSummary({
          badge: `${formatClock(left)} Active`,
          detail: state.sessionLabel || 'Focus running',
          highlight: true,
        });
      } else {
        onUpdateSummary({
          badge: `${formatClock(state.remainingSeconds)} Ready`,
          detail: `${rounds} ${rounds === 1 ? 'round' : 'rounds'} logged`,
          highlight: false,
        });
      }
    }
  }, [loaded, state, widgetId, onUpdateSummary]);

  useEffect(() => {
    if (!state.isRunning || !state.targetEndTime) {
      setDisplaySeconds(state.remainingSeconds);
      completedRef.current = false;
      return undefined;
    }

    const tick = () => {
      const diffSec = Math.max(
        0,
        Math.ceil((state.targetEndTime - Date.now()) / 1000)
      );
      setDisplaySeconds(diffSec);

      if (diffSec <= 0 && !completedRef.current) {
        completedRef.current = true;
        handlePhaseComplete();
      }
    };

    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.isRunning, state.targetEndTime]);

  const handlePhaseComplete = () => {
    setState((prev) => {
      if (prev.soundEnabled) {
        playChime('focus');
      }
      const isFocusBlock = prev.mode === 'focus' || prev.mode === 'deep' || prev.mode === 'custom';
      const completedMins = Math.round(modeDurationSeconds / 60);

      sendLocalNotification(
        isFocusBlock ? 'Focus Cadence Complete' : 'Break Complete',
        {
          body: isFocusBlock
            ? `Completed ${completedMins}m: ${prev.sessionLabel || 'Focus Session'}`
            : 'Ready to resume focus.',
          tag: 'pv-focus-complete',
        }
      );

      const nextMode = isFocusBlock ? 'break' : 'focus';
      const nextDuration =
        nextMode === 'break'
          ? PRESETS.break.minutes * 60
          : PRESETS.focus.minutes * 60;

      const entry = {
        id: `log-${Date.now()}`,
        mode: prev.mode,
        label: prev.sessionLabel || 'Focus Block',
        minutes: completedMins,
        finishedAt: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };

      const shouldAutoStart = prev.autoAdvance;

      return {
        ...prev,
        mode: nextMode,
        isRunning: shouldAutoStart,
        remainingSeconds: nextDuration,
        targetEndTime: shouldAutoStart ? Date.now() + nextDuration * 1000 : null,
        completedRounds: isFocusBlock
          ? prev.completedRounds + 1
          : prev.completedRounds,
        totalFocusedMinutes: isFocusBlock
          ? prev.totalFocusedMinutes + completedMins
          : prev.totalFocusedMinutes,
        history: [entry, ...(prev.history || [])].slice(0, 12),
      };
    });
  };

  const selectMode = (modeKey) => {
    const mins =
      modeKey === 'custom'
        ? Math.max(1, Number(state.customMinutes) || 15)
        : PRESETS[modeKey].minutes;
    const secs = mins * 60;
    setState((prev) => ({
      ...prev,
      mode: modeKey,
      isRunning: false,
      remainingSeconds: secs,
      targetEndTime: null,
    }));
    setDisplaySeconds(secs);
  };

  const toggleRun = () => {
    setState((prev) => {
      if (prev.isRunning) {
        const left = prev.targetEndTime
          ? Math.max(0, Math.ceil((prev.targetEndTime - Date.now()) / 1000))
          : prev.remainingSeconds;
        return {
          ...prev,
          isRunning: false,
          remainingSeconds: left,
          targetEndTime: null,
        };
      }
      const startSeconds =
        prev.remainingSeconds > 0 ? prev.remainingSeconds : modeDurationSeconds;
      return {
        ...prev,
        isRunning: true,
        remainingSeconds: startSeconds,
        targetEndTime: Date.now() + startSeconds * 1000,
      };
    });
  };

  const resetTimer = () => {
    setState((prev) => ({
      ...prev,
      isRunning: false,
      remainingSeconds: modeDurationSeconds,
      targetEndTime: null,
    }));
    setDisplaySeconds(modeDurationSeconds);
  };

  const progressPct = Math.min(
    100,
    Math.max(
      0,
      ((modeDurationSeconds - displaySeconds) / Math.max(1, modeDurationSeconds)) *
        100
    )
  );

  return (
    <div className="space-y-4">
      {/* Mode Segmented Control */}
      <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-1.5">
        {[
          { key: 'focus', label: '25m' },
          { key: 'break', label: '5m' },
          { key: 'deep', label: '50m' },
          { key: 'custom', label: 'Custom' },
        ].map((item) => {
          const active = state.mode === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => selectMode(item.key)}
              className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#c2410c] text-[#ffffff]'
                  : 'text-[#6b7280] hover:bg-[#f8f9fa] hover:text-[#111827]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Custom Minutes Input */}
      {state.mode === 'custom' && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#e5e7eb] bg-[#ffffff] px-4 py-3">
          <label
            htmlFor="custom-minutes-input"
            className="text-xs font-semibold text-[#111827]"
          >
            Custom Interval (Minutes)
          </label>
          <input
            id="custom-minutes-input"
            type="number"
            min={1}
            max={180}
            value={state.customMinutes}
            onChange={(e) => {
              const val = Math.max(1, Math.min(180, Number(e.target.value) || 1));
              setState((prev) => ({
                ...prev,
                customMinutes: val,
                isRunning: false,
                remainingSeconds: val * 60,
                targetEndTime: null,
              }));
              setDisplaySeconds(val * 60);
            }}
            className="mono-numeric w-20 rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-2.5 py-1.5 text-right text-sm font-medium text-[#111827] focus:border-[#c2410c] focus:outline-none"
          />
        </div>
      )}

      {/* Main Chronograph Card */}
      <div className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-5 space-y-5">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#6b7280]">
          <span>
            {state.mode === 'break'
              ? 'Recovery Interval'
              : state.mode === 'deep'
              ? 'Deep Work Cadence'
              : 'Focus Cadence'}
          </span>
          <span className="mono-numeric text-[#111827]">
            Round #{state.completedRounds + 1}
          </span>
        </div>

        <div className="py-2 text-center">
          <div className="mono-numeric text-6xl font-medium tracking-tight text-[#111827] sm:text-7xl">
            {formatClock(displaySeconds)}
          </div>
          <p className="mt-2 text-xs text-[#6b7280]">
            {state.isRunning ? 'Cadence in progress — offline resilient' : 'Ready to begin'}
          </p>
        </div>

        {/* Hairline Progress Rule */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e5e7eb]">
          <div
            className="h-full bg-[#c2410c] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Session Intent Label */}
        <input
          type="text"
          value={state.sessionLabel}
          onChange={(e) =>
            setState((prev) => ({ ...prev, sessionLabel: e.target.value }))
          }
          placeholder="Focus objective..."
          className="w-full min-h-[42px] rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-3.5 py-2 text-sm text-[#111827] placeholder:text-[#6b7280] focus:border-[#c2410c] focus:bg-[#ffffff] focus:outline-none"
        />

        {/* Primary Transport Controls */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleRun}
            className={`flex flex-1 min-h-[46px] items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold text-[#ffffff] transition-opacity hover:opacity-95 cursor-pointer ${
              state.isRunning ? 'bg-[#111827]' : 'bg-[#c2410c]'
            }`}
          >
            {state.isRunning ? (
              <>
                <Pause className="h-4 w-4" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Start Timer
              </>
            )}
          </button>

          <button
            type="button"
            onClick={resetTimer}
            aria-label="Reset timer"
            className="flex h-[46px] w-[46px] items-center justify-center rounded-lg border border-[#e5e7eb] bg-[#ffffff] text-[#111827] hover:border-[#111827] cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handlePhaseComplete}
            aria-label="Complete current phase"
            title="Complete and advance phase"
            className="flex h-[46px] w-[46px] items-center justify-center rounded-lg border border-[#e5e7eb] bg-[#ffffff] text-[#111827] hover:border-[#111827] cursor-pointer"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </div>

        {/* Options Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e5e7eb] pt-3.5 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
              }
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-medium cursor-pointer ${
                state.soundEnabled
                  ? 'border-[#111827] bg-[#111827] text-[#ffffff]'
                  : 'border-[#e5e7eb] bg-[#f8f9fa] text-[#6b7280]'
              }`}
            >
              {state.soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
              Chime {state.soundEnabled ? 'On' : 'Off'}
            </button>

            <button
              type="button"
              onClick={() => playChime('focus')}
              className="rounded-md border border-[#e5e7eb] px-2.5 py-1.5 font-medium text-[#6b7280] hover:text-[#111827] cursor-pointer"
            >
              Test
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              setState((prev) => ({ ...prev, autoAdvance: !prev.autoAdvance }))
            }
            className={`rounded-md border px-2.5 py-1.5 font-medium cursor-pointer ${
              state.autoAdvance
                ? 'border-[#c2410c] bg-[#c2410c]/10 text-[#c2410c]'
                : 'border-[#e5e7eb] bg-[#f8f9fa] text-[#6b7280]'
            }`}
          >
            Auto-Next: {state.autoAdvance ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      {/* Metrics & Session History */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-3.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6b7280]">
            Rounds Done
          </span>
          <div className="mono-numeric mt-1 text-2xl font-semibold text-[#111827]">
            {state.completedRounds}
          </div>
        </div>
        <div className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-3.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6b7280]">
            Focused Time
          </span>
          <div className="mono-numeric mt-1 text-2xl font-semibold text-[#111827]">
            {state.totalFocusedMinutes}m
          </div>
        </div>
      </div>

      {state.history && state.history.length > 0 && (
        <div className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6b7280]">
              Recent Intervals
            </span>
            <button
              type="button"
              onClick={() => setState((prev) => ({ ...prev, history: [] }))}
              className="text-[11px] font-medium text-[#6b7280] hover:text-[#c2410c] cursor-pointer"
            >
              Clear Log
            </button>
          </div>
          <div className="divide-y divide-[#e5e7eb]">
            {state.history.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between py-2 text-xs"
              >
                <div className="min-w-0 pr-3">
                  <p className="truncate font-medium text-[#111827]">
                    {item.label}
                  </p>
                  <p className="text-[11px] uppercase tracking-wide text-[#6b7280]">
                    {item.mode}
                  </p>
                </div>
                <div className="mono-numeric shrink-0 text-right text-[#6b7280]">
                  <span className="font-semibold text-[#111827]">
                    {item.minutes}m
                  </span>{' '}
                  · {item.finishedAt}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
