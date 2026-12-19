const CACHE='nex-wellness-sales-v235';
const ROOT=new URL('./',self.location).href;
const FILES=["./nex-whats-new.mjs?v=1","./nex-whats-new.css?v=1","./nex-field.mjs?v=1","./nex-performance.mjs?v=1","./nex-people.mjs?v=1","./nex-foundation.mjs?v=1","./nex-foundation.css?v=2","./nex-role-priority.css?v=1","./nex-demo-gate.css?v=2","./nex-tooltip.css?v=1","./nex-crm.mjs?v=5","./nex-crm.css?v=3","./nex-pharmacies.mjs?v=1","./nex-pharmacies.css?v=1","./nex-operations.css?v=1","./nex-boot.css?v=1","./kpi-roll.mjs?v=1","./product-carousel.mjs?v=1","./nex-controls.css?v=1","./nex-cinematic.css?v=1","./nex-mobile.css?v=2","./notifications.mjs?v=4","./notification-center.css?v=1","./team.mjs?v=3","./nex-signature.css?v=4","./order-studio.css?v=2","./order-studio.mjs?v=11","./order-model.mjs?v=7","./order-db.mjs?v=7","./","./index.html","./styles.css?v=nex2","./nex-editorial.css?v=1","./app.mjs?v=nex235","./brand.mjs?v=1","./data.mjs?v=nex6","./analytics.mjs?v=nex4","./xlsx.mjs?v=1","./assets/fonts/almarai-regular.woff2","./assets/fonts/almarai-bold.woff2","./assets/nex-mark.svg","./assets/nex-icon-192.png","./assets/nex-icon-512.png","./manifest.webmanifest","./assets/nex/cream-card.webp","./assets/nex/cream-hero.webp","./assets/nex/eye-card.webp","./assets/nex/eye-hero.webp","./assets/nex/firm-card.webp","./assets/nex/firm-hero.webp","./assets/nex/foam-card.webp","./assets/nex/foam-hero.webp","./assets/nex/glow-card.webp","./assets/nex/glow-hero.webp","./assets/nex/logo-horizontal.webp","./assets/nex/logo-stacked.webp"];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('nex-wellness-sales-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(ROOT))return;
 e.respondWith(fetch(e.request).then(r=>{
   if(r.ok){const copy=r.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(e.request,copy)))}
   return r;
 }).catch(async()=>{const c=await caches.open(CACHE);return (await c.match(e.request))||(e.request.mode==='navigate'?await c.match('./index.html'):null)||Response.error()}));
});
