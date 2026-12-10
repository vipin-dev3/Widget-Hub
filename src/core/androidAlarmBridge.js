/**
 * Two-Tier Android Alarm Intent Bridge + Web Audio Bell Synthesizer + .ics Fallback
 * Tier 1: In-app Web Audio synthesized bell chime, full-screen alert trigger, & Notification API.
 * Tier 2: Android Clock Intent URI handoff with clipboard + .ics calendar reminder fallback.
 */

let sharedAudioCtx = null;
let repeatIntervalId = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function isAndroidDevice() {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent || '');
}

/**
 * Generates an Android Clock SET_ALARM Intent URI:
 * intent:#Intent;action=android.intent.action.SET_ALARM;i.android.intent.extra.alarm.HOUR=<HH>;i.android.intent.extra.alarm.MINUTES=<MM>;S.android.intent.extra.alarm.MESSAGE=<TaskTitle>;B.android.intent.extra.alarm.SKIP_UI=false;end
 */
export function buildAndroidAlarmIntentUrl({
  hour,
  minutes,
  message = 'PocketVault Alarm',
  skipUi = false,
  action = 'android.intent.action.SET_ALARM',
} = {}) {
  const safeHour = Math.max(0, Math.min(23, Number(hour) || 0));
  const safeMinutes = Math.max(0, Math.min(59, Number(minutes) || 0));
  const encodedMessage = encodeURIComponent(
    String(message || 'PocketVault Alarm').slice(0, 120)
  );

  const extras = [
    `action=${action}`,
    `i.android.intent.extra.alarm.HOUR=${safeHour}`,
    `i.android.intent.extra.alarm.MINUTES=${safeMinutes}`,
    `S.android.intent.extra.alarm.MESSAGE=${encodedMessage}`,
    `B.android.intent.extra.alarm.SKIP_UI=${Boolean(skipUi)}`,
  ];

  return `intent:#Intent;${extras.join(';')};end`;
}

export function buildAlarmIntentPair(options) {
  return {
    standardUrl: buildAndroidAlarmIntentUrl({
      ...options,
      action: 'android.intent.action.SET_ALARM',
    }),
    deskClockUrl: buildAndroidAlarmIntentUrl({
      ...options,
      action: 'com.android.deskclock.action.SET_ALARM',
    }),
  };
}

/**
 * Safe clipboard helper that never throws if Clipboard API is unavailable.
 */
export async function copyToClipboardSafe(text) {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
    return false;
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function formatIcsUtc(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    date.getUTCFullYear() +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    'T' +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds()) +
    'Z'
  );
}

function escapeIcsText(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/**
 * Generates an RFC 5545 .ics calendar reminder with a VALARM trigger for non-Android fallback.
 */
export function generateIcsReminder({
  title = 'PocketVault Reminder',
  note = '',
  dueDate = '',
  dueTime = '08:00',
} = {}) {
  const now = new Date();
  let start = new Date(now.getTime() + 5 * 60_000);

  if (/^\d{4}-\d{2}-\d{2}$/.test(dueDate) && /^\d{2}:\d{2}$/.test(dueTime)) {
    const [y, m, d] = dueDate.split('-').map(Number);
    const [hh, mm] = dueTime.split(':').map(Number);
    start = new Date(y, m - 1, d, hh, mm, 0, 0);
  } else if (/^\d{2}:\d{2}$/.test(dueTime)) {
    const [hh, mm] = dueTime.split(':').map(Number);
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0);
    if (start.getTime() <= now.getTime()) {
      start.setDate(start.getDate() + 1);
    }
  }

  const end = new Date(start.getTime() + 15 * 60_000);
  const uid = `pocketvault-${start.getTime()}-${Math.random().toString(36).slice(2, 8)}@pocketvault.local`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PocketVault//Offline Widget Studio//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${formatIcsUtc(now)}`,
    `DTSTART:${formatIcsUtc(start)}`,
    `DTEND:${formatIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(title)}`,
    `DESCRIPTION:${escapeIcsText(note || 'Scheduled in PocketVault Offline Widget Studio')}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return lines.join('\r\n');
}

export function downloadIcsReminder(options) {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return false;
  }
  try {
    const icsContent = generateIcsReminder(options);
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const slug = String(options?.title || 'alarm')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 32);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pocketvault-${slug || 'alarm'}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

/**
 * Tier 2: Attempts Android Clock Intent launch on Android; falls back to
 * clipboard + .ics calendar reminder download on desktop / iOS.
 */
export async function triggerAndroidSystemAlarm(options) {
  const { standardUrl, deskClockUrl } = buildAlarmIntentPair(options);

  if (isAndroidDevice()) {
    try {
      window.location.href = standardUrl;
      return {
        launched: true,
        method: 'android-intent',
        intentUrl: standardUrl,
        deskClockUrl,
        copiedToClipboard: false,
        icsDownloaded: false,
      };
    } catch (err) {
      return {
        launched: false,
        method: 'intent-error',
        intentUrl: standardUrl,
        deskClockUrl,
        copiedToClipboard: false,
        icsDownloaded: false,
        reason: err?.message || 'launch-failed',
      };
    }
  }

  const copiedToClipboard = await copyToClipboardSafe(standardUrl);
  const icsDownloaded = downloadIcsReminder({
    title: options?.message || 'PocketVault Alarm',
    note: options?.note || '',
    dueDate: options?.dueDate || '',
    dueTime: `${String(options?.hour ?? 8).padStart(2, '0')}:${String(
      options?.minutes ?? 0
    ).padStart(2, '0')}`,
  });

  return {
    launched: false,
    method: 'fallback-ics-clipboard',
    intentUrl: standardUrl,
    deskClockUrl,
    copiedToClipboard,
    icsDownloaded,
    reason: 'non-android',
  };
}

/**
 * Tier 1: Synthesizes a crisp editorial bell chime using Web Audio API oscillators (100% offline).
 */
export function playChime(pattern = 'alarm') {
  const ctx = getAudioContext();
  if (!ctx) return false;

  const sequences = {
    alarm: [
      { freq: 880.0, overtone: 1760.0, delay: 0, duration: 0.45, gain: 0.16 },
      { freq: 1174.66, overtone: 2349.32, delay: 0.22, duration: 0.55, gain: 0.15 },
      { freq: 880.0, overtone: 1760.0, delay: 0.72, duration: 0.45, gain: 0.16 },
      { freq: 1174.66, overtone: 2349.32, delay: 0.94, duration: 0.65, gain: 0.15 },
    ],
    focus: [
      { freq: 523.25, overtone: 1046.5, delay: 0, duration: 0.35, gain: 0.14 },
      { freq: 659.25, overtone: 1318.5, delay: 0.2, duration: 0.35, gain: 0.14 },
      { freq: 783.99, overtone: 1567.98, delay: 0.4, duration: 0.55, gain: 0.15 },
    ],
    subtle: [{ freq: 659.25, overtone: 1318.5, delay: 0, duration: 0.18, gain: 0.08 }],
  };

  const notes = sequences[pattern] || sequences.alarm;
  const now = ctx.currentTime;

  try {
    notes.forEach(({ freq, overtone, delay, duration, gain }) => {
      const start = now + delay;
      const fundamental = ctx.createOscillator();
      const partial = ctx.createOscillator();
      const partialGain = ctx.createGain();
      const masterGain = ctx.createGain();

      fundamental.type = 'sine';
      fundamental.frequency.setValueAtTime(freq, start);

      partial.type = 'triangle';
      partial.frequency.setValueAtTime(overtone, start);
      partialGain.gain.setValueAtTime(0.22, start);

      masterGain.gain.setValueAtTime(0.0001, start);
      masterGain.gain.exponentialRampToValueAtTime(gain, start + 0.012);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      fundamental.connect(masterGain);
      partial.connect(partialGain);
      partialGain.connect(masterGain);
      masterGain.connect(ctx.destination);

      fundamental.start(start);
      partial.start(start);
      fundamental.stop(start + duration + 0.03);
      partial.stop(start + duration + 0.03);
    });
  } catch {
    return false;
  }

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern === 'alarm' ? [200, 100, 200] : [100]);
    } catch {
      // Ignore vibration errors
    }
  }

  return true;
}

/**
 * Repeats the bell chime every 3.5s while a Tier 1 live alarm banner is active.
 */
export function startRepeatingBell() {
  stopChime();
  playChime('alarm');
  repeatIntervalId = setInterval(() => {
    playChime('alarm');
  }, 3500);
}

export function stopChime() {
  if (repeatIntervalId !== null) {
    clearInterval(repeatIntervalId);
    repeatIntervalId = null;
  }
}

export function getNotificationPermission() {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return window.Notification.permission;
  } catch {
    return 'unsupported';
  }
}

export async function requestNotificationPermission() {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    if (window.Notification.permission === 'granted') {
      return 'granted';
    }
    if (typeof window.Notification.requestPermission !== 'function') {
      return 'unsupported';
    }
    return await window.Notification.requestPermission();
  } catch {
    return 'unsupported';
  }
}

export async function sendLocalNotification(title, options = {}) {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return false;
    }
    if (window.Notification.permission !== 'granted') {
      return false;
    }

    const baseUrl =
      (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
    const payload = {
      icon: `${baseUrl}icon-192.png`,
      badge: `${baseUrl}icon-192.png`,
      renotify: true,
      ...options,
    };

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, payload);
        return true;
      }
    }

    new window.Notification(title, payload);
    return true;
  } catch {
    return false;
  }
}
