import { Capacitor, registerPlugin } from '@capacitor/core';

const HomeWidgetBridge = registerPlugin('HomeWidgetBridge');

export function isNativeAndroidApp() {
  try {
    return (
      typeof Capacitor?.isNativePlatform === 'function' &&
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform?.() === 'android'
    );
  } catch {
    return false;
  }
}

async function callBridge(method, payload) {
  if (!isNativeAndroidApp()) {
    return { synced: false, reason: 'web-environment' };
  }
  try {
    await HomeWidgetBridge[method](payload);
    return { synced: true };
  } catch (err) {
    return { synced: false, reason: err?.message || 'bridge-error' };
  }
}

/**
 * Syncs the Daily Memo lines, date stamp, and today/tomorrow payload for automatic midnight rollover.
 */
export async function syncHomeScreenMemoWidget({
  lines = [],
  dateLabel = '',
  todayKey = '',
  todayLines = [],
  todayLabel = '',
  tomorrowKey = '',
  tomorrowLines = [],
  tomorrowLabel = '',
  pinMode = 'auto',
  widgetId = 'daily-memo',
} = {}) {
  const clean = (arr) =>
    Array.isArray(arr)
      ? arr.map((l) => String(l).trim()).filter(Boolean).join('\n')
      : '';

  return callBridge('updateMemoWidget', {
    text: clean(lines),
    dateLabel: String(dateLabel || ''),
    todayKey: String(todayKey || ''),
    todayText: clean(todayLines),
    todayLabel: String(todayLabel || dateLabel || ''),
    tomorrowKey: String(tomorrowKey || ''),
    tomorrowText: clean(tomorrowLines),
    tomorrowLabel: String(tomorrowLabel || ''),
    pinMode: String(pinMode || 'auto'),
    widgetId: String(widgetId || 'daily-memo'),
  });
}

/**
 * Syncs pending tasks and next scheduled alarm to the Android 4x2 Tasks & Alarm widget.
 */
export async function syncHomeScreenTasksWidget({
  pendingCount = 0,
  nextAlarmLabel = 'No alarm',
  topTasks = [],
  widgetId = 'todo-alarm',
} = {}) {
  const cleanTasks = Array.isArray(topTasks)
    ? topTasks.slice(0, 4).map((t) => String(t).trim()).filter(Boolean)
    : [];
  return callBridge('updateTasksWidget', {
    pendingCount: Number(pendingCount) || 0,
    nextAlarmLabel: String(nextAlarmLabel || 'No alarm'),
    tasksText: cleanTasks.join('\n'),
    widgetId: String(widgetId || 'todo-alarm'),
  });
}

/**
 * Syncs the Sticker Quote card to the Android 2x2 Quote widget.
 */
export async function syncHomeScreenQuoteWidget({
  quote = '',
  author = '',
  widgetId = 'daily-quote',
} = {}) {
  return callBridge('updateQuoteWidget', {
    quote: String(quote || ''),
    author: String(author || ''),
    widgetId: String(widgetId || 'daily-quote'),
  });
}

/**
 * Syncs the Daily Counter / Habit tracker to the Android 2x2 Counter widget.
 */
export async function syncHomeScreenCounterWidget({
  id = '',
  label = 'Daily Focus',
  current = 0,
  target = 8,
  unit = '',
  dateKey = '',
  updatedAt = Date.now(),
  widgetId = 'habit-counter',
} = {}) {
  return callBridge('updateCounterWidget', {
    counterId: String(id || ''),
    label: String(label || 'Daily Focus'),
    current: Number(current) || 0,
    target: Math.max(1, Number(target) || 1),
    unit: String(unit || ''),
    dateKey: String(dateKey || ''),
    updatedAt: Number(updatedAt) || Date.now(),
    widgetId: String(widgetId || 'habit-counter'),
  });
}

/**
 * Reads the latest counter value from Android SharedPreferences (in case user tapped +1 on home screen).
 */
export async function readNativeCounterState() {
  if (!isNativeAndroidApp()) return null;
  try {
    const res = await HomeWidgetBridge.getCounterState();
    return res || null;
  } catch {
    return null;
  }
}

/**
 * Checks whether the native Android launcher widget passed a pending route.
 */
export async function consumePendingNativeWidgetRoute() {
  if (!isNativeAndroidApp()) return null;
  try {
    const res = await HomeWidgetBridge.consumePendingWidgetRoute();
    return res?.widgetId || null;
  } catch {
    return null;
  }
}
