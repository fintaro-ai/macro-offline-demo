// Dispatch a push without contacting a browser push service. The application
// worker is served without this harness.
self.addEventListener('message', (event) => {
  const data = event.data;
  if (data?.type === 'web-push-windows') {
    event.waitUntil(
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((windows) =>
          event.ports[0]?.postMessage(windows.filter(isAppWindow).length)
        )
    );
  }
  if (data?.type === 'web-push-test') {
    self.dispatchEvent(
      new PushEvent('push', {
        data: JSON.stringify({
          notificationId: data.notificationId,
          type: 'mention',
        }),
      })
    );
  }
  if (data?.type === 'web-push-click') {
    event.waitUntil(
      self.registration.getNotifications().then((notifications) => {
        const notification = notifications.find(
          (note) => note.tag === data.notificationId
        );
        if (!notification) {
          event.ports[0]?.postMessage('notification missing');
        } else {
          handleNotificationClick({
            notification,
            waitUntil: (work) =>
              event.waitUntil(
                work.then(
                  () => event.ports[0]?.postMessage('navigated'),
                  (error) => event.ports[0]?.postMessage(String(error))
                )
              ),
          });
        }
      })
    );
  }
});
