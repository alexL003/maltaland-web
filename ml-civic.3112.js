'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const text=(id,value)=>{$(id).textContent=value};
 const el=(tag,txt)=>{const a=document.createElement(tag);if(txt!=null)a.textContent=txt;return a};
 const api='https://map.maltaland.online:28015/v1/';
 const num=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(n);
 const money=n=>num(n)+' лир';
 const time=t=>Math.floor(t/72000)+' ч '+Math.floor(t/1200%60)+' мин';
 const dist=n=>n>=100000?num(n/100000)+' км':num(n/100)+' м';
 const types={
  play:['Время в игре','Проведено в городе','Игровое время на городском Survival. Время в лобби и на MaltaSurv не учитывается.',time],
  pvp:['PvP','Побеждено игроков','Количество побед над другими игроками по статистике Minecraft.',num],
  mobs:['Охота','Побеждено мобов','Сколько существ побеждено на городском сервере.',num],
  travel:['Путешествия','Пройдено пешком','Суммарная дистанция ходьбы и бега. Поездки на транспорте не учитываются.',dist],
  fish:['Рыбалка','Поймано рыбы','Улов, зарегистрированный игровой статистикой.',num],
  sbr:['Steel Ball Run','Победы в заездах','Первые места на финише по данным MaltaSteelBallRun на городском сервере.',num]
 };
 async function get(url,opts={},ms=9500){
  const c=new AbortController(),timer=setTimeout(()=>c.abort(),ms);
  try{
   const r=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:c.signal,...opts});
   if(!r.ok)throw Object.assign(Error('http'),{status:r.status});return await r.json()
  }finally{clearTimeout(timer)}
 }
 async function copy(value,button){
  const orig=button.textContent;
  try{await navigator.clipboard.writeText(value);button.textContent='Скопировано'}
  catch{button.textContent=value}
  setTimeout(()=>{if(button.textContent==='Скопировано'||button.textContent===value)button.textContent=orig},1800)
 }
 document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=()=>copy(b.dataset.copy,b.querySelector('span')||b));
 function passport(){
  const view=MaltaViewer($('skin'),true);
  let stop=0,expires=0,seq=0;
  const message=(s,error=false)=>{text('passportStatus',s);$('passportStatus').classList.toggle('error',error)};
  function close(msg){
   seq++;clearTimeout(stop);expires=0;view.clear();
   for(const id of ['nick','first','rank','serial','jobs','stand','homes','balance','stats','expiry'])text(id,'');
   $('code').value='';$('login').disabled=false;$('private').hidden=true;$('entry').hidden=false;
   message(msg||'Пароль от сервера здесь не нужен. Никому не передавай код.');
  }
  async function show(p,sample){
   let id=++seq;
   $('entry').hidden=true;$('private').hidden=false;
   text('mode',sample?'Образец · вымышленные данные':'Имперская канцелярия');
   text('leave',sample?'Ко входу':'Выйти');
   text('nick',p.nick);text('first',p.first?new Date(p.first).toLocaleDateString('ru-RU',{timeZone:'Europe/Minsk'}):'Нет сведений');
   text('rank',p.rank||'Гражданин');text('serial',p.number);
   text('jobs',Array.isArray(p.jobs)?p.jobs.join(' • ')||'Нет активных профессий':'Нет данных');
   text('homes',Array.isArray(p.homes)?p.homes.join(' • ')||'Нет действующей аренды':'Нет данных');
   text('balance',p.balance!=null&&isFinite(+p.balance)?num(+p.balance)+' лир':'Нет данных');
   text('stand',p.stand||'Нет данных');
   text('stats','');
   for(const [key,[title,,,format]] of Object.entries(types)){
    if(!Number.isFinite(p[key]))continue;
    const a=el('div',title);a.append(el('b',format(p[key])));$('stats').append(a)
   }
   $('fallback').hidden=false;$('skin').hidden=true;
   $('fallback').querySelector('small').textContent=sample?'Образец':'Скин недоступен';
   if(sample)text('expiry','Это пример оформления. Чтобы увидеть свои данные, вернись ко входу и получи код на Survival.');
   else{
    expires=Date.now()+900000;
    text('expiry','Сведения на момент входа. Паспорт закроется в '+new Date(expires).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})+' или при уходе со страницы. Для обновления данных получи новый код.');
    stop=setTimeout(()=>close('Время просмотра истекло. Получи новый код в игре.'),900000)
   }
   window.scrollTo(0,0);
   if(p.skin&&p.skin.length<180000){
    try{
     $('skin').hidden=false;
     await view.load(p.skin,!!p.slim);
     if(id===seq)$('fallback').hidden=true
    }catch{if(id===seq)$('skin').hidden=true}
   }
  }
  $('sample').onclick=()=>{if(!$('login').disabled){$('code').value='';show({nick:'Cittadino',first:Date.UTC(2026,1,7),rank:'Рыцарь',number:'ML ОБРАЗЕЦ',balance:12840,jobs:['Артиллерист · 4 ур.'],homes:['Валлетта · дом 07'],stand:'Silver Chariot',play:2376000,pvp:16,mobs:72,travel:5423900,fish:28,sbr:1},true)}};
  $('leave').onclick=()=>{close();window.scrollTo(0,0)};
  window.addEventListener('pagehide',()=>close());
  document.addEventListener('visibilitychange',()=>{if(expires&&Date.now()>=expires)close('Время просмотра истекло.')});
  $('enter').onsubmit=async e=>{
   e.preventDefault();if($('login').disabled)return;
   let code=$('code').value.replace(/[-\s]/g,'').toUpperCase();$('code').value='';
   if(!/^[A-Z2-7]{20}$/.test(code)){message('Нужны 20 символов из сообщения /passport. Скопируй код целиком.',true);return}
   const id=++seq;$('login').disabled=true;message('Проверяем код…');
   try{
    const p=await get(api+'passport',{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:code});
    if(id!==seq)return;
    if(typeof p.nick!=='string'||!p.number)throw Error('profile');
    await show(p,false)
   }catch(error){
    if(id===seq)message(error.status===401?'Код неверный, использован или истёк. Получи новый через /passport.':error.status===429?'Слишком много попыток. Подожди немного.':'Нет связи с кабинетом Survival. После восстановления связи получи новый код.',true)
   }finally{code='';$('login').disabled=false}
  };
 }
 function ratings(){
  let data,mode=Object.hasOwn(types,location.hash.slice(1))?location.hash.slice(1):'play';
  const query=$('nickSearch'),state=$('boardState');
  function paint(){
   const [label,metric,explain,fmt]=types[mode];
   text('boardTitle',label);text('metric',metric);text('rankingInfo',explain);
   for(const b of $('modes').children)b.setAttribute('aria-pressed',String(b.value===mode));
   if(!data)return;
   const q=query.value.toLowerCase().trim();
   const all=data.boards[mode]||[];
   let rank=0,prev;
   const rows=all.map(({nick,value},i)=>{if(prev!==value)rank=i+1;prev=value;return {rank,nick,value}});
   $('podium').replaceChildren();$('rows').replaceChildren();
   const subset=rows.filter(v=>v.nick.toLowerCase().includes(q));
   for(const r of rows.slice(0,3)){
    const card=el('article');
    card.className=['','first','second','third'][r.rank]||'';
    card.append(el('b',r.rank),el('h2',r.nick),el('strong',fmt(r.value)));$('podium').append(card)
   }
   $('podium').hidden=!rows.length||!!q;
   for(const r of subset){
    const tr=el('tr');tr.append(el('td',r.rank),el('td',r.nick),el('td',fmt(r.value)));$('rows').append(tr)
   }
   $('results').hidden=!subset.length;state.hidden=!!subset.length;
   state.textContent=!all.length?'Пока нет опубликованных результатов в этой категории.':!subset.length?'Игрок не найден в топе этой категории.':'';
   text('published','Обновлено '+new Date(data.updated).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Minsk'})+' · Минск'+(data.optIn?' · Участие по желанию':''))
  }
  query.oninput=paint;
  for(const [k,[title]] of Object.entries(types)){
   const b=el('button',title);b.value=k;b.onclick=()=>{mode=k;history.replaceState(null,'','#'+k);paint()};$('modes').append(b)
  }
  window.addEventListener('hashchange',()=>{const v=location.hash.slice(1);if(Object.hasOwn(types,v)){mode=v;paint()}});
  async function refresh(){
   if($('reload').disabled)return;
   $('reload').disabled=true;
   try{
    const d=await get(api+'ratings');
    if(d.optIn!==true||!d.boards||!d.updated)throw Error('response');
    data=d;paint()
   }catch{
    data=null;
    $('rows').replaceChildren();$('podium').replaceChildren();
    $('results').hidden=$('podium').hidden=true;
    text('published','Связь с Survival восстанавливается.');
    state.hidden=false;state.textContent='Сервер рейтингов пока недоступен. Результаты появятся после подключения.';
   }finally{$('reload').disabled=false}
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
  $('reload').onclick=refresh;paint();refresh();setInterval(()=>{if(!document.hidden)refresh()},60000)
 }
 async function cars(){
  let cars=[],selected=null,visible=[],request=0,abort,live=false;
  // A cached copy of the page may predate the reference link, fuel panel and speed sort.
  const legacyPage=!$('origin');
  if(legacyPage){
   const ref=el('a');ref.id='origin';ref.target='_blank';ref.rel='noopener noreferrer';
   $('price').before(ref)
  }
  if(!$('fuelInfo')){
   const guide=el('details'),fuel=el('p');fuel.id='fuelInfo';guide.id='speedGuide';
   guide.append(el('summary','Как скорость зависит от бензина и TPS'),fuel,el('p','Базовая скорость в км/ч делится на 72. Расчёт дан для движения вдоль оси при 20 TPS и одном метре на блок. На диагонали и с другим топливом скорость может отличаться.'));
   $('filters').before(guide)
  }
  if(![...$('sort').options].some(o=>o.value==='fast'))$('sort').append(new Option('Сначала быстрые','fast'));
  const scene=MaltaViewer($('car')),modelCache=new Map();
  const ui=$('modelState');
  const label=v=>v.price!=null?money(v.price):'Продажа приостановлена';
  const ticks=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:3,minimumFractionDigits:2});
  function spec(){
   const v=selected;
   text('carName',v.name);text('kind',v.group);text('label','3D · '+String(v.i+1).padStart(2,'0')+' / '+cars.length);
   text('price',label(v));
   text('offer',v.price!=null?(live?'Цена в игровом магазине':'Цена по последней сверке'):'');
   const ref=$('origin');ref.textContent=v.trim+' ↗';ref.href=v.reference;
   ref.title='Характеристики прототипа · '+new URL(v.reference).hostname;
   $('features').replaceChildren();
   for(const [k,n] of [['Макс. скорость',v.kmh+' км/ч'],['В игре',ticks(v.speed)+' бл./тик'],['Мест с водителем',v.seats||'—'],['Объём бака',num(v.fuel)],['Прочность',num(v.health)],['За секунду',num(v.speed*20)+' бл.']]){
    const wrap=el('div');wrap.append(el('dt',k),el('dd',n));$('features').append(wrap)
   }
   text('fuelInfo','На АИ-92 — '+v.kmh+' км/ч, на АИ-95 — '+num(v.kmh*1.05)+' км/ч, на АИ-98 — '+num(v.kmh*1.1)+' км/ч.');
   $('buy').hidden=v.price==null;text('buy','Скопировать '+v.shop);
   text('buyHint',v.price!=null?'Введи команду на Survival и выбери модель. Оплата в игре.':'Сейчас эту модель можно только осмотреть.');
   text('inventory',cars.length+' модели · '+cars.filter(x=>x.price!=null).length+' в продаже');
   text('pricing',(live?'Цены получены из Vehicles на Survival.':'Показаны цены из конфигурации Survival от 31.12.2026. Сверь цену в игре.')+' Все цены указаны в лирах.')
  }
  async function choose(v,scroll=false){
   if(!v)return;
   selected=v;spec();const ticket=++request;
   history.replaceState(null,'','#'+v.id.toLowerCase());
   for(const b of $('fleet').children)b.setAttribute('aria-pressed',String(b.value===v.id));
   if(scroll)document.querySelector('.showroom').scrollIntoView({block:'start'});
   if(abort)abort.abort();
   abort=new AbortController();
   scene.clear();ui.hidden=false;ui.textContent='Загружаем модель…';
   try{
    let data=modelCache.get(v.model);
    if(!data){
     const res=await fetch('/'+v.model,{signal:abort.signal,credentials:'omit'});
     if(!res.ok)throw Error('model');data=await res.json();
     if(ticket!==request)return;
     if(modelCache.size>=3)modelCache.delete(modelCache.keys().next().value);
     modelCache.set(v.model,data)
    }
    await scene.load(data);
    if(ticket===request)ui.hidden=true
   }catch{
    if(ticket!==request)return;ui.textContent='';
    const b=el('button','Повторить загрузку 3D');b.className='secondary';b.onclick=()=>choose(v);ui.append(b)
   }
  }
  function filter(){
   if(!cars?.length)return;
   const q=$('carSearch').value.toLowerCase().trim(),group=$('group').value,mode=$('sort').value;
   visible=cars.filter(c=>(!group||group===c.group)&&(!$('selling').checked||c.price!=null)&&(c.name+' '+c.trim+' '+c.id.replaceAll('_',' ')).toLowerCase().includes(q));
   const monetary=c=>c.price;
   visible.sort((a,b)=>mode==='fast'?b.kmh-a.kmh||a.name.localeCompare(b.name,'ru'):mode==='popular'?a.name.localeCompare(b.name,'ru'):monetary(a)==null?1:monetary(b)==null?-1:(monetary(a)-monetary(b))*(mode==='low'?1:-1));
   $('fleet').replaceChildren();
   for(const v of visible){
    let b=el('button'),pic=el('i');b.value=v.id;b.setAttribute('aria-pressed',String(selected===v));pic.setAttribute('aria-hidden','true');
    if(legacyPage)pic.style.backgroundImage="url('/ml-fleet.3112.webp?v=69b0c028f8')";
    pic.style.backgroundPosition=((v.tile%6)*20)+'% '+(Math.floor(v.tile/6)*12.5)+'%';
    b.append(pic,el('b',v.name),el('span',label(v)),el('small',v.group+' · '+v.kmh+' км/ч'));
    b.onclick=()=>choose(v,true);$('fleet').append(b)
   }
   $('empty').hidden=!!visible.length;text('amount',visible.length+' из '+cars.length);
   $('prev').disabled=$('next').disabled=!visible.length
  }
  function step(n){const i=visible.indexOf(selected);choose(visible[i<0?0:(i+n+visible.length)%visible.length])}
  $('smaller').onclick=()=>scene.move(0,0,.84);$('bigger').onclick=()=>scene.move(0,0,1.19);$('reset').onclick=scene.reset;
  $('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
  $('buy').onclick=()=>{if(selected?.price!=null)copy(selected.shop,$('buy'))};
  $('carSearch').oninput=filter;for(const f of ['group','sort','selling'])$(f).onchange=filter;
  $('clear').onclick=()=>{$('carSearch').value=$('group').value='';$('selling').checked=false;$('sort').value='popular';filter()};
  const fromLink=()=>cars.find(v=>v.id===location.hash.slice(1).toUpperCase())||cars.find(v=>v.id==='PHANTOM_VIII_IMPERIAL');
  window.addEventListener('hashchange',()=>{if(cars.length)choose(fromLink())});
  async function prices(){
   try{
    const feed=await get(api+'cars');if(!feed?.prices||!Object.keys(feed.prices).length)return;
    for(const c of cars){
     const value=feed.prices[c.id];c.price=Number.isSafeInteger(value)&&value>=0?value:null
    }
    live=true;spec();filter()
   }catch{if(live){live=false;text('pricing','Связь с Survival прервана. Отображаются последние полученные цены, проверь их в игре.')}}
  }
  try{
   cars=(await get('/ml-cars.3112.json?v=dd0a94cad3',{},15000)).map((c,tile)=>({...c,tile})).filter(c=>c.shop&&c.price!=null&&c.kmh>0&&c.speed>0&&/^https:\/\//.test(c.reference));
   cars.forEach((v,i)=>{v.i=i});
   for(const group of new Set(cars.map(c=>c.group)))$('group').append(el('option',group));
   choose(fromLink());filter();prices();setInterval(()=>{if(!document.hidden)prices()},120000)
  }catch{ui.textContent='Не удалось загрузить каталог. Обнови страницу.';text('inventory','Каталог недоступен')}
 }
 ({passport,ratings,cars})[document.body.dataset.page]();
})();
