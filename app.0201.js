"use strict";
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
const scenes=window.MaltaViews||[{"id":5,"title":"Зимний дворец","alt":"Дворец с красно-белым фасадом, фонтанами и флагом","slug":"palace","place":3}];
const start=$('#start'),gallery=$('#gallery'),header=$('header'),menu=$('#toggle');
const photo=$('#photo'),sky=$('#sky'),light=$('#light');
const rails=[$('#thumbs'),$('#film')];
const file=s=>s.src||'city'+s.id+'.webp';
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
const sheetRows=Math.max(...scenes.map(scene=>scene.id))+1;
for(const rail of rails){
 rail.style.setProperty('--frames',(100*sheetRows)+'%');
 scenes.forEach((s,i)=>{
  const b=document.createElement('button'),thumb=document.createElement('span');
  b.type='button';
  b.title=s.title;
  b.setAttribute('aria-label',s.title);
  thumb.setAttribute('aria-hidden','true');
  thumb.style.backgroundPosition='center '+(s.id*100/Math.max(1,sheetRows-1))+'%';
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
 const link=$('#sceneMap');
 link.hidden=!s.place;
 if(s.place){
  link.href='/map.html#place='+s.place;
  link.setAttribute('aria-label','На карте — '+s.title);
 }else link.removeAttribute('href');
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
 const slug=match[1]==='parade'?'main-square':match[1]==='valletta'?'residential':match[1];
 const index=scenes.findIndex(s=>s.slug===slug);
 openGallery(index<0?Math.min(1,scenes.length-1):index);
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
