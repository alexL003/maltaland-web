'use strict';
(()=>{
 const $=s=>document.getElementById(s);
 const districts={
  v:{x:-1740,z:1024,w:812,h:512,label:'Валлетта',file:'valletta'},
  s:{x:-100,z:1950,w:1350,h:474,label:'Привокзальный',file:'station'}
 };
 const alias={'а':'a','в':'b','б':'b','с':'c','д':'d','е':'e','р':'p','п':'p'};
 const normal=s=>s.toLowerCase().replace(/ё/g,'е').replace(/валлет/g,'валет').replace(/[^a-zа-я0-9]+/g,' ').trim();
 const homes=(window.MaltaAddresses||[]).map(([id,street,x,y,z,face,x0,z0,x1,z1])=>{
  const sector=id[0],area=sector==='P'?'s':'v',num=Number(id.slice(2)),w=x1-x0+1,d=z1-z0+1;
  const title=area==='s'?street+', '+num:'Валлетта · квартал '+sector;
  const search=normal(title+' '+districts[area].label+' '+id+' '+id.replace('-','')+(id==='A-01'?' Blend g1':''));
  return {id,street,x,y,z,face,x0,z0,w,d,sector,area,num,title,search,measure:w+' × '+d+' бл.'}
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
   b.className='plot';b.id='lot-'+h.id;b.title='Дом '+h.id+' · '+h.title;b.setAttribute('aria-label',b.title);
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
 function cost(){
  $('sum').value=(Number($('days').value)*100).toLocaleString('ru-RU')+' лир'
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
   title.textContent='Дом '+h.id+(saved.has(h.id)?'  ★':'');street.textContent=h.title;size.textContent='Участок '+h.measure;
   b.append(title,street,size);items.append(b)
  }
  $('list').replaceChildren(items);
  $('empty').hidden=count>0;$('pages').hidden=max<2;
  $('noResult').textContent=onlySaved&&!saved.size?'Нажми на закладку в карточке дома, чтобы сохранить адрес в этом браузере.':'Ничего не найдено. Проверь номер или измени фильтры.';
  $('matches').textContent=count+' из '+homes.length;$('page').textContent=(page+1)+' / '+max;
  $('prev').disabled=!page;$('next').disabled=page>=max-1
 }
 function filter(reset=true){
  const zone=$('street').value,order=$('sort').value;
  const words=normal($('query').value).split(' ').filter(x=>!['дом','улица','ул',''].includes(x)).map(w=>w.replace(/^([авбсдерп])(?=\d|$)/,c=>alias[c]));
  filtered=homes.filter(h=>(!zone||[h.sector,h.street,h.area].includes(zone))&&(!onlySaved||saved.has(h.id))&&words.every(w=>{
   if(/^\d+$/.test(w))return h.num===Number(w);
   if(/^[abcdep]$/.test(w))return h.sector===w.toUpperCase();
   if(/^[abcdep]\d+$/.test(w))return h.sector===w[0].toUpperCase()&&h.num===Number(w.slice(1));
   return h.search.includes(w)
  }));
  if(order!=='id')filtered.sort((a,b)=>(a.w*a.d-b.w*b.d)*(order==='big'?-1:1));
  if(reset)page=0;renderList()
 }
 $('finder').hidden=false;
 $('query').oninput=()=>filter();$('street').onchange=$('sort').onchange=()=>filter();
 $('query').onkeydown=e=>{if(e.key==='Enter'&&filtered.length){e.preventDefault();$('query').blur();openFromList(filtered[0])}};
 $('saved').onclick=()=>{onlySaved=!onlySaved;showSaved();filter()};
 $('save').onclick=()=>{
  const id=current.id;if(saved.has(id))saved.delete(id);else saved.add(id);
  try{localStorage.setItem(key,JSON.stringify([...saved]));say(saved.has(id)?'Дом '+id+' в избранном':'Дом '+id+' удалён из избранного')}
  catch{say('Избранное доступно только до закрытия страницы')}
  showSaved();filter(false)
 };
 $('reset').onclick=()=>{onlySaved=false;$('query').value='';$('street').value='';$('sort').value='id';showSaved();filter()};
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
 const route=()=>{if(location.hash!=='#how'||!current)choose(byId.get(location.hash.slice(1).toUpperCase())||homes[0],false)};
 route();renderList();addEventListener('hashchange',route);
 if(window.ResizeObserver)new ResizeObserver(()=>zoom(scale)).observe(frame);else addEventListener('resize',()=>zoom(scale));
})();
