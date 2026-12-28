// Troque a versão a cada deploy para o celular avisar "Tem versão nova".
const VERSAO = 'estica-v0.8.0';
const ARQUIVOS = ['/', '/index.html', '/404.html', '/offline.html', '/logic.js?v=0.8.0', '/som.js?v=0.8.0', '/ajustes.js?v=0.8.0', '/vendor/three.module.js', '/vendor/OrbitControls.js', '/vendor/GLTFLoader.js', '/vendor/BufferGeometryUtils.js', '/vendor/RoomEnvironment.js', '/modelos/estica.glb?v=0.8.0', '/fonts/fredoka-600.woff2', '/manifest.webmanifest', '/icons/icon-192.png?v=0.8.0', '/icons/icon-512.png?v=0.8.0', '/logo.webp?v=0.8.0', '/abertura.webp?v=0.8.0'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'atualizar') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname === '/ws') return;
  // página: rede primeiro (jogo online precisa da versão atual); sem internet mostra o aviso
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match('/offline.html')));
  // arquivos: cache primeiro (o código do jogo vai com ?v= da versão, então nunca fica velho)
  else e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
