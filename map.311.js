'use strict';
(() => {
 const API=(document.currentScript.dataset.api||'').replace(/\/$/,'');
 const $=id=>document.getElementById(id);
 const c=$('city'), ctx=c.getContext('2d',{alpha:true}), place={x:1093.5,z:-686.5};
 const box=[-4608,-5120,5632,5120], colors=['#ffe7ba','#24151a','#bd2543'];
 const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
 const coords=(x,z)=>'X '+Math.floor(x)+'　Z '+Math.floor(z);
 const nickOK=n=>typeof n==='string' && /^[A-Za-z0-9_.-]{1,24}$/.test(n);
 let view={...place,s:1},W=0,H=0,dpr=1,people=[],follow='',wanted='',frame=0,last=0;
 let catalog={},rev=-1,ready=false,working=false,online=false;
 let mem=new Map(),busy=0,hits=[],lastList='',errors=0;
 const pan=(x,z)=>{view.x=clamp(x,box[0],box[2]);view.z=clamp(z,box[1],box[3])};
 const sx=x=>Math.round(W*.5+(x-view.x)*view.s),sz=z=>Math.round(H*.5+(z-view.z)*view.s);
 const world=(x,y)=>[view.x+(x-W*.5)/view.s,view.z+(y-H*.5)/view.s];
 const invalidate=()=>{if(!frame)frame=requestAnimationFrame(draw)};
 const resize=()=>{dpr=Math.min(devicePixelRatio||1,2);W=c.clientWidth;H=c.clientHeight;
  c.width=W*dpr;c.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);invalidate()};
 const tilekey=(level,x,z)=>level+'_'+x+'_'+z;
 const stamp=(key)=>key+'@'+catalog[key];
 function loadTile(key){
  let k=stamp(key),entry=mem.get(k);
  if(entry && (!entry.retry||entry.retry>Date.now())){mem.delete(k);mem.set(k,entry);return entry.image}
  if(busy>=8)return;
  busy++;let img=new Image();entry={};mem.set(k,entry);img.decoding='async';
  img.onload=()=>{busy--;entry.image=img;invalidate()};
  img.onerror=()=>{busy--;entry.retry=Date.now()+10000;invalidate()};
  img.src=API+'/t/'+key+'.png?v='+catalog[key];
 }
 function ground(){
  // Dynmap flat, 2 px per block and 256 px tiles. Its top edge is one base tile north of zero.
  let [x0,z0]=world(0,0),[x1,z1]=world(W,H);
  let desired=clamp(Math.round(Math.log2(2/view.s)),0,6);
  let cells=[],shown=false,requested=false;
  for(let level=6;level>=0;level--){
   let step=2**level,span=128*step;
   if(level<desired-2 || (level<desired && (W*H)/(span*span*view.s*view.s)>460))break;
   for(let ix=Math.floor(x0/span);ix<=Math.floor(x1/span);ix++){
    for(let iz=Math.floor((z0+128)/span);iz<=Math.floor((z1+128)/span);iz++){
     let key=tilekey(level,ix*step,-iz*step);
     if(!catalog[key])continue;
     let x=ix*span,z=iz*span-128;
     if(level<desired){
      let covered=false;
      for(let j=level+1;j<=desired;j++){
       let s=2**j;
       if(catalog[tilekey(j,Math.floor(x/(128*s))*s,-Math.floor((z+128)/(128*s))*s)]){covered=true;break}
      }
      if(covered)continue;
     }
     let a=sx(x),b=sz(z),w=sx(x+span)-a,h=sz(z+span)-b;
     if(level>desired+1 && !mem.has(stamp(key)) && (w>W*5 || h>H*5))continue;
     cells.push({key,a,b,w,h,level,dist:Math.hypot(a+w/2-W/2,b+h/2-H/2)});
    }
   }
  }
  cells.sort((p,q)=>Math.abs(p.level-desired)-Math.abs(q.level-desired)||p.dist-q.dist);
  // Keep the coarsest overview even on ultrawide displays. A larger working set
  // than the cache would evict visible tiles and trigger repeated downloads.
  if(cells.length>270){
   const keep=new Set(cells.slice(0,245));
   for(const t of cells)if(t.level>=5&&keep.size<270)keep.add(t);
   cells=Array.from(keep)
  }
  for(let t of cells){t.img=loadTile(t.key);requested=true}
  cells.sort((p,q)=>q.level-p.level);
  ctx.imageSmoothingEnabled=view.s<2;
  for(let t of cells)if(t.img){ctx.drawImage(t.img,t.a,t.b,t.w,t.h);shown=true}
  if(mem.size>310)for(let [k,obj] of mem){if(mem.size<=285)break;if(obj.image||obj.retry)mem.delete(k)}
  return shown?'':requested?'Загружаем этот район…':ready?'Этот район ещё не отрисован. Кнопка с домом вернёт к спавну.':online?'Началась отрисовка города…':errors?'Карта временно недоступна. Подключимся автоматически.':'Ожидаем данные карты…';
 }
 function pos(p,now){
  if(!p.from)return p;
  const t=clamp((now-p.start)/1200,0,1);
  if(t===1){p.from=null;return p}
  invalidate();return {x:p.from.x+(p.x-p.from.x)*t,z:p.from.z+(p.z-p.from.z)*t};
 }
 function pin(p,now,isSpawn){
  let v=pos(p,now),x=sx(v.x),y=sz(v.z),active=p.n===follow&&!isSpawn;
  if(x<-50||x>W+50||y<-40||y>H+55)return;
  let label=isSpawn?'Спавн':p.n;let r=active?10:7;
  ctx.lineWidth=2;ctx.strokeStyle='#fff3d4';ctx.fillStyle=active?'#ffbf57':colors[2];
  ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();ctx.stroke();
  if(isSpawn){ctx.fillStyle='#fff9e8';ctx.fillRect(x-1,y-5,2,10);ctx.fillRect(x-5,y-1,10,2)}
  ctx.font='bold 14px Manrope,Arial,sans-serif';let w=Math.ceil(ctx.measureText(label).width+14);
  let a=clamp(x-w/2,1,W-w-1),b=y<44?y+14:y-39;
  let show=active||isSpawn||!hits.some(h=>Math.abs(h.y-y)<23&&Math.abs(h.x-x)<w+12);
  if(show){ctx.fillStyle=active?'#ffe0a6':'#180f14ed';ctx.beginPath();ctx.roundRect(a,b,w,24,5);ctx.fill();
   ctx.fillStyle=active?colors[1]:colors[0];ctx.textBaseline='middle';ctx.fillText(label,a+7,b+12)}
  hits.push({x,y,a,b,w:show?w:0,n:p.n||''});
 }
 function draw(now){
  frame=0;if(!W||!H)return;
  let target=people.find(p=>p.n===follow);
  if(target){const v=pos(target,now);pan(v.x,v.z)}
  ctx.clearRect(0,0,W,H);const msg=ground();
  $('message').hidden=!msg;if(msg&&$('message').textContent!==msg)$('message').textContent=msg;
  hits=[];pin(place,now,true);for(const p of people)if(p!==target)pin(p,now,false);
  if(target)pin(target,now,false);
  $('coords').textContent=coords(view.x,view.z);
  let d=[1,2,5,10,20,50,100,200,500,1000,2000].find(x=>x*view.s>=65)||2000;
  $('scale').textContent=d+' бл.';$('scale').style.width=Math.round(d*view.s)+'px';
 }
 function select(n){let p=people.find(p=>p.n===n);follow=p?n:'';
  $('following').hidden=!p;$('following').textContent=p?'В центре · '+n+'　×':'';
  if(p){view.s=Math.max(1.5,view.s);pan(p.x,p.z);$('following').setAttribute('aria-label','Перестать следовать за '+p.n)}
  renderList();invalidate()
 }
 function home(){wanted='';select('');view={...place,s:1};invalidate()}
 function stop(){if(follow)select('');wanted=''}
 function renderList(){
  let q=$('nickname').value.trim().toLowerCase(),visible=people.filter(p=>p.n.toLowerCase().includes(q));
  let id=JSON.stringify([q,online,follow,visible.map(p=>[p.n,p.x,p.z])]);if(lastList===id)return;lastList=id;
  let box=$('list'),old=box.scrollTop,focused=document.activeElement?.dataset?.nick;
  $('count').textContent=online?String(people.length):'—';let frag=document.createDocumentFragment();
  if(!visible.length){let p=document.createElement('p');p.textContent=!online?'Позиции временно недоступны.':q?'Игрок с таким ником сейчас не виден в городе.':'Сейчас в городе нет видимых игроков.';frag.append(p)}
  for(let p of visible){
   let b=document.createElement('button');b.className='player'+(follow===p.n?' active':'');
   b.dataset.nick=p.n;b.setAttribute('aria-pressed',String(follow===p.n));
   let s=document.createElement('span'),sm=document.createElement('small');s.textContent=p.n;
   sm.textContent=coords(p.x,p.z);s.append(sm);b.append(s);
   b.onclick=()=>{wanted='';select(follow===p.n?'':p.n)};frag.append(b)
  }
  box.replaceChildren(frag);box.scrollTop=old;
  if(focused)Array.from(box.children).find(b=>b.dataset.nick===focused)?.focus({preventScroll:true});
 }
 function find(){
  let q=$('nickname').value.trim().toLowerCase();if(!q)return;
  let matches=people.filter(p=>p.n.toLowerCase().includes(q)),p=matches.find(p=>p.n.toLowerCase()===q)||(matches.length===1&&matches[0]);
  if(p){wanted='';select(p.n);$('nickname').blur()}else if(nickOK(q)){stop();wanted=q}
 }
 $('search').onsubmit=e=>{e.preventDefault();find()};
 $('nickname').oninput=()=>{wanted='';renderList()};$('following').onclick=stop;
 $('home').onclick=$('spawn').onclick=home;
 function zoom(f,x=W*.5,y=H*.5){let [px,pz]=world(x,y);view.s=clamp(view.s*f,.03125,9);
  if(!follow)pan(px-(x-W/2)/view.s,pz-(y-H/2)/view.s);invalidate()}
 $('plus').onclick=()=>zoom(2);$('minus').onclick=()=>zoom(.5);
 c.onwheel=e=>{e.preventDefault();zoom(Math.pow(2,-Math.sign(e.deltaY)/3),e.offsetX,e.offsetY)};
 let pointers=new Map(),drag;
 const center=()=>{let [a,b]=pointers.values();return b?[(a[0]+b[0])/2,(a[1]+b[1])/2,Math.hypot(a[0]-b[0],a[1]-b[1])]:[...a,0]};
 c.onpointerdown=e=>{if(e.button!==0)return;c.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.offsetX,e.offsetY]);drag={last:center(),moved:pointers.size>1,origin:[e.offsetX,e.offsetY]}};
 c.onpointermove=e=>{if(!pointers.has(e.pointerId)||!drag)return;
  pointers.set(e.pointerId,[e.offsetX,e.offsetY]);let [x,y,d]=center(),[ox,oy,od]=drag.last;
  if(!drag.moved&&Math.hypot(x-drag.origin[0],y-drag.origin[1])<4)return;
  stop();drag.moved=true;pan(view.x+(ox-x)/view.s,view.z+(oy-y)/view.s);
  if(od>0&&d>0)zoom(d/od,x,y);drag.last=[x,y,d];invalidate()};
 c.onpointerup=c.onpointercancel=c.onlostpointercapture=e=>{
  if(!pointers.delete(e.pointerId)||!drag)return;
  if(pointers.size){drag.last=center();drag.moved=true;return}
  if(e.type==='pointerup'&&!drag.moved){
   let x=e.offsetX,y=e.offsetY;
   let hit=hits.slice().reverse().find(h=>Math.hypot(h.x-x,h.y-y)<15||h.w&&x>=h.a&&x<h.a+h.w&&y>=h.b&&y<h.b+24);
   if(hit){wanted='';if(hit.n)select(hit.n);else home()}
   else{stop();pan(...world(x,y));invalidate()}
  }drag=null
 };
 c.onkeydown=e=>{
  const k=e.key,delta=80/view.s;if(k==='Home')home();else if(k==='Escape')stop();
  else if(['+','=','-'].includes(k))zoom(k==='-'?.5:2);
  else if(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(k)){
   stop();pan(view.x+(k==='ArrowRight'?delta:k==='ArrowLeft'?-delta:0),view.z+(k==='ArrowDown'?delta:k==='ArrowUp'?-delta:0));invalidate()
  }else return;e.preventDefault()
 };
 async function get(path){
  let r=await fetch(API+path,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(7000)});
  if(!r.ok)throw Error('HTTP '+r.status);return r.json()
 }
 function state(ok){
  online=ok;$('state').className=ok?'live':'';
  $('state').textContent=ok?'В эфире':'Нет связи';
  if(!ok){people=[];select('')}renderList();invalidate()
 }
 let nextAtlas=0;
 async function refreshAtlas(){
  if(working||Date.now()<nextAtlas)return;working=true;nextAtlas=Date.now()+5000;
  try{
   let a=await get('/atlas');if(!a.tiles||typeof a.tiles!=='object')throw Error('format');
   catalog=a.tiles;ready=Object.keys(catalog).length>0;rev=a.rev;invalidate()
  }catch{nextAtlas=Date.now()+10000}finally{working=false}
 }
 let timer,inflight=false;
 async function refresh(){
  if(inflight||document.hidden)return;inflight=true;clearTimeout(timer);
  try{
   let a=await get('/live');if(a.rev!==rev||!ready)refreshAtlas();
   if(!a.online||!Array.isArray(a.players)){state(false);errors++;return}
   let now=performance.now(),old=new Map(people.map(p=>[p.n,p]));
   people=a.players.filter(p=>nickOK(p.n)&&Number.isFinite(p.x)&&Number.isFinite(p.z)).map(p=>{
    const prev=old.get(p.n);if(prev&&Math.hypot(prev.x-p.x,prev.z-p.z)<64&&(prev.x!==p.x||prev.z!==p.z)&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
     p.from=pos(prev,now);p.start=now
    }return p
   }).sort((a,b)=>a.n.localeCompare(b.n));
   last=Date.now();errors=0;state(true);if(follow&&!people.some(p=>p.n===follow))select('');
   if(wanted&&people.some(p=>p.n.toLowerCase()===wanted))find()
  }catch{errors++;if(Date.now()-last>7000)state(false)}
  finally{inflight=false;if(!document.hidden)timer=setTimeout(refresh,Math.min(12000,errors>1?errors*2500:2000))}
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(Date.now()-last>7000)state(false);refresh()}else clearTimeout(timer)});
 setInterval(()=>{if(online&&Date.now()-last>11000)state(false)},2500);
 function readLink(){
  const start=new URLSearchParams(location.hash.slice(1)).get('player')||new URLSearchParams(location.search).get('player');
  if(nickOK(start)){
   $('nickname').value=start;wanted=start.toLowerCase();select('');
   if(people.some(p=>p.n.toLowerCase()===wanted))find()
  }else if(!location.hash){$('nickname').value='';home()}
 }
 addEventListener('hashchange',readLink);readLink();
 new ResizeObserver(resize).observe(c);resize();refreshAtlas();refresh()
})();
