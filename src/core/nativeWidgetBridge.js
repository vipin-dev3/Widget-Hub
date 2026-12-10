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

/**
 * Syncs the Daily Memo lines and date stamp to Android SharedPreferences
 * and triggers AppWidgetManager refresh on the native Android home screen.
 * Safe no-op in web/PWA browsers.
 */
export async function syncHomeScreenMemoWidget({
  lines = [],
  dateLabel = '',
  widgetId = 'daily-memo',
} = {}) {
  if (!isNativeAndroidApp()) {
    return { synced: false, reason: 'web-environment' };
  }

  try {
    const cleanLines = Array.isArray(lines)
      ? lines.map((l) => String(l).trim()).filter(Boolean)
      : [];
    await HomeWidgetBridge.updateMemoWidget({
      text: cleanLines.join('\n'),
      dateLabel: String(dateLabel || ''),
      widgetId: String(widgetId || 'daily-memo'),
    });
    return { synced: true };
  } catch (err) {
    return { synced: false, reason: err?.message || 'bridge-error' };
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
