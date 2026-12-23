/* Avenir Origin : service worker d'installation, sans cache (toujours la dernière version en ligne) + notifications sur le téléphone */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { title: e.data ? e.data.text() : 'Avenir Origin' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Avenir Origin', { body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: d.tag || undefined, data: { url: d.url || './#gestion' }, lang: 'fr' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const scope = self.registration.scope;
  let url = new URL((e.notification.data && e.notification.data.url) || './#gestion', scope).href;
  if (!url.startsWith(scope)) url = scope + '#gestion';
  /* iPhone : on rouvre l'appli installée ; si elle est déjà ouverte, on la remet au premier plan et on lui dit quelle page montrer */
  e.waitUntil((async () => {
    const L = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const c = L.find(x => x.url.startsWith(scope));
    if (c) {
      try { c.postMessage({ type: 'ao-open', url }); } catch (x) {}
      try { await c.focus(); return; } catch (x) {}
    }
    try { await self.clients.openWindow(url); } catch (x) { try { await self.clients.openWindow(scope); } catch (y) {} }
  })());
});
/* version 2026-12-23b */
