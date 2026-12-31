// Orthographic, nearest-neighbour Minecraft faces. Render only on demand.
function decode64(s){
 const b=atob(s), a=new Uint8Array(b.length);
 for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);
 return new Int16Array(a.buffer);
}
function raster(buffer,depth,model,tex,yaw,pitch,zoom,panX=0,panY=0,variant=0){
 const {width:w,height:h,data}=buffer, q=model.data||(model.data=decode64(model.q));
 const map=model.skins[variant-1]||{}, px=Math.min(w,h)*.82*zoom/20000, ox=w*(.5+panX),oy=h*(.5+panY);
 const s=Math.sin(yaw),c=Math.cos(yaw),a=Math.sin(pitch),b=Math.cos(pitch);
 depth.fill(Infinity);data.fill(0);
 for(let i=0;i<q.length;i+=16){
  const x=q[i],y=q[i+1],z=q[i+2],x1=q[i+3]-x,y1=q[i+4]-y,z1=q[i+5]-z,x2=q[i+6]-x,y2=q[i+7]-y,z2=q[i+8]-z;
  const rx=-x*c-z*s,rz=z*c-x*s, X=ox+px*rx,Y=oy-px*(y*b+rz*a),Z=rz*b-y*a;
  const t1=z1*c-x1*s,t2=z2*c-x2*s;
  const U=-px*(x1*c+z1*s),V=-px*(y1*b+t1*a),D=t1*b-y1*a,A=-px*(x2*c+z2*s),B=-px*(y2*b+t2*a),C=t2*b-y2*a;
  const det=U*B-A*V;
  if(Math.abs(det)<.001)continue;
  const l=Math.max(0,Math.floor(X+Math.min(U,0)+Math.min(A,0))),r=Math.min(w,Math.ceil(X+Math.max(U,0)+Math.max(A,0)));
  const top=Math.max(0,Math.floor(Y+Math.min(V,0)+Math.min(B,0))),bottom=Math.min(h,Math.ceil(Y+Math.max(V,0)+Math.max(B,0)));
  if(l>=r||top>=bottom)continue;
  const uX=B/det, uY=-A/det,vX=-V/det,vY=U/det;
  const nx=(V*C-D*B)*px,ny=(D*A-U*C)*px,nz=det, len=Math.hypot(nx,ny,nz);
  const lit=(nx*.42+ny*.67+nz*.61)*Math.sign(det)/len;
  const shade=.71+.39*Math.max(0,lit)+.055*(1-Math.abs(det)/len);
  const T=tex[map[q[i+15]]??q[i+15]],sw=T.width, sh=T.height,src=T.data;
  const fu=sw/16384,fv=(sh>sw&&sh%sw===0?sw:sh)/16384,tu=q[i+9]*fu,tv=q[i+10]*fv,ux=q[i+11]*fu-tu,vx=q[i+12]*fv-tv,uy=q[i+13]*fu-tu,vy=q[i+14]*fv-tv;
  const bias=det>0?-.01:0;
  for(let j=top;j<bottom;j++){
   let f=(l+.5-X)*uX+(j+.5-Y)*uY,g=(l+.5-X)*vX+(j+.5-Y)*vY;
   for(let k=l,p=j*w+l;k<r;k++,p++,f+=uX,g+=vX){
    if(f<-.00001||g<-.00001||f>1.00001||g>1.00001)continue;
    const d=Z+f*D+g*C+bias;if(depth[p]<d)continue;
    let u=Math.floor(tu+ux*f+uy*g),v=Math.floor(tv+vx*f+vy*g);
    u=Math.max(0,Math.min(sw-1,u));v=Math.max(0,Math.min(sh-1,v));
    const off=(v*sw+u)*4;if(src[off+3]<36)continue;
    depth[p]=d;
    const o=p*4;data[o]=src[off]*shade;data[o+1]=src[off+1]*shade;data[o+2]=src[off+2]*shade;data[o+3]=255;
   }
  }
 }
 return buffer;
}
(()=>{
'use strict';
const $=id=>document.getElementById(id),all=q=>[...document.querySelectorAll(q)];
const {rows,info,lines}=jojo,L=new Map(rows.map(r=>[r.id,r]));
const kinds=['Стенд','Предмет','DISC'], root=document.body;
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const svg=k=>'<svg aria-hidden="true"><use href="#'+k+'"/></svg>';
const icon=m=>{const i=info[m][1];return '<i class="ico" aria-hidden="true" style="background-position:'+i%9*12.5+'% '+Math.floor(i/9)*100/(lines-1)+'%"></i>'};
const alias={star_platinum:'стар платинум звёздная платина джотаро дзётаро',the_world:'зе ворлд мир дио за варудо',killer_queen:'киллер квин королева кира',king_crimson:'кинг кримзон дьяволо',white_snake:'вайт снейк белая змея пуччи whitesnake',stone_free:'стоун фри джолин',weather_report:'везер репорт погода',the_sun:'сан солнце',crazy_diamond:'крейзи даймонд алмаз дзёсукэ джоске',silver_chariot:'сильвер чариот серебряная колесница польнарефф',gold_experience:'голд экспириенс опыт джорно',magicians_red:'маджишенс ред авдол',hierophant_green:'иерофант грин какёин',the_hand:'хэнд рука окуясу',gold_experience_requiem:'гер ger реквием джорно',chariot_requiem:'реквием чариот scr',the_world_over_heaven:'два twoh овер хевен',made_in_heaven:'мейд ин хевен рай mih',c_moon:'си мун луна',d4c:'д4с love train валентайн',horus:'хорус',cream:'крим',purple_haze:'пурпурная дымка пёрпл хейз',the_fool:'шут игги фул',aerosmith:'аэросмит',metallica:'металлика',ball_breaker:'болл брейкер шар',scary_monsters:'скэри монстерс динозавр',ticket_to_ride:'тикет ту райд билет',stand_arrow:'крафт рецепт стрела',beetle_arrow:'реквием requiem',dio_bone:'кость дио',stone_mask:'вампир маска',in_a_silent_way:'сайленс сайлент вэй песочный человек'};
const norm=s=>s.toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9]/g,'');
const index=rows.map(r=>norm([r.name,r.id,r.type===2?'диск DISC':'',r.id.startsWith('tusk')?'таск акт '+r.id[8]:'',alias[r.id.replace(/_disc$/,'')],r.role,r.tag,r.desc,r.story?.[0],r.story?.[1],r.type===1?r.how:'',...(r.skills||[]).map(u=>u[0])].join(' ')));
let selected,type=0,visible=[],variant=0,skin=0,request=0,noticeTimer;
const find=$('find'),filter=$('filter'),viewer=$('viewer'),canvas=$('scene'),ctx=canvas.getContext('2d');
const phone=matchMedia('(max-width:1000px)');
function notify(s){clearTimeout(noticeTimer);$('toast').hidden=false;$('toast').textContent=s;noticeTimer=setTimeout(()=>$('toast').hidden=true,2400)}
async function copy(s){
 try{await navigator.clipboard.writeText(s);notify(s.startsWith('http')?'Ссылка скопирована':'Скопировано · '+s)}
 catch{window.prompt('Скопируй текст',s)}
}
function drawer(open){
 open=open&&phone.matches;root.classList.toggle('drawer',open);$('shade').hidden=!open;$('open').setAttribute('aria-expanded',open);
 for(const e of [viewer,$('details'),document.querySelector('header'),document.querySelector('.mobile'),document.querySelector('footer'),$('atlasIndex')])e.inert=open;
 if(open){$('dismiss').focus({preventScroll:true});locate()}else if(phone.matches)$('open').focus({preventScroll:true});
}
function locate(){const el=$('results').querySelector('[aria-current]');if(!el)return;
 const box=$('results'),offset=el.getBoundingClientRect().top-box.getBoundingClientRect().top;
 if(offset<0||offset+el.offsetHeight>box.clientHeight)box.scrollTop+=offset-(box.clientHeight-el.offsetHeight)/2}
function category(t){
 type=t;find.value='';filter.innerHTML='<option value="">Все способы получения</option>'+[...new Set(rows.filter(r=>r.type===type).map(r=>r.tag))].map(s=>'<option>'+esc(s)+'</option>').join('');
 $('results').scrollTop=0;list()
}
function list(){
 const q=norm(find.value);
 visible=rows.filter((r,i)=>q?index[i].includes(q):type===r.type&&(!filter.value||filter.value===r.tag));
 if(q)visible.sort((a,b)=>Number(norm(b.name).includes(q))-Number(norm(a.name).includes(q)));
 for(const b of all('[data-type]'))b.setAttribute('aria-pressed',!q&&Number(b.dataset.type)===type);
 for(const b of all('[data-short]'))b.setAttribute('aria-pressed',Number(b.dataset.short)===selected.type);
 filter.disabled=!!q;filter.hidden=!!q;$('count').textContent=q?'Найдено · '+visible.length:visible.length;
 $('results').innerHTML=visible.map(r=>'<a class="row" href="#'+r.id+'" '+(r===selected?'aria-current="true"':'')+'>'+icon(r.model)+'<span><b>'+esc(r.name)+'</b><small>'+esc(r.tag)+'</small></span></a>').join('')||'<p class="empty">Ничего не найдено. Попробуй короткое название, например «Стрела».</p>';
 $('left').disabled=$('right').disabled=visible.length===0||visible.length===1&&visible[0]===selected
}
function go(id,fromList=false,push=true){
 const r=L.get(id)||rows[0];selected=r;
 if($('intro').open)$('intro').close();
 if(root.classList.contains('drawer'))drawer(false);
 if(push&&location.hash!=='#'+r.id)history.pushState(null,'','#'+r.id);
 if(!fromList&&(!visible.includes(r)||type!==r.type||find.value))category(r.type);else list();
 locate();variant=skin=0;
 const ordinal=rows.filter(x=>x.type===r.type).indexOf(r)+1;
 $('folio').textContent=(r.note||kinds[r.type])+'  ·  '+String(ordinal).padStart(2,'0');
 $('name').textContent=r.name;$('subtitle').textContent=r.role;
 $('badge').textContent=r.tag;
 canvas.setAttribute('aria-label','3D · '+r.name+'. Стрелки поворачивают, плюс и минус меняют масштаб.');
 viewer.style.setProperty('--glow',({chariot_requiem:'#98695b',karl_kronen:'#8d685c',star_platinum:'#744257',shadow_the_world:'#71495b'})[id]||['#753e4d','#71432b','#514366'][r.type]);
 detail(r);variations();loadModel();
 if(!root.classList.contains('enlarged'))window.scrollTo(0,0)
}
const copyEl=(s,label)=>'<button class="place" type="button" data-copy="'+esc(s)+'">'+esc(label||s)+svg('copy')+'</button>';
function detail(r){
 const s=r.story,c=r.point||s?.[2];
 let html='<p>'+esc(r.desc)+'</p>';
 if(s)html+='<h2>'+esc(s[0])+'</h2><p>MaltaSurv · '+esc(s[1])+'</p>';
 if(c)html+=copyEl(c,'XYZ  '+c);
 html+='<h2>'+(r.id==='chariot_requiem'?'Как запустить':r.id==='soul_light'||r.id==='bag'?'Где найти':'Как получить')+'</h2><p>'+esc(r.how)+'</p>';
 if(s)html+='<details><summary>Три этапа истории</summary><ol>'+s[3].map(([title,t])=>'<li><strong>'+esc(title)+'</strong>'+esc(t)+'</li>').join('')+'</ol><p>Прервать прохождение можно командой /jojo story leave.</p></details>';
 html+='<h3>'+(r.recipe?'Рецепт Стрелы':r.tag==='Материал'?'Состав и количество':'Что понадобится')+'</h3><p>'+esc(r.need)+'</p>';
 if(r.recipe)html+='<div class="recipe"><div>'+r.recipe.map(id=>'<i></i><a aria-label="'+esc(L.get(id).name)+'" href="#'+id+'">'+icon(L.get(id).model)+'</a><i></i>').join('')+'</div><span>'+r.recipe.map(id=>'<a href="#'+id+'">'+esc(L.get(id).name)+'</a>').join('')+'</span></div>';
 html+='<h3>'+(r.id==='chariot_requiem'?'Как победить':'Как использовать')+'</h3><p>'+esc(r.use)+'</p>';
 if(r.skills?.length)html+='<details><summary>Приёмы · '+r.skills.length+'</summary>'+r.skills.map(([title,text])=>'<p><b>'+esc(title)+'</b>'+esc(text)+'</p>').join('')+'</details>';
 if(r.cmd.length)html+='<div class="cmd" aria-label="Скопировать команду">'+r.cmd.map(s=>copyEl(s)).join('')+'</div>';
 let related=r.refs;if(r.type===0&&!related.includes(r.id+'_disc')&&L.has(r.id+'_disc')&&r.id!=='karl_kronen')related=[...related,r.id+'_disc'];
 if(related.length)html+='<h3>Смотри также</h3><div class="refs">'+related.map(id=>'<a href="#'+id+'">'+icon(L.get(id).model)+esc(L.get(id).name)+'</a>').join('')+'</div>';
 $('card').innerHTML=html
}
function step(d){if(!visible.length)return;const pos=visible.indexOf(selected);go(visible[(pos<0?(d>0?0:visible.length-1):(pos+d+visible.length)%visible.length)].id,true)}
function modelId(){return selected.variants?.[variant]?.[0]||selected.model}
function variations(){
 const el=$('variations'), vs=selected.variants, n=info[modelId()][5];
 el.innerHTML='';
 if(vs){
  const menu=document.createElement('select');menu.setAttribute('aria-label',selected.id==='focus'?'Портрет стенда':'Форма');
  vs.forEach(([k,name],i)=>menu.add(new Option(name,i,false,i===variant)));
  menu.onchange=()=>{variant=Number(menu.value);skin=0;variations();loadModel()};el.append(menu)
 }
 if(n){
  const title=document.createElement('span');title.textContent='Облик';el.append(title);
  for(let i=0;i<=n;i++){const btn=document.createElement('button');btn.textContent=i+1;btn.setAttribute('aria-label','Облик '+(i+1));btn.setAttribute('aria-pressed',i===skin);
   btn.onclick=()=>{skin=i;for(const b of el.querySelectorAll('button'))b.setAttribute('aria-pressed',b===btn);paint()};el.append(btn)}
 }
}
const bundles=new Map(),tex={};
async function readBundle(group){
 const res=await fetch('/jojo-'+group+'.3012.json');if(!res.ok)throw Error('HTTP '+res.status);
 const db=await res.json();
 await Promise.all(Object.entries(db.t).map(async([id,base])=>{
  if(tex[id])return;
  const pic=new Image();pic.src='data:image/png;base64,'+base;await pic.decode();
  const c=document.createElement('canvas');c.width=pic.naturalWidth;c.height=pic.naturalHeight;
  const ctx=c.getContext('2d');ctx.drawImage(pic,0,0);tex[id]=ctx.getImageData(0,0,c.width,c.height)
 }));return db.m
}
let current=null,yaw=0,pitch=0,zoom=1,panX=0,panY=0,last=0,raf=0,spinning=false,frame,depth,settleTimer,quick=false;
function reset(){
 [yaw,pitch,zoom]=info[modelId()].slice(2,5);panX=panY=0;spin(false);paint()
}
async function loadModel(){
 const ticket=++request,id=modelId(),group=info[id][0];
 current=null;reset();canvas.style.visibility='hidden';$('loading').hidden=false;$('loading').textContent='Загружаем модель…';
 try{
  if(!bundles.has(group))bundles.set(group,readBundle(group));
  const models=await bundles.get(group);
  if(ticket!==request)return;
  current=models[id];if(!current)throw Error('model');
  canvas.style.visibility='visible';$('loading').hidden=true;draw()
 }catch(e){bundles.delete(group);if(ticket!==request)return;
  $('loading').innerHTML='Не удалось загрузить модель. <button id="again">Повторить</button>';$('again').onclick=loadModel
 }
}
function draw(){
 if(!current)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const scale=Math.min(window.devicePixelRatio||1.25,2,Math.sqrt((quick||spinning?295000:1100000)/(w*h)));
 const W=Math.round(w*scale),H=Math.round(h*scale);
 if(!frame||frame.width!==W||frame.height!==H){
  canvas.width=W;canvas.height=H;frame=ctx.createImageData(W,H);depth=new Float32Array(W*H)
 }
 ctx.putImageData(raster(frame,depth,current,tex,yaw,pitch,zoom,panX,panY,skin),0,0)
}
function tick(t){raf=0;if(spinning){yaw+=Math.min(.06,(t-last)/1000)*.62;last=t}draw();if(spinning)paint()}
function paint(interactive=false){if(interactive){quick=true;clearTimeout(settleTimer);settleTimer=setTimeout(()=>{quick=false;paint()},150)}
 if(!raf)raf=requestAnimationFrame(tick)}
function spin(state){spinning=state;last=performance.now();$('rotate').setAttribute('aria-pressed',state);paint()}
new ResizeObserver(()=>paint()).observe(canvas);
document.addEventListener('visibilitychange',()=>{if(document.hidden)spin(false)});
function clamp(v,l,h){return Math.max(l,Math.min(h,v))}
function magnify(f,x=.5,y=.5){
 const z=clamp(zoom*f,.52,4.7);panX=(panX+.5-x)*z/zoom+x-.5;panY=(panY+.5-y)*z/zoom+y-.5;zoom=z;limitPan();paint(true)
}
function limitPan(){const m=Math.max(0,(zoom-1)*.44);panX=clamp(panX,-m,m);panY=clamp(panY,-m,m)}
const pts=new Map();
canvas.onpointerdown=e=>{
 if(e.button!==0&&e.button!==1)return;
 spin(false);canvas.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY])
};
canvas.onpointermove=e=>{
 const p=pts.get(e.pointerId);if(!p)return;
 const dx=e.clientX-p[0],dy=e.clientY-p[1],w=canvas.clientWidth,h=canvas.clientHeight;
 const q=[...pts.values()].find(a=>a!==p);
 if(q){
  const d=Math.hypot(p[0]-q[0],p[1]-q[1]),r=canvas.getBoundingClientRect();
  if(d>5)magnify(Math.hypot(e.clientX-q[0],e.clientY-q[1])/d,((p[0]+q[0])*.5-r.left)/w,((p[1]+q[1])*.5-r.top)/h);
  panX+=dx/(2*w);panY+=dy/(2*h);limitPan()
 }else if(e.shiftKey||e.buttons===4){panX+=dx/w;panY+=dy/h;limitPan()}
 else {yaw+=dx*5.2/w;pitch=clamp(pitch+dy*3.4/h,-Math.PI/2,Math.PI/2)}
 p[0]=e.clientX;p[1]=e.clientY;paint(true)
};
canvas.onpointercancel=canvas.onlostpointercapture=canvas.onpointerup=e=>pts.delete(e.pointerId);
canvas.onwheel=e=>{if(e.ctrlKey)return;e.preventDefault();magnify(Math.exp(-clamp(e.deltaY,-150,150)*.002),e.offsetX/canvas.clientWidth,e.offsetY/canvas.clientHeight)};
canvas.ondblclick=reset;
canvas.onkeydown=e=>{
 const fn={ArrowLeft:()=>yaw-=.18,ArrowRight:()=>yaw+=.18,ArrowUp:()=>pitch-=.15,ArrowDown:()=>pitch+=.15,'+':()=>magnify(1.2),'=':()=>magnify(1.2),'-':()=>magnify(1/1.2),'0':reset}[e.key];
 if(typeof fn==='function'){e.preventDefault();spin(false);fn();pitch=clamp(pitch,-Math.PI/2,Math.PI/2);paint(true)}
};
function enlarge(){
 const on=root.classList.toggle('enlarged');
 for(const el of [document.querySelector('header'),$('browser'),document.querySelector('.mobile'),$('details'),document.querySelector('footer'),$('atlasIndex')])el.inert=on;
 $('full').innerHTML=svg(on?'close':'expand');$('full').title=on?'Выйти из полноэкранного режима':'На весь экран';$('full').setAttribute('aria-label',$('full').title);
 canvas.focus({preventScroll:true});paint()
}
$('in').onclick=()=>magnify(1.22);$('out').onclick=()=>magnify(1/1.22);$('full').onclick=enlarge;$('rotate').onclick=()=>spin(!spinning);$('restore').onclick=reset;
$('left').onclick=()=>step(-1);$('right').onclick=()=>step(1);
$('open').onclick=()=>drawer(true);$('dismiss').onclick=$('shade').onclick=()=>drawer(false);
phone.onchange=()=>{if(root.classList.contains('drawer'))drawer(false)};
$('help').onclick=()=>$('intro').showModal();$('share').onclick=()=>copy(location.origin+location.pathname+'#'+selected.id);
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(root.classList.contains('drawer'))drawer(false);if(root.classList.contains('enlarged'))enlarge()}});
find.oninput=()=>{list();$('results').scrollTop=0};filter.onchange=()=>{list();$('results').scrollTop=0};
find.onkeydown=e=>{if(e.key==='Enter'&&visible.length)go(visible[0].id,true)};
all('[data-type]').forEach(b=>b.onclick=()=>category(Number(b.dataset.type)));
all('[data-short]').forEach(b=>b.onclick=()=>{category(Number(b.dataset.short));drawer(true)});
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-copy]');if(b){copy(b.dataset.copy);return}
 const a=e.target.closest('a[href^="#"]');if(!a||e.ctrlKey||e.shiftKey||e.metaKey||!L.has(a.hash.slice(1)))return;
 e.preventDefault();go(a.hash.slice(1),!!a.closest('#results'));
 if(a.closest('#atlasIndex'))canvas.focus({preventScroll:true})
});
window.addEventListener('popstate',()=>go(location.hash.slice(1),false,false));
go(location.hash.slice(1),false,false)
})();
