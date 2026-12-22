// Daily reminder (BRIEF §3 Einstellungen) with the Notifications API.
//
// Limits, honestly: a web app has no way to schedule a notification for later without
// a push server, and this app has no server. So the reminder can only fire while the
// app is running (open, or just backgrounded). On iOS, notifications need the app on
// the Home Screen (iOS 16.4+); elsewhere settings.reminder.unsupported is shown.

import { t } from './i18n.js';
import { getState, saveState } from './store.js';
import { dailyDone } from './session.js';
import { buildHomeModel } from './stats.js';

let timer = null;

export function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
}

export function reminderSupported() {
  return 'Notification' in window && 'serviceWorker' in navigator && isStandalone();
}

/** Turn the reminder on at `time` ('HH:MM'). Must run inside a tap (permission prompt). */
export async function enableReminder(time) {
  if (!reminderSupported()) return false;
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (perm !== 'granted') return false;
  getState().settings.reminder = time;
  saveState();
  scheduleReminder();
  return true;
}

export function disableReminder() {
  getState().settings.reminder = null;
  saveState();
  clearTimeout(timer);
}

function msUntil(time) {
  const [h, m] = time.split(':').map(Number);
  const now = new Date();
  const at = new Date(now);
  at.setHours(h, m, 0, 0);
  if (at <= now) at.setDate(at.getDate() + 1);
  return at - now;
}

async function fire() {
  const state = getState();
  if (!dailyDone(state)) {
    try {
      const reg = await navigator.serviceWorker.ready;
      const s = buildHomeModel(state).session;
      await reg.showNotification(t('app.title'), {
        body: `${t('home.session')} · ~${s.minutes} ${t('home.minutes')}`,
        icon: 'icons/icon-192.png',
        tag: 'daily',
      });
    } catch (err) {
      console.warn('reminder: could not notify', err);
    }
  }
  scheduleReminder();
}

/** (Re)arm the timer for the next reminder time. Safe to call any time. */
export function scheduleReminder() {
  clearTimeout(timer);
  const time = getState().settings.reminder;
  if (!time || !reminderSupported() || Notification.permission !== 'granted') return;
  timer = setTimeout(fire, msUntil(time));
}
