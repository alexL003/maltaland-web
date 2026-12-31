'use strict';
(() => {
 const withPlayers=document.body.hasAttribute('data-live-map');
 const API=(document.currentScript.dataset.api||'').replace(/\/$/,'');
 // Each feed selects its own route. Only a validated response can win.
 const ALTERNATE=(document.currentScript.dataset.alternate||'').replace(/\/$/,'');
 const selected={live:0,atlas:0,tiles:0},source={live:'',atlas:''};
 if(ALTERNATE&&new URLSearchParams(location.search).get('route')==='survival'){
  for(const name of Object.keys(selected))selected[name]=Date.now()+180000
 }
 function prefer(kind){
  return ALTERNATE&&selected[kind]>Date.now()?ALTERNATE:API
 }
 function picked(kind,host){
  const expires=host===API?0:selected[kind]>Date.now()?selected[kind]:Date.now()+180000;
  selected[kind]=expires;
  if(kind==='atlas'&&host!==API)selected.tiles=expires
 }
 function usable(kind,data){
  if(!data||!Number.isSafeInteger(data.rev))return false;
  if(kind==='live')return data.online===true&&Array.isArray(data.players)&&data.players.length<=200&&
   data.players.every(p=>p&&typeof p.n==='string'&&/^[A-Za-z0-9_.-]{1,24}$/.test(p.n)&&
    Number.isSafeInteger(p.x)&&Number.isSafeInteger(p.z)&&p.x>=-4608&&p.x<5632&&p.z>=-5120&&p.z<5120);
  if(!data.tiles||typeof data.tiles!=='object'||Array.isArray(data.tiles))return false;
  const keys=Object.keys(data.tiles);
  return keys.length>0&&keys.length<50000&&keys.every(k=>/^[0-6]_-?\d{1,3}_-?\d{1,3}$/.test(k)&&Number.isSafeInteger(data.tiles[k]))
 }
 function feed(kind,limit){
  const host=prefer(kind),second=host===API?ALTERNATE:API;
  return new Promise((resolve,reject)=>{
   let finished=false,running=0,started=false,timer;
   const controllers=[];
   function go(base){
    if(finished)return;
    const ctrl=typeof AbortController==='function'?new AbortController():null;
    if(ctrl)controllers.push(ctrl);
    running++;
    request(base+'/'+kind,limit,false,ctrl).then(data=>{
     if(finished)return;
     if(!usable(kind,data))throw Error('format');
     finished=true;clearTimeout(timer);source[kind]=base;picked(kind,base);resolve(data);
     for(const c of controllers)if(c!==ctrl)c.abort()
    }).catch(()=>{
     if(finished)return;
     running--;
     if(!started&&second)startOther();
     else if(!running){finished=true;clearTimeout(timer);reject(Error('unavailable'))}
    })
   }
   function startOther(){
    if(started||finished)return;
    started=true;clearTimeout(timer);go(second)
   }
   if(second)timer=setTimeout(startOther,kind==='live'?3800:5100);
   go(host)
  })
 }

 const $=id=>document.getElementById(id);
 const c=$('city'), ctx=c.getContext('2d',{alpha:true}), place={x:1093.5,z:-686.5};
 const box=[-2720,-3994,4048,3615], colors=['#ffe7ba','#24151a','#bd2543'];
 const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
 const coords=(x,z)=>'X '+Math.floor(x)+'　Z '+Math.floor(z);
 const nickOK=n=>typeof n==='string' && /^[A-Za-z0-9_.-]{1,24}$/.test(n);
 let view={...place,s:1},W=0,H=0,dpr=1,people=[],follow='',wanted='',frame=0,last=0;
 let catalog={},rev=-1,ready=false,working=false,online=false;
 let mem=new Map(),busy=0,hits=[],lastList='',errors=0;
 // Same inclusive 384-block margin as MaltaWorldBorder 1.2.0. Upper limits are exclusive.
 const strips=[[-3994,1375,-2517],[1375,2848,-2720],[2848,3615,1236]];
 const overlaps=(x,z,s)=>x<box[2]&&strips.some(([a,b,l])=>z+s>a&&z<b&&x+s>l);
 const inMap=(x,z)=>x<box[2]&&strips.some(([a,b,l])=>z>=a&&z<b&&x>=l);
 const pan=(x,z)=>{
  view.x=clamp(x,box[0],box[2]-1);view.z=clamp(z,box[1],box[3]-1);
  if(view.z>=2848&&view.x<1236){
   if(1236-view.x<view.z-2847)view.x=1236;else view.z=2847
  }
  if(view.z<1375&&view.x< -2517){
   if(-2517-view.x<1375-view.z)view.x=-2517;else view.z=1375
  }
 };
 function clipTerrain(){
  ctx.beginPath();
  ctx.moveTo(sx(-2517),sz(-3994));ctx.lineTo(sx(4048),sz(-3994));
  ctx.lineTo(sx(4048),sz(3615));ctx.lineTo(sx(1236),sz(3615));
  ctx.lineTo(sx(1236),sz(2848));ctx.lineTo(sx(-2720),sz(2848));
  ctx.lineTo(sx(-2720),sz(1375));ctx.lineTo(sx(-2517),sz(1375));
  ctx.closePath();ctx.clip()
 }
 const sx=x=>Math.round(W*.5+(x-view.x)*view.s),sz=z=>Math.round(H*.5+(z-view.z)*view.s);
 const world=(x,y)=>[view.x+(x-W*.5)/view.s,view.z+(y-H*.5)/view.s];
 const invalidate=()=>{if(!frame)frame=requestAnimationFrame(draw)};
 const resize=()=>{dpr=Math.min(window.devicePixelRatio||1,2);W=c.clientWidth;H=c.clientHeight;
  c.width=W*dpr;c.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);fitArea();placeLayout="";invalidate()};
 const tilekey=(level,x,z)=>level+'_'+x+'_'+z;
 const stamp=(key)=>key+'@'+catalog[key];
 // Same-origin Dynmap tiles contain terrain only. Load one nearby district at a time.
 const districts={"1_4_2":"dyn-0-09a37aa9ad.json","1_6_2":"dyn-0-09a37aa9ad.json","1_4_4":"dyn-1-a37c3426e2.json","1_6_4":"dyn-1-a37c3426e2.json","1_4_6":"dyn-1-a37c3426e2.json","1_6_6":"dyn-1-a37c3426e2.json","1_4_8":"dyn-2-9ca443bc99.json","1_6_8":"dyn-2-9ca443bc99.json","1_8_2":"dyn-3-023220a5ba.json","1_10_2":"dyn-3-023220a5ba.json","1_8_4":"dyn-4-3537337ff4.json","1_10_4":"dyn-4-3537337ff4.json","1_8_6":"dyn-4-3537337ff4.json","1_10_6":"dyn-4-3537337ff4.json","1_8_8":"dyn-5-f15c4e77ec.json","1_10_8":"dyn-5-f15c4e77ec.json","1_12_2":"dyn-6-074ded558d.json","1_12_4":"dyn-7-7015d72bc7.json","1_12_6":"dyn-7-7015d72bc7.json","1_12_8":"dyn-8-13b04653ed.json","2_-24_-20":"dyn-9-4da784f0e9.json","2_-20_-20":"dyn-9-4da784f0e9.json","2_-24_-16":"dyn-10-c648d3d800.json","2_-20_-16":"dyn-10-c648d3d800.json","2_-24_-12":"dyn-10-c648d3d800.json","2_-20_-12":"dyn-10-c648d3d800.json","2_-24_-8":"dyn-11-39d52c9970.json","2_-20_-8":"dyn-11-39d52c9970.json","2_-20_-4":"dyn-11-39d52c9970.json","2_-20_0":"dyn-12-472548d7d8.json","2_-20_4":"dyn-12-472548d7d8.json","2_-20_8":"dyn-13-8a9cf403b6.json","2_-20_12":"dyn-13-8a9cf403b6.json","2_-20_16":"dyn-14-a5b31f6625.json","2_-20_20":"dyn-14-a5b31f6625.json","2_-20_24":"dyn-15-fc1dc79f17.json","2_-20_28":"dyn-15-fc1dc79f17.json","2_-20_32":"dyn-16-c2c342bc4d.json","2_-16_-20":"dyn-17-3527e5d3fa.json","2_-12_-20":"dyn-17-3527e5d3fa.json","2_-16_-16":"dyn-18-cb6fce8f36.json","2_-12_-16":"dyn-18-cb6fce8f36.json","2_-16_-12":"dyn-18-cb6fce8f36.json","2_-12_-12":"dyn-18-cb6fce8f36.json","2_-16_-8":"dyn-19-76fa526870.json","2_-12_-8":"dyn-19-76fa526870.json","2_-16_-4":"dyn-19-76fa526870.json","2_-12_-4":"dyn-19-76fa526870.json","2_-16_0":"dyn-20-b0f76a04ef.json","2_-12_0":"dyn-20-b0f76a04ef.json","2_-16_4":"dyn-20-b0f76a04ef.json","2_-12_4":"dyn-20-b0f76a04ef.json","2_-16_8":"dyn-21-08b92396c1.json","2_-12_8":"dyn-21-08b92396c1.json","2_-16_12":"dyn-21-08b92396c1.json","2_-12_12":"dyn-21-08b92396c1.json","2_-16_16":"dyn-22-8cb77c1088.json","2_-12_16":"dyn-22-8cb77c1088.json","2_-16_20":"dyn-22-8cb77c1088.json","2_-12_20":"dyn-22-8cb77c1088.json","2_-16_24":"dyn-23-13c88f2eb4.json","2_-12_24":"dyn-23-13c88f2eb4.json","2_-16_28":"dyn-23-13c88f2eb4.json","2_-12_28":"dyn-23-13c88f2eb4.json","2_-16_32":"dyn-24-9862dfcf4a.json","2_-12_32":"dyn-24-9862dfcf4a.json","2_-8_-20":"dyn-25-e93942bdf3.json","2_-4_-20":"dyn-25-e93942bdf3.json","2_-8_-16":"dyn-26-e957d84102.json","2_-4_-16":"dyn-26-e957d84102.json","2_-8_-12":"dyn-26-e957d84102.json","2_-4_-12":"dyn-26-e957d84102.json","2_-8_-8":"dyn-27-bc6c89786b.json","2_-4_-8":"dyn-27-bc6c89786b.json","2_-8_-4":"dyn-27-bc6c89786b.json","2_-4_-4":"dyn-27-bc6c89786b.json","2_-8_0":"dyn-28-b7dbb0f98b.json","2_-4_0":"dyn-28-b7dbb0f98b.json","2_-8_4":"dyn-28-b7dbb0f98b.json","2_-4_4":"dyn-28-b7dbb0f98b.json","2_-8_8":"dyn-29-90d373f1fc.json","2_-4_8":"dyn-29-90d373f1fc.json","2_-8_12":"dyn-29-90d373f1fc.json","2_-4_12":"dyn-29-90d373f1fc.json","2_-8_16":"dyn-30-8220f3b206.json","2_-4_16":"dyn-30-8220f3b206.json","2_-8_20":"dyn-30-8220f3b206.json","2_-4_20":"dyn-30-8220f3b206.json","2_-8_24":"dyn-31-e6e1ab1e51.json","2_-4_24":"dyn-31-e6e1ab1e51.json","2_-8_28":"dyn-31-e6e1ab1e51.json","2_-4_28":"dyn-31-e6e1ab1e51.json","2_-8_32":"dyn-32-8010da1dca.json","2_-4_32":"dyn-32-8010da1dca.json","2_0_-20":"dyn-33-512792082e.json","2_4_-20":"dyn-33-512792082e.json","2_0_-16":"dyn-34-d22d29f11c.json","2_4_-16":"dyn-34-d22d29f11c.json","2_0_-12":"dyn-34-d22d29f11c.json","2_4_-12":"dyn-34-d22d29f11c.json","2_0_-8":"dyn-35-2b2b75d96f.json","2_4_-8":"dyn-35-2b2b75d96f.json","2_0_-4":"dyn-35-2b2b75d96f.json","2_4_-4":"dyn-35-2b2b75d96f.json","2_0_0":"dyn-36-9edc5f9145.json","2_4_0":"dyn-36-9edc5f9145.json","2_0_4":"dyn-36-9edc5f9145.json","2_4_4":"dyn-36-9edc5f9145.json","2_0_8":"dyn-37-b070ab4cd2.json","2_4_8":"dyn-37-b070ab4cd2.json","2_0_12":"dyn-37-b070ab4cd2.json","2_4_12":"dyn-37-b070ab4cd2.json","2_0_16":"dyn-38-bab20c3b98.json","2_4_16":"dyn-38-bab20c3b98.json","2_0_20":"dyn-38-bab20c3b98.json","2_4_20":"dyn-38-bab20c3b98.json","2_0_24":"dyn-39-ec32884e0d.json","2_4_24":"dyn-39-ec32884e0d.json","2_0_28":"dyn-39-ec32884e0d.json","2_4_28":"dyn-39-ec32884e0d.json","2_0_32":"dyn-40-353b4c88ea.json","2_4_32":"dyn-40-353b4c88ea.json","2_8_-28":"dyn-41-e031c78dc0.json","2_12_-28":"dyn-41-e031c78dc0.json","2_8_-24":"dyn-42-7e75016271.json","2_12_-24":"dyn-42-7e75016271.json","2_8_-20":"dyn-42-7e75016271.json","2_12_-20":"dyn-42-7e75016271.json","2_8_-16":"dyn-43-a8e2cc57de.json","2_12_-16":"dyn-43-a8e2cc57de.json","2_8_-12":"dyn-43-a8e2cc57de.json","2_12_-12":"dyn-43-a8e2cc57de.json","2_8_-8":"dyn-44-275f37a04e.json","2_12_-8":"dyn-44-275f37a04e.json","2_8_-4":"dyn-44-275f37a04e.json","2_12_-4":"dyn-44-275f37a04e.json","2_8_0":"dyn-45-8705e9d3d9.json","2_12_0":"dyn-45-8705e9d3d9.json","2_8_4":"dyn-45-8705e9d3d9.json","2_12_4":"dyn-45-8705e9d3d9.json","2_8_8":"dyn-46-09ba6f9fb8.json","2_12_8":"dyn-46-09ba6f9fb8.json","2_8_12":"dyn-46-09ba6f9fb8.json","2_12_12":"dyn-46-09ba6f9fb8.json","2_8_16":"dyn-47-1aec183d4e.json","2_12_16":"dyn-47-1aec183d4e.json","2_8_20":"dyn-47-1aec183d4e.json","2_12_20":"dyn-47-1aec183d4e.json","2_8_24":"dyn-48-9327567326.json","2_12_24":"dyn-48-9327567326.json","2_8_28":"dyn-48-9327567326.json","2_12_28":"dyn-48-9327567326.json","2_8_32":"dyn-49-5215a3dcc1.json","2_12_32":"dyn-49-5215a3dcc1.json","2_16_-28":"dyn-50-518de56664.json","2_20_-28":"dyn-50-518de56664.json","2_16_-24":"dyn-51-6aeaea751f.json","2_20_-24":"dyn-51-6aeaea751f.json","2_16_-20":"dyn-51-6aeaea751f.json","2_20_-20":"dyn-51-6aeaea751f.json","2_16_-16":"dyn-52-7e9eed0bda.json","2_20_-16":"dyn-52-7e9eed0bda.json","2_16_-12":"dyn-52-7e9eed0bda.json","2_20_-12":"dyn-52-7e9eed0bda.json","2_16_-8":"dyn-53-cdd7e74f95.json","2_20_-8":"dyn-53-cdd7e74f95.json","2_16_-4":"dyn-53-cdd7e74f95.json","2_20_-4":"dyn-53-cdd7e74f95.json","2_16_0":"dyn-54-28aa9f57df.json","2_20_0":"dyn-54-28aa9f57df.json","2_16_4":"dyn-54-28aa9f57df.json","2_20_4":"dyn-54-28aa9f57df.json","2_16_8":"dyn-55-5d68835914.json","2_20_8":"dyn-55-5d68835914.json","2_16_12":"dyn-55-5d68835914.json","2_20_12":"dyn-55-5d68835914.json","2_16_16":"dyn-56-985b8504a2.json","2_20_16":"dyn-56-985b8504a2.json","2_16_20":"dyn-56-985b8504a2.json","2_20_20":"dyn-56-985b8504a2.json","2_16_24":"dyn-57-e222e887cb.json","2_20_24":"dyn-57-e222e887cb.json","2_16_28":"dyn-57-e222e887cb.json","2_20_28":"dyn-57-e222e887cb.json","2_16_32":"dyn-58-70ca2a151e.json","2_20_32":"dyn-58-70ca2a151e.json","2_24_-28":"dyn-59-440a32117c.json","2_28_-28":"dyn-59-440a32117c.json","2_24_-24":"dyn-60-cdfae2e4a6.json","2_28_-24":"dyn-60-cdfae2e4a6.json","2_24_-20":"dyn-60-cdfae2e4a6.json","2_28_-20":"dyn-60-cdfae2e4a6.json","2_24_-16":"dyn-61-9148630781.json","2_28_-16":"dyn-61-9148630781.json","2_24_-12":"dyn-61-9148630781.json","2_28_-12":"dyn-61-9148630781.json","2_24_-8":"dyn-62-c3ae617e47.json","2_28_-8":"dyn-62-c3ae617e47.json","2_24_-4":"dyn-62-c3ae617e47.json","2_28_-4":"dyn-62-c3ae617e47.json","2_24_0":"dyn-63-d4adc11e55.json","2_28_0":"dyn-63-d4adc11e55.json","2_24_4":"dyn-63-d4adc11e55.json","2_28_4":"dyn-63-d4adc11e55.json","2_24_8":"dyn-64-29acb20e1b.json","2_28_8":"dyn-64-29acb20e1b.json","2_24_12":"dyn-64-29acb20e1b.json","2_28_12":"dyn-64-29acb20e1b.json","2_24_16":"dyn-65-ae5d844593.json","2_28_16":"dyn-65-ae5d844593.json","2_24_20":"dyn-65-ae5d844593.json","2_28_20":"dyn-65-ae5d844593.json","2_24_24":"dyn-66-590210046e.json","2_28_24":"dyn-66-590210046e.json","2_24_28":"dyn-66-590210046e.json","2_28_28":"dyn-66-590210046e.json","2_24_32":"dyn-67-fc3a9bef28.json","2_28_32":"dyn-67-fc3a9bef28.json","4_-32_-16":"dyn-68-bab9c1ace5.json","4_-16_-16":"dyn-68-bab9c1ace5.json","4_-32_0":"dyn-69-b7c1c1a016.json","4_-16_0":"dyn-69-b7c1c1a016.json","4_-32_16":"dyn-69-b7c1c1a016.json","4_-16_16":"dyn-69-b7c1c1a016.json","4_-32_32":"dyn-70-df39979df6.json","4_-16_32":"dyn-70-df39979df6.json","4_0_-16":"dyn-71-e17467f907.json","4_16_-16":"dyn-71-e17467f907.json","4_0_0":"dyn-72-7cc2bf929c.json","4_16_0":"dyn-72-7cc2bf929c.json","4_0_16":"dyn-72-7cc2bf929c.json","4_16_16":"dyn-72-7cc2bf929c.json","4_0_32":"dyn-73-ec4eafda76.json","4_16_32":"dyn-73-ec4eafda76.json"};
 const saved=new Map(),fetching=new Set(),failedPack=new Map(),complete=new Set();
 let useBackup=false,tileFailures=0,backupDrawn=false;
 let waitingSince=Date.now(),wake=0;
 function waitForBase(missing){
  if(!missing){waitingSince=0;clearTimeout(wake);wake=0;return false}
  if(!waitingSince)waitingSince=Date.now();
  const delay=2200-(Date.now()-waitingSince);
  if(delay<=0||useBackup)return true;
  if(!wake)wake=setTimeout(()=>{wake=0;invalidate()},delay+20);
  return false
 }
 function retryLater(ms){setTimeout(()=>{if(!document.hidden)invalidate()},ms+100)}
 async function loadPack(file){
  if(fetching.size>=2||fetching.has(file)||complete.has(file)||(failedPack.get(file)||0)>Date.now())return;
  fetching.add(file);
  try{
   const pack=await request('/'+file,18000,true);
   const names=Object.keys(districts).filter(key=>districts[key]===file);
   await Promise.all(names.map(key=>new Promise((resolve,reject)=>{
    const data=pack[key];
    if(typeof data!=='string'||data.length>500000)return reject(Error('data'));
    const img=new Image();
    img.onload=()=>{
     if(img.naturalWidth!==256||img.naturalHeight!==256)return reject(Error('size'));
     saved.set(key,img);invalidate();resolve()
    };
    img.onerror=()=>reject(Error('decode'));
    img.src='data:image/png;base64,'+data
   })));
   complete.add(file);failedPack.delete(file)
  }catch{failedPack.set(file,Date.now()+15000);retryLater(15000)}
  finally{fetching.delete(file);invalidate()}
 }
 function baseLayer(desired,x0,z0,x1,z1,remote){
  // Avoid fetching the entire backup on a wide viewport or a quick pinch.
  const cells=[],level=desired>=3?4:desired<=1?1:2;
  for(const key in districts){
   const parts=key.split('_').map(Number),l=parts[0],x=128*parts[1],z=-128*parts[2]-128,span=128*(2**l);
   if(x>x1||x+span<x0||z>z1||z+span<z0||!overlaps(x,z,span))continue;
   const a=sx(x),b=sz(z),w=sx(x+span)-a,h=sz(z+span)-b;
   let img=saved.get(key);
   if(!img&&l<level)continue;
   if(!img&&l>level){
    // Use the finer archive when it covers the visible part of this tile.
    const d=l===4?4:2;
    let covered=true;
    for(let i=Math.floor(Math.max(x,x0)/(128*d));i<=Math.floor(Math.min(x+span-0.01,x1)/(128*d));i++)
     for(let j=Math.floor((Math.max(z,z0)+128)/(128*d));j<=Math.floor((Math.min(z+span-0.01,z1)+128)/(128*d));j++)
      if(!districts[tilekey(l===4?2:1,i*d,-j*d)])covered=false;
    if(covered)continue
   }
   const cx=(Math.max(a,0)+Math.min(a+w,W))/2,cy=(Math.max(b,0)+Math.min(b+h,H))/2;
   if(!img&&remote.some(t=>t.img&&t.level<=Math.max(desired,l)&&t.a<=cx&&cx<t.a+t.w&&t.b<=cy&&cy<t.b+t.h))continue;
   cells.push({key,l,a,b,w,h,img,dist:Math.hypot(cx-W/2,cy-H/2)})
  }
  cells.sort((p,q)=>p.dist-q.dist);
  for(const t of cells)if(!t.img&&fetching.size<2)loadPack(districts[t.key]);
  cells.sort((p,q)=>q.l-p.l);
  let drew=false;
  for(const t of cells)if(t.img){ctx.drawImage(t.img,t.a,t.b,t.w,t.h);drew=true}
  return drew
 }
 function loadTile(key){
  const k=stamp(key),old=mem.get(k);
  if(old&&(old.image||old.loading||old.retry>Date.now())){mem.delete(k);mem.set(k,old);return old.image}
  if(busy>=(W<760?5:8))return;
  const entry={loading:true},path='/t/'+key+'.png?v='+catalog[key];
  const base=prefer('tiles'),second=base===API?ALTERNATE:API;
  busy++;mem.set(k,entry);
  function attempt(host,canRetry){
   const img=new Image();
   img.decoding='async';img.referrerPolicy='no-referrer';
   let settled=false;
   function finish(ok){
    if(settled)return;
    settled=true;clearTimeout(timeout);img.onload=img.onerror=null;
    if(!ok){
     img.removeAttribute('src');
     if(canRetry&&second&&!document.hidden&&k===stamp(key)){
      attempt(second,false);return
     }
     tileFailures++;useBackup=true;entry.retry=Date.now()+15000;retryLater(15000)
    }else{
     entry.image=img;
     if(host!==base)picked('tiles',host)
    }
    entry.loading=false;busy--;invalidate()
   }
   const timeout=setTimeout(()=>finish(false),canRetry&&second?8000:16000);
   img.onload=()=>finish(img.naturalWidth===256&&img.naturalHeight===256);
   img.onerror=()=>finish(false);
   img.src=host+path
  }
  attempt(base,true)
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
     if(!overlaps(x,z,span))continue;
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
  // Keep the reserve under unfilled parts, including a partial atlas response.
  const live=cells.filter(t=>t.img);
  const filled=(x,y)=>live.some(t=>t.a<=x&&t.a+t.w>x&&t.b<=y&&t.b+t.h>y);
  const covered=live.length&&[1,W/2,W-1].every(x=>[1,H/2,H-1].every(y=>!inMap(...world(x,y))||filled(x,y)));
  const local=waitForBase(!covered);
  backupDrawn=local&&baseLayer(desired,x0,z0,x1,z1,live);
  if(covered)useBackup=false;
  status(backupDrawn,live.length>0&&filled(W/2,H/2));
  for(let t of cells)if(t.img){ctx.drawImage(t.img,t.a,t.b,t.w,t.h);shown=true}
  if(mem.size>310)for(let [k,obj] of mem){if(mem.size<=285)break;if(obj.image||obj.retry)mem.delete(k)}
  if(shown||backupDrawn)return '';
  if(fetching.size)return 'Загружаем улицы города…';
  if(failedPack.size&&!online)return 'Не удалось загрузить район. Повторим автоматически.';
  if(requested)return 'Загружаем этот район…';
  if(ready)return 'Этот район ещё не отрисован. Кнопка с домом вернёт к спавну.';
  return local?'Восстанавливаем связь с картой…':'Загружаем карту города…';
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
  if(show){ctx.fillStyle=active?'#ffe0a6':'#180f14ed';ctx.beginPath();if(typeof ctx.roundRect==='function')ctx.roundRect(a,b,w,24,5);else ctx.rect(a,b,w,24);ctx.fill();
   ctx.fillStyle=active?colors[1]:colors[0];ctx.textBaseline='middle';ctx.fillText(label,a+7,b+12)}
  hits.push({x,y,a,b,w:show?w:0,n:p.n||''});
 }
 // Hand-surveyed landmarks in the same X/Z system as Dynmap. Keep the numbers
 // stable for shared URLs. The line break is only used on compact map labels.
 const places=[
  [1,'Зал народов',1093,242,'Здание с большим куполом к востоку от площади Великого магистра.'],
  [2,'Площадь Солнца',-464,242,'Круглая площадь с лучами аллей в западной части столицы.'],
  [3,'Зимний дворец',1093,-1220,'Императорская резиденция к северу от спавна. Со стороны города к ней ведёт площадь с фонтанами.'],
  [4,'Жилой сектор\nВаллетты',-1312,1266,'Кварталы жилых домов с зелёными дворами к югу от Мдины.'],
  [5,'Пассажирский порт\nЛа-Валетт',-1864,-286,'Причалы пассажирских кораблей и океанских лайнеров на западной набережной.'],
  [6,'Биргу · квартал\nРенессанса',-1406,-622,'Район итальянского Ренессанса у пассажирского порта.'],
  [7,'Готический квартал\nМдины',-1340,246,'Готический район между набережной и площадью Солнца.'],
  [8,'Министерство\nобороны',204,-536,'Ведомство на западной стороне правительственного квартала, по дороге от спавна к центру.'],
  [9,'Министерство\nпропаганды',1630,-684,'Ведомство к востоку от спавна, напротив дворцового комплекса.'],
  [10,'Имперская арена',1810,242,'Ипподром к востоку от Зала народов. Здесь проходят гонки на колесницах, гладиаторские бои, рыцарские турниры и навмахия.'],
  [11,'Деловой центр\nСлимы',-80,-1666,'Деловой район на северной набережной. Здесь расположен бизнес-центр столицы.'],
  [12,'Вулкан Мелькарт',290,-2570,'Вулкан на скалистом острове к северу от делового центра.'],
  [13,'Остров Святого\nПавла',1360,-2522,'Остров между вулканом Мелькарт и военно-морским портом.'],
  [14,'Военно-морской\nпорт',2240,-2170,'Восточная гавань императорского флота. Здесь швартуются военные корабли и подводные лодки.'],
  [15,'АЭС',-1994,2296,'Атомная электростанция у юго-западной стены города.'],
  [16,'Промышленный\nрайон Марсы',-1294,1830,'Промышленная зона у южных доков, к северо-востоку от АЭС.'],
  [17,'Привокзальный\nжилой квартал',558,2170,'Жилой сектор у южной стены. В центре района расположен железнодорожный вокзал.'],
  [18,'Площадь Великого\nмагистра',341,242,'Центральная площадь перед Залом народов. В центре выложен мальтийский крест.'],
  [19,'Имперский Колизей\n· PvP ·',1514,1734,'Арена для PvP-боёв в форме Колизея, к западу от аэропорта.'],
  [20,'Артиллерия · PvP',1910,2724,'Площадка для артиллерийских боёв между игроками за южной стеной.'],
  [21,'Артиллерийский\nполигон',2472,2174,'Стрельбище к югу от аэропорта. Артиллеристы поражают мишени и зарабатывают лиры.'],
  [22,'Аэропорт Лука',2190,1766,'Аэропорт на юго-востоке города. Ориентир с воздуха — пересекающиеся взлётные полосы.'],
  [23,'Квартал Виктория',1920,1064,'Восточный район между Имперской ареной и аэропортом.'],
  [24,'Центральный\nрайон',-422,-760,'Центральные кварталы между деловым центром Слимы и площадью Солнца.'],
  [25,'Лес Мизеб',3080,-2578,'Северо-восточный лес за военно-морским портом. По преданиям, здесь обитают Эль Сильбон и другие мистические существа.']
 ].map(([id,label,x,z,info])=>({id,label,title:label.replace('\n',' ').replace('· PvP ·','· PvP'),x,z,info}));
 const placeById=new Map(places.map(p=>[String(p.id),p]));
 const houses=new Map((window.MaltaAddresses||[]).map(([id,street,x,y,z,side,x0,z0,x1,z1])=>{
  const label='Дом '+id,address=id.startsWith('P')?'ул. '+street+', '+Number(id.slice(2)):'Валлетта, квартал '+id[0];
  return [id,{id,label,title:label,x,y,z,info:address+' · Табличка аренды',rental:true,x0,z0,x1,z1}]
 }));
 const rentalLink=document.createElement('a');
 rentalLink.style.cssText='color:var(--gold);font-size:.875rem;display:block;font-weight:700;margin-top:4px';
 $('placeCard').append(rentalLink);
 let focusedPlace=null,placeHits=[],overviewMode='',placeLayout='',layoutBoxes=[];
 const aliases={5:'лайнеры пассажирские суда',6:'итальянский ренессанс',7:'готика',11:'бизнес центр деловой район',14:'военный флот вмф подлодки',15:'атомная станция',17:'железная дорога ж д',19:'пвп арена',21:'мишени профессия артиллерист заработок',25:'мистика эль сильбон'};
 const searchKey=s=>s.toLowerCase().replace(/ё/g,'е').replace(/валлет/g,'валет').replace(/пвп/g,'pvp').replace(/[^а-яa-z0-9]+/g,' ').trim();
 const showPanel=showPlaces=>{
  if(!withPlayers)return;
  $('locations').hidden=!showPlaces;$('players').hidden=showPlaces;
  $('placesTab').setAttribute('aria-pressed',String(showPlaces));
  $('peopleTab').setAttribute('aria-pressed',String(!showPlaces));
 };
 $('placesTab').onclick=()=>showPanel(true);
 if(withPlayers)$('peopleTab').onclick=()=>showPanel(false);
 else if($('peopleLink')&&prefer('live')===ALTERNATE)$('peopleLink').href='/map-live.html?route=survival';
 function markRow(){
  for(const row of $('placesList').children)row.setAttribute('aria-current',String(row.dataset.place===String(focusedPlace?.id)))
 }
 function renderPlaces(){
  const q=searchKey($('placeQuery').value);
  const items=places.filter(p=>!q||(/^\d+$/.test(q)?p.id===Number(q):
   q.split(' ').every(word=>searchKey(p.title+' '+p.info+' '+p.id+' '+(aliases[p.id]||'')).includes(word))));
  const code=q.replace(/^дом /,'').replace(/ /g,'').replace(/^[авбсдерп]/,c=>({'а':'a','в':'b','б':'b','с':'c','д':'d','е':'e','р':'p','п':'p'})[c]).toUpperCase();
  const match=code.match(/^([ABCDEP])(\d{1,2})$/);
  if(match){
   const h=houses.get(match[1]+'-'+match[2].padStart(2,'0'));
   if(h)items.push(h)
  }
  if(q)items.sort((a,b)=>Number(searchKey(b.title).includes(q))-Number(searchKey(a.title).includes(q)));
  const list=$('placesList');list.textContent='';
  for(const p of items){
   const b=document.createElement('a'),i=document.createElement('span'),txt=document.createElement('span'),sub=document.createElement('small');
   b.href=(p.rental?'#rent=':'#place=')+p.id;b.dataset.place=String(p.id);b.className='location';
   if(p.rental)i.style.cssText='width:44px;border-radius:6px';
   i.textContent=String(p.id).padStart(2,'0');txt.textContent=p.title;sub.textContent=coords(p.x,p.z);
   txt.append(sub);b.append(i,txt);b.onclick=e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();openPlace(p)};list.append(b)
  }
  $('noPlace').hidden=!!items.length;markRow()
 }
 $('placeQuery').oninput=renderPlaces;
 $('placeSearch').onsubmit=e=>{e.preventDefault();$('placesList').firstElementChild?.click()};
 function fragment(value){
  if(location.hash===value)return;
  try{history.replaceState(null,'',location.pathname+location.search+value)}catch{}
 }
 function closePlace(){
  overviewMode='';
  if(focusedPlace){
   focusedPlace=null;$('placeCard').hidden=true;markRow();invalidate()
  }
  if(/^#(place=|rent=|all$)/.test(location.hash))fragment('')
 }
 function enablePlaces(on){
  $('labels').checked=on;
  if(!on)closePlace();
  placeLayout='';invalidate()
 }
 $('labels').onchange=()=>enablePlaces($('labels').checked);
 $('closePlace').onclick=()=>{closePlace();c.focus({preventScroll:true})};
 function openPlace(p){
  stop();showPanel(true);enablePlaces(true);focusedPlace=p;
  $('placeQuery').blur();$('placeTitle').textContent=p.title;
  $('placeInfo').textContent=p.info;$('placePos').textContent=p.rental?'X '+p.x+'　Y '+p.y+'　Z '+p.z:coords(p.x,p.z);
  const target=p.rental?p.id:p.id===4?'A-01':p.id===17?'P-01':'';
  rentalLink.hidden=!target;rentalLink.style.display=target?'block':'none';
  rentalLink.textContent=p.rental?'Карточка дома ↗':'Аренда домов в районе ↗';
  if(target)rentalLink.href='/rent.html#'+target;else rentalLink.removeAttribute('href');
  if(p.rental){$('placeQuery').value=p.id;renderPlaces()}
  $('placeCard').hidden=false;$('placeCard').scrollTop=0;markRow();
  if(!$('placesList').querySelector('[aria-current=true]')){$('placeQuery').value='';renderPlaces()}
  const row=$('placesList').querySelector('[aria-current=true]');
  row?.scrollIntoView?.({block:'nearest'});
  view.s=p.rental?clamp(Math.min(W,H)/142,1.6,4.2):clamp(Math.min(W,H)/640,.45,1.15);pan(p.x,p.z);
  fragment((p.rental?'#rent=':'#place=')+p.id);invalidate()
 }
 function fitArea(){
  if(!W||!H||!overviewMode)return;
  if(overviewMode==='all'){
   view.s=clamp(Math.min((W-94)/5470,(H-92)/5470),.03125,.32);
   pan(543+Math.min(25,W*.06)/view.s,74+16/view.s)
  }else{
   view.s=clamp(Math.min(W/4630,H/3330),.155,.35);pan(W>=750?296:354,-180)
  }
 }
 function overview(mode){
  stop();overviewMode=mode;enablePlaces(true);fitArea();fragment(mode==='all'?'#all':'');invalidate()
 }
 $('whole').onclick=()=>overview('all');
 renderPlaces();
 // Lay out text in screen space, keeping the anchor at the exact world coordinate.
 // Make space for live names, the compass, the footer and every visible landmark.
 const contains=(a,x,y)=>x>=a.l&&x<=a.r&&y>=a.t&&y<=a.b;
 const crosses=(a,b,g=3)=>a.l<b.r+g&&a.r>b.l-g&&a.t<b.b+g&&a.b>b.t-g;
 const rect=(x,y,w,h)=>({l:x,t:y,r:x+w,b:y+h});
 const priority=[1,2,3,18,10,5,11,12,13,14,25,15,20,7,9,24,8,6,4,22,17,19,21,23,16];
 const ordered=priority.map(id=>placeById.get(String(id)));
 function planLabels(px){
  const small=W<600,active=focusedPlace;
  const offset=active?Math.min(H/2-5,$('placeCard').offsetHeight+(small||H<500?54:68)):52;
  const foot=H-offset,top=6,space=[
   rect(W-(small?61:70),0,72,H<=425?187:255),
   ...(follow?[rect(W/2-140,0,280,64)]:[])
  ];
  for(const h of hits){
   space.push(rect(h.x-13,h.y-13,26,26));if(h.w)space.push(rect(h.a,h.b,h.w,24))
  }
  const marks=[];
  for(const p of active?[active,...ordered.filter(q=>q!==active)]:ordered){
   const x=sx(p.x),y=sz(p.z);
   if(x<0||x>W||y<0||y>H)continue;
   const box=rect(x-6,y-6,12,12);
   const covered=space.some(r=>crosses(r,box,0));
   marks.push({p,x,y,covered,active:active===p});space.push(box)
  }
  const used=space.slice(),line=px+2;
  for(const m of marks){
   if(m.covered&&!m.active)continue;
   const {x,y,p}=m;
   let lines=p.label.split('\n');
   if(view.s>.36&&ctx.measureText(p.title).width<Math.min(W*.62,240))lines=[p.title];
   const w=Math.ceil(Math.max(...lines.map(s=>ctx.measureText(s).width)))+16,h=lines.length*line+8;
   if(w>W-10||foot<top+h)continue;
   const cx=Math.round(x-w/2),cy=Math.round(y-h/2);
   // Prefer labels over their own pin, then check nearby clear positions.
   const tries=[];
   for(let d of [12,26,44,66]){
    if(small&&d>26&&!m.active)break;
    tries.push([cx,y-d-h],[cx,y+d],[x+d,cy],[x-d-w,cy]);
    for(const dx of [0.26,0.5,0.64]){
     let shift=Math.round(w*dx);
     tries.push([cx-shift,y-d-h],[cx+shift,y-d-h],[cx-shift,y+d],[cx+shift,y+d])
    }
   }
   for(let [l,t] of tries){
    l=clamp(l,5,W-5-w);
    if(t<top||t+h>foot)continue;
    const b=rect(l,t,w,h);
    if(used.some(r=>crosses(b,r)))continue;
    const ax=clamp(x,b.l+4,b.r-4),ay=clamp(y,b.t+4,b.b-4);
    if(Math.hypot(ax-x,ay-y)>85)continue;
    // Keep connector lines out of earlier labels and other symbols.
    let clear=true;
    for(let k=.12;k<1&&clear;k+=.12){
     const u=x+(ax-x)*k,v=y+(ay-y)*k;
     if(used.some(r=>contains(r,u,v)&&!contains(r,x,y)))clear=false
    }
    if(!clear)continue;
    m.box=b;m.lines=lines;m.ax=ax;m.ay=ay;used.push(b);
    for(let k=.25;k<1;k+=.25)used.push(rect(x+(ax-x)*k-1,y+(ay-y)*k-1,2,2));
    break
   }
  }
  return marks
 }
 function drawPlaces(){
  if(!$('labels').checked){placeHits=[];return}
  const px=W<600||view.s<.135?12:13;
  ctx.save();ctx.font='700 '+px+'px Manrope,Arial,sans-serif';ctx.textBaseline='middle';ctx.textAlign='center';
  const key=[W,H,view.x,view.z,view.s,focusedPlace?.id,follow,...hits.flatMap(h=>[h.x,h.y,h.w])].join('/');
  if(key!==placeLayout){layoutBoxes=planLabels(px);placeLayout=key}
  placeHits=layoutBoxes;
  for(const {x,y,box,ax,ay} of placeHits)if(box){
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(ax,ay);
   ctx.strokeStyle='#21151bca';ctx.lineWidth=3;ctx.stroke();
   ctx.strokeStyle='#ffdc96';ctx.lineWidth=1.35;ctx.stroke()
  }
  for(const m of placeHits){
   const {x,y,box:b,lines,active}=m;
   if(!m.covered){
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);
    const r=active?6:4;
    ctx.fillStyle=active?'#fff5cd':'#ffce78';ctx.lineWidth=2;ctx.strokeStyle='#341920';
    ctx.fillRect(-r,-r,r*2,r*2);ctx.strokeRect(-r,-r,r*2,r*2);ctx.restore()
   }
   if(!b)continue;
   const w=b.r-b.l,h=b.b-b.t;
   ctx.beginPath();if(ctx.roundRect)ctx.roundRect(b.l,b.t,w,h,6);else ctx.rect(b.l,b.t,w,h);
   ctx.fillStyle=active?'#751b30':'#1a1117ef';ctx.fill();
   ctx.strokeStyle=active?'#ffde97':'#eec584aa';ctx.lineWidth=active?1.7:1;ctx.stroke();
   ctx.fillStyle=active?'#fff9e8':'#ffe6b4';
   lines.forEach((s,i)=>ctx.fillText(s,b.l+w/2,b.t+4+(i+.5)*(px+2)))
  }
  ctx.restore()
 }
 function pickPlace(x,y){
  if(!$('labels').checked)return null;
  let found=placeHits.find(m=>m.box&&contains(m.box,x,y));
  if(found)return found.p;
  let best=16;
  for(const m of placeHits){
   if(m.covered)continue;
   const d=Math.hypot(m.x-x,m.y-y);
   if(d<best){best=d;found=m}
  }
  return found?.p
 }
 if(document.fonts)document.fonts.ready.then(()=>{placeLayout='';invalidate()});


 function draw(now){
  frame=0;if(!W||!H)return;
  let target=people.find(p=>p.n===follow);
  if(target){const v=pos(target,now);pan(v.x,v.z)}
  ctx.clearRect(0,0,W,H);ctx.save();clipTerrain();const msg=ground();ctx.restore();
  $('message').hidden=!msg;if(msg&&$('message').textContent!==msg)$('message').textContent=msg;
  if(focusedPlace?.rental){
   const p=focusedPlace,x=sx(p.x0-.5),y=sz(p.z0-.5),w=sx(p.x1+.5)-x,h=sz(p.z1+.5)-y;
   ctx.save();ctx.fillStyle='#be1a4329';ctx.fillRect(x,y,w,h);
   ctx.strokeStyle='#ffdf86';ctx.lineWidth=2;ctx.strokeRect(x,y,w,h);ctx.restore()
  }
  hits=[];pin(place,now,true);for(const p of people)if(p!==target)pin(p,now,false);
  if(target)pin(target,now,false);
  drawPlaces();
  $('coords').textContent=coords(view.x,view.z);
  let d=[1,2,5,10,20,50,100,200,500,1000,2000].find(x=>x*view.s>=65)||2000;
  $('scale').textContent=d+' бл.';$('scale').style.width=Math.round(d*view.s)+'px';
 }
 function select(n){let p=people.find(p=>p.n===n);follow=p?n:'';
  $('following').hidden=!p;$('following').textContent=p?'В центре · '+n+'　×':'';
  if(p){closePlace();showPanel(false);view.s=Math.max(1.5,view.s);pan(p.x,p.z);$('following').setAttribute('aria-label','Перестать следовать за '+p.n)}
  renderList();invalidate()
 }
 function home(){closePlace();wanted='';select('');view={...place,s:1};invalidate()}
 function stop(){closePlace();if(follow)select('');wanted=''}
 function renderList(){
  if(!withPlayers)return;
  let q=$('nickname').value.trim().toLowerCase(),visible=people.filter(p=>p.n.toLowerCase().includes(q));
  let id=JSON.stringify([q,online,errors>0||missed,errors>=2,follow,visible.map(p=>[p.n,p.x,p.z])]);if(lastList===id)return;lastList=id;
  let box=$('list'),old=box.scrollTop,focused=document.activeElement&&document.activeElement.getAttribute('data-nick');
  $('liveTotal').textContent=$('count').textContent=online?String(people.length):'—';let frag=document.createDocumentFragment();
  if(!visible.length){let p=document.createElement('p');p.textContent=!online?(errors||missed?(errors>=2?'Нет связи с сервером игроков. Повторим подключение автоматически.':'Восстанавливаем связь с игроками…'):'Загружаем позиции игроков…'):q?'Игрок с таким ником сейчас не виден в городе.':'Сейчас в городе нет видимых игроков.';frag.append(p)}
  for(let p of visible){
   let b=document.createElement('button');b.className='player'+(follow===p.n?' active':'');
   b.dataset.nick=p.n;b.setAttribute('aria-pressed',String(follow===p.n));
   let s=document.createElement('span'),sm=document.createElement('small');s.textContent=p.n;
   sm.textContent=coords(p.x,p.z);s.append(sm);b.append(s);
   b.onclick=()=>{wanted='';select(follow===p.n?'':p.n)};frag.append(b)
  }
  box.textContent='';box.appendChild(frag);box.scrollTop=old;
  if(focused){const el=Array.from(box.children).find(b=>b.dataset.nick===focused);if(el)el.focus({preventScroll:true})}
 }
 function find(){
  let q=$('nickname').value.trim().toLowerCase();if(!q)return;
  let matches=people.filter(p=>p.n.toLowerCase().includes(q)),p=matches.find(p=>p.n.toLowerCase()===q)||(matches.length===1&&matches[0]);
  if(p){wanted='';select(p.n);$('nickname').blur()}else if(nickOK(q)){stop();wanted=q}
 }
 if(withPlayers){
 $('search').onsubmit=e=>{e.preventDefault();find()};
 $('nickname').oninput=()=>{wanted='';renderList()};$('following').onclick=stop;
 $('spawn').onclick=home;
 }
 $('home').onclick=home;
 function zoom(f,x=W*.5,y=H*.5){if(overviewMode)closePlace();if(focusedPlace&&(x!==W*.5||y!==H*.5))closePlace();let [px,pz]=world(x,y);view.s=clamp(view.s*f,.03125,9);
  if(!follow)pan(px-(x-W/2)/view.s,pz-(y-H/2)/view.s);invalidate()}
 $('plus').onclick=()=>zoom(2);$('minus').onclick=()=>zoom(.5);
 c.onwheel=e=>{e.preventDefault();zoom(Math.pow(2,-Math.sign(e.deltaY)/3),e.offsetX,e.offsetY)};
 let pointers=new Map(),drag;
 const center=()=>{let [a,b]=pointers.values();return b?[(a[0]+b[0])/2,(a[1]+b[1])/2,Math.hypot(a[0]-b[0],a[1]-b[1])]:[...a,0]};
 c.onpointerdown=e=>{if(e.button!==0)return;if(c.setPointerCapture)c.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.offsetX,e.offsetY]);drag={last:center(),moved:pointers.size>1,origin:[e.offsetX,e.offsetY]}};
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
   else{const point=pickPlace(x,y);if(point)openPlace(point);else{stop();pan(...world(x,y));invalidate()}}
  }drag=null
 };
 c.onkeydown=e=>{
  const k=e.key,delta=80/view.s;if(k==='Home')home();else if(k==='Escape')stop();
  else if(['+','=','-'].includes(k))zoom(k==='-'?.5:2);
  else if(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(k)){
   stop();pan(view.x+(k==='ArrowRight'?delta:k==='ArrowLeft'?-delta:0),view.z+(k==='ArrowDown'?delta:k==='ArrowUp'?-delta:0));invalidate()
  }else return;e.preventDefault()
 };
 // The terrain and player feeds must recover independently. No persistent player cache.
 async function request(url,limit,local=false,controller=null){
  const ctrl=controller||(typeof AbortController==='function'?new AbortController():null);
  let timer;
  const deadline=new Promise((_,fail)=>{
   timer=setTimeout(()=>{fail(Error('timeout'));if(ctrl)ctrl.abort()},limit)
  });
  const opts={cache:local?'default':'no-store',credentials:'omit',referrerPolicy:'no-referrer'};
  if(ctrl)opts.signal=ctrl.signal;
  try{
   return await Promise.race([deadline,fetch(url,opts).then(r=>{
    if(!r.ok)throw Error('HTTP '+r.status);
    return r.json()
   })])
  }finally{clearTimeout(timer)}
 }
 let atlasTimer=0,liveTimer=0,atlasTries=0,checkAfter=0,missed=false;
 let lastRev=-1,livePending=false;
 function state(ok){
  online=ok;
  if(!ok){
   people=[];
   if(follow&&!wanted)wanted=follow.toLowerCase();
   follow='';$('following').hidden=true
  }
  renderList();invalidate()
 }
 function status(backup,center){
  const fresh=center&&ready&&!atlasTries;
  const text=!withPlayers?(fresh&&!backup?'В эфире':backup?'Копия карты':atlasTries?'Нет связи':'Подключение'):online?(fresh&&!backup?'В эфире':fresh?'Часть карты из копии':backup?'Копия · игроки в сети':'Игроки в сети'):
   errors||missed?(backup?'Копия карты':'Нет связи'):'Подключение';
  const label=$('state');
  if(label.textContent!==text)label.textContent=text;
  label.className=(withPlayers?online:fresh)?'live':'';
  const info=(!withPlayers?'':online?(source.live===ALTERNATE?'Позиции игроков поступают напрямую с Survival. ':'Позиции игроков обновляются через основной адрес. '):'Позиции игроков пока недоступны. ')+
   (backup?'Для части улиц используется копия карты.':fresh?'Улицы загружены из Dynmap.':'Улицы загружаются.');
  if(label.title!==info)label.title=info;
  $('retry').hidden=!(errors||atlasTries||missed||backup||failedPack.size);
  $('retry').disabled=livePending&&working;
 }
 function queueAtlas(wait){
  clearTimeout(atlasTimer);
  if(!document.hidden)atlasTimer=setTimeout(refreshAtlas,wait)
 }
 async function refreshAtlas(){
  if(working||document.hidden)return;
  working=true;clearTimeout(atlasTimer);checkAfter=Date.now()+(prefer('atlas')===API?8000:25000);
  try{
   const a=await feed('atlas',18000);
   catalog=a.tiles;ready=true;rev=a.rev;atlasTries=0;
  }catch{
   atlasTries++;useBackup=true;
   checkAfter=Date.now()+Math.min(45000,4000*2**Math.min(4,atlasTries-1))
  }finally{
   working=false;invalidate();
   queueAtlas(atlasTries?Math.max(500,checkAfter-Date.now()):90000)
  }
 }
 function queueLive(wait){
  clearTimeout(liveTimer);
  if(!document.hidden)liveTimer=setTimeout(refresh,wait)
 }
 async function refresh(){
  if(!withPlayers||livePending||document.hidden)return;
  livePending=true;clearTimeout(liveTimer);
  try{
   const a=await feed('live',12500);
   if(document.hidden)return;
   if(!a||!a.online||!Array.isArray(a.players))throw Error('offline');
   lastRev=a.rev;
   if((!ready||atlasTries||source.live===source.atlas&&lastRev!==rev)&&Date.now()>=checkAfter)refreshAtlas();
   const now=performance.now(),old=new Map(people.map(p=>[p.n,p]));
   people=a.players.filter(p=>p&&nickOK(p.n)&&Number.isFinite(p.x)&&Number.isFinite(p.z)).map(p=>{
    const prev=old.get(p.n);
    if(prev&&Math.hypot(prev.x-p.x,prev.z-p.z)<64&&(prev.x!==p.x||prev.z!==p.z)&&
        !(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)){
     p.from=pos(prev,now);p.start=now
    }return p
   }).sort((a,b)=>a.n.localeCompare(b.n));
   last=Date.now();errors=0;missed=false;state(true);
   if(follow&&!people.some(p=>p.n===follow))select('');
   if(wanted){
    const target=people.find(p=>p.n.toLowerCase()===wanted);
    if(target){wanted='';select(target.n)}
   }
  }catch{
   errors++;if(!ready)useBackup=true;
   if(Date.now()-last>7000)state(false);else invalidate()
  }finally{
   livePending=false;queueLive(errors?Math.min(20000,2500*2**Math.min(errors-1,3)):2000);invalidate()
  }
 }
 function reconnect(){
  if(document.hidden)return;
  if(online&&Date.now()-last>10000){missed=true;state(false)}
  for(const entry of mem.values())if(entry.retry)entry.retry=0;
  failedPack.clear();tileFailures=0;
  if(!ready||atlasTries||source.live===source.atlas&&lastRev!==rev||backupDrawn)refreshAtlas();
  else queueAtlas(90000);
  refresh();resize();invalidate()
 }
 $('retry').onclick=()=>{
  if(ALTERNATE){
   if(!online) picked('live',prefer('live')===API?ALTERNATE:API);
   if(backupDrawn||atlasTries){
    const target=prefer('atlas')===API?ALTERNATE:API;
    picked('atlas',target);picked('tiles',target)
   }
  }
  reconnect()
 };
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)reconnect();
  else{clearTimeout(liveTimer);clearTimeout(atlasTimer)}
 });
 window.addEventListener('online',reconnect);
 window.addEventListener('pageshow',e=>{if(e.persisted)reconnect()});
 window.addEventListener('offline',()=>{missed=true;useBackup=true;state(false)});
 setInterval(()=>{
  if(!document.hidden&&online&&Date.now()-last>11000){missed=true;state(false)}
 },2000);

 function readLink(){
  const house=houses.get(new URLSearchParams(location.hash.slice(1)).get('rent'));
  if(house){openPlace(house);return}
  const requested=placeById.get(new URLSearchParams(location.hash.slice(1)).get('place'));
  if(requested){openPlace(requested);return}
  if(location.hash==='#all'){overview('all');return}
  if(!withPlayers){overview('center');return}
  let start='';
  try{
   const hint=JSON.parse(sessionStorage.getItem('ml:jump'));
   sessionStorage.removeItem('ml:jump');
   if(hint?.until>Date.now())start=hint.name
  }catch{}
  showPanel(false);
  if(nickOK(start)){
   closePlace();showPanel(false);$('nickname').value=start;wanted=start.toLowerCase();select('');
   if(people.some(p=>p.n.toLowerCase()===wanted))find()
  }else{$('nickname').value='';overview('center')}
 }
 addEventListener('hashchange',readLink);
 if(typeof ResizeObserver==='function')new ResizeObserver(resize).observe(c);
 window.addEventListener('resize',resize);
 window.addEventListener('orientationchange',()=>setTimeout(resize,250));
 resize();readLink();refreshAtlas();refresh()
})();
