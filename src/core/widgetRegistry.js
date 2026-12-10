import {
  AlarmClock,
  FileText,
  Quote,
  StickyNote,
  Target,
  Timer,
} from 'lucide-react';
import TodoAlarmWidget, { TODO_DEFAULT_STATE } from '../widgets/TodoAlarmWidget';
import FocusCadenceWidget, {
  FOCUS_DEFAULT_STATE,
} from '../widgets/FocusCadenceWidget';
import QuickVaultNotesWidget, {
  NOTES_DEFAULT_STATE,
} from '../widgets/QuickVaultNotesWidget';
import DailyMemoWidget, {
  DAILY_MEMO_DEFAULT_STATE,
} from '../widgets/DailyMemoWidget';
import DailyQuoteWidget, {
  DAILY_QUOTE_DEFAULT_STATE,
} from '../widgets/DailyQuoteWidget';
import HabitCounterWidget, {
  HABIT_COUNTER_DEFAULT_STATE,
} from '../widgets/HabitCounterWidget';

/*
 * DEVELOPER TEMPLATE — Register any new widget by appending this exact 6-line object:
 * {
 *   id: 'widget-slug',
 *   title: 'Widget Title',
 *   subtitle: 'Concise description shown on the Hub card.',
 *   category: 'Category',
 *   icon: LucideIconComponent,
 *   component: YourWidgetComponent, // receives { widgetId, onUpdateSummary }
 * }
 */

export const WIDGET_REGISTRY = [
  {
    id: 'todo-alarm',
    code: '01',
    title: 'Tasks & Alarms',
    subtitle:
      'Offline to-do list, 3-tier alerts, live countdowns, and Android Clock handoff.',
    category: 'Productivity',
    icon: AlarmClock,
    component: TodoAlarmWidget,
    defaultState: TODO_DEFAULT_STATE,
    getSummary(state) {
      const tasks = Array.isArray(state?.tasks) ? state.tasks : [];
      const openTasks = tasks.filter((t) => !t.completed);
      const nextAlarmTask = openTasks
        .filter((t) => t.alertMode && t.alertMode !== 'silent' && t.dueTime)
        .sort((a, b) =>
          `${a.dueDate || ''} ${a.dueTime}`.localeCompare(
            `${b.dueDate || ''} ${b.dueTime}`
          )
        )[0];

      if (openTasks.length === 0) {
        return {
          badge: '0 active',
          detail: 'All tasks completed',
          highlight: false,
        };
      }
      return {
        badge: `${openTasks.length} active`,
        detail: nextAlarmTask
          ? `Next: ${nextAlarmTask.dueTime}`
          : 'Silent checklist',
        highlight: Boolean(nextAlarmTask),
      };
    },
  },
  {
    id: 'focus-timer',
    code: '02',
    title: 'Focus Cadence',
    subtitle: 'Offline Pomodoro & deep-work interval timer with Web Audio chime.',
    category: 'Time & Rhythm',
    icon: Timer,
    component: FocusCadenceWidget,
    defaultState: FOCUS_DEFAULT_STATE,
    getSummary(state) {
      const isRunning = Boolean(state?.isRunning && state?.targetEndTime);
      const rounds = Number(state?.completedRounds || 0);
      if (isRunning) {
        const leftSec = Math.max(
          0,
          Math.ceil((state.targetEndTime - Date.now()) / 1000)
        );
        const mins = Math.floor(leftSec / 60);
        const secs = leftSec % 60;
        return {
          badge: `${String(mins).padStart(2, '0')}:${String(secs).padStart(
            2,
            '0'
          )} Active`,
          detail: state.sessionLabel || 'Focus running',
          highlight: true,
        };
      }
      const rem = Number(state?.remainingSeconds ?? 25 * 60);
      const mins = Math.floor(rem / 60);
      return {
        badge: `${String(mins).padStart(2, '0')}:00 Ready`,
        detail: `${rounds} ${rounds === 1 ? 'round' : 'rounds'} logged`,
        highlight: false,
      };
    },
  },
  {
    id: 'quick-vault-notes',
    code: '03',
    title: 'Quick Vault Notes',
    subtitle: 'Scratchpad notes and interactive checklist cards persisted locally.',
    category: 'Capture',
    icon: FileText,
    component: QuickVaultNotesWidget,
    defaultState: NOTES_DEFAULT_STATE,
    getSummary(state) {
      const cards = Array.isArray(state?.cards) ? state.cards : [];
      const pinned = cards.filter((c) => c.pinned).length;
      return {
        badge: `${cards.length} ${cards.length === 1 ? 'Card' : 'Cards'}`,
        detail: pinned > 0 ? `${pinned} pinned` : 'IndexedDB vault',
        highlight: false,
      };
    },
  },
  {
    id: 'daily-memo',
    code: '04',
    title: 'Home Screen Memo',
    subtitle:
      'Line-by-line pinboard card synced directly to your Android Home Screen widget.',
    category: 'Home Widget',
    icon: StickyNote,
    component: DailyMemoWidget,
    defaultState: DAILY_MEMO_DEFAULT_STATE,
    getSummary(state) {
      if (state?.listsByDate) {
        const d = new Date();
        const todayKey = `${d.getFullYear()}-${String(
          d.getMonth() + 1
        ).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const d2 = new Date();
        d2.setDate(d2.getDate() + 1);
        const tomorrowKey = `${d2.getFullYear()}-${String(
          d2.getMonth() + 1
        ).padStart(2, '0')}-${String(d2.getDate()).padStart(2, '0')}`;
        const todayItems = state.listsByDate[todayKey]?.items || [];
        const tomorrowItems = state.listsByDate[tomorrowKey]?.items || [];
        const pendingToday = todayItems.filter((i) => !i.done).length;
        return {
          badge: `${pendingToday} left today`,
          detail:
            tomorrowItems.length > 0
              ? `${tomorrowItems.length} planned next day`
              : 'Home widget synced',
          highlight: tomorrowItems.length > 0,
        };
      }
      const lines = Array.isArray(state?.lines) ? state.lines : [];
      const ts = state?.updatedAt || Date.now();
      const dateStr = new Date(ts).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      return {
        badge: `${lines.length} ${lines.length === 1 ? 'line' : 'lines'}`,
        detail: dateStr,
        highlight: false,
      };
    },
  },
  {
    id: 'daily-quote',
    code: '05',
    title: 'Sticker Quote',
    subtitle:
      'Minimal 2×2 daily mantra & sticker quote card synced to Android home screen.',
    category: 'Home Widget',
    icon: Quote,
    component: DailyQuoteWidget,
    defaultState: DAILY_QUOTE_DEFAULT_STATE,
    getSummary(state) {
      const quotes = Array.isArray(state?.quotes) ? state.quotes : [];
      const active =
        quotes.find((q) => q.id === state?.activeId) || quotes[0] || {};
      const text = active.text || 'Nothing but Creativity';
      return {
        badge: text.length > 22 ? `"${text.slice(0, 22)}…"` : `"${text}"`,
        detail: active.author || 'Sticker Quote',
        highlight: false,
      };
    },
  },
  {
    id: 'habit-counter',
    code: '06',
    title: 'Daily Counter',
    subtitle:
      'Offline habit & goal tally with a 2×2 Android home widget and +1 tap.',
    category: 'Home Widget',
    icon: Target,
    component: HabitCounterWidget,
    defaultState: HABIT_COUNTER_DEFAULT_STATE,
    getSummary(state) {
      const counters = Array.isArray(state?.counters) ? state.counters : [];
      const pinned =
        counters.find((c) => c.id === state?.pinnedId) || counters[0];
      if (!pinned) {
        return { badge: '0/0', detail: 'Daily Counter', highlight: false };
      }
      return {
        badge: `${pinned.current}/${pinned.target} ${pinned.unit || ''}`.trim(),
        detail: pinned.label,
        highlight: pinned.current >= pinned.target,
      };
    },
  },
];

export function getWidgetById(widgetId) {
  return WIDGET_REGISTRY.find((widget) => widget.id === widgetId) || null;
}
