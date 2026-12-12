/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/12.1.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/12.1.0/firebase-messaging-compat.js');

const swApiKey = new URL(self.location.href).searchParams.get('apiKey') || '';

firebase.initializeApp({
  apiKey: swApiKey,
  authDomain: 'project-ff78bf16-87d2-4f22-b3a.firebaseapp.com',
  projectId: 'project-ff78bf16-87d2-4f22-b3a',
  storageBucket: 'project-ff78bf16-87d2-4f22-b3a.firebasestorage.app',
  messagingSenderId: '489570216478',
  appId: '1:489570216478:web:34c16b79e40b25c6aedc0f',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload?.notification?.title || payload?.data?.title || 'Community Food Trucks';
  const body = payload?.notification?.body || payload?.data?.body || 'You have a new community food truck update.';
  const url = payload?.fcmOptions?.link || payload?.data?.url || '/';

  self.registration.showNotification(title, {
    body,
    icon: '/cartoon_food_trucks_map.svg',
    badge: '/cartoon_food_trucks_map.svg',
    data: { url },
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          if ('navigate' in client) {
            client.navigate(targetUrl).catch(() => {});
          }
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
