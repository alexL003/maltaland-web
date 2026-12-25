"use strict";
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
const scenes=[
 [5,"Зимний дворец","Дворец с красно-белым фасадом, фонтанами и флагом"],
 [0,"Панорама города","Небоскрёбы и парусники на городской набережной"],
 [2,"Морской порт","Океанский лайнер у причала"],
 [4,"Спавн сервера","Воздушный шар над площадью и куполом"],
 [1,"Деловой квартал","Башни делового квартала в вечернем свете"],
 [3,"Музейный проспект","Колоннады и фонари вдоль проспекта"],
 [6,"Зал народов","Освещённый зал под куполом с мальтийскими крестами"]
];
const start=$('#start'),gallery=$('#gallery'),header=$('header'),menu=$('#toggle');
let current=0;
const file=i=>'city'+scenes[i][0]+'.webp';
scenes.forEach(([,name,description],i)=>{
 if(i){
  const bg=new Image();bg.src=file(i);bg.alt=description;$('#sky').append(bg);
 }
 const b=document.createElement('button'),thumb=new Image();
 b.setAttribute('aria-label',name);b.title=name;thumb.src=file(i);thumb.alt='';
 b.append(thumb);$('#thumbs').append(b);
 b.onclick=()=>show(i);
});
function show(i){
 current=(i+scenes.length)%scenes.length;
 const [,name,description]=scenes[current];
 all('#sky img').forEach((img,j)=>{
   img.classList.toggle('active',j===current);
   img.setAttribute('aria-hidden',j!==current);
 });
 all('#thumbs button').forEach((b,j)=>b.setAttribute('aria-pressed',j===current));
 $('#place').textContent=name;
 $('#caption').textContent=name;
 $('#count').textContent=(current+1)+' / '+scenes.length;
 $('#photo').src=file(current);$('#photo').alt=description;
}
show(0);
function toggleMenu(open){
 header.classList.toggle('open',open);
 menu.setAttribute('aria-expanded',open);
 menu.querySelector('use').setAttribute('href',open?'#x':'#menu');
}
menu.onclick=()=>toggleMenu(!header.classList.contains('open'));
document.addEventListener('click',e=>{if(!menu.contains(e.target))toggleMenu(false)});
all('[data-gallery]').forEach(b=>b.onclick=()=>gallery.showModal());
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
 if(['ArrowRight','ArrowLeft'].includes(e.key)){
  e.preventDefault();show(current+(e.key==='ArrowRight'?1:-1));
  if($('#thumbs').contains(document.activeElement))all('#thumbs button')[current].focus({preventScroll:true});
 }
});
for(const el of [$('#home'),gallery]){
 let touch;
 el.addEventListener('touchstart',e=>{touch=e.touches.length===1?e.touches[0]:null},{passive:true});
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
let selected=1;
chapters.forEach(d=>d.addEventListener('toggle',()=>{
 if(!d.open)return;
 chapters.forEach(other=>{if(other!==d)other.open=false});
 selected=Number(d.dataset.photo);$('#view img').src='city'+selected+'.webp';
 $('#view').setAttribute('aria-label','Открыть в галерее — '+scenes.find(s=>s[0]===selected)[1]);
}));
$('#view').onclick=()=>{show(scenes.findIndex(s=>s[0]===selected));gallery.showModal()};
const sections=all('main > section[id]').reverse();
function update(){
 header.classList.toggle('solid',scrollY>35);
 const active=scrollY+innerHeight>=document.documentElement.scrollHeight-4
  ? 'faq' : sections.find(section=>section.getBoundingClientRect().top<innerHeight*.47)?.id || 'home';
 all('nav a').forEach(a=>a.hash==='#'+active?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current'));
}
window.addEventListener('scroll',update,{passive:true});window.addEventListener('resize',update);update();
