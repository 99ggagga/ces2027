const cacheId='ces2027-visit-28d48cb6aff1d2', files=["./", "updates.js", "updates.json", "manifest.webmanifest", "assets/chiron.woff2", "assets/type-600.woff2", "assets/type-800.woff2", "assets/icon-180.png", "assets/icon-192.png", "assets/icon-384.png", "assets/icon-512.png", "assets/ces-00.jpg", "assets/ces-01.jpg", "assets/ces-02.jpg", "assets/ces-03.jpg", "assets/ces-04.jpg", "assets/ces-05.jpg", "assets/ces-06.jpg", "assets/ces-07.jpg", "assets/ces-08.jpg", "assets/ces-09.jpg", "assets/ces-10.jpg", "assets/ces-11.jpg", "assets/ces-12.jpg", "assets/ces-13.jpg", "assets/ces-14.jpg", "assets/ces-15.jpg", "assets/ces-16.jpg", "assets/ces-17.jpg", "assets/ces-18.jpg", "assets/ces-19.jpg", "assets/ces-20.jpg", "assets/ces-21.jpg", "assets/ces-22.jpg", "assets/ces-23.jpg", "assets/ces-24.jpg", "assets/ces-25.jpg", "assets/ces-26.jpg", "assets/ces-27.jpg", "assets/ces-28.jpg", "assets/ces-29.jpg", "assets/ces-30.jpg", "assets/ces-31.jpg", "assets/ces-32.jpg", "assets/ces-33.jpg", "assets/ces-34.jpg", "assets/ces-35.jpg", "assets/ces-36.jpg", "assets/ces-37.jpg", "assets/ces-38.jpg", "assets/ces-39.jpg", "assets/ces-40.jpg", "assets/ces-41.jpg", "assets/ces-42.jpg", "assets/ces-43.jpg", "assets/ces-44.jpg", "assets/ces-45.jpg", "assets/ces-46.jpg", "assets/ces-47.jpg", "assets/ces-48.jpg", "assets/ces-49.jpg", "assets/ces-50.jpg", "assets/ces-51.jpg", "assets/ces-52.jpg", "assets/ces-53.jpg", "assets/ces-54.jpg", "assets/ces-55.jpg", "assets/ces-56.jpg", "assets/ces-57.jpg", "assets/ces-58.jpg", "assets/ces-59.jpg", "assets/ces-60.jpg", "assets/ces-61.jpg", "assets/ces-62.jpg", "assets/ces-63.jpg", "assets/ces-64.jpg", "assets/ces-65.jpg", "assets/ces-66.jpg", "assets/ces-67.jpg", "assets/ces-68.jpg", "assets/ces-69.jpg", "assets/ces-70.jpg"];
const deadline=Date.parse('2027-01-17T09:00:00+09:00'), closedPage="<!doctype html>\n<html lang=\"ko\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>CES 2027 참관 안내 종료</title></head>\n<body style=\"margin:0\">\n<main id=\"ces-ended\" style=\"box-sizing:border-box;position:fixed;inset:0;display:grid;place-content:center;text-align:center;background:#071f33;color:white;padding:24px;overflow:auto;font:16px/1.6 'Chiron GoRound TC','Noto Sans KR',MaruBuri,sans-serif;word-break:keep-all\">\n<strong style=\"color:#8fd3ff;font-size:20px\">CES 2027</strong>\n<h1 style=\"margin:12px 0;font-size:clamp(22px,5vw,32px);line-height:1.4;letter-spacing:-.04em\">참관 안내가 종료되었습니다.</h1>\n<p style=\"margin:0;color:#dcecf8\">이용해 주셔서 감사합니다.</p>\n</main></body></html>\n";
const root=new URL('./',self.location.href);
const paths=new Set(files.map(file=>new URL(file,root).href));
let saving;
async function fill(){
 const cache=await caches.open(cacheId);
 const saved=new Set((await cache.keys()).map(req=>req.url));
 const missing=[...paths].filter(url=>!saved.has(url));
 for(let i=0;i<missing.length;i+=8){
  if(Date.now()>=deadline)throw Error('Guide closed');
  await cache.addAll(missing.slice(i,i+8).map(url=>new Request(url,{cache:'no-cache'})));
 }
 const home=await cache.match(root.href);
 if(!home||!(await home.text()).includes(cacheId)){
  await cache.delete(root.href);
  throw Error('Guide update incomplete');
 }
}
function prepare(){
 if(!saving)saving=fill().finally(()=>{saving=null});
 return saving;
}
self.addEventListener('install',e=>{
 if(Date.now()<deadline)e.waitUntil(prepare().then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
 e.waitUntil((async()=>{
  const keys=await caches.keys();
  const upgrading=keys.some(k=>k.startsWith('ces2027-visit-') && k!==cacheId);
  await Promise.all(keys.filter(k=>k.startsWith('ces2027-visit-') && k!==cacheId).map(k=>caches.delete(k)));
  await self.clients.claim();
  if(upgrading&&Date.now()<deadline){
   const windows=await self.clients.matchAll({type:'window'});
   windows.forEach(client=>{
    const path=new URL(client.url).pathname;
    if((path===root.pathname||path===root.pathname+'index.html')&&client.visibilityState==='visible'){
     client.navigate(client.url).catch(()=>{});
    }
   });
  }
 })());
});
self.addEventListener('message',e=>{
 if(e.data!=='ces-prepare'||!e.source||Date.now()>=deadline)return;
 e.waitUntil(prepare().then(
  ()=>e.source.postMessage({type:'ces-offline',ready:true}),
  ()=>e.source.postMessage({type:'ces-offline',ready:false})
 ));
});
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const url=new URL(e.request.url);
 if(url.origin!==root.origin||!url.pathname.startsWith(root.pathname))return;
 if(Date.now()>=deadline){
  e.waitUntil(caches.delete(cacheId));
  e.respondWith(new Response(e.request.mode==='navigate'?closedPage:'',{
   status:410,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}
  }));
  return;
 }
 const key=url.pathname===root.pathname+'index.html'||url.pathname===root.pathname?root.href:url.href;
 if(/^award-images\/[a-f0-9]{32}\.webp$/.test(url.pathname.slice(root.pathname.length))){
  e.respondWith((async()=>{
   const cache=await caches.open(cacheId);
   const saved=await cache.match(url.href);
   if(saved)return saved;
   const result=await fetch(e.request);
   if(result.ok && result.headers.get('content-type')?.startsWith('image/webp')){
    try{await cache.put(url.href,result.clone())}catch{}
   }
   return result;
  })());
  return;
 }
 if(paths.has(key)){
  e.respondWith(caches.open(cacheId).then(async c=>(await c.match(key))||fetch(e.request)));
 }
});
