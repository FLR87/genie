// Build: node build.js -> dist/genie.html + dist/genie-v<x.y.z>.html (one file, offline) and site/ (GitHub Pages)
const fs = require('fs');
const path = require('path');
const R = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const html = R('src/index.html');
for (const ph of ['/*AVATAR*/', '/*CORE*/', '/*UI*/']) if (!html.includes(ph)) throw new Error('placeholder missing ' + ph);
const core = R('src/character-jin.js') + '\n' + R('src/character-marisol.js') + '\n' + R('src/character-ruta.js') + '\n' + R('src/character-mia.js') + '\n' + R('src/character-twins.js') + '\n' + R('src/character-astra.js') + '\n' + R('src/characters.js') + '\n' + R('src/shape.js') + '\n' + R('src/core.js') + '\n' + R('src/memory.js') + '\n' + R('src/pictures.js') + '\n' + R('src/pictures-crop.js') + '\n' + R('src/pictures-group.js') + '\n' + R('src/books.js') + '\n' + R('src/rooms.js');
const ui = R('src/chatlog.js') + '\n' + R('src/ui.js') + '\n' + R('src/ui-pics.js') + '\n' + R('src/ui-photo.js') + '\n' + R('src/ui-group.js') + '\n' + R('src/ui-wardrobe.js') + '\n' + R('src/ui-books.js') + '\n' + R('src/ui-zoom.js') + '\n' + R('src/ui-fix.js');
const img = f => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(__dirname, 'assets', f)).toString('base64');
const astraOutfits = require('./src/character-astra.js').astraCharacter().outfits.map((_, i) => img('astra-start' + i + '.jpg'));
const avatar = 'const ASTRA_OUTFITS = ' + JSON.stringify(astraOutfits) + '; ' + 'const AVATARS = ' + JSON.stringify(Object.fromEntries(['jin', 'marisol', 'ruta', 'mia', 'kira', 'lara', 'astra'].filter(id => fs.existsSync(path.join(__dirname, 'assets', id + '-face.jpg'))).map(id => [id, { ref: img(id + '-ref.jpg'), face: img(id + '-face.jpg') }]))) + '; const PLAYER_REF = ' + JSON.stringify(img('me-ref.jpg')) + ';';
const poses = 'const POSES = ' + JSON.stringify({ trio: img('pose-trio.jpg') }) + ';';
const build = (core.match(/BUILD = '([^']+)'/) || [])[1];
if (!build) throw new Error('BUILD constant missing in core.js');
const counterFile = path.join(__dirname, 'build-number.txt');
const n = (parseInt(fs.existsSync(counterFile) ? fs.readFileSync(counterFile, 'utf8') : '0', 10) || 0) + 1;
fs.writeFileSync(counterFile, String(n));
const full = `${build}.${n}`;
const out = html.replace('/*AVATAR*/', () => avatar + ' ' + poses).replace('/*CORE*/', () => core).replace('/*UI*/', () => ui).replace(`BUILD = '${build}'`, `BUILD = '${full}'`);
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist', `genie-v${build}.html`), out);
for (const f of fs.readdirSync(path.join(__dirname, 'dist'))) if (/^genie-v[\d.]+\.html$/.test(f) && f !== `genie-v${build}.html`) fs.unlinkSync(path.join(__dirname, 'dist', f));   // only the current versioned file stays (older ones are in git)
fs.writeFileSync(path.join(__dirname, 'dist/genie.html'), out);
fs.mkdirSync(path.join(__dirname, 'site'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'site/index.html'), out);
console.log('build', full, (out.length / 1024).toFixed(0) + ' KB');
// PWA («Add to home screen»): manifest, icons, a small service worker (network first, the cache when offline) for the Pages site
fs.writeFileSync(path.join(__dirname, 'site/manifest.webmanifest'), JSON.stringify({ name: 'Genie', short_name: 'Genie', start_url: './', scope: './', display: 'standalone', background_color: '#14101c', theme_color: '#14101c',
  icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }] }));
for (const f of ['icon-192.png', 'icon-512.png']) fs.copyFileSync(path.join(__dirname, 'assets', f), path.join(__dirname, 'site', f));
fs.writeFileSync(path.join(__dirname, 'site/sw.js'), `// Genie service worker ${full}: the page always from the network when online, the last copy when offline
const C = 'genie-${full}';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(['./', 'manifest.webmanifest']).catch(() => {}))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request).then(m => m || caches.match('./'))));
});
`);
console.log('PWA files written');
