import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClock,
  Bell,
  BellOff,
  Calendar,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  Plus,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { getWidgetState, setWidgetState } from '../core/db';
import {
  buildAlarmIntentPair,
  copyToClipboardSafe,
  downloadIcsReminder,
  getNotificationPermission,
  isAndroidDevice,
  playChime,
  requestNotificationPermission,
  sendLocalNotification,
  startRepeatingBell,
  stopChime,
  triggerAndroidSystemAlarm,
} from '../core/androidAlarmBridge';
import { syncHomeScreenTasksWidget } from '../core/nativeWidgetBridge';

function getDateOffsetString(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(d.getDate()).padStart(2, '0')}`;
}

function getTodayDateString() {
  return getDateOffsetString(0);
}

function getRelativeTimeString(minutesFromNow) {
  const d = new Date(Date.now() + minutesFromNow * 60_000);
  return `${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes()
  ).padStart(2, '0')}`;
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

function computeTargetIso(dateStr, timeStr) {
  if (!timeStr || !/^\d{2}:\d{2}$/.test(timeStr)) return null;
  const [hours, minutes] = timeStr.split(':').map(Number);
  const now = new Date();

  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d, hours, minutes, 0, 0).toISOString();
  }

  const target = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hours,
    minutes,
    0,
    0
  );
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  return target.toISOString();
}

function formatCountdown(ms) {
  if (ms <= 0) return '00:00:00';
  const totalSec = Math.floor(ms / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

function normalizeTask(raw) {
  const priority =
    raw.priority === 'standard' ? 'normal' : raw.priority || 'normal';
  const alertMode =
    raw.alertMode ||
    (raw.alarmEnabled ? 'in-app' : 'silent');
  const dueTime = raw.dueTime ?? raw.alarmTime ?? '';
  const dueDate = raw.dueDate || (dueTime ? getTodayDateString() : '');
  const alarmTargetIso =
    raw.alarmTargetIso ||
    (alertMode !== 'silent' && dueTime ? computeTargetIso(dueDate, dueTime) : null);

  return {
    id: raw.id || `task-${Date.now()}`,
    title: raw.title || '',
    note: raw.note || '',
    completed: Boolean(raw.completed),
    priority,
    dueDate,
    dueTime,
    alertMode,
    alarmTargetIso,
    alarmFired: Boolean(raw.alarmFired),
    alarmDismissed: Boolean(raw.alarmDismissed),
    createdAt: raw.createdAt || Date.now(),
  };
}

export const TODO_DEFAULT_STATE = {
  tasks: [
    {
      id: 'sample-1',
      title: 'Review offline sprint checklist',
      note: 'Verify IndexedDB persistence and backup export.',
      completed: false,
      priority: 'normal',
      dueDate: getTodayDateString(),
      dueTime: '',
      alertMode: 'silent',
      alarmTargetIso: null,
      alarmFired: false,
      alarmDismissed: false,
      createdAt: Date.now() - 3600_000,
    },
  ],
};

const PRIORITY_STYLES = {
  normal: 'border-[#e5e7eb] bg-[#f8f9fa] text-[#6b7280]',
  high: 'border-[#c2410c]/40 bg-[#c2410c]/10 text-[#c2410c]',
  urgent: 'border-[#111827] bg-[#111827] text-[#ffffff]',
};

const ALERT_MODE_LABELS = {
  silent: 'Silent',
  'in-app': 'In-App Reminder',
  system: 'System Alarm',
};

export default function TodoAlarmWidget({
  widgetId = 'todo-alarm',
  onUpdateSummary,
}) {
  const [state, setState] = useState(TODO_DEFAULT_STATE);
  const [loaded, setLoaded] = useState(false);

  // Quick-add + expandable composer state
  const [composerExpanded, setComposerExpanded] = useState(false);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [priority, setPriority] = useState('normal');
  const [dueDate, setDueDate] = useState(() => getTodayDateString());
  const [dueTime, setDueTime] = useState(() => getRelativeTimeString(30));
  const [alertMode, setAlertMode] = useState('in-app');

  const [filter, setFilter] = useState('all');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [notifPerm, setNotifPerm] = useState(() => getNotificationPermission());
  const [statusBanner, setStatusBanner] = useState(null);
  const [activeFullScreenAlarm, setActiveFullScreenAlarm] = useState(null);
  const [inspectedTaskId, setInspectedTaskId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const triggeredIdsRef = useRef(new Set());
  const swipeStartXRef = useRef({});
  const android = useMemo(() => isAndroidDevice(), []);

  // Load persisted tasks from IndexedDB
  useEffect(() => {
    let active = true;
    getWidgetState(widgetId, TODO_DEFAULT_STATE).then((saved) => {
      if (!active) return;
      const tasks =
        saved && Array.isArray(saved.tasks)
          ? saved.tasks.map(normalizeTask)
          : TODO_DEFAULT_STATE.tasks.map(normalizeTask);
      setState({ tasks });
      setLoaded(true);
    });
    return () => {
      active = false;
      stopChime();
    };
  }, [widgetId]);

  // Persist changes & push live summary status back to Hub & Android Home Widget
  useEffect(() => {
    if (!loaded) return;
    setWidgetState(widgetId, state);

    const openTasks = state.tasks.filter((t) => !t.completed);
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

    if (typeof onUpdateSummary === 'function') {
      const summaryText =
        openTasks.length === 0
          ? '0 active • All clear'
          : nextAlarm
          ? `${openTasks.length} active • Next: ${format12HourTime(
              nextAlarm.dueTime
            )}`
          : `${openTasks.length} active • Silent list`;

      onUpdateSummary({
        badge: `${openTasks.length} active`,
        detail: nextAlarm
          ? `Next: ${format12HourTime(nextAlarm.dueTime)}`
          : 'All silent',
        text: summaryText,
        highlight: Boolean(nextAlarm),
      });
    }

    syncHomeScreenTasksWidget({
      pendingCount: openTasks.length,
      nextAlarmLabel: nextAlarm
        ? `Next: ${format12HourTime(nextAlarm.dueTime)}`
        : 'No alarm',
      topTasks: openTasks.slice(0, 3).map((t) => `• ${t.title}`),
      widgetId,
    });
  }, [loaded, state, widgetId, onUpdateSummary]);

  // Tier 1 Live Alarm Engine: 1s precision ticker for active In-App & System tasks
  useEffect(() => {
    const timer = setInterval(() => {
      const current = Date.now();
      setNowMs(current);

      setState((prev) => {
        let changed = false;
        const nextTasks = prev.tasks.map((task) => {
          if (
            !task.completed &&
            task.alertMode !== 'silent' &&
            task.alarmTargetIso &&
            !task.alarmFired &&
            !task.alarmDismissed
          ) {
            const targetMs = new Date(task.alarmTargetIso).getTime();
            // Trigger if target time reached (within 10 minutes grace so stale historical tasks don't ambush)
            if (
              Number.isFinite(targetMs) &&
              current >= targetMs &&
              current - targetMs < 10 * 60_000
            ) {
              changed = true;
              if (!triggeredIdsRef.current.has(task.id)) {
                triggeredIdsRef.current.add(task.id);
                startRepeatingBell();
                sendLocalNotification(`PocketVault Alarm: ${task.title}`, {
                  body: task.note || `Scheduled for ${format12HourTime(task.dueTime)}`,
                  tag: `pv-alarm-${task.id}`,
                });
                setActiveFullScreenAlarm(task);
              }
              return { ...task, alarmFired: true };
            }
          }
          return task;
        });

        return changed ? { ...prev, tasks: nextTasks } : prev;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const handleAddTask = (e) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;

    const effectiveTime =
      alertMode === 'silent' && !composerExpanded ? '' : dueTime;
    const effectiveDate = effectiveTime ? dueDate || getTodayDateString() : dueDate;
    const targetIso =
      alertMode !== 'silent' && effectiveTime
        ? computeTargetIso(effectiveDate, effectiveTime)
        : null;

    const newTask = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: trimmed,
      note: composerExpanded ? note.trim() : '',
      completed: false,
      priority,
      dueDate: effectiveDate,
      dueTime: effectiveTime,
      alertMode,
      alarmTargetIso: targetIso,
      alarmFired: false,
      alarmDismissed: false,
      createdAt: Date.now(),
    };

    setState((prev) => ({
      ...prev,
      tasks: [newTask, ...prev.tasks],
    }));

    setTitle('');
    setNote('');
    setPriority('normal');

    if (newTask.alertMode === 'system' && newTask.dueTime) {
      setStatusBanner({
        type: 'info',
        text: `System Alarm task saved for ${format12HourTime(
          newTask.dueTime
        )}. Tap "Sync to Android Clock" on the card to register it natively.`,
      });
    }
  };

  const toggleTask = (id) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== id) return t;
        const nextCompleted = !t.completed;
        if (nextCompleted && activeFullScreenAlarm?.id === id) {
          stopChime();
          setActiveFullScreenAlarm(null);
        }
        return { ...t, completed: nextCompleted };
      }),
    }));
  };

  const deleteTask = (id) => {
    if (activeFullScreenAlarm?.id === id) {
      stopChime();
      setActiveFullScreenAlarm(null);
    }
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== id),
    }));
  };

  const handleDismissAlarm = (taskId) => {
    stopChime();
    setActiveFullScreenAlarm(null);
    triggeredIdsRef.current.delete(taskId);
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId ? { ...t, alarmDismissed: true, alarmFired: true } : t
      ),
    }));
  };

  const handleSnoozeAlarm = (taskId) => {
    stopChime();
    setActiveFullScreenAlarm(null);
    triggeredIdsRef.current.delete(taskId);

    const snoozeDate = new Date(Date.now() + 5 * 60_000);
    const nextDateStr = `${snoozeDate.getFullYear()}-${String(
      snoozeDate.getMonth() + 1
    ).padStart(2, '0')}-${String(snoozeDate.getDate()).padStart(2, '0')}`;
    const nextTimeStr = `${String(snoozeDate.getHours()).padStart(
      2,
      '0'
    )}:${String(snoozeDate.getMinutes()).padStart(2, '0')}`;

    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              dueDate: nextDateStr,
              dueTime: nextTimeStr,
              alarmTargetIso: snoozeDate.toISOString(),
              alarmFired: false,
              alarmDismissed: false,
            }
          : t
      ),
    }));

    setStatusBanner({
      type: 'info',
      text: `Snoozed for +5 min (${format12HourTime(nextTimeStr)}).`,
    });
  };

  const handleSyncSystemAlarm = async (task) => {
    const timeStr = task.dueTime || dueTime || '08:00';
    const [hour, minutes] = timeStr.split(':').map(Number);
    const result = await triggerAndroidSystemAlarm({
      hour,
      minutes,
      message: task.title,
      note: task.note,
      dueDate: task.dueDate,
    });

    if (result.launched) {
      setStatusBanner({
        type: 'info',
        text: `Synced "${task.title}" (${format12HourTime(
          timeStr
        )}) to Android Clock.`,
      });
    } else {
      setInspectedTaskId(task.id);
      const parts = [];
      if (result.copiedToClipboard) parts.push('Intent URI copied to clipboard');
      if (result.icsDownloaded) parts.push('.ics calendar reminder downloaded');
      setStatusBanner({
        type: 'info',
        text:
          parts.length > 0
            ? `Non-Android fallback: ${parts.join(' & ')}.`
            : 'Intent URI & .ics fallback available below.',
      });
    }
  };

  const handleCopyIntent = async (taskId, url) => {
    const ok = await copyToClipboardSafe(url);
    if (ok) {
      setCopiedId(taskId);
      setTimeout(() => setCopiedId(null), 1800);
    }
  };

  const handleRequestNotifications = async () => {
    const perm = await requestNotificationPermission();
    setNotifPerm(perm);
  };

  const clearCompleted = () => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => !t.completed),
    }));
  };

  const todayStr = getTodayDateString();
  const tomorrowStr = getDateOffsetString(1);

  const handlePlanNextDayList = ({ carryPending = false } = {}) => {
    setDueDate(tomorrowStr);
    setComposerExpanded(true);
    setFilter('tomorrow');

    if (carryPending) {
      let carriedCount = 0;
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (!t.completed && t.dueDate === todayStr) {
            carriedCount += 1;
            const nextIso =
              t.alertMode !== 'silent' && t.dueTime
                ? computeTargetIso(tomorrowStr, t.dueTime)
                : null;
            return {
              ...t,
              dueDate: tomorrowStr,
              alarmTargetIso: nextIso,
              alarmFired: false,
              alarmDismissed: false,
            };
          }
          return t;
        }),
      }));
      setStatusBanner({
        type: 'info',
        text: `Moved pending today tasks to Tomorrow (${tomorrowStr}).`,
      });
    } else {
      setStatusBanner({
        type: 'info',
        text: `Planning Next-Day tasks for ${tomorrowStr}.`,
      });
    }
  };

  // Live telemetry calculations
  const telemetry = useMemo(() => {
    const total = state.tasks.length;
    const completed = state.tasks.filter((t) => t.completed).length;
    const pending = total - completed;
    const completionPct = total === 0 ? 0 : Math.round((completed / total) * 100);

    const nextAlarm = state.tasks
      .filter(
        (t) =>
          !t.completed &&
          t.alertMode !== 'silent' &&
          t.alarmTargetIso &&
          !t.alarmDismissed
      )
      .map((t) => ({
        task: t,
        remainingMs: new Date(t.alarmTargetIso).getTime() - nowMs,
      }))
      .filter((item) => item.remainingMs > 0)
      .sort((a, b) => a.remainingMs - b.remainingMs)[0];

    return { pending, completed, total, completionPct, nextAlarm };
  }, [state.tasks, nowMs]);

  const counts = useMemo(() => {
    const today = state.tasks.filter((t) => t.dueDate === todayStr).length;
    const tomorrow = state.tasks.filter((t) => t.dueDate === tomorrowStr).length;
    const alarms = state.tasks.filter(
      (t) => !t.completed && t.alertMode !== 'silent'
    ).length;
    const completed = state.tasks.filter((t) => t.completed).length;
    return { all: state.tasks.length, today, tomorrow, alarms, completed };
  }, [state.tasks, todayStr, tomorrowStr]);

  const filteredTasks = useMemo(() => {
    return state.tasks.filter((t) => {
      if (filter === 'today') return t.dueDate === todayStr;
      if (filter === 'tomorrow') return t.dueDate === tomorrowStr;
      if (filter === 'alarms') return !t.completed && t.alertMode !== 'silent';
      if (filter === 'completed') return t.completed;
      return true;
    });
  }, [state.tasks, filter, todayStr, tomorrowStr]);

  return (
    <div className="space-y-4">
      {/* Tier 1 Full-Screen Visual Alarm Overlay */}
      {activeFullScreenAlarm && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="active-alarm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827] p-5 text-[#ffffff]"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#e5e7eb]/20 bg-[#ffffff] p-6 text-[#111827]">
            <div className="flex items-center justify-between border-b border-[#e5e7eb] pb-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#c2410c]">
                <AlarmClock className="h-4 w-4" />
                Live PocketVault Alarm
              </span>
              <span className="mono-numeric text-xs font-semibold text-[#6b7280]">
                {format12HourTime(activeFullScreenAlarm.dueTime)}
              </span>
            </div>

            <div className="py-6">
              <span
                className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                  PRIORITY_STYLES[activeFullScreenAlarm.priority] ||
                  PRIORITY_STYLES.normal
                }`}
              >
                {activeFullScreenAlarm.priority} Priority
              </span>
              <h2
                id="active-alarm-title"
                className="mt-3 text-2xl font-bold tracking-tight text-[#111827]"
              >
                {activeFullScreenAlarm.title}
              </h2>
              {activeFullScreenAlarm.note && (
                <p className="mt-2 text-sm leading-relaxed text-[#6b7280]">
                  {activeFullScreenAlarm.note}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleSnoozeAlarm(activeFullScreenAlarm.id)}
                className="min-h-[48px] rounded-xl border border-[#e5e7eb] bg-[#f8f9fa] px-4 text-sm font-semibold text-[#111827] hover:border-[#111827] cursor-pointer"
              >
                Snooze (+5 min)
              </button>
              <button
                type="button"
                onClick={() => handleDismissAlarm(activeFullScreenAlarm.id)}
                className="min-h-[48px] rounded-xl bg-[#c2410c] px-4 text-sm font-semibold text-[#ffffff] hover:opacity-95 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Notification Permission Opt-in Strip */}
      {notifPerm === 'default' && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#e5e7eb] bg-[#ffffff] px-4 py-3">
          <div className="flex items-center gap-2.5 text-xs text-[#6b7280]">
            <Bell className="h-4 w-4 shrink-0 text-[#c2410c]" />
            <span>
              Allow browser notifications for Tier 1 in-app reminder alerts.
            </span>
          </div>
          <button
            type="button"
            onClick={handleRequestNotifications}
            className="shrink-0 rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-3 py-1.5 text-xs font-semibold text-[#111827] hover:border-[#111827] cursor-pointer"
          >
            Enable
          </button>
        </div>
      )}

      {/* Live Summary Telemetry Strip */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-3">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
            Pending
          </span>
          <span className="mono-numeric mt-1 block text-lg font-semibold text-[#111827]">
            {telemetry.pending}
          </span>
        </div>

        <div className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-3">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
            Next Alarm
          </span>
          {telemetry.nextAlarm ? (
            <div className="mt-1">
              <span className="mono-numeric block text-sm font-semibold text-[#c2410c]">
                {format12HourTime(telemetry.nextAlarm.task.dueTime)}
              </span>
              <span className="mono-numeric block text-[10px] text-[#6b7280]">
                {formatCountdown(telemetry.nextAlarm.remainingMs)}
              </span>
            </div>
          ) : (
            <span className="mono-numeric mt-1 block text-sm font-medium text-[#6b7280]">
              None
            </span>
          )}
        </div>

        <div className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-3">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
            Completion
          </span>
          <span className="mono-numeric mt-1 block text-lg font-semibold text-[#111827]">
            {telemetry.completionPct}%
          </span>
        </div>
      </div>

      {/* Feedback Banner */}
      {statusBanner && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#c2410c]/40 bg-[#ffffff] px-4 py-3 text-xs text-[#111827]">
          <span className="font-medium">{statusBanner.text}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            aria-label="Close banner"
            className="shrink-0 text-[#c2410c] hover:underline cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Quick-Add Bar + Expandable Task Composer */}
      <form
        onSubmit={handleAddTask}
        className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-4 space-y-3"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Quick-add task or wake-up alarm..."
            className="min-w-0 flex-1 min-h-[44px] rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-3.5 py-2 text-sm text-[#111827] placeholder:text-[#6b7280] focus:border-[#c2410c] focus:bg-[#ffffff] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setComposerExpanded((v) => !v)}
            aria-expanded={composerExpanded}
            aria-label="Toggle task details"
            className={`flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
              composerExpanded
                ? 'border-[#111827] bg-[#111827] text-[#ffffff]'
                : 'border-[#e5e7eb] bg-[#f8f9fa] text-[#111827] hover:border-[#111827]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
          <button
            type="submit"
            disabled={!title.trim()}
            aria-label="Add task"
            className="flex h-[44px] shrink-0 items-center gap-1.5 rounded-lg bg-[#c2410c] px-4 text-xs font-semibold text-[#ffffff] hover:opacity-95 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Add</span>
          </button>
        </div>

        {/* Alert Mode Pill Selector (Always accessible) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
              Alert Mode
            </span>
            <button
              type="button"
              onClick={() => playChime('alarm')}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6b7280] hover:text-[#111827] cursor-pointer"
            >
              <Volume2 className="h-3 w-3" />
              Test Bell
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { key: 'silent', label: 'Silent', icon: BellOff },
              { key: 'in-app', label: 'In-App', icon: Bell },
              { key: 'system', label: 'System Alarm', icon: Smartphone },
            ].map((mode) => {
              const Icon = mode.icon;
              const active = alertMode === mode.key;
              return (
                <button
                  key={mode.key}
                  type="button"
                  onClick={() => {
                    setAlertMode(mode.key);
                    if (mode.key !== 'silent') setComposerExpanded(true);
                  }}
                  className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'border-[#c2410c] bg-[#c2410c]/10 text-[#c2410c]'
                      : 'border-[#e5e7eb] bg-[#f8f9fa] text-[#6b7280] hover:text-[#111827]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{mode.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Expandable Task Composer */}
        {composerExpanded && (
          <div className="space-y-3 border-t border-[#e5e7eb] pt-3">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional short note..."
              className="w-full min-h-[40px] rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-3 text-xs text-[#111827] placeholder:text-[#6b7280] focus:border-[#c2410c] focus:bg-[#ffffff] focus:outline-none"
            />

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
                    Due Date
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setDueDate(todayStr)}
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer ${
                        dueDate === todayStr
                          ? 'bg-[#111827] text-[#ffffff]'
                          : 'bg-[#f8f9fa] text-[#6b7280]'
                      }`}
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => setDueDate(tomorrowStr)}
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer ${
                        dueDate === tomorrowStr
                          ? 'bg-[#c2410c] text-[#ffffff]'
                          : 'bg-[#f8f9fa] text-[#6b7280]'
                      }`}
                    >
                      Tomorrow
                    </button>
                  </div>
                </div>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="mono-numeric w-full min-h-[40px] rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-3 text-xs text-[#111827] focus:border-[#c2410c] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
                  Time (HH:MM)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="time"
                    value={dueTime}
                    onChange={(e) => setDueTime(e.target.value)}
                    className="mono-numeric flex-1 min-h-[40px] rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-3 text-xs text-[#111827] focus:border-[#c2410c] focus:outline-none"
                  />
                  {[15, 60].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setDueDate(getTodayDateString());
                        setDueTime(getRelativeTimeString(m));
                      }}
                      className="mono-numeric min-h-[40px] rounded-lg border border-[#e5e7eb] bg-[#ffffff] px-2.5 text-[11px] font-medium text-[#6b7280] hover:border-[#111827] hover:text-[#111827] cursor-pointer"
                    >
                      +{m}m
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6b7280] mr-1">
                  Priority
                </span>
                {['normal', 'high', 'urgent'].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`min-h-[32px] rounded-md border px-2.5 text-[11px] font-semibold capitalize cursor-pointer ${
                      priority === p
                        ? PRIORITY_STYLES[p]
                        : 'border-[#e5e7eb] bg-[#ffffff] text-[#6b7280]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </form>

      {/* Smart View Filter Pills */}
      <div className="flex items-center justify-between gap-2 overflow-x-auto pb-0.5">
        <div className="flex items-center gap-1.5">
          {[
            { key: 'all', label: 'All', count: counts.all },
            { key: 'today', label: 'Today', count: counts.today },
            { key: 'tomorrow', label: 'Next Day', count: counts.tomorrow },
            { key: 'alarms', label: 'Alarms', count: counts.alarms },
            { key: 'completed', label: 'Completed', count: counts.completed },
          ].map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-[#c2410c] bg-[#c2410c] text-[#ffffff]'
                    : 'border-[#e5e7eb] bg-[#ffffff] text-[#6b7280] hover:text-[#111827]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`mono-numeric text-[11px] ${
                    active ? 'text-[#ffffff]/90' : 'text-[#6b7280]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => handlePlanNextDayList({ carryPending: false })}
            className="inline-flex items-center gap-1 rounded-full border border-[#e5e7eb] bg-[#ffffff] px-2.5 py-1 text-[11px] font-semibold text-[#111827] hover:border-[#c2410c] hover:text-[#c2410c] cursor-pointer"
          >
            <CalendarPlus className="h-3 w-3 text-[#c2410c]" />
            Plan Next Day
          </button>
          {counts.completed > 0 && (
            <button
              type="button"
              onClick={clearCompleted}
              className="shrink-0 text-xs font-semibold text-[#6b7280] hover:text-[#c2410c] cursor-pointer"
            >
              Clear Completed
            </button>
          )}
        </div>
      </div>

      {/* Task List */}
      <div className="space-y-2.5">
        {filteredTasks.length === 0 ? (
          <div className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] px-4 py-8 text-center">
            <p className="text-sm font-medium text-[#111827]">
              No tasks in this view
            </p>
            <p className="mt-1 text-xs text-[#6b7280]">
              Swipe right or tap any task checkbox to toggle completion.
            </p>
          </div>
        ) : (
          filteredTasks.map((task) => {
            const remainingMs =
              task.alertMode !== 'silent' && task.alarmTargetIso
                ? new Date(task.alarmTargetIso).getTime() - nowMs
                : null;

            const [hour, minutes] = (task.dueTime || '08:00')
              .split(':')
              .map(Number);
            const intentPair = buildAlarmIntentPair({
              hour,
              minutes,
              message: task.title,
            });
            const isExpanded = inspectedTaskId === task.id;

            return (
              <div
                key={task.id}
                onPointerDown={(e) => {
                  swipeStartXRef.current[task.id] = e.clientX;
                }}
                onPointerUp={(e) => {
                  const startX = swipeStartXRef.current[task.id];
                  delete swipeStartXRef.current[task.id];
                  if (typeof startX === 'number' && e.clientX - startX > 65) {
                    toggleTask(task.id);
                  }
                }}
                className={`rounded-xl border bg-[#ffffff] p-3.5 transition-all ${
                  task.alarmFired && !task.alarmDismissed && !task.completed
                    ? 'border-[#c2410c]'
                    : 'border-[#e5e7eb]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => toggleTask(task.id)}
                    aria-label={
                      task.completed ? 'Mark task incomplete' : 'Mark task complete'
                    }
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                      task.completed
                        ? 'border-[#c2410c] bg-[#c2410c] text-[#ffffff]'
                        : 'border-[#e5e7eb] bg-[#f8f9fa] hover:border-[#111827]'
                    }`}
                  >
                    {task.completed && <Check className="h-4 w-4 stroke-[2.5]" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleTask(task.id)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <p
                          className={`text-sm font-semibold leading-snug transition-all duration-200 ${
                            task.completed
                              ? 'line-through text-[#6b7280] opacity-75'
                              : 'text-[#111827]'
                          }`}
                        >
                          {task.title}
                        </p>
                        {task.note && (
                          <p
                            className={`mt-0.5 text-xs leading-relaxed ${
                              task.completed
                                ? 'line-through text-[#6b7280]/70'
                                : 'text-[#6b7280]'
                            }`}
                          >
                            {task.note}
                          </p>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteTask(task.id)}
                        aria-label="Delete task"
                        className="shrink-0 p-1 text-[#6b7280] hover:text-[#c2410c] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                          PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.normal
                        }`}
                      >
                        {task.priority}
                      </span>

                      <span className="rounded-md border border-[#e5e7eb] bg-[#f8f9fa] px-2 py-0.5 text-[10px] font-medium text-[#6b7280]">
                        {ALERT_MODE_LABELS[task.alertMode] || 'Silent'}
                      </span>

                      {task.dueTime && (
                        <span
                          className={`mono-numeric inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                            task.alertMode !== 'silent' && !task.completed
                              ? 'border-[#c2410c]/40 bg-[#c2410c]/5 text-[#111827]'
                              : 'border-[#e5e7eb] bg-[#f8f9fa] text-[#6b7280]'
                          }`}
                        >
                          <Clock className="h-3 w-3 text-[#c2410c]" />
                          {format12HourTime(task.dueTime)}
                          {!task.completed &&
                            task.alertMode !== 'silent' &&
                            remainingMs !== null &&
                            remainingMs > 0 && (
                              <span className="text-[#6b7280]">
                                · {formatCountdown(remainingMs)}
                              </span>
                            )}
                        </span>
                      )}

                      {!task.completed && task.alertMode === 'system' && (
                        <button
                          type="button"
                          onClick={() => handleSyncSystemAlarm(task)}
                          className="inline-flex min-h-[28px] items-center gap-1 rounded-md bg-[#c2410c] px-2.5 py-0.5 text-[11px] font-semibold text-[#ffffff] hover:opacity-95 cursor-pointer"
                        >
                          <Smartphone className="h-3 w-3" />
                          {android ? 'Set Phone Alarm' : 'Sync to Android Clock'}
                        </button>
                      )}

                      {!task.completed && task.alertMode !== 'silent' && (
                        <button
                          type="button"
                          onClick={() =>
                            setInspectedTaskId(isExpanded ? null : task.id)
                          }
                          className="ml-auto inline-flex items-center gap-0.5 text-[11px] font-medium text-[#6b7280] hover:text-[#111827] cursor-pointer"
                        >
                          Bridge
                          {isExpanded ? (
                            <ChevronUp className="h-3 w-3" />
                          ) : (
                            <ChevronDown className="h-3 w-3" />
                          )}
                        </button>
                      )}
                    </div>

                    {isExpanded && (
                      <div className="mt-3 rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6b7280]">
                            Tier 2 Alarm Bridge (Intent + .ics)
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyIntent(task.id, intentPair.standardUrl)
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#c2410c] cursor-pointer"
                            >
                              <Copy className="h-3 w-3" />
                              {copiedId === task.id ? 'Copied' : 'Copy URI'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                downloadIcsReminder({
                                  title: task.title,
                                  note: task.note,
                                  dueDate: task.dueDate,
                                  dueTime: task.dueTime || '08:00',
                                })
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#111827] cursor-pointer"
                            >
                              <Download className="h-3 w-3" />
                              .ics
                            </button>
                          </div>
                        </div>

                        <code className="mono-numeric block break-all rounded border border-[#e5e7eb] bg-[#ffffff] p-2 text-[10px] text-[#111827]">
                          {intentPair.standardUrl}
                        </code>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              startRepeatingBell();
                              setActiveFullScreenAlarm(task);
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-[#e5e7eb] bg-[#ffffff] px-2.5 py-1 text-[11px] font-semibold text-[#111827] hover:border-[#111827] cursor-pointer"
                          >
                            <Calendar className="h-3 w-3 text-[#c2410c]" />
                            Preview Live Alarm
                          </button>

                          <a
                            href={intentPair.standardUrl}
                            className="rounded-md bg-[#111827] px-2.5 py-1 text-[11px] font-semibold text-[#ffffff] hover:opacity-90"
                          >
                            Launch Android Clock
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
