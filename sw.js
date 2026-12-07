/* Avenir Origin : service worker d'installation, sans cache (toujours la dernière version en ligne) */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
