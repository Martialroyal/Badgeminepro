const CACHE = 'badgemine-pro-v9';
const ASSETS = [
  './', 'index.html', 'apk-download-shim.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'ocr/tesseract.min.js',
  'ocr/worker.min.js',
  'ocr/tesseract-core-lstm.wasm.js',
  'ocr/tesseract-core-lstm.wasm',
  'ocr/tesseract-core-simd-lstm.wasm.js',
  'ocr/tesseract-core-simd-lstm.wasm',
  'ocr/langdata/eng.traineddata',
  'ocr/langdata/fra.traineddata'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((cached) => {
      return cached || fetch(event.request).then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        return response;
      }).catch(() => cached);
    })
  );
});
