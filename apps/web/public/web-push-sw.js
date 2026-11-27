/**
 * Browser push while no tab is focused. This file does not intercept
 * requests and does not store responses. public/sw.js stays the retirement
 * endpoint for older installations.
 */
self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function notificationIdFrom(data) {
  const id = data?.notificationId;
  if (typeof id !== 'string') return '';
  return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) ? id : '';
}

async function showGeneric(notificationId) {
  const windows = await self.clients.matchAll({
    type: 'window',
    includeUncontrolled: true,
  });
  if (
    windows.some(
      (client) => client.visibilityState === 'visible' && isAppWindow(client)
    )
  )
    return;
  await self.registration.showNotification('Macro', {
    body: 'New notification',
    tag: notificationId,
    data: { notificationId },
  });
}

function inboxHref(notificationId) {
  return new URL(
    '/app/?webPush=' + encodeURIComponent(notificationId),
    self.location.origin
  ).href;
}

function isAppWindow(client) {
  return client.url.startsWith(new URL('/app/', self.location.origin).href);
}

async function openInbox(href) {
  const windows = await self.clients.matchAll({ type: 'window' });
  const open = windows.find(
    (client) => 'navigate' in client && isAppWindow(client)
  );
  if (open && 'navigate' in open) {
    try {
      await open.focus();
    } catch {
      // Focusing is best-effort when the existing window is closing.
    }
    try {
      if (await open.navigate(href)) return;
    } catch {
      // A closed window or a concurrent navigation needs a new window.
    }
  }
  await self.clients.openWindow(href);
}

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }
  const id = notificationIdFrom(payload);
  if (id) event.waitUntil(showGeneric(id));
});

function handleNotificationClick(event) {
  event.notification.close();
  event.waitUntil(
    openInbox(inboxHref(notificationIdFrom(event.notification.data)))
  );
}

self.addEventListener('notificationclick', handleNotificationClick);
