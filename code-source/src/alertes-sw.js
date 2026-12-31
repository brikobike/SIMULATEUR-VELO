// Service worker des alertes « un copain part rouler » (12.76, demande Patrick). Il ne fait QUE les notifications :
// aucune mise en cache, aucune interception des pages (les mises à jour de l'appli arrivent comme avant).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { texte: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.titre || 'BRIKO-RIDE ULTRA', {
    body: d.texte || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: d.tag || 'copain', renotify: true,
    data: { url: d.url || 'cafe.html' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || 'cafe.html', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => {
    // rappel de course : l'appli déjà ouverte reçoit un message au lieu d'être rechargée (une sortie est peut-être en cours)
    const a = /tab=courses/.test(url) && l.find((c) => c.frameType === 'top-level' && c.url.startsWith(self.registration.scope) && !/\/(cafe|piste)\.html/.test(c.url));
    if (a) { a.postMessage({ ouvrir: 'courses' }); return a.focus(); }
    const w = l.find((c) => c.url.startsWith(self.registration.scope));
    if (w) { w.focus(); return w.navigate ? w.navigate(url).catch(() => {}) : null; }
    return self.clients.openWindow(url);
  }));
});
