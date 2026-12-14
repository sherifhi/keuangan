/**
 * sw.js
 * Service Worker KasKu PWA:
 * 1. Menyimpan seluruh aset inti ke Cache Storage agar aplikasi berjalan 100% Offline.
 * 2. Menyajikan manifest.json & ikon PNG (192/512/180) kustom langsung dari IndexedDB
 *    sehingga perubahan Nama Aplikasi, Warna Tema & Logo ikut terpasang saat Install PWA!
 */

const CACHE_NAME = 'kasku-pwa-cache-v3';
const BASE_DB_NAME = 'KasKuPWA_DB';
const DB_VERSION = 1;

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './js/app.js',
  './js/db.js',
  './js/templates.js',
  './js/branding.js',
  './js/report-image.js',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.svg',
  './assets/icons/icon-512.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((k) => (k !== CACHE_NAME ? caches.delete(k) : Promise.resolve()))
      )
    )
  );
  self.clients.claim();
});

function resolveDbNameFromUrl(urlObj) {
  const rawWs = (urlObj.searchParams.get('ws') || '').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 36);
  return (!rawWs || rawWs === 'default') ? BASE_DB_NAME : `${BASE_DB_NAME}__${rawWs}`;
}

/**
 * Membaca aset PWA dinamis (manifest / icon blob) dari IndexedDB workspace terkait
 */
function readCustomPwaAsset(dbName, key) {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(dbName, DB_VERSION);
      req.onerror = () => resolve(null);
      req.onupgradeneeded = () => {
        // Jangan buat skema parsial dari SW jika halaman utama belum inisialisasi
      };
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('pwa_assets')) {
          db.close();
          resolve(null);
          return;
        }
        const tx = db.transaction('pwa_assets', 'readonly');
        const getReq = tx.objectStore('pwa_assets').get(key);
        getReq.onsuccess = () => {
          db.close();
          resolve(getReq.result ? getReq.result.value : null);
        };
        getReq.onerror = () => {
          db.close();
          resolve(null);
        };
      };
    } catch (_) {
      resolve(null);
    }
  });
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // 1. Intersepsi manifest.json dinamis per workspace (?ws=...)
  if (url.pathname.endsWith('/manifest.json')) {
    const dbName = resolveDbNameFromUrl(url);
    event.respondWith(
      (async () => {
        const customManifest = await readCustomPwaAsset(dbName, 'manifest');
        if (customManifest) {
          return new Response(customManifest, {
            headers: {
              'Content-Type': 'application/manifest+json; charset=utf-8',
              'Cache-Control': 'no-store'
            }
          });
        }
        return (await caches.match('./manifest.json')) || fetch(event.request);
      })()
    );
    return;
  }

  // 2. Intersepsi ikon aplikasi dinamis (192, 512, apple-touch-icon) per workspace
  const iconMatch =
    url.pathname.endsWith('/icon-192.png') ? 'icon-192' :
    url.pathname.endsWith('/icon-512.png') ? 'icon-512' :
    url.pathname.endsWith('/apple-touch-icon.png') ? 'apple-touch-icon' : null;

  if (iconMatch) {
    const dbName = resolveDbNameFromUrl(url);
    event.respondWith(
      (async () => {
        const customBlob = await readCustomPwaAsset(dbName, iconMatch);
        if (customBlob) {
          return new Response(customBlob, {
            headers: {
              'Content-Type': 'image/png',
              'Cache-Control': 'no-store'
            }
          });
        }
        return (await caches.match(`./assets/icons/${iconMatch}.png`)) || fetch(event.request);
      })()
    );
    return;
  }

  // 3. Strategi Offline-First (Cache-First lalu update di latar belakang)
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((cachedResponse) => {
      const fetchPromise = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});
