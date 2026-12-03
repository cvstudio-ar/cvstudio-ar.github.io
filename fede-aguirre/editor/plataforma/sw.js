const legacyRoot = '/fede-aguirre/';
const isLegacyUrl = value => {
  const url = new URL(value);
  return url.origin === self.location.origin && url.pathname.startsWith(legacyRoot);
};

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  await Promise.allSettled((await caches.keys().catch(()=>[])).map(async name => {
    const cache = await caches.open(name);
    const keys = await cache.keys();
    await Promise.allSettled(keys.filter(request => isLegacyUrl(request.url)).map(request => cache.delete(request)));
  }));
  try {
    const subscription = await self.registration.pushManager?.getSubscription();
    await subscription?.unsubscribe();
    const notices = await self.registration.getNotifications();
    notices.forEach(notice => notice.close());
  } catch {}
  await self.clients.claim();
})()));

self.addEventListener('fetch', event => {
  if (event.request.mode === 'navigate' && isLegacyUrl(event.request.url)) {
    event.respondWith(fetch(event.request, { cache: 'reload' }));
  }
});
