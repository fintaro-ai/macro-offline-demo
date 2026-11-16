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
  if (!data || typeof data.notificationId !== 'string') return '';
  return data.notificationId;
}

async function showGeneric(notificationId, force) {
  if (!force) {
    const windows = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    });
    if (windows.some((client) => client.focused)) return;
  }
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

async function openInbox(href) {
  const windows = await self.clients.matchAll({
    type: 'window',
    includeUncontrolled: true,
  });
  const open = windows.find((client) => 'navigate' in client);
  if (open && 'navigate' in open) {
    try {
      await open.focus();
    } catch {
      // A notification click may focus. A test message has no gesture.
    }
    await open.navigate(href);
    return;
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
  event.waitUntil(showGeneric(notificationIdFrom(payload)));
});

// The browser test posts this instead of calling a push service.
// `force` skips the focused-tab check. `open` runs the click navigation.
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'web-push-test') return;
  const notificationId = notificationIdFrom(data);
  if (data.open === true) {
    event.waitUntil(openInbox(inboxHref(notificationId)));
    return;
  }
  event.waitUntil(
    (async () => {
      try {
        await showGeneric(notificationId, data.force === true);
        const notes = await self.registration.getNotifications();
        event.source?.postMessage({
          type: 'web-push-shown',
          titles: notes.map((note) => note.title),
        });
      } catch (error) {
        event.source?.postMessage({
          type: 'web-push-shown',
          titles: [],
          error: String(error),
        });
      }
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    openInbox(inboxHref(notificationIdFrom(event.notification.data)))
  );
});
