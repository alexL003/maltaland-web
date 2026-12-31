'use strict';
(()=>{
 const $=s=>document.getElementById(s);
 const districts={
  v:{x:-1740,z:1024,w:812,h:512,label:'Валлетта',file:'valletta'},
  s:{x:-100,z:1950,w:1350,h:474,label:'Привокзальный',file:'station'}
 };
 const alias={'а':'a','в':'b','б':'b','с':'c','д':'d','е':'e','р':'p','п':'p'};
 const normal=s=>s.toLowerCase().replace(/ё/g,'е').replace(/валлет/g,'валет').replace(/[^a-zа-я0-9]+/g,' ').trim();
 const rates={"A-01":[1082,928],"A-03":[1012,858],"A-05":[1214,1060],"A-07":[1091,937],"A-09":[1110,956],"A-11":[1023,869],"A-13":[1400,1246],"A-15":[1182,1028],"A-17":[1174,1020],"A-19":[1537,1383],"A-21":[1321,1167],"A-23":[1025,871],"B-02":[1012,858],"B-04":[1212,1058],"B-06":[1030,876],"B-08":[1216,1062],"B-10":[1246,1092],"B-12":[1245,1091],"B-14":[1539,1385],"B-16":[1325,1171],"B-18":[1270,1116],"B-20":[1023,869],"B-22":[1340,1186],"B-01":[1120,966],"B-03":[1034,880],"B-05":[654,500],"B-07":[953,799],"B-09":[1253,1099],"B-11":[822,668],"B-13":[1091,937],"B-15":[953,799],"B-17":[1400,1246],"B-19":[1427,1273],"B-21":[979,825],"C-02":[826,672],"C-04":[1757,1603],"C-06":[1318,1164],"C-08":[1025,871],"C-10":[764,610],"C-12":[780,626],"C-14":[1023,869],"C-16":[823,669],"C-18":[1347,1193],"C-20":[1539,1385],"C-01":[722,568],"C-03":[1000,846],"C-05":[1021,867],"C-07":[1274,1120],"C-09":[908,754],"C-11":[1216,1062],"C-13":[1330,1176],"C-15":[860,706],"C-17":[736,582],"C-19":[854,700],"C-21":[987,833],"C-23":[1095,941],"C-25":[1214,1060],"C-27":[1404,1250],"D-02":[918,764],"D-04":[1099,945],"D-06":[1664,1510],"D-08":[1028,874],"D-10":[839,685],"D-12":[1095,941],"D-14":[1216,1062],"D-16":[955,801],"D-18":[823,669],"D-20":[956,802],"D-22":[1214,1060],"D-24":[1425,1271],"D-01":[1346,1192],"D-03":[874,720],"D-05":[810,656],"D-07":[1332,1178],"D-09":[1062,908],"D-11":[1274,1120],"D-13":[1023,869],"D-15":[844,690],"D-17":[1317,1163],"D-19":[838,684],"D-21":[1396,1242],"D-23":[1128,974],"D-25":[820,666],"E-02":[860,706],"E-04":[941,787],"E-06":[1028,874],"E-08":[838,684],"E-10":[811,657],"E-12":[1443,1289],"E-14":[1103,949],"E-16":[844,690],"E-18":[1087,933],"E-20":[1528,1374],"P-01":[958,804],"P-02":[1137,983],"P-03":[1404,1250],"P-04":[1043,889],"P-05":[1304,1150],"P-06":[1135,981],"P-07":[1169,1015],"P-08":[1137,983],"P-09":[958,804],"P-10":[1135,981],"P-11":[1390,1236],"P-12":[1043,889],"P-13":[1137,983],"P-14":[1169,1015],"P-15":[1404,1250],"P-16":[958,804],"P-17":[1135,981],"P-18":[1043,889],"P-19":[1137,983],"P-20":[1169,1015],"P-21":[1301,1147],"P-22":[1135,981],"P-23":[1391,1237],"P-24":[958,804],"P-25":[1137,983],"P-26":[1404,1250],"P-27":[1043,889],"P-28":[1135,981],"P-29":[1137,983],"P-30":[1305,1151],"P-31":[1169,1015],"P-32":[1135,981],"P-33":[1390,1236],"P-34":[1137,983],"P-35":[958,804],"P-36":[1404,1250],"P-37":[1043,889],"P-38":[1135,981],"P-39":[1303,1149],"P-40":[1137,983],"P-41":[1391,1237],"P-42":[1169,1015],"P-43":[958,804],"P-44":[1135,981],"P-45":[1404,1250],"P-46":[1043,889],"P-47":[1137,983],"P-48":[1169,1015],"P-49":[1135,981],"P-50":[1304,1150],"P-51":[1137,983],"P-52":[1390,1236],"P-53":[958,804],"P-54":[1043,889],"P-55":[1135,981],"P-56":[1404,1250]};
 const homes=(window.MaltaAddresses||[]).map(([id,street,x,y,z,face,x0,z0,x1,z1])=>{
  const sector=id[0],area=sector==='P'?'s':'v',num=Number(id.slice(2)),w=x1-x0+1,d=z1-z0+1;
  const title=area==='s'?street+', '+num:'Валлетта · квартал '+sector;
  const search=normal(title+' '+districts[area].label+' '+id+' '+id.replace('-','')+(id==='A-01'?' Blend g1':''));
  return {floor:rates[id][0],rate:rates[id][1],state:'unknown',id,street,x,y,z,face,x0,z0,w,d,sector,area,num,title,search,measure:w+' × '+d+' бл.'}
 }).sort((a,b)=>a.id.localeCompare(b.id));
 if(!homes.length){$('finder').hidden=false;$('finder').textContent='Не удалось загрузить адреса. Обнови страницу или проверь табличку аренды в игре.';return}
 const byId=new Map(homes.map(h=>[h.id,h]));
 const frame=$('frame'),sheet=$('sheet'),plots=$('plots'),key='ml.rent.saved.v1',per=12;
 let current,active,scale=0,page=0,filtered=homes,onlySaved=false,toastTimer;
 const saved=new Set();
 try{for(const id of JSON.parse(localStorage.getItem(key)||'[]'))if(byId.has(id))saved.add(id)}catch{}
 const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on));
 const say=t=>{clearTimeout(toastTimer);$('toast').textContent=t;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,2400)};
 async function copy(value,ok){
  try{await navigator.clipboard.writeText(value);say(ok)}catch{window.prompt('Скопируй вручную',value)}
 }
 const percent=v=>v*100+'%';
 function centre(){
  if(!current)return;
  const p=districts[current.area];
  frame.scrollLeft=(current.x0-p.x+current.w/2)*sheet.clientWidth/p.w-frame.clientWidth/2;
  frame.scrollTop=(current.z0-p.z+current.d/2)*sheet.clientHeight/p.h-frame.clientHeight/2
 }
 function zoom(val){
  const area=districts[current.area],fit=Math.min(frame.clientWidth/area.w,frame.clientHeight/area.h);
  if(!fit)return;
  scale=val===0?fit:Math.max(fit,Math.min(val,3.8));
  sheet.style.width=Math.floor(area.w*scale)+'px';sheet.style.height=Math.floor(area.h*scale)+'px';
  plots.classList.toggle('tiny',scale<(current.area==='s'?.58:.81));
  $('minus').disabled=scale<=fit+.01;$('plus').disabled=scale>=3.79;
  centre()
 }
 function paint(){
  const p=districts[current.area],nodes=document.createDocumentFragment();
  $('photo').src='/ml-rent-'+p.file+'.png';
  pressed($('station'),current.area==='s');pressed($('valletta'),current.area==='v');
  for(const h of homes.filter(x=>x.area===current.area)){
   const b=document.createElement('button'),label=document.createElement('span');
   b.className='plot';b.id='lot-'+h.id;b.dataset.state=h.state;b.title='Дом '+h.id+' · '+h.title+' · '+states[h.state];b.setAttribute('aria-label',b.title);
   label.textContent=h.id;b.append(label);pressed(b,false);
   const css=b.style;css.left=percent((h.x0-p.x)/p.w);css.top=percent((h.z0-p.z)/p.h);
   css.width=percent(h.w/p.w);css.height=percent(h.d/p.h);
   css.setProperty('--x',percent((h.x-h.x0+.5)/h.w));css.setProperty('--z',percent((h.z-h.z0+.5)/h.d));
   b.onclick=()=>choose(h,true,false);nodes.append(b)
  }
  plots.replaceChildren(nodes)
 }
 function showSaved(){
  const yes=saved.has(current.id);
  pressed($('save'),yes);$('save').title=yes?'Убрать из избранного':'В избранное';
  $('save').setAttribute('aria-label',$('save').title);
  pressed($('saved'),onlySaved);$('savedCount').textContent=saved.size
 }
 const fmt=n=>n.toLocaleString('ru-RU');
 const money=n=>fmt(n)+' '+({one:'лира',few:'лиры',many:'лир'}[plural.select(n)]||'лир');
 const plural=new Intl.PluralRules('ru');
 const states={free:'Свободен',occupied:'Занят',unknown:'Нет данных'};
 function cost(){
  $('sum').value=money(current.rate*Number($('days').value)/5);
  $('terms').textContent=money(current.rate)+' за 5 суток. '+(current.state==='unknown'?'Занятость и цену проверь на табличке в игре.':current.state==='occupied'?'Дом уже снят. Можно выбрать другой в каталоге.':'Оплата на табличке в игре.');
  const badge=$('availability');badge.dataset.state=current.state;badge.textContent=states[current.state];
  $('floor').textContent=fmt(current.floor)+' бл.²'
 }
 function choose(h,write=true,center=true){
  if(!h)return;
  const change=current?.area!==h.area;
  current=h;if(change)paint();
  if(active)pressed(active,false);
  active=$('lot-'+h.id);pressed(active,true);
  $('name').textContent='Дом '+h.id;
  $('districtName').textContent=h.area==='s'?'Привокзальный квартал':'Жилой сектор Валлетты';
  $('address').textContent=h.area==='s'?'Улица '+h.title:'Квартал '+h.sector;
  $('side').textContent=h.face==='NORTH'?'С севера':'С юга';
  $('size').textContent=h.measure;
  $('point').textContent='X '+h.x+'   Y '+h.y+'   Z '+h.z;
  $('go').href='/map.html#rent='+h.id;
  if(write&&location.hash!=='#'+h.id)history.pushState(null,'','#'+h.id);
  showSaved();cost();
  if(change)zoom(Math.max(h.area==='v'?1.04:.86,Math.min(1.2,frame.clientWidth/districts[h.area].w)));
  else if(center)centre();
  const i=filtered.indexOf(h);
  if(i>=0&&Math.floor(i/per)!==page){page=Math.floor(i/per);renderList()}
  else for(const row of $('list').children)pressed(row,row.value===h.id);
 }
 function openFromList(h){
  choose(h);$('finder').scrollIntoView({block:'start'});$('go').focus({preventScroll:true})
 }
 function renderList(){
  const count=filtered.length,max=Math.ceil(count/per);
  page=Math.max(0,Math.min(page,max-1));
  const items=document.createDocumentFragment();
  for(const h of filtered.slice(page*per,(page+1)*per)){
   const b=document.createElement('button'),title=document.createElement('b'),street=document.createElement('span'),size=document.createElement('small');
   b.className='home';b.value=h.id;pressed(b,h===current);b.onclick=()=>openFromList(h);
   title.textContent='Дом '+h.id+(saved.has(h.id)?'  ★':'');street.textContent=h.title;size.textContent=fmt(h.floor)+' бл.² · '+money(h.rate)+' / 5 суток';
   const badge=document.createElement('em');badge.dataset.state=h.state;badge.textContent=states[h.state];
   b.append(title,street,size,badge);items.append(b)
  }
  $('list').replaceChildren(items);
  $('empty').hidden=count>0;$('pages').hidden=max<2;
  $('noResult').textContent=onlySaved&&!saved.size?'Нажми на закладку в карточке дома, чтобы сохранить адрес в этом браузере.':$('vacancy').value&&homes.every(h=>h.state==='unknown')?'Сейчас сервер не передаёт занятость. Сбрось фильтр и проверь табличку дома в игре.':'Ничего не найдено. Проверь номер или измени фильтры.';
  $('matches').textContent=count+' из '+homes.length;$('page').textContent=(page+1)+' / '+max;
  $('prev').disabled=!page;$('next').disabled=page>=max-1
 }
 function filter(reset=true){
  const zone=$('street').value,order=$('sort').value;
  const words=normal($('query').value).split(' ').filter(x=>!['дом','улица','ул',''].includes(x)).map(w=>w.replace(/^([авбсдерп])(?=\d|$)/,c=>alias[c]));
  filtered=homes.filter(h=>(!$('vacancy').value||$('vacancy').value===h.state)&&(!zone||[h.sector,h.street,h.area].includes(zone))&&(!onlySaved||saved.has(h.id))&&words.every(w=>{
   if(/^\d+$/.test(w))return h.num===Number(w);
   if(/^[abcdep]$/.test(w))return h.sector===w.toUpperCase();
   if(/^[abcdep]\d+$/.test(w))return h.sector===w[0].toUpperCase()&&h.num===Number(w.slice(1));
   return h.search.includes(w)
  }));
  if(order!=='id')filtered.sort((a,b)=>order==='cheap'?a.rate-b.rate:order==='expensive'?b.rate-a.rate:(a.floor-b.floor)*(order==='big'?-1:1));
  if(reset)page=0;renderList()
 }
 $('finder').hidden=false;
 $('query').oninput=()=>filter();$('vacancy').onchange=$('street').onchange=$('sort').onchange=()=>filter();
 $('query').onkeydown=e=>{if(e.key==='Enter'&&filtered.length){e.preventDefault();$('query').blur();openFromList(filtered[0])}};
 $('saved').onclick=()=>{onlySaved=!onlySaved;showSaved();filter()};
 $('save').onclick=()=>{
  const id=current.id;if(saved.has(id))saved.delete(id);else saved.add(id);
  try{localStorage.setItem(key,JSON.stringify([...saved]));say(saved.has(id)?'Дом '+id+' в избранном':'Дом '+id+' удалён из избранного')}
  catch{say('Избранное доступно только до закрытия страницы')}
  showSaved();filter(false)
 };
 $('reset').onclick=()=>{onlySaved=false;$('query').value='';$('vacancy').value='';$('street').value='';$('sort').value='id';showSaved();filter()};
 for(const [id,n] of [['prev',-1],['next',1]])$(id).onclick=()=>{page+=n;renderList();$('list').scrollIntoView({block:'start'})};
 $('days').onchange=cost;
 $('xyz').onclick=()=>copy([current.x,current.y,current.z].join(' '),'Координаты скопированы');
 $('share').onclick=()=>copy(location.origin+'/rent.html#'+current.id,'Ссылка на дом скопирована');
 $('plus').onclick=()=>zoom(scale*1.5);$('minus').onclick=()=>zoom(scale/1.5);$('fit').onclick=()=>zoom(0);
 $('centre').onclick=()=>zoom(Math.max(scale,1.35));
 $('station').onclick=()=>choose(current.area==='s'?current:byId.get('P-01'));
 $('valletta').onclick=()=>choose(current.area==='v'?current:byId.get('A-01'));
 // Drag with a mouse. Touchscreens retain native scrolling and page zoom.
 let drag=null,suppress=false;
 frame.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='mouse'||e.button!==0)return;
  suppress=false;drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:frame.scrollLeft,top:frame.scrollTop}
 });
 frame.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId||!(e.buttons&1))return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!suppress&&Math.hypot(dx,dy)<5)return;
  if(!suppress){frame.setPointerCapture(e.pointerId);frame.classList.add('grab');suppress=true}
  frame.scrollLeft=drag.left-dx;frame.scrollTop=drag.top-dy
 });
 const release=()=>{drag=null;frame.classList.remove('grab');setTimeout(()=>suppress=false,0)};
 frame.addEventListener('pointerup',release);frame.addEventListener('pointercancel',release);
 frame.addEventListener('click',e=>{if(suppress){e.preventDefault();e.stopPropagation()}},true);
 const route=()=>{if(!['#how','#catalog','#rateInfo','#addresses'].includes(location.hash)||!current)choose(byId.get(location.hash.slice(1).toUpperCase())||homes[0],false)};
 let seen=0,inFlight=false,cacheKey='',expiry;
 function refreshState(data){
  if($('retryHomes'))$('retryHomes').hidden=!!data;
  const key=JSON.stringify([data,seen]);
  if(cacheKey===key)return;
  cacheKey=key;
  let free=0,used=0;
  for(const h of homes){
   const rec=data?.[h.id];
   h.state=rec?.state||'unknown';h.rate=rec?.price||rates[h.id][1];
   if(h.state==='free')free++;else if(h.state==='occupied')used++;
   const b=$('lot-'+h.id);
   if(b){b.dataset.state=h.state;b.title='Дом '+h.id+' · '+h.title+' · '+states[h.state];b.setAttribute('aria-label',b.title)}
  }
  $('summary').textContent=data?'Свободно '+free+' · Занято '+used+(free+used<149?' · Нет данных '+(149-free-used):''):'Занятость временно недоступна';
  $('summary').dataset.live=String(!!data);
  if(seen)$('summary').textContent+=' · '+(data?'Обновлено ':'Последние данные ')+new Date(seen).toLocaleTimeString('ru-RU',{timeZone:'Europe/Minsk',hour:'2-digit',minute:'2-digit'})+' по Минску';
  cost();filter(false)
 }
 async function live(){
  if(inFlight||document.hidden)return;
  inFlight=true;if($('retryHomes'))$('retryHomes').disabled=true;
  const c=new AbortController(),timer=setTimeout(()=>c.abort(),11500);
  try{
   const r=await fetch('https://map.maltaland.online:28015/v1/homes',{signal:c.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
   if(!r.ok)throw Error();
   const body=await r.json(),t=Date.parse(r.headers.get('Date'));
   if(!Number.isSafeInteger(body.time)||!body.homes||Object.keys(body.homes).length!==homes.length||Number.isFinite(t)&&Math.abs(t-body.time)>50000)throw Error();
   for(const h of homes){
    const row=body.homes[h.id];if(!row||!['free','occupied','unknown'].includes(row.state)||!Number.isSafeInteger(row.price)||row.price<0||row.price>100000||(!row.price&&row.state!=='unknown'))throw Error()
   }
   seen=Date.now();clearTimeout(expiry);expiry=setTimeout(()=>refreshState(null),36000);
   refreshState(body.homes);
  }catch{if(!seen||Date.now()-seen>32000)refreshState(null)}
  finally{clearTimeout(timer);inFlight=false;if($('retryHomes'))$('retryHomes').disabled=false}
 }
 if($('retryHomes'))$('retryHomes').onclick=live;
 route();renderList();addEventListener('hashchange',route);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(Date.now()-seen>32000)refreshState(null);live()}});
 setInterval(live,15000);live();
 if(window.ResizeObserver)new ResizeObserver(()=>zoom(scale)).observe(frame);else addEventListener('resize',()=>zoom(scale));
})();
