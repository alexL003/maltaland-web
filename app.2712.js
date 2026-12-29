"use strict";
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
const scenes=[
 {"id":5,"title":"Зимний дворец","alt":"Дворец с красно-белым фасадом, фонтанами и флагом","slug":"palace"},
 {"id":18,"title":"Площадь Солнца","alt":"Вечернее солнце отражается в круглом фонтане между двумя рядами колоннад","slug":"sun","focus":"51%","light":"brightness(.97) contrast(1.065) saturate(1.05)"},
 {"id":7,"title":"Башня «Меридиан»","alt":"Ступенчатый небоскрёб возвышается над деловым кварталом на закате","slug":"meridian","focus":"38%","light":"brightness(.98) contrast(1.09) saturate(1.07)"},
 {"id":13,"title":"Адмиралтейская пристань","alt":"Парусник у деревянной пристани в лучах заходящего солнца","slug":"admiralty","focus":"68%","light":"brightness(1.02) contrast(1.065) saturate(1.09)"},
 {"id":16,"title":"Жилой сектор","alt":"Жилые дома и ряды деревьев вдоль улиц у портовой набережной","slug":"residential","focus":"45%","light":"brightness(.985) contrast(1.09) saturate(1.075)"},
 {"id":12,"title":"Аллея знамён","alt":"Два ряда красных знамён вдоль проспекта у Зала народов","slug":"banners","focus":"41%","light":"brightness(1.02) contrast(1.075) saturate(1.075)"},
 {"id":10,"title":"Площадь Звезды","alt":"Золотая стрела над аркой JoJo и освещённая площадь посреди ночного леса","slug":"star","focus":"47%","light":"brightness(1.17) contrast(.98) saturate(1.025)"},
 {"id":9,"title":"Полигон «Бастион»","alt":"Артиллерийская установка на огневой позиции перед рядами мишеней","slug":"bastion","focus":"73%","light":"contrast(.94) brightness(1.025) saturate(1.055)"},
 {"id":0,"title":"Панорама города","alt":"Небоскрёбы и парусники на городской набережной","slug":"panorama"},
 {"id":17,"title":"Гавань лайнеров","alt":"Океанский лайнер с четырьмя жёлтыми трубами и второй корабль в глубине гавани","slug":"liners","focus":"64%","light":"brightness(1.015) contrast(1.08) saturate(1.07)"},
 {"id":14,"title":"Парадная площадь","alt":"Фасад Зала народов с колоннадой и статуей над куполом","slug":"parade","focus":"49%","light":"brightness(.985) contrast(1.115) saturate(1.08)"},
 {"id":11,"title":"Под куполом Зала славы","alt":"Круглый зал с красными рядами кресел и мальтийским крестом в центре, вид сверху","slug":"dome","focus":"50%","light":"brightness(.925) contrast(1.035) saturate(1.055)"},
 {"id":15,"title":"Энергетический район","alt":"Градирни АЭС и решётчатые мачты за зелёным бульваром промышленного района","slug":"energy","focus":"49%","light":"brightness(.98) contrast(1.065) saturate(1.025)"},
 {"id":8,"title":"Арена «Рубеж»","alt":"Шагающая башня на синем круге дуэльной арены в вечернем свете","slug":"rubezh","focus":"56%","light":"brightness(1.045) contrast(1.04) saturate(1.04)"},
 {"id":2,"title":"Морской порт","alt":"Океанский лайнер у причала","slug":"port"},
 {"id":4,"title":"Спавн сервера","alt":"Воздушный шар над площадью и куполом","slug":"spawn"},
 {"id":1,"title":"Деловой квартал","alt":"Башни делового квартала в вечернем свете","slug":"business"},
 {"id":3,"title":"Музейный проспект","alt":"Колоннады и фонари вдоль проспекта","slug":"museum"},
 {"id":6,"title":"Зал народов","alt":"Освещённый зал под куполом с мальтийскими крестами","slug":"hall"}
];
const start=$('#start'),gallery=$('#gallery'),header=$('header'),menu=$('#toggle');
const photo=$('#photo'),sky=$('#sky'),light=$('#light');
const rails=[$('#thumbs'),$('#film')];
const file=s=>'city'+s.id+'.webp';
const findScene=id=>scenes.findIndex(s=>s.id===Number(id));
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let current=0, enhanced=true, returnHash='', skyTicket=0;
function updateLight(){
 const s=scenes[current];
 photo.style.filter=enhanced&&s.light?s.light:'none';
 light.hidden=!s.light;
 light.setAttribute('aria-pressed',String(enhanced));
 light.querySelector('span').textContent=enhanced?'Исходный свет':'Вернуть коррекцию';
}
light.onclick=()=>{enhanced=!enhanced;updateLight()};
function displayImage(img,s){
 img.alt=s.alt;
 img.style.setProperty('--focus',s.focus||'50%');
 img.style.setProperty('--grade',s.light||'none');
 if(img.getAttribute('src')!==file(s))img.src=file(s);
}
// Only the selected panorama and its outgoing frame are ever painted.
function displaySky(s){
 const ticket=++skyTicket;
 const prev=sky.querySelector('.active');
 if(prev?.getAttribute('src')===file(s))return;
 const bg=new Image();
 bg.decoding='async';
 bg.onload=()=>{
  if(ticket!==skyTicket)return;
  for(const image of [...sky.children])if(image!==prev)image.remove();
  sky.append(bg);
  void bg.offsetWidth;
  bg.classList.add('active');
  if(prev){
   prev.setAttribute('aria-hidden','true');
   prev.classList.remove('active');
   if(motion.matches)prev.remove();else setTimeout(()=>prev.remove(),830);
  }
 };
 displayImage(bg,s);
}
function centerThumb(rail,smooth){
 if(!rail.clientWidth)return;
 const b=rail.children[current];
 const delta=b.getBoundingClientRect().left-rail.getBoundingClientRect().left+(b.offsetWidth-rail.clientWidth)/2;
 rail.scrollBy({left:delta,behavior:smooth&&!motion.matches?'smooth':'instant'});
}
for(const rail of rails){
 scenes.forEach((s,i)=>{
  const b=document.createElement('button'),thumb=document.createElement('span');
  b.type='button';
  b.title=s.title;
  b.setAttribute('aria-label',s.title);
  thumb.setAttribute('aria-hidden','true');
  thumb.style.backgroundPosition='center '+(s.id*100/(scenes.length-1))+'%';
  thumb.style.setProperty('--grade',s.light||'none');
  b.append(thumb);
  b.onclick=()=>show(i);
  rail.append(b);
 });
}
function sceneUrl(){
 return location.pathname+location.search+'#gallery/'+scenes[current].slug;
}
function replaceUrl(url){
 try{history.replaceState(history.state,'',url)}catch{/* Some embedded previews disable the History API. */}
}
function show(index,smooth=true){
 current=(index+scenes.length)%scenes.length;
 const s=scenes[current];
 for(const rail of rails){
  Array.from(rail.children).forEach((b,j)=>{
   b.setAttribute('aria-pressed',String(j===current));
   b.tabIndex=j===current?0:-1;
  });
  centerThumb(rail,smooth);
 }
 $('#place').textContent=s.title;
 $('#caption').textContent=s.title;
 $('#count').textContent=(current+1)+' / '+scenes.length;
 if(gallery.open){
  ++skyTicket;
  displayImage(photo,s);
  updateLight();
  replaceUrl(sceneUrl());
 }else displaySky(s);
}
function openGallery(index=current){
 if(!gallery.open){
  returnHash=/^#gallery(?:\/|$)/.test(location.hash)?'':location.hash;
  gallery.showModal();
 }
 show(index,false);
}
function restoreScene(){
 const match=location.hash.match(/^#gallery(?:\/([\w-]+))?$/);
 if(!match){if(gallery.open)gallery.close();return}
 const slug=match[1]==='valletta'?'residential':match[1];
 const index=scenes.findIndex(s=>s.slug===slug);
 openGallery(index<0?1:index);
}
gallery.addEventListener('close',()=>{
 if(/^#gallery(?:\/|$)/.test(location.hash))replaceUrl(location.pathname+location.search+returnHash);
 displaySky(scenes[current]);
 centerThumb(rails[0],false);
});
window.addEventListener('hashchange',restoreScene);
window.addEventListener('resize',()=>rails.forEach(rail=>centerThumb(rail,false)));
show(0,false);
function toggleMenu(open){
 header.classList.toggle('open',open);
 menu.setAttribute('aria-expanded',open);
 menu.querySelector('use').setAttribute('href',open?'#x':'#menu');
}
menu.onclick=()=>toggleMenu(!header.classList.contains('open'));
document.addEventListener('click',e=>{if(!menu.contains(e.target))toggleMenu(false)});
all('[data-gallery]').forEach(b=>b.onclick=()=>openGallery());
all('[data-start]').forEach(b=>b.onclick=()=>start.showModal());
all('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
all('[data-step]').forEach(b=>b.onclick=()=>show(current+Number(b.dataset.step)));
start.addEventListener('click',e=>{
 const r=start.getBoundingClientRect();
 if(e.target===start&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))start.close();
});
gallery.addEventListener('click',e=>{if(e.target===gallery)gallery.close()});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape')toggleMenu(false);
 if(start.open||e.altKey||e.ctrlKey||e.metaKey||(!gallery.open&&window.scrollY>100))return;
 const rail=rails.find(el=>el.contains(document.activeElement));
 const step={ArrowLeft:-1,ArrowRight:1};
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'||((rail||gallery.open)&&['Home','End'].includes(e.key))){
  e.preventDefault();
  show(e.key==='Home'?0:e.key==='End'?scenes.length-1:current+step[e.key]);
  rail?.children[current].focus({preventScroll:true});
 }
});
for(const el of [$('#home'),gallery]){
 let touch;
 el.addEventListener('touchstart',e=>{
  touch=e.touches.length===1&&!e.target.closest('.film')?e.touches[0]:null;
 },{passive:true});
 el.addEventListener('touchcancel',()=>{touch=null},{passive:true});
 el.addEventListener('touchend',e=>{
  if(!touch)return;
  const dx=e.changedTouches[0].clientX-touch.clientX,dy=e.changedTouches[0].clientY-touch.clientY;
  if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.7)show(current+(dx<0?1:-1));
  touch=null;
 },{passive:true});
}
for(const group of all('.commands')){
 for(const command of group.dataset.commands.split('|')){
  const btn=document.createElement('button');
  btn.type='button';
  btn.dataset.copy=command;
  btn.textContent=command;
  btn.setAttribute('aria-label','Скопировать команду '+command);
  btn.title='Скопировать команду';
  btn.append($('.glass svg').cloneNode(true));
  group.append(btn);
 }
}
let timer;
async function copy(b){
 const value=b.dataset.copy,box=start.open?$('#start .notice'):$('body > .notice');
 clearTimeout(timer);
 all('.notice').forEach(n=>n.replaceChildren());
 let ok=false;
 try{await navigator.clipboard.writeText(value);ok=true}catch{
  const temp=document.createElement('input');temp.value=value;
  (start.open?start:document.body).append(temp);temp.style='position:fixed;top:0;opacity:0;font-size:16px';
  temp.select();try{ok=document.execCommand('copy')}catch{}temp.remove();b.focus({preventScroll:true});
 }
 const isCommand=value.startsWith('/');
 if(ok)box.textContent=isCommand?'Команда скопирована':'Адрес скопирован';
 else{
  const field=document.createElement('input');field.value=value;field.readOnly=true;
  box.append(isCommand?'Скопируй команду вручную':'Скопируй адрес вручную',field);field.select();
 }
 timer=setTimeout(()=>box.replaceChildren(),ok?2300:15000);
}
all('[data-copy]').forEach(b=>b.onclick=()=>copy(b));
start.addEventListener('close',()=>$('#start .notice').replaceChildren());
const chapters=all('.chapters details');
let selected=0;
function storyImage(d){
 const i=findScene(d.dataset.photo);
 if(i<0)return;
 selected=i;
 displayImage($('#view img'),scenes[i]);
 $('#view').setAttribute('aria-label','Открыть в галерее — '+scenes[i].title);
}
chapters.forEach(d=>d.addEventListener('toggle',()=>{
 if(!d.open)return;
 chapters.forEach(other=>{if(other!==d)other.open=false});
 storyImage(d);
}));
storyImage(chapters.find(d=>d.open)||chapters[0]);
$('#view').onclick=()=>openGallery(selected);
restoreScene();
const sections=all('main > section[id]').reverse();
function update(){
 header.classList.toggle('solid',scrollY>35);
 const active=scrollY+innerHeight>=document.documentElement.scrollHeight-4
  ? 'faq' : sections.find(section=>section.getBoundingClientRect().top<innerHeight*.47)?.id || 'home';
 all('nav a').forEach(a=>a.hash==='#'+active?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current'));
}
window.addEventListener('scroll',update,{passive:true});window.addEventListener('resize',update);update();
