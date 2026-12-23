/* Кручёный: запуск без интернета.
   Страницу игры всегда сначала берём из сети, чтобы у двух игроков была одна версия; сохранённая копия нужна, когда сети нет.
   Работающую игру этот файл никогда не перезагружает: новая версия просто откроется при следующем запуске. */
'use strict';
const KEEP = 'kruch-1', ROOT = new URL('./', self.registration.scope).href; // при смене списка файлов увеличить номер
const FILES = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
const fresh = u => new Request(u, { cache: 'no-cache', credentials: 'same-origin' }); // GitHub Pages разрешает хранить ответ 10 минут, поэтому всегда переспрашиваем

/* Кладём страницу в запас целиком и только потом отдаём: оборванная загрузка не испортит ни игру, ни запас */
async function load() {
  const r = await fetch(fresh(ROOT)); if (!r.ok) throw new Error('HTTP ' + r.status);
  await (await caches.open(KEEP)).put(ROOT, r.clone()); return r;
}
const saved = () => caches.match(ROOT, { cacheName: KEEP, ignoreVary: true });

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(Promise.all([load(), caches.open(KEEP).then(c => c.addAll(FILES.map(f => fresh(new URL(f, ROOT).href))))]));
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('kruch-') && k !== KEEP) await caches.delete(k); // чужие запасы на этом адресе не трогаем
  await self.clients.claim();
})()));

async function page(e, wait) {
  const net = load(); e.waitUntil(net.catch(() => { })); // если сеть медленная, запас всё равно обновится
  const slow = new Promise((ok, no) => setTimeout(no, wait));
  try { return await Promise.race([net, slow]); } catch (x) { return await saved() || net; }
}
async function file(e) {
  const box = await caches.open(KEEP), old = await box.match(e.request, { ignoreVary: true });
  const net = fetch(fresh(e.request.url)).then(async r => { if (r.ok) await box.put(e.request, r.clone()); return r; });
  if (!old) return net; e.waitUntil(net.catch(() => { })); return old;
}
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(ROOT)) return; // чужие адреса и всё остальное идёт мимо
  const name = u.pathname.slice(new URL(ROOT).pathname.length);
  if (name === '' || name === 'index.html') e.respondWith(page(e, u.hash.startsWith('#m=') ? 9000 : 3500)); // по приглашению ждём дольше: версии у игроков должны совпасть
  else if (FILES.includes(name)) e.respondWith(file(e));
});
