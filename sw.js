const C = "serba-jasa-v11";
const A = ["./", "index.html", "manifest.webmanifest", "ikon-ungu-192.png", "ikon-ungu-512.png", "logo.png"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(C).then(c => c.addAll(A)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  e.respondWith(
    fetch(r).then(res => {
      // Simpan hanya respons sukses (bukan 404/500 atau respons parsial)
      if (res.ok && res.status === 200) {
        const cp = res.clone();
        caches.open(C).then(c => c.put(r, cp));
      }
      return res;
    }).catch(() => caches.match(r).then(m => {
      if (m) return m;
      // Cadangan index.html hanya untuk pembukaan halaman, bukan gambar/skrip
      return r.mode === "navigate" ? caches.match("index.html") : Response.error();
    }))
  );
});
self.addEventListener("push", e => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch (_) {}
  const n = p.notification || {};
  const title = n.title || "SERBA JASA";
  e.waitUntil(self.registration.showNotification(title, {
    body: n.body || "",
    icon: n.icon || "ikon-ungu-192.png",
    badge: n.badge || "ikon-ungu-192.png",
    tag: n.tag || "serbajasa",
    renotify: true,
    vibrate: [200, 100, 200],
    data: { url: (p.data && p.data.url) || "./" }
  }));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const c of list) if ("focus" in c) return c.focus();
    return clients.openWindow(url);
  }));
});
