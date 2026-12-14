import { Capacitor } from '@capacitor/core';
import { PushNotifications as push } from '@capacitor/push-notifications';
import API from './api';

const endpoint = 'notifications/devices/';
const android = Capacitor.getPlatform() === 'android';
let queue = Promise.resolve();

function schedule(task) {
  queue = queue.then(task).catch(() => console.warn('Android notification setup could not complete.'));
}

export function connectPush(user, openInbox) {
  if (!android || !user?.letter_token || user.role === 'manager' || user.is_first_login) return;
  const headers = { Authorization: 'Bearer ' + user.letter_token };
  let active = true;
  const handles = [];
  async function listen(event, handler) {
    const handle = await push.addListener(event, handler);
    if (active) handles.push(handle);
    else await handle.remove();
  }
  schedule(async () => {
    if (!active) return;
    await listen('pushNotificationActionPerformed', () => active && openInbox());
    await listen('pushNotificationReceived', () => {
      if (active) window.dispatchEvent(new Event('notificationsRead'));
    });
    await listen('registration', ({ value }) => schedule(async () => {
      if (!active) return;
      const previous = localStorage.getItem('pushToken');
      await API.post(endpoint, { token: value, checkin_action: true }, { headers, timeout: 10000 });
      localStorage.setItem('pushToken', value);
      if (previous && previous !== value) {
        await API.delete(endpoint, { headers, data: { token: previous }, timeout: 5000 });
      }
    }));
    let permission = await push.checkPermissions();
    if (active && permission.receive.startsWith('prompt')) permission = await push.requestPermissions();
    if (!active || permission.receive !== 'granted') return;
    await push.createChannel({ id: 'portal', name: 'Portal notifications', importance: 4, vibration: true });
    if (active) await push.register();
  });
  return () => {
    active = false;
    for (const handle of handles) void handle.remove();
  };
}

export function disconnectPush(user) {
  if (!android) return;
  schedule(async () => {
    const token = localStorage.getItem('pushToken');
    localStorage.removeItem('pushToken');
    try {
      if (token) await API.delete(endpoint, {
        headers: { Authorization: 'Bearer ' + user.letter_token }, data: { token }, timeout: 5000,
      });
    } finally {
      await push.unregister();
      await push.removeAllDeliveredNotifications();
    }
  });
}
