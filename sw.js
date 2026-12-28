const cacheId='ces2027-visit-2227523b247056', files=["./", "manifest.webmanifest", "assets/chiron.woff2", "assets/type-600.woff2", "assets/type-800.woff2", "assets/icon-180.png", "assets/icon-192.png", "assets/icon-384.png", "assets/icon-512.png", "assets/ces-00.jpg", "assets/ces-01.jpg", "assets/ces-02.jpg", "assets/ces-03.jpg", "assets/ces-04.jpg", "assets/ces-05.jpg", "assets/ces-06.jpg", "assets/ces-07.jpg", "assets/ces-08.jpg", "assets/ces-09.jpg", "assets/ces-10.jpg", "assets/ces-11.jpg", "assets/ces-12.jpg", "assets/ces-13.jpg", "assets/ces-14.jpg", "assets/ces-15.jpg", "assets/ces-16.jpg", "assets/ces-17.jpg", "assets/ces-18.jpg", "assets/ces-19.jpg", "assets/ces-20.jpg", "assets/ces-21.jpg", "assets/ces-22.jpg", "assets/ces-23.jpg", "assets/ces-24.jpg", "assets/ces-25.jpg", "assets/ces-26.jpg", "assets/ces-27.jpg", "assets/ces-28.jpg", "assets/ces-29.jpg", "assets/ces-30.jpg", "assets/ces-31.jpg", "assets/ces-32.jpg", "assets/ces-33.jpg", "assets/ces-34.jpg", "assets/ces-35.jpg", "assets/ces-36.jpg", "assets/ces-37.jpg", "assets/ces-38.jpg", "assets/ces-39.jpg", "assets/ces-40.jpg", "assets/ces-41.jpg", "assets/ces-42.jpg", "assets/ces-43.jpg", "assets/ces-44.jpg", "assets/ces-45.jpg", "assets/ces-46.jpg", "assets/ces-47.jpg", "assets/ces-48.jpg", "assets/ces-49.jpg", "assets/ces-50.jpg", "assets/ces-51.jpg", "assets/ces-52.jpg", "assets/ces-53.jpg", "assets/ces-54.jpg", "assets/ces-55.jpg", "assets/ces-56.jpg", "assets/ces-57.jpg", "assets/ces-58.jpg", "assets/ces-59.jpg", "assets/ces-60.jpg", "assets/ces-61.jpg", "assets/ces-62.jpg", "assets/ces-63.jpg", "assets/ces-64.jpg", "assets/ces-65.jpg", "assets/ces-66.jpg", "assets/ces-67.jpg", "assets/ces-68.jpg", "assets/ces-69.jpg", "assets/ces-70.jpg"];
const root=new URL('./',self.location.href);
const paths=new Set(files.map(file=>new URL(file,root).href));
self.addEventListener('install',e=>{
 e.waitUntil(caches.open(cacheId).then(cache=>cache.addAll(files)));
});
self.addEventListener('activate',e=>{
 e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('ces2027-visit-') && k!==cacheId).map(k=>caches.delete(k)))));
});
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const url=new URL(e.request.url);
 if(url.origin!==root.origin)return;
 if(url.pathname===root.pathname+'index.html'||url.pathname===root.pathname){
  e.respondWith(fetch(e.request).catch(async()=> (await caches.open(cacheId)).match(root.href)));
 }else if(paths.has(url.href)){
  e.respondWith(caches.open(cacheId).then(async c=>(await c.match(e.request))||fetch(e.request)));
 }
});
