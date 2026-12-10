import { getWidgetState, setWidgetState } from './db.js';
import {
  isNativeAndroidApp,
  readNativeCounterState,
  syncHomeScreenCounterWidget,
  syncHomeScreenMemoWidget,
  syncHomeScreenQuoteWidget,
  syncHomeScreenTasksWidget,
} from './nativeWidgetBridge.js';

export function getLocalDateKey(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatLocalDateLabel(dateKey) {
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

function format12HourTime(timeStr) {
  if (!timeStr || !/^\d{2}:\d{2}$/.test(timeStr)) return '--:--';
  const [h, m] = timeStr.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(
    2,
    '0'
  )} ${period}`;
}

/**
 * Pure two-way reconciliation between IndexedDB habit-counter state
 * and Android SharedPreferences (+1 taps performed directly on the home screen).
 */
export function reconcileCounterState(
  localState,
  nativeCounter,
  todayKey = getLocalDateKey(0)
) {
  if (!localState || !Array.isArray(localState.counters)) {
    return { state: localState, changed: false };
  }

  let changed = false;
  let counters = localState.counters;

  // Daily midnight reset
  if (localState.lastResetDate && localState.lastResetDate !== todayKey) {
    counters = counters.map((c) => ({ ...c, current: 0, updatedAt: Date.now() }));
    changed = true;
  }

  // Reconcile native home-screen +1 increments when native timestamp is newer
  if (
    nativeCounter &&
    nativeCounter.counterId &&
    nativeCounter.dateKey === todayKey &&
    typeof nativeCounter.current === 'number'
  ) {
    const nativeUpdatedAt = Number(nativeCounter.updatedAt || 0);
    counters = counters.map((c) => {
      if (c.id !== nativeCounter.counterId) return c;
      const localUpdatedAt = Number(c.updatedAt || 0);
      if (nativeUpdatedAt > localUpdatedAt && nativeCounter.current !== c.current) {
        changed = true;
        return {
          ...c,
          current: nativeCounter.current,
          updatedAt: nativeUpdatedAt,
        };
      }
      return c;
    });
  }

  return {
    state: {
      ...localState,
      lastResetDate: todayKey,
      counters,
    },
    changed,
  };
}

/**
 * Formats DailyMemo state into the native SharedPreferences payload supporting
 * automatic midnight rollover to a pre-planned Next Day list.
 */
export function buildMemoBridgePayload(memoState) {
  const todayKey = getLocalDateKey(0);
  const tomorrowKey = getLocalDateKey(1);
  const hideDone = Boolean(memoState?.hideCompletedOnWidget);

  const toLines = (items) =>
    (Array.isArray(items) ? items : [])
      .filter((item) => !(hideDone && item?.done))
      .map((item) => {
        if (typeof item === 'string') return item;
        return item?.done ? `✓ ${item.text}` : String(item?.text || '');
      })
      .filter(Boolean);

  if (memoState?.listsByDate) {
    const todayItems = memoState.listsByDate[todayKey]?.items || [];
    const tomorrowItems = memoState.listsByDate[tomorrowKey]?.items || [];
    const pinnedKey = memoState.pinnedDate || todayKey;
    const pinnedItems = memoState.listsByDate[pinnedKey]?.items || todayItems;
    const pinMode = pinnedKey !== todayKey ? 'explicit' : 'auto';

    return {
      lines: toLines(pinnedItems),
      dateLabel: formatLocalDateLabel(pinnedKey),
      todayKey,
      todayLines: toLines(todayItems),
      todayLabel: formatLocalDateLabel(todayKey),
      tomorrowKey,
      tomorrowLines: toLines(tomorrowItems),
      tomorrowLabel: formatLocalDateLabel(tomorrowKey),
      pinMode,
      widgetId: 'daily-memo',
    };
  }

  const legacyLines = toLines(memoState?.lines || []);
  const label = formatLocalDateLabel(todayKey);
  return {
    lines: legacyLines,
    dateLabel: label,
    todayKey,
    todayLines: legacyLines,
    todayLabel: label,
    tomorrowKey,
    tomorrowLines: [],
    tomorrowLabel: formatLocalDateLabel(tomorrowKey),
    pinMode: 'auto',
    widgetId: 'daily-memo',
  };
}

/**
 * Builds the 4x2 Tasks & Alarm home widget payload, keeping completed tasks
 * visible with a "✓ " prefix so checkmarks render directly on the home screen.
 */
export function buildTasksBridgePayload(tasks = []) {
  const list = Array.isArray(tasks) ? tasks : [];
  const openTasks = list.filter((t) => !t.completed);
  const doneTasks = list.filter((t) => t.completed);

  const nextAlarm = openTasks
    .filter(
      (t) =>
        t.alertMode !== 'silent' &&
        t.dueTime &&
        t.alarmTargetIso &&
        !t.alarmDismissed
    )
    .sort(
      (a, b) =>
        new Date(a.alarmTargetIso).getTime() -
        new Date(b.alarmTargetIso).getTime()
    )[0];

  const lines = [
    ...openTasks.slice(0, 3).map((t) => `• ${t.title}`),
    ...doneTasks.map((t) => `✓ ${t.title}`),
  ].slice(0, 4);

  return {
    pendingCount: openTasks.length,
    nextAlarmLabel: nextAlarm
      ? `Next: ${format12HourTime(nextAlarm.dueTime)}`
      : 'No alarm',
    topTasks: lines,
    widgetId: 'todo-alarm',
  };
}

/**
 * Formats a pinned Quick Vault Notes checklist card into the 4x3 Memo widget payload.
 */
export function buildChecklistCardMemoPayload(card) {
  const todayKey = getLocalDateKey(0);
  const label = formatLocalDateLabel(todayKey);
  const lines = (card?.items || [])
    .map((item) => (item.done ? `✓ ${item.text}` : String(item.text || '')))
    .filter(Boolean);

  return {
    lines,
    dateLabel: `${card?.title || 'Checklist'} · ${label}`,
    todayKey,
    todayLines: lines,
    todayLabel: `${card?.title || 'Checklist'} · ${label}`,
    tomorrowKey: getLocalDateKey(1),
    tomorrowLines: [],
    tomorrowLabel: formatLocalDateLabel(getLocalDateKey(1)),
    pinMode: 'explicit',
    widgetId: 'quick-vault-notes',
  };
}

let syncInFlight = null;

/**
 * Synchronizes all IndexedDB widget states with Android Home Screen widgets
 * (and reconciles native +1 counter taps back into IndexedDB).
 */
export async function syncAllHomeScreenWidgets() {
  if (!isNativeAndroidApp()) return { synced: false, reason: 'web' };
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    try {
      const todayKey = getLocalDateKey(0);
      const [memoState, notesState, todoState, quoteState, counterState, nativeCounter] =
        await Promise.all([
          getWidgetState('daily-memo', null),
          getWidgetState('quick-vault-notes', null),
          getWidgetState('todo-alarm', null),
          getWidgetState('daily-quote', null),
          getWidgetState('habit-counter', null),
          readNativeCounterState(),
        ]);

      const pinnedChecklistCard = Array.isArray(notesState?.cards)
        ? notesState.cards.find(
            (c) => c.type === 'checklist' && c.syncToHomeWidget
          )
        : null;

      if (pinnedChecklistCard) {
        await syncHomeScreenMemoWidget(
          buildChecklistCardMemoPayload(pinnedChecklistCard)
        );
      } else if (memoState) {
        await syncHomeScreenMemoWidget(buildMemoBridgePayload(memoState));
      }

      if (todoState && Array.isArray(todoState.tasks)) {
        await syncHomeScreenTasksWidget(
          buildTasksBridgePayload(todoState.tasks)
        );
      }

      if (quoteState && Array.isArray(quoteState.quotes) && quoteState.quotes.length > 0) {
        const activeQuote =
          quoteState.quotes.find((q) => q.id === quoteState.activeId) ||
          quoteState.quotes[0];
        await syncHomeScreenQuoteWidget({
          quote: activeQuote.text,
          author: activeQuote.author,
          widgetId: 'daily-quote',
        });
      }

      if (counterState && Array.isArray(counterState.counters) && counterState.counters.length > 0) {
        const reconciled = reconcileCounterState(
          counterState,
          nativeCounter,
          todayKey
        );
        if (reconciled.changed) {
          await setWidgetState('habit-counter', reconciled.state);
        }
        const pinned =
          reconciled.state.counters.find(
            (c) => c.id === reconciled.state.pinnedId
          ) || reconciled.state.counters[0];

        if (pinned) {
          await syncHomeScreenCounterWidget({
            id: pinned.id,
            label: pinned.label,
            current: pinned.current,
            target: pinned.target,
            unit: pinned.unit,
            dateKey: todayKey,
            updatedAt: Number(pinned.updatedAt || Date.now()),
            widgetId: 'habit-counter',
          });
        }
      }

      return { synced: true };
    } catch {
      return { synced: false };
    } finally {
      syncInFlight = null;
    }
  })();

  return syncInFlight;
}
