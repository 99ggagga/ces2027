(() => {
 'use strict';
 const expired=()=>!!document.documentElement.dataset.ended || Date.now()>=1800144000000;
 if(expired())return;
 const remote='./latest.json';
 const storage='ces2027-official-v1';
 const kinds=['sessions','awards'];
 const labels={sessions:'일정',awards:'수상작',changes:'변경 내역'};
 const paths={sessions:'schedule/',awards:'ces-innovation-awards/2027/'};
 const link=(kind,key)=>'https://www.ces.tech/'+paths[kind]+encodeURIComponent(key).replace(/%25([\da-f]{2})/gi,'%$1')+'/';
 const slug=a=>decodeURIComponent(a.pathname.split('/').filter(Boolean).pop());
 const day=n=>'1/'+n+' '+ '금토일월화수목금토'[n-1];
 const kst=iso=>new Date(Date.parse(iso)+9*3600000).toISOString().slice(5,16).replace('-','.').replace('T',' ');
 const time=r=>r.start+'~'+r.end;
 const dateTime=r=>day(r.day)+' '+time(r);
 const badge=r=>r.best?'최고혁신상':'혁신상';
 const make=(tag,value,cls)=>{
  const el=document.createElement(tag);
  if(value!==undefined)el.textContent=value;
  if(cls)el.className=cls;
  return el;
 };
 const validDate=v=>typeof v==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v) && isFinite(Date.parse(v));
 const validRow=(kind,r)=>{
  const text=x=>typeof x==='string' && x.length<=1500;
  const hour=x=>text(x) && /^\d\d:\d\d$/.test(x);
  return r && text(r.title) && r.title && (kind==='sessions'
   ? Number.isInteger(r.day) && r.day>=4 && r.day<=9 && hour(r.start) && hour(r.end) && text(r.place)
   : text(r.category) && text(r.company) && typeof r.best==='boolean');
 };
 function parse(raw){
  if(!raw||raw.length>1500000)return;
  const json=JSON.parse(raw);
  if(json.schema!==1)return;
  for(const kind of kinds){
   const feed=json[kind];
   if(!feed || !validDate(feed.checked) || !feed.items)return;
   const rows=Object.entries(feed.items);
   if(rows.length<350 || rows.length>2500 || !rows.every(([key,r])=>
    key.length>0 && key.length<600 && !key.includes('..') && key!=='.' && !/[/\\?#\s]/.test(key) && validRow(kind,r) &&
    (!r.previous||validRow(kind,r.previous)) && ['changed','added','missing'].every(field=>!r[field]||validDate(r[field]))
   ))return;
  }
  return json;
 }
 const titles=new Map();
 const selected=[...document.querySelectorAll('#schedule .dayb li')].map(row=>{
  const a=row.querySelector('h4 a'),key=slug(a);
  const venue=row.querySelector('p.r a'),id=venue.dataset.b;
  titles.set(key,a.textContent);
  const refs=[...document.querySelectorAll('a[data-b="'+id+'"]')].map(el=>({
   el,text:el.textContent,spot:el.querySelector('span')?.textContent,
   href:el.getAttribute('href'),k:el.dataset.k
  }));
  const pin=document.getElementById(id);
  return {key,row,id,refs,pin,room:pin?.querySelector('.rm')?.textContent,place:venue.textContent};
 });
 const cards=[...document.querySelectorAll('#award-cards li')].map(card=>{
  const key=slug(card.querySelector('h3 a'));
  titles.set(key,card.querySelector('.w').textContent+' '+card.querySelector('h3').textContent);
  return {key,card};
 });
 function note(el,value){
  if(!el)return;
  const old=el.querySelector('.ces-notice');
  if(!value){old?.remove();return}
  if(old)old.textContent=value;
  else el.append(make('small',value,'ces-notice'));
 }

 const editorial=new Map(cards.map(({key,card})=>[key,{
  fields:card.dataset.g.split(' '),
  image:card.querySelector('img')?.getAttribute('src'),
  text:card.querySelector('h3+p')?.textContent
 }]));
 function photoURL(key,r){
  const name=r.photo;
  return editorial.get(key)?.image || (typeof name==='string'&&/^[\da-f]{32}\.webp$/.test(name)?'award-images/'+name:'');
 }
 function korean(key,r){
  return editorial.get(key)?.text || (typeof r.ko==='string'&&r.ko.length<=380?r.ko:'');
 }
 function insertPicture(box,key,r,cls){
  const src=photoURL(key,r);
  if(!src)return;
  const a=make('a',undefined,cls);
  a.href=link('awards',key);
  a.target='_blank';a.rel='noopener noreferrer';
  const img=make('img');
  img.alt=r.title;
  img.loading='lazy';
  img.decoding='async';
  img.addEventListener('error',()=>a.remove(),{once:true});
  img.src=src;
  a.append(img);
  box.append(a);
 }
 function credit(){
  return make('small','CES 공식 설명 기반 자동 요약','ces-ko');
 }
 const fieldLabels=new Map([...document.querySelectorAll('#awards .flt button[data-f]')]
  .filter(b=>!['added','best'].includes(b.dataset.f))
  .map(b=>[b.dataset.f,b.firstChild.textContent.trim()]));
 function topics(key,r){
  const values=editorial.get(key)?.fields || (Array.isArray(r.topics)?r.topics:[]);
  return [...fieldLabels.keys()].filter(name=>values.includes(name));
 }
 function fieldNames(key,r){
  return topics(key,r).map(name=>fieldLabels.get(name)).join(', ');
 }
 let previousCards='';
 function additionalAwards(){
  const fresh=groups.awards.filter(({key,r})=>r.added&&!editorial.has(key));
  const signature=JSON.stringify(fresh.map(({key,r})=>[key,r.title,r.company,r.category,r.photo,r.ko,r.best,topics(key,r)]));
  if(previousCards===signature)return;
  previousCards=signature;
  const tab=document.querySelector('#awards [data-f="added"]');
  if(!tab)return;
  const grid=document.getElementById('award-cards');
  for(const old of grid.querySelectorAll('li[data-new-award]'))old.remove();
  const fragment=document.createDocumentFragment();
  for(const {r,key} of fresh){
   const li=make('li');
   li.dataset.newAward=key;
   li.dataset.g=[r.best?'added best':'added',...topics(key,r)].join(' ').trim();
   li.hidden=true;
   insertPicture(li,key,r,'ph ces-photo');
   const maker=make('p',r.company,'w');
   if(r.best)maker.append(make('span','최고혁신상'));
   const h=make('h3'),a=make('a',r.title,'x');
   a.href=link('awards',key);
   a.target='_blank';a.rel='noopener noreferrer';
   h.append(a);
   li.append(maker,h);
   const label=fieldNames(key,r);
   if(label)li.append(make('small',label,'award-fields'));
   const ko=korean(key,r);
   if(ko)li.append(make('p',ko),credit());
   else li.append(make('p',r.category),make('small','제품명에서 CES 공식 설명을 확인하세요.','ces-ko'));
   fragment.append(li);
  }
  grid.prepend(fragment);
  tab.hidden=!fresh.length;
  const counts=new Map();
  for(const card of grid.children){
   for(const name of new Set(card.dataset.g.split(' ')))counts.set(name,(counts.get(name)||0)+1);
  }
  for(const button of document.querySelectorAll('#awards .flt button')){
   button.querySelector('small').textContent=counts.get(button.dataset.f)||0;
  }
  grid.dispatchEvent(new Event('ces-products'));
 }

 let baseline,current;
 function reconcile(){
  if(!baseline || !current)return;
  const days=new Map([...document.querySelectorAll('#schedule .dayb')].map(el=>[+el.querySelector('h3').textContent.match(/1월\s*(\d+)/)[1],el]));
  const positions=new Map();
  for(const {key,row,id,refs,pin,room,place} of selected){
   const r=current.sessions.items[key],base=baseline.sessions.items[key];
   if(!r||!base)continue;
   positions.set(row,dateTime(r));
   if(!r.changed&&!r.missing)continue;
   const moved=r.place!==base.place;
   const different=moved||dateTime(r)!==dateTime(base);
   const msg=r.missing?'현재 공식 목록에 없습니다. 운영 여부를 확인하세요.':
    [different?'일정 변경 전 '+dateTime(base)+' / '+place:'',r.title!==base.title?'공식 명칭 변경  '+r.title:''].filter(Boolean).join(' / ');
   row.querySelector('.t').textContent=time(r);
   note(row.querySelector('div'),msg);
   if(!days.has(r.day)){
    const group=make('div',undefined,'dayb');
    const title=make('h3','1월 '+r.day+'일 ');
    title.append(make('span',day(r.day).slice(-1)+'요일'));
    group.append(title,make('ul'));
    const next=[...days.keys()].sort().find(n=>n>r.day);
    if(next)days.get(next).before(group);
    else days.get(Math.max(...days.keys())).after(group);
    days.set(r.day,group);
   }
   const list=days.get(r.day).querySelector('ul');
   if(row.parentElement!==list)list.append(row);
   const location=moved?r.place:place;
   for(const {el,text,spot,href,k} of refs){
    if(moved||r.missing){
     el.removeAttribute('data-k');el.removeAttribute('data-b');
     el.href=r.missing?'https://www.ces.tech/schedule/':link('sessions',key);
     el.target='_blank';el.rel='noopener';
    }else{
     el.dataset.k=k;el.dataset.b=id;el.setAttribute('href',href);
     el.removeAttribute('target');el.removeAttribute('rel');
    }
    const info=r.missing?'공식 목록에서 확인 필요':dateTime(r)+', '+location;
    if(spot)el.querySelector('span').textContent=different||r.missing?info:spot;
    else if(el.classList.contains('x'))el.textContent=text.split(' (')[0]+' ('+info+')';
    else el.textContent=r.missing?'공식 일정 확인':location;
    const stop=el.closest('li.stop');
    if(stop){
     stop.querySelector('.t').textContent=r.day===base.day?time(r):dateTime(r);
     note(stop.querySelector('div'),msg);
    }
   }
   if(pin){
    pin.querySelector('.tm')?.replaceChildren(day(r.day),make('b',r.start));
    const roomEl=pin.querySelector('.rm');
    if(roomEl)roomEl.textContent=moved?'변경된 장소  '+r.place:room;
    note(pin.querySelector('p'),r.missing?msg:moved?'기존 동선과 다른 장소입니다.':msg);
   }
  }
  for(const group of days.values()){
   const ul=group.querySelector('ul'),rows=[...ul.children];
   group.hidden=!rows.length;
   const sorted=rows.slice().sort((a,b)=>positions.get(a).localeCompare(positions.get(b)));
   if(sorted.some((r,i)=>r!==rows[i]))ul.append(...sorted);
  }
  for(const {key,card} of cards){
   const r=current.awards.items[key];
   if(!r)continue;
   note(card,r.missing?'현재 공식 수상작 목록에 없습니다.':r.changed?'공식 발표 변경  '+badge(r)+' / '+r.title+' / '+r.company+' / '+r.category:'');
  }
 }

 const dialog=make('dialog');
 dialog.id='ces-news';
 dialog.setAttribute('aria-labelledby','ces-heading');
 dialog.innerHTML='<header><div class="ces-title"><h2 id="ces-heading">CES 공식 업데이트</h2><button type="button">닫기</button></div>'+
  '<div class="ces-tabs" role="group" aria-label="공식 발표 목록"></div>'+
  '<div class="ces-tools"><select aria-label="목록 필터"></select><input type="search" placeholder="제목, 기업, 장소 검색" aria-label="공식 발표 검색"></div>'+
  '<small class="ces-meta"></small></header><div class="ces-list" tabindex="0" aria-label="조회 결과"></div>';
 document.body.append(dialog);
 const list=dialog.querySelector('.ces-list'),meta=dialog.querySelector('.ces-meta');
 const search=dialog.querySelector('input'),filter=dialog.querySelector('select');
 const close=()=>dialog.close?dialog.close():dialog.removeAttribute('open');
 dialog.querySelector('.ces-title button').onclick=close;
 let tab,groups,results,limit;
 const tabs={},buttons={};
 for(const name of ['changes',...kinds]){
  const button=make('button',labels[name]);
  button.type='button';
  button.onclick=()=>choose(name);
  dialog.querySelector('.ces-tabs').append(button);
  tabs[name]=button;
 }
 function opener(target,name,title){
  const button=make('button',undefined,'ces-open');
  button.type='button';
  button.setAttribute('aria-haspopup','dialog');
  button.setAttribute('aria-controls','ces-news');
  button.innerHTML='<b></b><span><small></small><svg width="17" height="17" viewBox="0 0 18 18" aria-hidden="true"><path d="M6 3l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  button.firstChild.textContent=title;
  button.onclick=()=>{
   choose(name==='changes'&&!groups.changes.length?'sessions':name);
   if(dialog.showModal)dialog.showModal();
   else dialog.setAttribute('open','');
   dialog.querySelector('.ces-title button').focus({preventScroll:true});
   list.scrollTop=0;
   refresh();
  };
  document.querySelector(target).after(button);
  buttons[name]=button.querySelector('small');
 }
 function choose(name){
  tab=name;
  for(const k in tabs)tabs[k].setAttribute('aria-pressed',String(name===k));
  const options=name==='changes'?['전체 변경','신규','수정','목록 제외']:
   name==='sessions'?['모든 날짜',...[4,5,6,7,8,9].map(day)]:['전체 수상작','추가 수상작','최고혁신상'];
  filter.replaceChildren(...options.map((v,i)=>new Option(v,i)));
  const today=new Date(Date.now()-8*3600000);
  const n=today.getUTCDate();
  if(name==='sessions'&&today.getUTCFullYear()===2027&&today.getUTCMonth()===0&&n>=4&&n<=9)filter.value=n-3;
  search.value='';
  search.placeholder=name==='sessions'?'세션명, 장소 검색':name==='awards'?'제품명, 기업, 분야 검색':'변경 내용 검색';
  render();
 }
 function render(keep=false){
  const at=keep?list.scrollTop:0;
  const q=search.value.trim().toLowerCase(),idx=Number(filter.value);
  results=groups[tab].filter(({key,r,status})=>{
   if(idx && (tab==='sessions'?r.day!==idx+3:tab==='awards'?(idx===1?!r.added:!r.best):status!==idx))return false;
   return !q||[titles.get(key),r.title,r.place,r.company,r.category,korean(key,r),fieldNames(key,r)].join(' ').toLowerCase().includes(q);
  });
  const times=kinds.map(k=>kst(current[k].checked));
  const stamp=times[0]===times[1]?times[0]:'일정 '+times[0]+' / 수상작 '+times[1];
  meta.textContent='한국시간 '+stamp+' 확인';
  const remark=tab==='awards'?'CES 공식 수상작':'일정은 라스베이거스 현지 시간';
  list.replaceChildren(make('small',remark+' / '+results.length+'건'));
  if(!results.length)list.append(make('p',!groups[tab].length?'첫 확인 이후 새로 발표되거나 변경된 내용이 없습니다.':'조건에 맞는 항목이 없습니다.','ces-empty'));
  const count=keep?Math.max(limit||0,18):18;
  limit=0;
  more(count);
  list.scrollTop=at;
 }
 function more(count){
  const old=list.querySelector('.ces-more');
  const end=Math.min(limit+count,results.length);
  for(;limit<end;limit++){
   const {key,r,kind,stamp,status}=results[limit],article=make('article');
   const state=['','신규','수정','목록 제외'][status];
   const session=kind==='sessions';
   const summary=session?dateTime(r):badge(r)+' / '+r.category;
   article.append(make('b',(state?state+'  /  ':'')+summary));
   const title=make('a',r.title);
   title.href=r.missing?'https://www.ces.tech/'+(session?'schedule/':'ces-innovation-awards/'):link(kind,key);
   title.target='_blank';title.rel='noopener noreferrer';
   if(!session&&!r.missing)insertPicture(article,key,r,'ces-photo');
   article.append(title,make('p',session?r.place:r.company));
   if(!session&&!r.missing){
    const label=fieldNames(key,r);
    if(label)article.append(make('small',label,'award-fields'));
    const ko=korean(key,r);
    if(ko)article.append(make('p',ko,'ces-explanation'));
    if(ko&&!editorial.has(key))article.append(credit());
   }
   if(stamp){
    const prev=r.previous;
    if(r.missing)article.append(make('small','공식 목록에서 연속 두 번 확인되지 않았습니다.'));
    else if(prev){
     const before=session?[dateTime(prev),prev.place,prev.title]:[badge(prev),prev.category,prev.company,prev.title];
     const after=session?[dateTime(r),r.place,r.title]:[badge(r),r.category,r.company,r.title];
     const diff=before.filter((v,i)=>after[i]!==v);
     article.append(make('small',diff.length?'변경 전  '+diff.join(' / '):'공식 목록에 다시 표시됨'));
    }
    article.append(make('small',kst(stamp)+' 확인 (한국시간)'));
   }
   list.insertBefore(article,old);
  }
  if(limit<results.length){
   const next=old||make('button',undefined,'ces-more');
   next.type='button';
   next.textContent='더 보기  ('+limit+' / '+results.length+')';
   next.onclick=()=>more(18);
   if(!old)list.append(next);
  }else old?.remove();
 }
 filter.onchange=()=>render();
 search.oninput=()=>render();
 function apply(data){
  if(!data||expired())return;
  if(current){
   for(const kind of kinds)if(current[kind].checked>=data[kind].checked)data[kind]=current[kind];
   if(kinds.every(k=>data[k]===current[k]))return;
  }
  current=data;
  groups={changes:[],sessions:[],awards:[]};
  for(const kind of kinds){
   for(const [key,r] of Object.entries(current[kind].items)){
    const stamp=r.missing||r.changed||r.added;
    const item={kind,key,r,stamp,status:r.missing?3:r.changed?2:r.added?1:0};
    if(!r.missing)groups[kind].push(item);
    if(stamp)groups.changes.push(item);
   }
  }
  groups.changes.sort((a,b)=>b.stamp.localeCompare(a.stamp));
  groups.sessions.sort(({r:a},{r:b})=>a.day-b.day||a.start.localeCompare(b.start)||a.title.localeCompare(b.title));
  groups.awards.sort(({r:a},{r:b})=>(b.added||'').localeCompare(a.added||'')||b.best-a.best||a.title.localeCompare(b.title));
  additionalAwards();
  if(!buttons.changes){
   opener('#preview>div>div:first-child','changes','CES 공식 업데이트');
   opener('#schedule .say','sessions','공식 일정 전체 보기');
   opener('#awards .aw-note','awards','공식 수상작 전체 보기');
  }
  for(const k in tabs)tabs[k].textContent=labels[k]+' '+groups[k].length;
  buttons.sessions.textContent=groups.sessions.length+'건';
  buttons.awards.textContent=groups.awards.length+'개';
  buttons.changes.textContent=groups.changes.length?'신규 및 변경 '+groups.changes.length+'건':
   '일정 '+groups.sessions.length+' / 수상작 '+groups.awards.length;
  if(dialog.open)render(true);
  reconcile();
 }
 async function get(url,external){
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),12000);
  try{
   const response=await fetch(url,{cache:external?'no-store':'default',credentials:'omit',referrerPolicy:'no-referrer',signal:abort.signal});
   if(response.ok)return parse(await response.text());
  }catch{}finally{clearTimeout(timer)}
 }
 let last=0,busy=false;
 async function refresh(){
  if(expired()||document.hidden||busy||!navigator.onLine||Date.now()-last<120000)return;
  last=Date.now();
  busy=true;
  try{
   const incoming=await get(remote+'?v='+Math.floor(Date.now()/900000),true);
   if(incoming&&!expired()){
    apply(incoming);
    try{localStorage.setItem(storage,JSON.stringify(current))}catch{}
   }
  }finally{busy=false}
 }
 try{apply(parse(localStorage.getItem(storage)))}catch{}
 get('./updates.json',false).then(data=>{
  if(!data||expired())return;
  baseline=data;
  if(current)reconcile();
  apply({...data});
 });
 window.addEventListener('online',()=>{last=0;refresh()});
 window.addEventListener('pageshow',refresh);
 document.addEventListener('visibilitychange',refresh);
 setInterval(refresh,15*60000);
 refresh();
})();
