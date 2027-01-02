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
  [1,'Зал народов',1093,242,'Здание с большим куполом к востоку от Главной площади.'],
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
  [18,'Главная площадь',341,242,'Площадь перед Залом народов. В центре выложен мальтийский крест, по обе стороны от него бьют фонтаны.'],
  [19,'Имперский Колизей\n· PvP ·',1514,1734,'Арена для PvP-боёв в форме Колизея, к западу от аэропорта.'],
  [20,'Артиллерия · PvP',1910,2724,'Площадка для артиллерийских боёв между игроками за южной стеной.'],
  [21,'Артиллерийский\nполигон',2472,2174,'Стрельбище к югу от аэропорта. Артиллеристы поражают мишени и зарабатывают лиры.'],
  [22,'Аэропорт Лука',2190,1766,'Аэропорт на юго-востоке города. Ориентир с воздуха — пересекающиеся взлётные полосы.'],
  [23,'Квартал Виктория',1920,1064,'Восточный район между Имперской ареной и аэропортом.'],
  [24,'Центральный\nрайон',-422,-760,'Центральные кварталы между деловым центром Слимы и площадью Солнца.'],
  [25,'Лес Мизеб',3080,-2578,'Северо-восточный лес за военно-морским портом. По преданиям, здесь обитают Эль Сильбон и другие мистические существа.'],
  [26,'Портал JoJo\nВыживание',1155,-654,'От маяка на /spawn иди к световому перекрестию X 1109, Z −687. Встань лицом к «Дуэли стендов». Пройди 46 блоков прямо, поверни направо и пройди ещё 33. Портал на MaltaSurv находится на Y 75.'],
  [27,'Мальтийский музей',270,1527,'Музей с круглым куполом к северу от музейного порта «Титаник».'],
  [28,'Пик Сан-Микеле',2970,-1494,'Снежная вершина на востоке Мальты. У западного подножия раскинулись сады Петергофа.'],
  [29,'Собор Святого\nПетра',1625,-1128,'Собор с большим круглым куполом к востоку от Зимнего дворца.'],
  [30,'Петергоф',2320,-1129,'Дворцово-парковый ансамбль у подножия пика Сан-Микеле. По обе стороны дворца разбиты сады с фонтанами.'],
  [31,'Замок\nНойшванштайн',740,-3087,'Замок на северном острове между вулканом Мелькарт и островом Святого Павла.'],
  [32,'Парк Верности',2424,-678,'В память о любимом псе императора Мальты. От огромного дерева парк тянется к обсерватории у подножия горы.'],
  [33,'Старая Мальта',2747,-235,'Первая деревня сервера. Отсюда началась история Malta Land.'],
  [34,'Храм Света',1093,800,'К югу от Зала народов перед храмом раскинулась Площадь Света с большим мальтийским крестом.'],
  [35,'Поля Бускетта',2945,1043,'Сельскохозяйственные поля к востоку от квартала Виктория. Дороги между участками ведут на юг к гарнизону.'],
  [36,'Императорский\nгарнизон',2894,2773,'Воинская часть на юго-востоке Мальты. Рядом с плацем расположены полигоны и парк боевых машин.'],
  [37,'Музейный порт\n«Титаник»',-427,2078,'Порт в память о лайнере «Титаник» и его последнем рейсе. Причалы находятся к западу от вокзала.']
 ].map(([id,label,x,z,info])=>({id,label,title:label.replace('\n',' ').replace('· PvP ·','· PvP'),x,z,info}));
 const placeById=new Map(places.map(p=>[String(p.id),p]));
 const houses=new Map((window.MaltaAddresses||[]).map(([id,street,x,y,z,side,x0,z0,x1,z1])=>{
  const label='Дом '+id,address=id.startsWith('P')?'ул. '+street+', '+Number(id.slice(2)):'Валлетта, квартал '+id[0];
  return [id,{id,label,title:label,x,y,z,info:address+' · Табличка аренды',rental:true,x0,z0,x1,z1}]
 }));
 const views=new Map((window.MaltaViews||[]).filter(s=>s.place).map(s=>[s.place,s]));
 const photoButton=$('placePhoto'),photoDialog=$('photoDialog'),photoSlot=$('photoSlot');
 function setPlacePhoto(scene){
  photoSlot.replaceChildren();
  photoButton.hidden=!scene;
  $('placeCard').classList.toggle('has-photo',!!scene);
  if(!scene)return;
  const image=new Image();
  image.alt=scene.alt;
  image.decoding='async';
  photoButton.setAttribute('aria-label','Увеличить фото — '+scene.title);
  image.onerror=()=>{
   if(!photoSlot.contains(image))return;
   setPlacePhoto(null);
   placeLayout='';invalidate()
  };
  photoSlot.append(image);
  image.src=scene.src||'/city'+scene.id+'.webp'
 }
 photoButton.onclick=()=>{
  const scene=views.get(focusedPlace?.id),image=photoSlot.firstElementChild;
  if(!scene||!image)return;
  $('photoHeading').textContent=scene.title;
  $('photoGallery').href='/#gallery/'+scene.slug;
  $('photoStage').replaceChildren(image.cloneNode());
  photoDialog.showModal()
 };
 $('photoClose').onclick=()=>photoDialog.close();
 photoDialog.onclick=e=>{if(e.target===photoDialog||e.target===$('photoStage'))photoDialog.close()};
 photoDialog.onclose=()=>{if(!photoDialog.open)$('photoStage').replaceChildren()};
 const rentalLink=document.createElement('a');
 rentalLink.style.cssText='color:var(--gold);font-size:.875rem;display:block;font-weight:700;margin-top:4px';
 $('placeCard').append(rentalLink);
 let focusedPlace=null,placeHits=[],overviewMode='',placeLayout='',layoutBoxes=[];
 const aliases={26:'джоджо джо джо джордж survival выживание стенды портал',5:'лайнеры пассажирские суда',6:'итальянский ренессанс',7:'готика',11:'бизнес центр деловой район',14:'военный флот вмф подлодки',15:'атомная станция',17:'железная дорога ж д',19:'пвп арена',21:'мишени профессия артиллерист заработок',25:'мистика эль сильбон',
  18:'парадная площадь великого магистра',
  27:'музей мальты',
  28:'гора горы снег снежная гора сан микеле',
  29:'св петра петр',
  30:'петерхоф',
  31:'нойшванштеин neuschwanstein',
  32:'пёс пса псу собака собаки собачий верный друг огромное дерево обсерватория',
  33:'старая деревня истоки начало',
  35:'сельское хозяйство сельхозполя ферма угодья посевы',
  36:'военная база вч техника танки автопарк',
  37:'титаника titanic музей корабль'
 };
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
   q.split(' ').every(word=>searchKey(p.title+' '+p.info+' '+(views.get(p.id)?.title||'')+' '+p.id+' '+(aliases[p.id]||'')).includes(word))));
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
   txt.append(sub);b.append(i,txt);
   if(views.has(p.id))b.append($('cameraMark').content.cloneNode(true));
   b.onclick=e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();openPlace(p)};list.append(b)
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
   if(photoDialog.open)photoDialog.close();
   setPlacePhoto(null);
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
  setPlacePhoto(views.get(p.id));
  $('placeCard').hidden=false;$('placeCard').scrollTop=0;markRow();
  if(!$('placesList').querySelector('[aria-current=true]')){$('placeQuery').value='';renderPlaces()}
  const row=$('placesList').querySelector('[aria-current=true]');
  row?.scrollIntoView?.({block:'nearest'});
  view.s=p.id===26?Math.min(3,W/180):p.rental?clamp(Math.min(W,H)/142,1.6,4.2):clamp(Math.min(W,H)/640,.45,1.15);pan(p.x,p.z);
  fragment((p.rental?'#rent=':'#place=')+p.id);invalidate()
 }
 const xs=places.map(p=>p.x),zs=places.map(p=>p.z);
 const west=Math.min(...xs),east=Math.max(...xs),north=Math.min(...zs),south=Math.max(...zs);
 function fitArea(){
  if(!W||!H||!overviewMode)return;
  if(overviewMode==='all'){
   // Reserve room for the northern island, southern parade ground and map controls.
   const top=W<700?Math.min(110,H*.28):58,bottom=62;
   view.s=clamp(Math.min((W-108)/(east-west),(H-top-bottom)/(south-north)),.03125,.32);
   pan((west+east)/2+Math.min(25,W*.06)/view.s,(north+south)/2+(bottom-top)/2/view.s)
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
 const priority=[26,1,2,3,18,10,31,36,5,11,12,13,14,25,15,20,7,9,24,8,6,4,22,17,19,21,29,34,23,16];
 const ordered=priority.map(id=>placeById.get(String(id))).concat(places.filter(p=>!priority.includes(p.id)));
 const toolsPanel=document.querySelector('#area .tools'),transitPanel=$('transitBar');
 function planLabels(px){
  const small=W<600,active=focusedPlace;
  const offset=active?Math.min(H/2-5,$('placeCard').offsetHeight+(small||H<500?54:68)):52;
  const foot=H-offset,top=6,space=[
   rect(toolsPanel.offsetLeft-3,0,W-toolsPanel.offsetLeft+3,toolsPanel.offsetTop+toolsPanel.offsetHeight+3),
   ...(follow?[rect(W/2-140,0,280,64)]:[rect(0,0,transitPanel.offsetLeft+transitPanel.offsetWidth+3,transitPanel.offsetTop+transitPanel.offsetHeight+3)])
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
   for(let d of [11,23,36,50,68]){
    if(small&&d>36&&!m.active)break;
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
  if(focusedPlace?.id===26){
   ctx.save();ctx.beginPath();ctx.moveTo(sx(1093),sz(-687));
   for(const [x,z] of [[1109,-687],[1155,-687],[1155,-654]])ctx.lineTo(sx(x),sz(z));
   ctx.lineWidth=6;ctx.strokeStyle='#241635';ctx.stroke();ctx.lineWidth=3;ctx.strokeStyle='#ffe67e';ctx.setLineDash([6,3]);ctx.stroke();
   ctx.fillStyle='#ffe67e';ctx.beginPath();ctx.arc(sx(1093),sz(-687),5,0,Math.PI*2);ctx.fill();ctx.restore()
  }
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


// Public passenger information only. No player tracking or private data.
 const services={"11":{"color":"#e38689","stops":[["Зимний дворец",1098,-895],["Дворцовый сад",611,-896],["Западная аллея",88,-896],["Центральный квартал",-392,-1030],["Северные ворота",-180,-1197],["Деловой центр",24,-1410],["Слима · восток",207,-1761],["Причал Слимы",-78,-1912],["Офисный квартал",-158,-1670],["Деловой центр · юг",12,-1400],["Северные ворота · запад",-189,-1224],["Центральный квартал · юг",-421,-1023],["Центральный бульвар · юг",-431,-674],["Север площади Солнца",-350,-255],["Проспект Великого магистра",343,-254],["Центр · спавн",1105,-431],["Министерства",1507,-694]],"path":[[1099.5,-883.5],[855.0,-883.5],[610.5,-883.5],[236.5,-883.5],[210.5,-882.7],[142.5,-882.7],[117.5,-883.5],[91.5,-883.5],[-151.5,-883.5],[-394.5,-883.5],[-395.91,-883.64],[-397.23,-884.05],[-398.41,-884.7],[-399.45,-885.55],[-400.31,-886.59],[-400.95,-887.77],[-401.36,-889.09],[-401.5,-890.5],[-401.5,-1029.5],[-401.5,-1197.5],[-401.36,-1198.91],[-400.95,-1200.22],[-400.31,-1201.41],[-399.45,-1202.45],[-398.41,-1203.31],[-397.23,-1203.95],[-395.91,-1204.36],[-394.5,-1204.5],[-179.5,-1204.5],[7.5,-1204.5],[9.01,-1204.59],[10.46,-1204.87],[11.84,-1205.31],[13.14,-1205.91],[14.36,-1206.65],[15.47,-1207.53],[16.47,-1208.53],[17.35,-1209.64],[18.09,-1210.86],[18.69,-1212.16],[19.13,-1213.55],[19.41,-1214.99],[19.5,-1216.5],[19.5,-1219.5],[19.5,-1223.5],[19.5,-1411.5],[19.5,-1577.5],[19.64,-1578.91],[20.05,-1580.22],[20.7,-1581.41],[21.55,-1582.45],[22.59,-1583.31],[23.77,-1583.95],[25.09,-1584.36],[26.5,-1584.5],[188.5,-1584.5],[190.02,-1584.59],[191.48,-1584.84],[192.88,-1585.26],[194.22,-1585.82],[195.47,-1586.52],[196.63,-1587.36],[197.69,-1588.31],[198.64,-1589.37],[199.48,-1590.53],[200.18,-1591.78],[200.74,-1593.12],[201.16,-1594.52],[201.41,-1595.98],[201.5,-1597.5],[201.5,-1760.5],[201.5,-1893.5],[201.41,-1895.02],[201.16,-1896.48],[200.74,-1897.88],[200.18,-1899.22],[199.48,-1900.47],[198.64,-1901.63],[197.69,-1902.69],[196.63,-1903.64],[195.47,-1904.48],[194.22,-1905.18],[192.88,-1905.74],[191.48,-1906.16],[190.02,-1906.41],[188.5,-1906.5],[-77.5,-1906.5],[-139.5,-1906.5],[-141.02,-1906.41],[-142.48,-1906.16],[-143.88,-1905.74],[-145.22,-1905.18],[-146.47,-1904.48],[-147.63,-1903.64],[-148.69,-1902.69],[-149.64,-1901.63],[-150.48,-1900.47],[-151.18,-1899.22],[-151.74,-1897.88],[-152.16,-1896.48],[-152.41,-1895.02],[-152.5,-1893.5],[-152.5,-1669.5],[-152.5,-1598.5],[-152.41,-1596.98],[-152.16,-1595.52],[-151.74,-1594.12],[-151.18,-1592.78],[-150.48,-1591.53],[-149.64,-1590.37],[-148.69,-1589.31],[-147.63,-1588.36],[-146.47,-1587.52],[-145.22,-1586.82],[-143.88,-1586.26],[-142.48,-1585.84],[-141.02,-1585.59],[-139.5,-1585.5],[11.37,-1585.5],[12.75,-1585.34],[14.01,-1584.89],[15.12,-1584.18],[16.05,-1583.25],[16.76,-1582.14],[17.21,-1580.88],[17.37,-1579.5],[17.37,-1545.5],[16.5,-1499.5],[16.5,-1399.5],[16.5,-1223.5],[16.5,-1222.5],[16.34,-1221.12],[15.89,-1219.86],[15.18,-1218.75],[14.25,-1217.82],[13.14,-1217.11],[11.88,-1216.66],[10.5,-1216.5],[-188.5,-1216.5],[-399.5,-1216.5],[-401.02,-1216.42],[-402.5,-1216.18],[-403.93,-1215.79],[-405.28,-1215.25],[-406.57,-1214.59],[-407.77,-1213.8],[-408.88,-1212.89],[-409.89,-1211.88],[-410.8,-1210.77],[-411.59,-1209.57],[-412.25,-1208.28],[-412.79,-1206.92],[-413.18,-1205.5],[-413.42,-1204.03],[-413.5,-1202.5],[-413.5,-1021.5],[-413.5,-673.5],[-413.5,-275.5],[-413.42,-273.98],[-413.18,-272.5],[-412.79,-271.07],[-412.25,-269.72],[-411.59,-268.43],[-410.8,-267.23],[-409.89,-266.12],[-408.88,-265.11],[-407.77,-264.2],[-406.57,-263.41],[-405.28,-262.75],[-403.93,-262.21],[-402.5,-261.82],[-401.02,-261.58],[-399.5,-261.5],[-349.5,-261.5],[-4.0,-261.5],[341.5,-261.5],[740.5,-261.5],[742.03,-261.58],[743.52,-261.81],[744.96,-262.17],[746.34,-262.68],[747.65,-263.31],[748.89,-264.06],[750.04,-264.93],[751.11,-265.89],[752.08,-266.96],[752.94,-268.11],[753.69,-269.35],[754.32,-270.66],[754.83,-272.04],[755.2,-273.48],[755.42,-274.97],[755.5,-276.5],[755.5,-430.5],[755.64,-431.91],[756.05,-433.23],[756.7,-434.41],[757.55,-435.45],[758.59,-436.31],[759.77,-436.95],[761.09,-437.36],[762.5,-437.5],[1104.5,-437.5],[1487.5,-437.5],[1488.98,-437.61],[1490.39,-437.92],[1491.72,-438.43],[1492.94,-439.11],[1494.06,-439.95],[1495.05,-440.94],[1495.89,-442.06],[1496.57,-443.28],[1497.08,-444.61],[1497.39,-446.02],[1497.5,-447.5],[1497.5,-693.5],[1497.5,-869.5],[1497.42,-871.02],[1497.18,-872.5],[1496.79,-873.92],[1496.25,-875.28],[1495.59,-876.57],[1494.8,-877.77],[1493.89,-878.88],[1492.88,-879.89],[1491.77,-880.8],[1490.57,-881.59],[1489.28,-882.25],[1487.92,-882.79],[1486.5,-883.18],[1485.03,-883.42],[1483.5,-883.5]]},"22":{"color":"#7aaafa","stops":[["Западные аркады",-793,-254],["Центральный бульвар",-395,-674],["Соборная улица",-481,-897],["Биргу",-1388,-686],["Пассажирская набережная",-1775,-485],["Порт Ла-Валетт",-1695,-245],["Океанские лайнеры",-1697,52],["Мдина",-1695,321],["Южная Мдина",-1310,563],["Валлетта",-942,406],["Кольцевая",-940,43]],"path":[[-792.5,-261.5],[-415.5,-261.5],[-413.98,-261.58],[-412.5,-261.82],[-411.07,-262.21],[-409.72,-262.75],[-408.43,-263.41],[-407.23,-264.2],[-406.12,-265.11],[-405.11,-266.12],[-404.2,-267.23],[-403.41,-268.43],[-402.75,-269.72],[-402.21,-271.07],[-401.82,-272.5],[-401.58,-273.98],[-401.5,-275.5],[-401.5,-673.5],[-401.5,-869.5],[-401.58,-871.02],[-401.82,-872.5],[-402.21,-873.92],[-402.75,-875.28],[-403.41,-876.57],[-404.2,-877.77],[-405.11,-878.88],[-406.12,-879.89],[-407.23,-880.8],[-408.43,-881.59],[-409.72,-882.25],[-411.07,-882.79],[-412.5,-883.18],[-413.98,-883.42],[-415.5,-883.5],[-481.5,-883.5],[-950.5,-883.5],[-952.02,-883.41],[-953.48,-883.16],[-954.88,-882.74],[-956.22,-882.18],[-957.47,-881.48],[-958.63,-880.64],[-959.69,-879.69],[-960.64,-878.63],[-961.48,-877.47],[-962.18,-876.22],[-962.74,-874.88],[-963.16,-873.48],[-963.41,-872.02],[-963.5,-870.5],[-963.5,-687.5],[-963.64,-686.09],[-964.05,-684.77],[-964.7,-683.59],[-965.55,-682.55],[-966.59,-681.7],[-967.77,-681.05],[-969.09,-680.64],[-970.5,-680.5],[-1387.5,-680.5],[-1758.5,-680.5],[-1760.01,-680.41],[-1761.45,-680.13],[-1762.84,-679.69],[-1764.14,-679.09],[-1765.36,-678.35],[-1766.47,-677.47],[-1767.47,-676.47],[-1768.35,-675.36],[-1769.09,-674.14],[-1769.69,-672.84],[-1770.13,-671.46],[-1770.41,-670.0],[-1770.5,-668.5],[-1770.5,-484.5],[-1770.5,-391.5],[-1770.41,-390.0],[-1770.13,-388.55],[-1769.69,-387.16],[-1769.09,-385.86],[-1768.35,-384.64],[-1767.47,-383.53],[-1766.47,-382.53],[-1765.36,-381.65],[-1764.14,-380.91],[-1762.84,-380.31],[-1761.45,-379.87],[-1760.01,-379.59],[-1758.5,-379.5],[-1697.5,-379.5],[-1696.09,-379.36],[-1694.78,-378.95],[-1693.59,-378.31],[-1692.55,-377.45],[-1691.69,-376.41],[-1691.05,-375.23],[-1690.64,-373.91],[-1690.5,-372.5],[-1690.5,-245.5],[-1690.5,53.5],[-1690.5,325.5],[-1690.5,547.5],[-1690.41,549.0],[-1690.13,550.46],[-1689.69,551.84],[-1689.09,553.14],[-1688.35,554.36],[-1687.47,555.47],[-1686.47,556.47],[-1685.36,557.35],[-1684.14,558.09],[-1682.84,558.69],[-1681.45,559.13],[-1680.01,559.41],[-1678.5,559.5],[-1309.5,559.5],[-963.5,559.5],[-962.0,559.41],[-960.54,559.13],[-959.16,558.69],[-957.86,558.09],[-956.64,557.35],[-955.53,556.47],[-954.53,555.47],[-953.65,554.36],[-952.91,553.14],[-952.31,551.84],[-951.87,550.46],[-951.59,549.0],[-951.5,547.5],[-951.5,406.5],[-951.5,41.5],[-951.5,-254.5],[-951.36,-255.91],[-950.95,-257.23],[-950.3,-258.41],[-949.45,-259.45],[-948.41,-260.31],[-947.23,-260.95],[-945.91,-261.36],[-944.5,-261.5]]},"33":{"color":"#9ad982","stops":[["Западные аркады",-793,-254],["Север площади Солнца",-350,-255],["Магистраль Солнца",-112,24],["Площадь Солнца · запад",-159,222],["Западный луч",-795,222],["Валлетта · въезд",-971,449],["Валлетта · север",-973,777],["Валлетта · рынок",-1302,1153],["Морская улица",-1697,1292],["Южные сады",-1384,1620],["Валлетта · дома",-945,873],["Валлетта",-942,406],["Кольцевая",-940,43]],"path":[[-792.5,-261.5],[-349.5,-261.5],[-229.5,-261.5],[-228.09,-261.36],[-226.78,-260.95],[-225.59,-260.31],[-224.55,-259.45],[-223.69,-258.41],[-223.05,-257.23],[-222.64,-255.91],[-222.5,-254.5],[-222.5,-238.5],[-222.41,-237.0],[-222.13,-235.54],[-221.69,-234.16],[-221.09,-232.86],[-220.35,-231.64],[-219.47,-230.53],[-218.47,-229.53],[-217.36,-228.65],[-216.14,-227.91],[-214.84,-227.31],[-213.46,-226.87],[-212.0,-226.59],[-210.5,-226.5],[-113.5,-226.5],[-112.09,-226.36],[-110.78,-225.95],[-109.59,-225.31],[-108.55,-224.45],[-107.69,-223.41],[-107.05,-222.22],[-106.64,-220.91],[-106.5,-219.5],[-106.5,24.5],[-106.5,224.5],[-106.64,225.91],[-107.05,227.22],[-107.69,228.41],[-108.55,229.45],[-109.59,230.31],[-110.78,230.95],[-112.09,231.36],[-113.5,231.5],[-158.5,231.5],[-278.76,231.5],[-280.23,231.39],[-281.65,231.07],[-282.98,230.57],[-284.22,229.88],[-285.34,229.03],[-286.33,228.03],[-287.18,226.9],[-287.86,225.64],[-288.36,224.28],[-288.67,222.84],[-289.24,218.59],[-289.89,214.37],[-290.63,210.16],[-291.48,205.98],[-292.42,201.81],[-293.46,197.68],[-294.61,193.56],[-295.85,189.47],[-297.18,185.42],[-298.62,181.4],[-300.15,177.41],[-301.77,173.46],[-303.49,169.55],[-305.3,165.69],[-307.2,161.87],[-309.19,158.09],[-311.27,154.36],[-313.44,150.68],[-315.7,147.06],[-318.04,143.49],[-320.47,139.98],[-322.98,136.53],[-325.57,133.13],[-328.25,129.8],[-331.0,126.54],[-333.83,123.34],[-336.73,120.21],[-339.71,117.15],[-342.76,114.16],[-345.88,111.25],[-349.06,108.41],[-352.32,105.64],[-355.64,102.96],[-359.02,100.36],[-362.47,97.83],[-365.97,95.39],[-369.53,93.04],[-373.15,90.77],[-376.82,88.59],[-380.54,86.49],[-384.31,84.48],[-388.12,82.57],[-391.99,80.75],[-395.89,79.02],[-399.83,77.38],[-403.81,75.84],[-407.83,74.39],[-411.88,73.04],[-415.96,71.78],[-420.07,70.63],[-424.21,69.57],[-428.37,68.61],[-432.55,67.75],[-436.75,66.99],[-440.97,66.33],[-445.2,65.77],[-449.45,65.31],[-453.7,64.96],[-457.96,64.7],[-462.23,64.55],[-466.5,64.5],[-470.77,64.55],[-475.04,64.7],[-479.3,64.96],[-483.55,65.31],[-487.8,65.77],[-492.03,66.33],[-496.25,66.99],[-500.45,67.75],[-504.63,68.61],[-508.79,69.57],[-512.93,70.63],[-517.04,71.78],[-521.12,73.04],[-525.17,74.39],[-529.19,75.84],[-533.17,77.38],[-537.11,79.02],[-541.01,80.75],[-544.88,82.57],[-548.69,84.48],[-552.46,86.49],[-556.18,88.59],[-559.85,90.77],[-563.47,93.04],[-567.03,95.39],[-570.53,97.83],[-573.98,100.36],[-577.36,102.96],[-580.68,105.64],[-583.93,108.41],[-587.12,111.25],[-590.24,114.16],[-593.29,117.15],[-596.27,120.21],[-599.17,123.34],[-602.0,126.54],[-604.75,129.8],[-607.43,133.13],[-610.02,136.53],[-612.53,139.98],[-614.96,143.49],[-617.3,147.06],[-619.56,150.68],[-621.73,154.36],[-623.81,158.09],[-625.8,161.87],[-627.7,165.69],[-629.51,169.55],[-631.23,173.46],[-632.85,177.41],[-634.38,181.4],[-635.82,185.42],[-637.15,189.47],[-638.39,193.56],[-639.53,197.68],[-640.58,201.81],[-641.52,205.98],[-642.37,210.16],[-643.11,214.37],[-643.76,218.59],[-644.33,222.84],[-644.64,224.28],[-645.14,225.64],[-645.82,226.9],[-646.67,228.03],[-647.66,229.03],[-648.78,229.88],[-650.02,230.57],[-651.35,231.07],[-652.77,231.39],[-654.24,231.5],[-794.5,231.5],[-950.5,231.5],[-952.02,231.59],[-953.48,231.84],[-954.88,232.26],[-956.22,232.82],[-957.47,233.52],[-958.63,234.36],[-959.69,235.31],[-960.64,236.37],[-961.48,237.53],[-962.18,238.78],[-962.74,240.12],[-963.16,241.52],[-963.41,242.98],[-963.5,244.5],[-963.5,449.5],[-963.5,777.5],[-963.5,1150.5],[-963.64,1151.91],[-964.05,1153.22],[-964.7,1154.41],[-965.55,1155.45],[-966.59,1156.31],[-967.77,1156.95],[-969.09,1157.36],[-970.5,1157.5],[-1301.5,1157.5],[-1678.5,1157.5],[-1680.01,1157.59],[-1681.45,1157.87],[-1682.84,1158.31],[-1684.14,1158.91],[-1685.36,1159.65],[-1686.47,1160.53],[-1687.47,1161.53],[-1688.35,1162.64],[-1689.09,1163.86],[-1689.69,1165.16],[-1690.13,1166.55],[-1690.41,1167.99],[-1690.5,1169.5],[-1690.5,1292.5],[-1690.5,1601.5],[-1690.41,1603.02],[-1690.16,1604.48],[-1689.74,1605.88],[-1689.18,1607.22],[-1688.48,1608.47],[-1687.64,1609.63],[-1686.69,1610.69],[-1685.63,1611.64],[-1684.47,1612.48],[-1683.22,1613.18],[-1681.88,1613.74],[-1680.48,1614.16],[-1679.02,1614.41],[-1677.5,1614.5],[-1383.5,1614.5],[-965.5,1614.5],[-963.98,1614.42],[-962.5,1614.18],[-961.08,1613.79],[-959.72,1613.25],[-958.43,1612.59],[-957.23,1611.8],[-956.12,1610.89],[-955.11,1609.88],[-954.2,1608.77],[-953.41,1607.57],[-952.75,1606.28],[-952.21,1604.92],[-951.82,1603.5],[-951.58,1602.03],[-951.5,1600.5],[-951.5,1237.0],[-951.5,873.5],[-951.5,406.5],[-951.5,41.5],[-951.5,-254.5],[-951.36,-255.91],[-950.95,-257.23],[-950.3,-258.41],[-949.45,-259.45],[-948.41,-260.31],[-947.23,-260.95],[-945.91,-261.36],[-944.5,-261.5]]},"44":{"color":"#ffad54","stops":[["Валлетта · рынок",-1302,1153],["Морская улица",-1697,1292],["Южные сады",-1384,1620],["Южный бульвар",-691,1709],["Железнодорожный квартал",-260,1709],["Вокзальный проспект",212,1709],["К вокзалу",364,1915],["Железнодорожный · запад",-326,1675],["Южный бульвар · запад",-761,1681]],"path":[[-1301.5,1157.5],[-1678.5,1157.5],[-1680.01,1157.59],[-1681.45,1157.87],[-1682.84,1158.31],[-1684.14,1158.91],[-1685.36,1159.65],[-1686.47,1160.53],[-1687.47,1161.53],[-1688.35,1162.64],[-1689.09,1163.86],[-1689.69,1165.16],[-1690.13,1166.55],[-1690.41,1167.99],[-1690.5,1169.5],[-1690.5,1292.5],[-1690.5,1601.5],[-1690.41,1603.02],[-1690.16,1604.48],[-1689.74,1605.88],[-1689.18,1607.22],[-1688.48,1608.47],[-1687.64,1609.63],[-1686.69,1610.69],[-1685.63,1611.64],[-1684.47,1612.48],[-1683.22,1613.18],[-1681.88,1613.74],[-1680.48,1614.16],[-1679.02,1614.41],[-1677.5,1614.5],[-1383.5,1614.5],[-970.5,1614.5],[-969.09,1614.64],[-967.77,1615.05],[-966.59,1615.69],[-965.55,1616.55],[-964.7,1617.59],[-964.05,1618.78],[-963.64,1620.09],[-963.5,1621.5],[-963.5,1686.5],[-963.41,1688.02],[-963.16,1689.48],[-962.74,1690.88],[-962.18,1692.22],[-961.48,1693.47],[-960.64,1694.63],[-959.69,1695.69],[-958.63,1696.64],[-957.47,1697.48],[-956.22,1698.18],[-954.88,1698.74],[-953.48,1699.16],[-952.02,1699.41],[-950.5,1699.5],[-690.5,1699.5],[-259.5,1699.5],[212.5,1699.5],[439.5,1699.5],[440.91,1699.64],[442.23,1700.05],[443.41,1700.69],[444.45,1701.55],[445.31,1702.59],[445.95,1703.78],[446.36,1705.09],[446.5,1706.5],[446.5,1913.5],[446.36,1914.91],[445.95,1916.22],[445.31,1917.41],[444.45,1918.45],[443.41,1919.31],[442.23,1919.95],[440.91,1920.36],[439.5,1920.5],[364.5,1920.5],[5.5,1920.5],[3.98,1920.41],[2.52,1920.16],[1.12,1919.74],[-0.22,1919.18],[-1.47,1918.48],[-2.63,1917.64],[-3.69,1916.69],[-4.64,1915.63],[-5.48,1914.47],[-6.18,1913.22],[-6.74,1911.88],[-7.16,1910.48],[-7.41,1909.02],[-7.5,1907.5],[-7.5,1698.5],[-7.59,1696.98],[-7.84,1695.52],[-8.26,1694.12],[-8.82,1692.78],[-9.52,1691.53],[-10.36,1690.37],[-11.31,1689.31],[-12.37,1688.36],[-13.53,1687.52],[-14.78,1686.82],[-16.12,1686.26],[-17.52,1685.84],[-18.98,1685.59],[-20.5,1685.5],[-325.5,1685.5],[-760.5,1685.5],[-944.5,1685.5],[-945.91,1685.36],[-947.23,1684.95],[-948.41,1684.31],[-949.45,1683.45],[-950.3,1682.41],[-950.95,1681.22],[-951.36,1679.91],[-951.5,1678.5],[-951.5,1424.5],[-951.5,1170.5],[-951.59,1168.98],[-951.84,1167.52],[-952.26,1166.12],[-952.82,1164.78],[-953.52,1163.53],[-954.36,1162.37],[-955.31,1161.31],[-956.37,1160.36],[-957.53,1159.52],[-958.78,1158.82],[-960.12,1158.26],[-961.52,1157.84],[-962.98,1157.59],[-964.5,1157.5]]},"55":{"color":"#64d8d1","stops":[["Зал народов",1085,-257],["Имперская арена",1479,218],["Восточные виллы",1564,824],["Виктория",1681,1157],["Имперская арена · север",1504,156],["Ипподром",1704,35],["Восточные сады",2025,35],["Восточные ворота",1950,-457],["Правительственный квартал",1639,-457],["Центр · дворцовая сторона",1121,-457],["Музейный квартал",827,-254]],"path":[[1084.5,-261.5],[1480.5,-261.5],[1481.91,-261.36],[1483.22,-260.95],[1484.41,-260.31],[1485.45,-259.45],[1486.31,-258.41],[1486.95,-257.23],[1487.36,-255.91],[1487.5,-254.5],[1487.5,218.5],[1487.5,623.5],[1487.59,625.02],[1487.84,626.48],[1488.26,627.88],[1488.82,629.22],[1489.52,630.47],[1490.36,631.63],[1491.31,632.69],[1492.37,633.64],[1493.53,634.48],[1494.78,635.18],[1496.12,635.74],[1497.52,636.16],[1498.98,636.41],[1500.5,636.5],[1563.5,636.5],[1564.91,636.64],[1566.22,637.05],[1567.41,637.7],[1568.45,638.55],[1569.31,639.59],[1569.95,640.77],[1570.36,642.09],[1570.5,643.5],[1570.5,824.5],[1570.5,1139.5],[1570.59,1141.01],[1570.87,1142.45],[1571.31,1143.84],[1571.91,1145.14],[1572.65,1146.36],[1573.53,1147.47],[1574.53,1148.47],[1575.64,1149.35],[1576.86,1150.09],[1578.16,1150.69],[1579.55,1151.13],[1580.99,1151.41],[1582.5,1151.5],[1680.5,1151.5],[1716.5,1151.5],[1746.5,1150.1],[1781.5,1150.1],[1782.99,1150.0],[1784.42,1149.71],[1785.78,1149.24],[1787.05,1148.6],[1788.22,1147.81],[1789.28,1146.88],[1790.21,1145.82],[1791.0,1144.65],[1791.64,1143.38],[1792.11,1142.02],[1792.4,1140.59],[1792.5,1139.1],[1792.5,939.5],[1792.5,764.5],[1791.5,676.5],[1788.5,568.5],[1788.5,479.5],[1788.41,477.98],[1788.16,476.52],[1787.74,475.12],[1787.18,473.78],[1786.48,472.53],[1785.64,471.37],[1784.69,470.31],[1783.63,469.36],[1782.47,468.52],[1781.22,467.82],[1779.88,467.26],[1778.48,466.84],[1777.02,466.59],[1775.5,466.5],[1504.5,466.5],[1503.09,466.36],[1501.78,465.95],[1500.59,465.31],[1499.55,464.45],[1498.69,463.41],[1498.05,462.23],[1497.64,460.91],[1497.5,459.5],[1497.5,156.5],[1497.5,37.5],[1497.63,36.06],[1498.0,34.71],[1498.59,33.46],[1499.38,32.35],[1500.35,31.38],[1501.46,30.59],[1502.71,30.0],[1504.06,29.63],[1505.5,29.5],[1704.5,29.5],[2026.5,29.5],[2252.5,29.5],[2254.02,29.41],[2255.48,29.16],[2256.88,28.74],[2258.22,28.18],[2259.47,27.48],[2260.63,26.64],[2261.69,25.69],[2262.64,24.63],[2263.48,23.47],[2264.18,22.22],[2264.74,20.88],[2265.16,19.48],[2265.41,18.02],[2265.5,16.5],[2265.5,-119.5],[2265.64,-120.91],[2266.05,-122.22],[2266.7,-123.41],[2267.55,-124.45],[2268.59,-125.31],[2269.78,-125.95],[2271.09,-126.36],[2272.5,-126.5],[2390.5,-126.5],[2392.01,-126.59],[2393.45,-126.87],[2394.84,-127.31],[2396.14,-127.91],[2397.36,-128.65],[2398.47,-129.53],[2399.47,-130.53],[2400.35,-131.64],[2401.09,-132.86],[2401.69,-134.16],[2402.13,-135.54],[2402.41,-137.0],[2402.5,-138.5],[2402.5,-250.6],[2402.64,-251.97],[2403.03,-253.28],[2403.68,-254.48],[2404.55,-255.55],[2410.86,-261.86],[2411.79,-262.94],[2412.52,-264.15],[2413.06,-265.44],[2413.39,-266.81],[2413.5,-268.23],[2413.5,-284.77],[2413.39,-286.19],[2413.06,-287.56],[2412.52,-288.85],[2411.79,-290.06],[2410.86,-291.14],[2404.55,-297.45],[2403.68,-298.52],[2403.03,-299.72],[2402.64,-301.03],[2402.5,-302.4],[2402.5,-436.5],[2402.41,-438.02],[2402.16,-439.48],[2401.74,-440.88],[2401.18,-442.22],[2400.48,-443.47],[2399.64,-444.63],[2398.69,-445.69],[2397.63,-446.64],[2396.47,-447.48],[2395.22,-448.18],[2393.88,-448.74],[2392.48,-449.16],[2391.02,-449.41],[2389.5,-449.5],[1950.5,-449.5],[1640.5,-449.5],[1380.5,-449.5],[1120.5,-449.5],[758.5,-449.5],[756.98,-449.42],[755.5,-449.18],[754.08,-448.79],[752.72,-448.25],[751.43,-447.59],[750.23,-446.8],[749.12,-445.89],[748.11,-444.88],[747.2,-443.77],[746.41,-442.57],[745.75,-441.28],[745.21,-439.93],[744.82,-438.5],[744.58,-437.02],[744.5,-435.5],[744.5,-275.5],[744.58,-273.98],[744.82,-272.5],[745.21,-271.07],[745.75,-269.72],[746.41,-268.43],[747.2,-267.23],[748.11,-266.12],[749.12,-265.11],[750.23,-264.2],[751.43,-263.41],[752.72,-262.75],[754.08,-262.21],[755.5,-261.82],[756.98,-261.58],[758.5,-261.5],[827.5,-261.5]]},"01":{"color":"#ff6256","stops":[["Зимний дворец",1098,-895],["Центральный квартал",-392,-1030],["Слима · к паромам",-78,-1877],["Биргу",-1388,-686],["Порт Ла-Валетт",-1695,-245],["Мдина",-1695,321],["Валлетта",-942,406],["Площадь Солнца",-159,264],["Проспект Великого магистра",343,-254],["Зал народов",1085,-257],["Имперская арена",1479,218],["Виктория",1681,1157],["Восточные сады",2025,35],["Правительственный квартал",1639,-457]],"path":[[1112.5,-883.5],[955.5,-883.5],[655.5,-883.5],[305.5,-883.5],[236.5,-883.5],[210.5,-882.7],[142.5,-882.7],[117.5,-883.5],[-89.5,-883.5],[-394.5,-883.5],[-395.91,-883.64],[-397.23,-884.05],[-398.41,-884.7],[-399.45,-885.55],[-400.31,-886.59],[-400.95,-887.77],[-401.36,-889.09],[-401.5,-890.5],[-401.5,-1016.5],[-401.5,-1197.5],[-401.36,-1198.91],[-400.95,-1200.22],[-400.31,-1201.41],[-399.45,-1202.45],[-398.41,-1203.31],[-397.23,-1203.95],[-395.91,-1204.36],[-394.5,-1204.5],[-140.5,-1204.5],[7.5,-1204.5],[9.01,-1204.59],[10.46,-1204.87],[11.84,-1205.31],[13.14,-1205.91],[14.36,-1206.65],[15.47,-1207.53],[16.47,-1208.53],[17.35,-1209.64],[18.09,-1210.86],[18.69,-1212.16],[19.13,-1213.55],[19.41,-1214.99],[19.5,-1216.5],[19.5,-1219.5],[19.5,-1223.5],[19.5,-1389.5],[19.5,-1581.5],[19.38,-1582.96],[19.04,-1584.35],[18.5,-1585.64],[17.76,-1586.82],[16.86,-1587.86],[15.81,-1588.76],[14.64,-1589.49],[13.35,-1590.04],[11.96,-1590.38],[10.5,-1590.5],[-78.5,-1590.5],[-139.5,-1590.5],[-140.91,-1590.64],[-142.22,-1591.05],[-143.41,-1591.69],[-144.45,-1592.55],[-145.31,-1593.59],[-145.95,-1594.78],[-146.36,-1596.09],[-146.5,-1597.5],[-146.5,-1729.5],[-146.5,-1893.5],[-146.36,-1894.91],[-145.95,-1896.22],[-145.31,-1897.41],[-144.45,-1898.45],[-143.41,-1899.31],[-142.22,-1899.95],[-140.91,-1900.36],[-139.5,-1900.5],[-77.5,-1900.5],[76.5,-1900.5],[188.5,-1900.5],[189.91,-1900.36],[191.22,-1899.95],[192.41,-1899.31],[193.45,-1898.45],[194.31,-1897.41],[194.95,-1896.22],[195.36,-1894.91],[195.5,-1893.5],[195.5,-1721.5],[195.5,-1597.5],[195.36,-1596.09],[194.95,-1594.78],[194.31,-1593.59],[193.45,-1592.55],[192.41,-1591.69],[191.22,-1591.05],[189.91,-1590.64],[188.5,-1590.5],[31.37,-1590.5],[29.84,-1590.42],[28.37,-1590.18],[26.95,-1589.79],[25.59,-1589.25],[24.3,-1588.59],[23.1,-1587.8],[21.99,-1586.89],[20.98,-1585.88],[20.07,-1584.77],[19.28,-1583.57],[18.62,-1582.28],[18.08,-1580.92],[17.69,-1579.5],[17.45,-1578.03],[17.37,-1576.5],[17.37,-1545.5],[16.5,-1431.5],[16.5,-1223.5],[16.5,-1222.5],[16.34,-1221.12],[15.89,-1219.86],[15.18,-1218.75],[14.25,-1217.82],[13.14,-1217.11],[11.88,-1216.66],[10.5,-1216.5],[-184.5,-1216.5],[-529.5,-1216.5],[-864.5,-1216.5],[-949.5,-1216.5],[-951.02,-1216.42],[-952.5,-1216.18],[-953.92,-1215.79],[-955.28,-1215.25],[-956.57,-1214.59],[-957.77,-1213.8],[-958.88,-1212.89],[-959.89,-1211.88],[-960.8,-1210.77],[-961.59,-1209.57],[-962.25,-1208.28],[-962.79,-1206.92],[-963.18,-1205.5],[-963.42,-1204.03],[-963.5,-1202.5],[-963.5,-910.5],[-963.5,-687.5],[-963.64,-686.09],[-964.05,-684.77],[-964.7,-683.59],[-965.55,-682.55],[-966.59,-681.7],[-967.77,-681.05],[-969.09,-680.64],[-970.5,-680.5],[-1105.5,-680.5],[-1374.5,-680.5],[-1612.5,-680.5],[-1758.5,-680.5],[-1760.01,-680.41],[-1761.45,-680.13],[-1762.84,-679.69],[-1764.14,-679.09],[-1765.36,-678.35],[-1766.47,-677.47],[-1767.47,-676.47],[-1768.35,-675.36],[-1769.09,-674.14],[-1769.69,-672.84],[-1770.13,-671.46],[-1770.41,-670.0],[-1770.5,-668.5],[-1770.5,-481.5],[-1770.5,-391.5],[-1770.41,-390.0],[-1770.13,-388.55],[-1769.69,-387.16],[-1769.09,-385.86],[-1768.35,-384.64],[-1767.47,-383.53],[-1766.47,-382.53],[-1765.36,-381.65],[-1764.14,-380.91],[-1762.84,-380.31],[-1761.45,-379.87],[-1760.01,-379.59],[-1758.5,-379.5],[-1697.5,-379.5],[-1696.09,-379.36],[-1694.78,-378.95],[-1693.59,-378.31],[-1692.55,-377.45],[-1691.69,-376.41],[-1691.05,-375.23],[-1690.64,-373.91],[-1690.5,-372.5],[-1690.5,-258.5],[-1690.5,-79.5],[-1690.5,154.5],[-1690.5,312.5],[-1690.5,547.5],[-1690.41,549.0],[-1690.13,550.46],[-1689.69,551.84],[-1689.09,553.14],[-1688.35,554.36],[-1687.47,555.47],[-1686.47,556.47],[-1685.36,557.35],[-1684.14,558.09],[-1682.84,558.69],[-1681.45,559.13],[-1680.01,559.41],[-1678.5,559.5],[-1509.5,559.5],[-1187.5,559.5],[-963.5,559.5],[-962.0,559.41],[-960.54,559.13],[-959.16,558.69],[-957.86,558.09],[-956.64,557.35],[-955.53,556.47],[-954.53,555.47],[-953.65,554.36],[-952.91,553.14],[-952.31,551.84],[-951.87,550.46],[-951.59,549.0],[-951.5,547.5],[-951.5,419.5],[-951.5,262.5],[-951.36,261.09],[-950.95,259.77],[-950.3,258.59],[-949.45,257.55],[-948.41,256.69],[-947.23,256.05],[-945.91,255.64],[-944.5,255.5],[-803.5,255.5],[-654.24,255.5],[-652.77,255.61],[-651.35,255.93],[-650.02,256.43],[-648.78,257.12],[-647.66,257.97],[-646.67,258.97],[-645.82,260.1],[-645.14,261.36],[-644.64,262.71],[-644.33,264.16],[-643.76,268.41],[-643.11,272.63],[-642.37,276.84],[-641.52,281.02],[-640.58,285.19],[-639.53,289.32],[-638.39,293.44],[-637.15,297.52],[-635.82,301.58],[-634.38,305.6],[-632.85,309.59],[-631.23,313.54],[-629.51,317.45],[-627.7,321.31],[-625.8,325.13],[-623.81,328.91],[-621.73,332.64],[-619.56,336.32],[-617.3,339.94],[-614.96,343.51],[-612.53,347.02],[-610.02,350.48],[-607.43,353.87],[-604.75,357.2],[-602.0,360.46],[-599.17,363.66],[-596.27,366.79],[-593.29,369.85],[-590.24,372.84],[-587.12,375.75],[-583.93,378.59],[-580.68,381.36],[-577.36,384.04],[-573.98,386.64],[-570.53,389.17],[-567.03,391.61],[-563.47,393.96],[-559.85,396.23],[-556.18,398.41],[-552.46,400.51],[-548.69,402.51],[-544.88,404.43],[-541.01,406.25],[-537.11,407.98],[-533.17,409.62],[-529.19,411.16],[-525.17,412.61],[-521.12,413.96],[-517.04,415.22],[-512.93,416.37],[-508.79,417.43],[-504.63,418.39],[-500.45,419.25],[-496.25,420.01],[-492.03,420.67],[-487.8,421.23],[-483.55,421.69],[-479.3,422.04],[-475.04,422.3],[-470.77,422.45],[-466.5,422.5],[-462.23,422.45],[-457.96,422.3],[-453.7,422.04],[-449.45,421.69],[-445.2,421.23],[-440.97,420.67],[-436.75,420.01],[-432.55,419.25],[-428.37,418.39],[-424.21,417.43],[-420.07,416.37],[-415.96,415.22],[-411.88,413.96],[-407.83,412.61],[-403.81,411.16],[-399.83,409.62],[-395.89,407.98],[-391.99,406.25],[-388.12,404.43],[-384.31,402.51],[-380.54,400.51],[-376.82,398.41],[-373.15,396.23],[-369.53,393.96],[-365.97,391.61],[-362.47,389.17],[-359.02,386.64],[-355.64,384.04],[-352.32,381.36],[-349.06,378.59],[-345.88,375.75],[-342.76,372.84],[-339.71,369.85],[-336.73,366.79],[-333.83,363.66],[-331.0,360.46],[-328.25,357.2],[-325.57,353.87],[-322.98,350.48],[-320.47,347.02],[-318.04,343.51],[-315.7,339.94],[-313.44,336.32],[-311.27,332.64],[-309.19,328.91],[-307.2,325.13],[-305.3,321.31],[-303.49,317.45],[-301.77,313.54],[-300.15,309.59],[-298.62,305.6],[-297.18,301.58],[-295.85,297.52],[-294.61,293.44],[-293.46,289.32],[-292.42,285.19],[-291.48,281.02],[-290.63,276.84],[-289.89,272.63],[-289.24,268.41],[-288.67,264.16],[-288.36,262.71],[-287.86,261.36],[-287.18,260.1],[-286.33,258.97],[-285.34,257.97],[-284.22,257.12],[-282.98,256.43],[-281.65,255.93],[-280.23,255.61],[-278.76,255.5],[-158.5,255.5],[-117.5,255.5],[-115.97,255.42],[-114.48,255.19],[-113.04,254.83],[-111.66,254.32],[-110.35,253.69],[-109.11,252.94],[-107.96,252.07],[-106.89,251.11],[-105.92,250.04],[-105.06,248.89],[-104.31,247.65],[-103.68,246.34],[-103.17,244.96],[-102.81,243.52],[-102.58,242.03],[-102.5,240.5],[-102.5,74.5],[-102.5,-153.5],[-102.5,-207.5],[-102.55,-209.01],[-102.7,-210.49],[-102.95,-211.93],[-103.29,-213.35],[-103.71,-214.73],[-104.23,-216.06],[-104.83,-217.36],[-105.5,-218.6],[-106.26,-219.8],[-107.08,-220.94],[-107.98,-222.03],[-108.94,-223.06],[-109.97,-224.02],[-111.06,-224.92],[-112.2,-225.74],[-113.4,-226.5],[-114.64,-227.17],[-115.94,-227.77],[-117.27,-228.29],[-118.65,-228.71],[-120.07,-229.05],[-121.52,-229.3],[-122.99,-229.45],[-124.5,-229.5],[-205.5,-229.5],[-206.91,-229.64],[-208.22,-230.05],[-209.41,-230.69],[-210.45,-231.55],[-211.31,-232.59],[-211.95,-233.78],[-212.36,-235.09],[-212.5,-236.5],[-212.5,-254.5],[-212.36,-255.91],[-211.95,-257.23],[-211.31,-258.41],[-210.45,-259.45],[-209.41,-260.31],[-208.22,-260.95],[-206.91,-261.36],[-205.5,-261.5],[-134.5,-261.5],[328.5,-261.5],[632.5,-261.5],[900.5,-261.5],[1071.5,-261.5],[1282.5,-261.5],[1480.5,-261.5],[1481.91,-261.36],[1483.22,-260.95],[1484.41,-260.31],[1485.45,-259.45],[1486.31,-258.41],[1486.95,-257.23],[1487.36,-255.91],[1487.5,-254.5],[1487.5,-86.5],[1487.5,205.5],[1487.5,420.5],[1487.5,623.5],[1487.59,625.02],[1487.84,626.48],[1488.26,627.88],[1488.82,629.22],[1489.52,630.47],[1490.36,631.63],[1491.31,632.69],[1492.37,633.64],[1493.53,634.48],[1494.78,635.18],[1496.12,635.74],[1497.52,636.16],[1498.98,636.41],[1500.5,636.5],[1563.5,636.5],[1564.91,636.64],[1566.22,637.05],[1567.41,637.7],[1568.45,638.55],[1569.31,639.59],[1569.95,640.77],[1570.36,642.09],[1570.5,643.5],[1570.5,806.5],[1570.5,1035.5],[1570.5,1139.5],[1570.59,1141.01],[1570.87,1142.45],[1571.31,1143.84],[1571.91,1145.14],[1572.65,1146.36],[1573.53,1147.47],[1574.53,1148.47],[1575.64,1149.35],[1576.86,1150.09],[1578.16,1150.69],[1579.55,1151.13],[1580.99,1151.41],[1582.5,1151.5],[1667.5,1151.5],[1716.5,1151.5],[1746.5,1150.1],[1781.5,1150.1],[1782.99,1150.0],[1784.42,1149.71],[1785.78,1149.24],[1787.05,1148.6],[1788.22,1147.81],[1789.28,1146.88],[1790.21,1145.82],[1791.0,1144.65],[1791.64,1143.38],[1792.11,1142.02],[1792.4,1140.59],[1792.5,1139.1],[1792.5,939.5],[1792.5,764.5],[1791.5,676.5],[1788.5,568.5],[1788.5,535.5],[1788.5,479.5],[1788.41,477.98],[1788.16,476.52],[1787.74,475.12],[1787.18,473.78],[1786.48,472.53],[1785.64,471.37],[1784.69,470.31],[1783.63,469.36],[1782.47,468.52],[1781.22,467.82],[1779.88,467.26],[1778.48,466.84],[1777.02,466.59],[1775.5,466.5],[1622.5,466.5],[1504.5,466.5],[1503.09,466.36],[1501.78,465.95],[1500.59,465.31],[1499.55,464.45],[1498.69,463.41],[1498.05,462.23],[1497.64,460.91],[1497.5,459.5],[1497.5,176.5],[1497.5,37.5],[1497.63,36.06],[1498.0,34.71],[1498.59,33.46],[1499.38,32.35],[1500.35,31.38],[1501.46,30.59],[1502.71,30.0],[1504.06,29.63],[1505.5,29.5],[1728.5,29.5],[2013.5,29.5],[2252.5,29.5],[2254.02,29.41],[2255.48,29.16],[2256.88,28.74],[2258.22,28.18],[2259.47,27.48],[2260.63,26.64],[2261.69,25.69],[2262.64,24.63],[2263.48,23.47],[2264.18,22.22],[2264.74,20.88],[2265.16,19.48],[2265.41,18.02],[2265.5,16.5],[2265.5,-25.5],[2265.5,-119.5],[2265.64,-120.91],[2266.05,-122.22],[2266.7,-123.41],[2267.55,-124.45],[2268.59,-125.31],[2269.78,-125.95],[2271.09,-126.36],[2272.5,-126.5],[2390.5,-126.5],[2392.01,-126.59],[2393.45,-126.87],[2394.84,-127.31],[2396.14,-127.91],[2397.36,-128.65],[2398.47,-129.53],[2399.47,-130.53],[2400.35,-131.64],[2401.09,-132.86],[2401.69,-134.16],[2402.13,-135.54],[2402.41,-137.0],[2402.5,-138.5],[2402.5,-250.6],[2402.64,-251.97],[2403.03,-253.28],[2403.68,-254.48],[2404.55,-255.55],[2410.86,-261.86],[2411.79,-262.94],[2412.52,-264.15],[2413.06,-265.44],[2413.39,-266.81],[2413.5,-268.23],[2413.5,-284.77],[2413.39,-286.19],[2413.06,-287.56],[2412.52,-288.85],[2411.79,-290.06],[2410.86,-291.14],[2404.55,-297.45],[2403.68,-298.52],[2403.03,-299.72],[2402.64,-301.03],[2402.5,-302.4],[2402.5,-378.5],[2402.5,-436.5],[2402.41,-438.02],[2402.16,-439.48],[2401.74,-440.88],[2401.18,-442.22],[2400.48,-443.47],[2399.64,-444.63],[2398.69,-445.69],[2397.63,-446.64],[2396.47,-447.48],[2395.22,-448.18],[2393.88,-448.74],[2392.48,-449.16],[2391.02,-449.41],[2389.5,-449.5],[2204.5,-449.5],[1873.5,-449.5],[1653.5,-449.5],[1505.5,-449.5],[1504.09,-449.64],[1502.78,-450.05],[1501.59,-450.69],[1500.55,-451.55],[1499.69,-452.59],[1499.05,-453.77],[1498.64,-455.09],[1498.5,-456.5],[1498.5,-688.5],[1498.5,-870.5],[1498.41,-872.02],[1498.16,-873.48],[1497.74,-874.88],[1497.18,-876.22],[1496.48,-877.47],[1495.64,-878.63],[1494.69,-879.69],[1493.63,-880.64],[1492.47,-881.48],[1491.22,-882.18],[1489.88,-882.74],[1488.48,-883.16],[1487.02,-883.41],[1485.5,-883.5],[1359.5,-883.5]]},"M1":{"color":"#ff7782","stops":[["Зимний дворец",1193,-869],["Рубиновая · спавн",1049,-735],["Зал народов",1120,-240],["Великий магистр",263,173],["Площадь Солнца",-173,269],["Музейная",-234,-251],["Дворцовые сады",585,-897]],"path":[[1070.5,-886.5],[1120.5,-886.5],[1121.94,-886.47],[1123.37,-886.37],[1124.8,-886.21],[1126.21,-885.99],[1127.62,-885.7],[1129.01,-885.35],[1130.39,-884.93],[1131.74,-884.46],[1133.08,-883.92],[1134.38,-883.33],[1135.66,-882.68],[1136.91,-881.97],[1138.13,-881.21],[1139.31,-880.39],[1140.45,-879.52],[1141.55,-878.6],[1142.61,-877.63],[1143.63,-876.61],[1144.6,-875.55],[1145.52,-874.45],[1146.39,-873.31],[1147.21,-872.13],[1147.97,-870.91],[1148.68,-869.66],[1149.33,-868.38],[1149.92,-867.08],[1150.46,-865.74],[1150.93,-864.39],[1151.35,-863.01],[1151.7,-861.62],[1151.99,-860.21],[1152.21,-858.8],[1152.37,-857.37],[1152.47,-855.94],[1152.5,-854.5],[1152.5,-668.5],[1152.5,-437.0],[1152.5,-205.5],[1152.5,224.5],[1152.47,225.94],[1152.37,227.37],[1152.21,228.8],[1151.99,230.21],[1151.7,231.62],[1151.35,233.01],[1150.93,234.39],[1150.46,235.74],[1149.92,237.08],[1149.33,238.38],[1148.68,239.66],[1147.97,240.91],[1147.21,242.13],[1146.39,243.31],[1145.52,244.45],[1144.6,245.55],[1143.63,246.61],[1142.61,247.63],[1141.55,248.6],[1140.45,249.52],[1139.31,250.39],[1138.13,251.21],[1136.91,251.97],[1135.66,252.68],[1134.38,253.33],[1133.08,253.92],[1131.74,254.46],[1130.39,254.93],[1129.01,255.35],[1127.62,255.7],[1126.21,255.99],[1124.8,256.21],[1123.37,256.37],[1121.94,256.47],[1120.5,256.5],[736.5,256.5],[352.5,256.5],[98.5,256.5],[-155.5,256.5],[-205.5,256.5],[-206.94,256.47],[-208.37,256.37],[-209.8,256.21],[-211.21,255.99],[-212.62,255.7],[-214.01,255.35],[-215.39,254.93],[-216.74,254.46],[-218.08,253.92],[-219.38,253.33],[-220.66,252.68],[-221.91,251.97],[-223.13,251.21],[-224.31,250.39],[-225.45,249.52],[-226.55,248.6],[-227.61,247.63],[-228.63,246.61],[-229.6,245.55],[-230.52,244.45],[-231.39,243.31],[-232.21,242.13],[-232.97,240.91],[-233.68,239.66],[-234.33,238.38],[-234.92,237.08],[-235.46,235.74],[-235.93,234.39],[-236.35,233.01],[-236.7,231.62],[-236.99,230.21],[-237.21,228.8],[-237.37,227.37],[-237.47,225.94],[-237.5,224.5],[-237.5,-18.5],[-237.5,-261.5],[-237.5,-558.0],[-237.5,-854.5],[-237.47,-855.94],[-237.37,-857.37],[-237.21,-858.8],[-236.99,-860.21],[-236.7,-861.62],[-236.35,-863.01],[-235.93,-864.39],[-235.46,-865.74],[-234.92,-867.08],[-234.33,-868.38],[-233.68,-869.66],[-232.97,-870.91],[-232.21,-872.13],[-231.39,-873.31],[-230.52,-874.45],[-229.6,-875.55],[-228.63,-876.61],[-227.61,-877.63],[-226.55,-878.6],[-225.45,-879.52],[-224.31,-880.39],[-223.13,-881.21],[-221.91,-881.97],[-220.66,-882.68],[-219.38,-883.33],[-218.08,-883.92],[-216.74,-884.46],[-215.39,-884.93],[-214.01,-885.35],[-212.62,-885.7],[-211.21,-885.99],[-209.8,-886.21],[-208.37,-886.37],[-206.94,-886.47],[-205.5,-886.5],[175.0,-886.5],[555.5,-886.5],[813.0,-886.5]]},"M2":{"color":"#4ccefa","stops":[["Рубиновая · спавн",1049,-735],["Имперская арена",1476,204],["Виктория",1545,1148],["Вокзальная",380,1913],["Валлетта",-992,1170],["Валлетта · север",-973,429],["Западные аркады",-979,-276],["Министерства",341,-646],["Главный вокзал",797,-645]],"path":[[1152.5,-668.5],[1510.5,-668.5],[1512.03,-668.47],[1513.55,-668.36],[1515.06,-668.19],[1516.57,-667.95],[1518.07,-667.65],[1519.55,-667.27],[1521.01,-666.84],[1522.45,-666.33],[1523.86,-665.76],[1525.25,-665.13],[1526.61,-664.44],[1527.94,-663.69],[1529.23,-662.88],[1530.48,-662.01],[1531.7,-661.08],[1532.87,-660.1],[1534.0,-659.08],[1535.08,-658.0],[1536.1,-656.87],[1537.08,-655.7],[1538.01,-654.48],[1538.88,-653.23],[1539.69,-651.94],[1540.44,-650.61],[1541.13,-649.25],[1541.76,-647.86],[1542.33,-646.45],[1542.84,-645.01],[1543.27,-643.55],[1543.65,-642.07],[1543.95,-640.57],[1544.19,-639.06],[1544.36,-637.55],[1544.47,-636.03],[1544.5,-634.5],[1544.5,-209.0],[1544.5,216.5],[1544.5,517.83],[1544.5,819.17],[1544.5,1120.5],[1544.5,1503.5],[1544.5,1886.5],[1544.47,1888.03],[1544.36,1889.55],[1544.19,1891.06],[1543.95,1892.57],[1543.65,1894.07],[1543.27,1895.55],[1542.84,1897.01],[1542.33,1898.45],[1541.76,1899.86],[1541.13,1901.25],[1540.44,1902.61],[1539.69,1903.94],[1538.88,1905.23],[1538.01,1906.48],[1537.08,1907.7],[1536.1,1908.87],[1535.08,1910.0],[1534.0,1911.08],[1532.87,1912.1],[1531.7,1913.08],[1530.48,1914.01],[1529.23,1914.88],[1527.94,1915.69],[1526.61,1916.44],[1525.25,1917.13],[1523.86,1917.76],[1522.45,1918.33],[1521.01,1918.84],[1519.55,1919.27],[1518.07,1919.65],[1516.57,1919.95],[1515.06,1920.19],[1513.55,1920.36],[1512.03,1920.47],[1510.5,1920.5],[1128.83,1920.5],[747.17,1920.5],[365.5,1920.5],[-63.83,1920.5],[-493.17,1920.5],[-922.5,1920.5],[-924.03,1920.47],[-925.55,1920.36],[-927.06,1920.19],[-928.57,1919.95],[-930.07,1919.65],[-931.55,1919.27],[-933.01,1918.84],[-934.45,1918.33],[-935.86,1917.76],[-937.25,1917.13],[-938.61,1916.44],[-939.94,1915.69],[-941.23,1914.88],[-942.48,1914.01],[-943.7,1913.08],[-944.87,1912.1],[-946.0,1911.08],[-947.08,1910.0],[-948.1,1908.87],[-949.08,1907.7],[-950.01,1906.48],[-950.88,1905.23],[-951.69,1903.94],[-952.44,1902.61],[-953.13,1901.25],[-953.76,1899.86],[-954.33,1898.45],[-954.84,1897.01],[-955.27,1895.55],[-955.65,1894.07],[-955.95,1892.57],[-956.19,1891.06],[-956.36,1889.55],[-956.47,1888.03],[-956.5,1886.5],[-956.5,1522.0],[-956.5,1157.5],[-956.5,789.5],[-956.5,421.5],[-956.5,80.0],[-956.5,-261.5],[-956.5,-634.5],[-956.47,-636.03],[-956.36,-637.55],[-956.19,-639.06],[-955.95,-640.57],[-955.65,-642.07],[-955.27,-643.55],[-954.84,-645.01],[-954.33,-646.45],[-953.76,-647.86],[-953.13,-649.25],[-952.44,-650.61],[-951.69,-651.94],[-950.88,-653.23],[-950.01,-654.48],[-949.08,-655.7],[-948.1,-656.87],[-947.08,-658.0],[-946.0,-659.08],[-944.87,-660.1],[-943.7,-661.08],[-942.48,-662.01],[-941.23,-662.88],[-939.94,-663.69],[-938.61,-664.44],[-937.25,-665.13],[-935.86,-665.76],[-934.45,-666.33],[-933.01,-666.84],[-931.55,-667.27],[-930.07,-667.65],[-928.57,-667.95],[-927.06,-668.19],[-925.55,-668.36],[-924.03,-668.47],[-922.5,-668.5],[-502.17,-668.5],[-81.83,-668.5],[338.5,-668.5],[792.5,-668.5]]},"M3":{"color":"#e9c66d","stops":[["Музейная",-234,-251],["Западные аркады",-979,-276],["Южный квартал",-1331,571],["Мдина",-1699,344],["Пассажирский порт",-1736,-244],["Биргу",-1381,-667],["Слима · причал",-95,-1915],["Деловой центр",25,-1421]],"path":[[-237.5,-261.5],[-560.5,-261.5],[-883.5,-261.5],[-924.5,-261.5],[-925.94,-261.47],[-927.37,-261.37],[-928.8,-261.21],[-930.21,-260.99],[-931.62,-260.7],[-933.01,-260.35],[-934.39,-259.93],[-935.74,-259.46],[-937.08,-258.92],[-938.38,-258.33],[-939.66,-257.68],[-940.91,-256.97],[-942.13,-256.21],[-943.31,-255.39],[-944.45,-254.52],[-945.55,-253.6],[-946.61,-252.63],[-947.63,-251.61],[-948.6,-250.55],[-949.52,-249.45],[-950.39,-248.31],[-951.21,-247.13],[-951.97,-245.91],[-952.68,-244.66],[-953.33,-243.38],[-953.92,-242.08],[-954.46,-240.74],[-954.93,-239.39],[-955.35,-238.01],[-955.7,-236.62],[-955.99,-235.21],[-956.21,-233.8],[-956.37,-232.37],[-956.47,-230.94],[-956.5,-229.5],[-956.5,146.0],[-956.5,521.5],[-956.53,522.94],[-956.63,524.37],[-956.79,525.8],[-957.01,527.21],[-957.3,528.62],[-957.65,530.01],[-958.07,531.39],[-958.54,532.74],[-959.08,534.08],[-959.67,535.38],[-960.32,536.66],[-961.03,537.91],[-961.79,539.13],[-962.61,540.31],[-963.48,541.45],[-964.4,542.55],[-965.37,543.61],[-966.39,544.63],[-967.45,545.6],[-968.55,546.52],[-969.69,547.39],[-970.87,548.21],[-972.09,548.97],[-973.34,549.68],[-974.62,550.33],[-975.92,550.92],[-977.26,551.46],[-978.61,551.93],[-979.99,552.35],[-981.38,552.7],[-982.79,552.99],[-984.2,553.21],[-985.63,553.37],[-987.06,553.47],[-988.5,553.5],[-1324.5,553.5],[-1658.5,553.5],[-1659.94,553.47],[-1661.37,553.37],[-1662.8,553.21],[-1664.21,552.99],[-1665.62,552.7],[-1667.01,552.35],[-1668.39,551.93],[-1669.74,551.46],[-1671.08,550.92],[-1672.38,550.33],[-1673.66,549.68],[-1674.91,548.97],[-1676.13,548.21],[-1677.31,547.39],[-1678.45,546.52],[-1679.55,545.6],[-1680.61,544.63],[-1681.63,543.61],[-1682.6,542.55],[-1683.52,541.45],[-1684.39,540.31],[-1685.21,539.13],[-1685.97,537.91],[-1686.68,536.66],[-1687.33,535.38],[-1687.92,534.08],[-1688.46,532.74],[-1688.93,531.39],[-1689.35,530.01],[-1689.7,528.62],[-1689.99,527.21],[-1690.21,525.8],[-1690.37,524.37],[-1690.47,522.94],[-1690.5,521.5],[-1690.5,315.5],[-1690.5,36.5],[-1690.5,-242.5],[-1690.5,-647.5],[-1690.47,-648.94],[-1690.37,-650.37],[-1690.21,-651.8],[-1689.99,-653.21],[-1689.7,-654.62],[-1689.35,-656.01],[-1688.93,-657.39],[-1688.46,-658.74],[-1687.92,-660.08],[-1687.33,-661.38],[-1686.68,-662.66],[-1685.97,-663.91],[-1685.21,-665.13],[-1684.39,-666.31],[-1683.52,-667.45],[-1682.6,-668.55],[-1681.63,-669.61],[-1680.61,-670.63],[-1679.55,-671.6],[-1678.45,-672.52],[-1677.31,-673.39],[-1676.13,-674.21],[-1674.91,-674.97],[-1673.66,-675.68],[-1672.38,-676.33],[-1671.08,-676.92],[-1669.74,-677.46],[-1668.39,-677.93],[-1667.01,-678.35],[-1665.62,-678.7],[-1664.21,-678.99],[-1662.8,-679.21],[-1661.37,-679.37],[-1659.94,-679.47],[-1658.5,-679.5],[-1384.5,-679.5],[-1009.5,-679.5],[-1008.06,-679.53],[-1006.63,-679.63],[-1005.2,-679.79],[-1003.79,-680.01],[-1002.38,-680.3],[-1000.99,-680.65],[-999.61,-681.07],[-998.26,-681.54],[-996.92,-682.08],[-995.62,-682.67],[-994.34,-683.32],[-993.09,-684.03],[-991.87,-684.79],[-990.69,-685.61],[-989.55,-686.48],[-988.45,-687.4],[-987.39,-688.37],[-986.37,-689.39],[-985.4,-690.45],[-984.48,-691.55],[-983.61,-692.69],[-982.79,-693.87],[-982.03,-695.09],[-981.32,-696.34],[-980.67,-697.62],[-980.08,-698.92],[-979.54,-700.26],[-979.07,-701.61],[-978.65,-702.99],[-978.3,-704.38],[-978.01,-705.79],[-977.79,-707.2],[-977.63,-708.63],[-977.53,-710.06],[-977.5,-711.5],[-977.5,-1097.5],[-977.47,-1098.94],[-977.37,-1100.37],[-977.21,-1101.8],[-976.99,-1103.21],[-976.7,-1104.62],[-976.35,-1106.01],[-975.93,-1107.39],[-975.46,-1108.74],[-974.92,-1110.08],[-974.33,-1111.38],[-973.68,-1112.66],[-972.97,-1113.91],[-972.21,-1115.13],[-971.39,-1116.31],[-970.52,-1117.45],[-969.6,-1118.55],[-968.63,-1119.61],[-967.61,-1120.63],[-966.55,-1121.6],[-965.45,-1122.52],[-964.31,-1123.39],[-963.13,-1124.21],[-961.91,-1124.97],[-960.66,-1125.68],[-959.38,-1126.33],[-958.08,-1126.92],[-956.74,-1127.46],[-955.39,-1127.93],[-954.01,-1128.35],[-952.62,-1128.7],[-951.21,-1128.99],[-949.8,-1129.21],[-948.37,-1129.37],[-946.94,-1129.47],[-945.5,-1129.5],[-578.5,-1129.5],[-211.5,-1129.5],[-210.06,-1129.53],[-208.63,-1129.63],[-207.2,-1129.79],[-205.79,-1130.01],[-204.38,-1130.3],[-202.99,-1130.65],[-201.61,-1131.07],[-200.26,-1131.54],[-198.92,-1132.08],[-197.62,-1132.67],[-196.34,-1133.32],[-195.09,-1134.03],[-193.87,-1134.79],[-192.69,-1135.61],[-191.55,-1136.48],[-190.45,-1137.4],[-189.39,-1138.37],[-188.37,-1139.39],[-187.4,-1140.45],[-186.48,-1141.55],[-185.61,-1142.69],[-184.79,-1143.87],[-184.03,-1145.09],[-183.32,-1146.34],[-182.67,-1147.62],[-182.08,-1148.92],[-181.54,-1150.26],[-181.07,-1151.61],[-180.65,-1152.99],[-180.3,-1154.38],[-180.01,-1155.79],[-179.79,-1157.2],[-179.63,-1158.63],[-179.53,-1160.06],[-179.5,-1161.5],[-179.5,-1514.5],[-179.5,-1867.5],[-179.47,-1868.94],[-179.37,-1870.37],[-179.21,-1871.8],[-178.99,-1873.21],[-178.7,-1874.62],[-178.35,-1876.01],[-177.93,-1877.39],[-177.46,-1878.74],[-176.92,-1880.08],[-176.33,-1881.38],[-175.68,-1882.66],[-174.97,-1883.91],[-174.21,-1885.13],[-173.39,-1886.31],[-172.52,-1887.45],[-171.6,-1888.55],[-170.63,-1889.61],[-169.61,-1890.63],[-168.55,-1891.6],[-167.45,-1892.52],[-166.31,-1893.39],[-165.13,-1894.21],[-163.91,-1894.97],[-162.66,-1895.68],[-161.38,-1896.33],[-160.08,-1896.92],[-158.74,-1897.46],[-157.39,-1897.93],[-156.01,-1898.35],[-154.62,-1898.7],[-153.21,-1898.99],[-151.8,-1899.21],[-150.37,-1899.37],[-148.94,-1899.47],[-147.5,-1899.5],[-78.5,-1899.5],[-7.5,-1899.5],[-6.06,-1899.47],[-4.63,-1899.37],[-3.2,-1899.21],[-1.79,-1898.99],[-0.38,-1898.7],[1.01,-1898.35],[2.39,-1897.93],[3.74,-1897.46],[5.08,-1896.92],[6.38,-1896.33],[7.66,-1895.68],[8.91,-1894.97],[10.13,-1894.21],[11.31,-1893.39],[12.45,-1892.52],[13.55,-1891.6],[14.61,-1890.63],[15.63,-1889.61],[16.6,-1888.55],[17.52,-1887.45],[18.39,-1886.31],[19.21,-1885.13],[19.97,-1883.91],[20.68,-1882.66],[21.33,-1881.38],[21.92,-1880.08],[22.46,-1878.74],[22.93,-1877.39],[23.35,-1876.01],[23.7,-1874.62],[23.99,-1873.21],[24.21,-1871.8],[24.37,-1870.37],[24.47,-1868.94],[24.5,-1867.5],[24.5,-1633.5],[24.5,-1399.5],[24.5,-1030.83],[24.5,-662.17],[24.5,-293.5],[24.47,-292.06],[24.37,-290.63],[24.21,-289.2],[23.99,-287.79],[23.7,-286.38],[23.35,-284.99],[22.93,-283.61],[22.46,-282.26],[21.92,-280.92],[21.33,-279.62],[20.68,-278.34],[19.97,-277.09],[19.21,-275.87],[18.39,-274.69],[17.52,-273.55],[16.6,-272.45],[15.63,-271.39],[14.61,-270.37],[13.55,-269.4],[12.45,-268.48],[11.31,-267.61],[10.13,-266.79],[8.91,-266.03],[7.66,-265.32],[6.38,-264.67],[5.08,-264.08],[3.74,-263.54],[2.39,-263.07],[1.01,-262.65],[-0.38,-262.3],[-1.79,-262.01],[-3.2,-261.79],[-4.63,-261.63],[-6.06,-261.53],[-7.5,-261.5]]},"F":{"color":"#72e9ea","stops":[["Слима",-75,-1945],["Мелькарт",216,-2209],["Святой Павел",1360,-2404]],"path":[[-80,-1969],[-60,-2000],[65,-2050],[160,-2130],[216,-2186],[308,-2165],[488,-2160],[630,-2168],[800,-2176],[987,-2200],[1110,-2220],[1250,-2260],[1322,-2314],[1360,-2379],[1322,-2300],[1210,-2222],[1030,-2180],[918,-2158],[727,-2141],[561,-2126],[490,-2050],[420,-2006],[200,-1996],[12,-1998]]},"C":{"color":"#6de9b8","stops":[["Слима",-75,-1945],["Здание-полумесяц",-752,-2000],["Биргу",-1813,-1139],["Порт Ла-Валетт",-1958,-465],["Валлетта",-1851,1264],["Залив у Марсы",-1806,1543],["Дворцовые сады",676,-1604],["Военно-морская гавань",1946,-2083],["Святой Павел",1814,-2160],["Мелькарт",741,-2068]],"path":[[-99,-1966],[-136,-1990],[-144,-1994],[-153,-1995],[-258,-1994],[-360,-1995],[-367,-1997],[-370,-2003],[-372,-2011],[-375,-2017],[-382,-2019],[-413,-2019],[-420,-2018],[-427,-2014],[-432,-2009],[-440,-1996],[-447,-1987],[-454,-1980],[-465,-1970],[-470,-1966],[-475,-1963],[-487,-1957],[-503,-1952],[-526,-1953],[-542,-1959],[-562,-1974],[-595,-1990],[-610,-1996],[-627,-1998],[-719,-2001],[-752,-2000],[-784,-1994],[-876,-1972],[-939,-1946],[-967,-1932],[-992,-1913],[-1025,-1884],[-1042,-1866],[-1056,-1845],[-1085,-1790],[-1103,-1761],[-1124,-1735],[-1172,-1685],[-1182,-1672],[-1190,-1658],[-1194,-1642],[-1197,-1626],[-1200,-1552],[-1203,-1533],[-1210,-1514],[-1224,-1487],[-1229,-1480],[-1234,-1475],[-1241,-1470],[-1342,-1414],[-1368,-1403],[-1395,-1397],[-1500,-1384],[-1681,-1379],[-1689,-1378],[-1697,-1375],[-1704,-1371],[-1710,-1365],[-1774,-1298],[-1784,-1285],[-1792,-1271],[-1797,-1256],[-1800,-1239],[-1807,-1171],[-1813,-1139],[-1826,-1110],[-1856,-1058],[-1861,-1048],[-1864,-1037],[-1878,-974],[-1884,-953],[-1895,-934],[-1909,-917],[-1960,-864],[-1967,-855],[-1971,-844],[-1976,-820],[-1968,-745],[-1952,-675],[-1945,-600],[-1958,-465],[-1965,-346],[-1964,-230],[-1958,-148],[-1958,-130],[-1960,-112],[-1964,-92],[-1967,-80],[-1972,-70],[-1979,-60],[-1996,-41],[-2002,-33],[-2007,-25],[-2010,-15],[-2011,-5],[-2019,126],[-2017,378],[-1992,524],[-1967,656],[-1967,860],[-1969,875],[-1973,890],[-1981,904],[-2003,935],[-2009,946],[-2014,958],[-2019,974],[-2022,985],[-2023,997],[-2023,1015],[-2022,1028],[-2020,1040],[-2005,1092],[-1979,1163],[-1972,1178],[-1963,1191],[-1951,1202],[-1937,1212],[-1864,1254],[-1857,1258],[-1851,1264],[-1847,1270],[-1844,1277],[-1842,1285],[-1839,1309],[-1835,1330],[-1829,1350],[-1811,1400],[-1807,1414],[-1806,1428],[-1806,1543],[-1806,1646],[-1808,1655],[-1814,1663],[-1860,1703],[-1872,1712],[-1885,1719],[-1899,1723],[-1914,1726],[-1953,1730],[-1961,1730],[-1969,1729],[-1976,1726],[-1983,1722],[-1989,1717],[-1995,1711],[-2012,1686],[-2017,1679],[-2019,1672],[-2020,1665],[-2019,1658],[-2017,1651],[-2012,1643],[-1956,1565],[-1953,1560],[-1952,1554],[-1952,1401],[-1943,1295],[-1943,1263],[-1950,1232],[-1970,1166],[-2018,1055],[-2022,1044],[-2023,1032],[-2023,1006],[-2014,962],[-1998,900],[-1993,871],[-1993,841],[-2007,670],[-2012,639],[-2021,610],[-2039,562],[-2044,547],[-2045,531],[-2048,302],[-2042,112],[-2044,-9],[-2048,-35],[-2056,-61],[-2075,-102],[-2078,-109],[-2079,-117],[-2080,-125],[-2079,-177],[-2081,-220],[-2090,-386],[-2091,-540],[-2086,-687],[-2085,-697],[-2082,-706],[-2064,-746],[-2059,-754],[-2054,-760],[-2047,-766],[-2040,-771],[-2032,-774],[-1994,-786],[-1986,-791],[-1981,-799],[-1976,-820],[-1975,-868],[-1972,-890],[-1967,-911],[-1911,-1076],[-1868,-1242],[-1861,-1263],[-1850,-1281],[-1834,-1297],[-1778,-1348],[-1750,-1367],[-1719,-1380],[-1596,-1416],[-1563,-1424],[-1529,-1429],[-1392,-1440],[-1370,-1440],[-1349,-1437],[-1321,-1430],[-1310,-1428],[-1299,-1428],[-1289,-1430],[-1279,-1434],[-1249,-1447],[-1241,-1453],[-1237,-1460],[-1236,-1470],[-1239,-1503],[-1234,-1601],[-1230,-1631],[-1219,-1660],[-1202,-1691],[-1191,-1708],[-1178,-1723],[-1161,-1736],[-1115,-1765],[-1093,-1782],[-1074,-1803],[-1016,-1882],[-998,-1902],[-977,-1919],[-896,-1970],[-839,-1994],[-811,-2004],[-783,-2008],[-664,-2017],[-651,-2016],[-638,-2014],[-626,-2010],[-588,-1993],[-581,-1990],[-575,-1985],[-562,-1974],[-542,-1959],[-526,-1953],[-503,-1952],[-487,-1957],[-475,-1963],[-470,-1966],[-466,-1971],[-447,-1992],[-440,-1998],[-434,-2003],[-426,-2006],[-400,-2016],[-333,-2018],[-205,-2024],[-46,-2014],[149,-2015],[391,-2017],[519,-2001],[531,-1999],[543,-1994],[554,-1988],[564,-1979],[587,-1956],[594,-1947],[600,-1937],[604,-1927],[605,-1915],[612,-1790],[623,-1656],[625,-1648],[627,-1641],[631,-1635],[635,-1629],[641,-1624],[661,-1610],[668,-1606],[676,-1604],[684,-1605],[692,-1609],[710,-1620],[717,-1626],[722,-1632],[726,-1640],[727,-1649],[733,-1718],[736,-1737],[742,-1754],[752,-1770],[772,-1796],[784,-1810],[799,-1821],[816,-1828],[856,-1842],[888,-1850],[921,-1853],[1030,-1855],[1169,-1858],[1320,-1866],[1466,-1881],[1534,-1824],[1558,-1800],[1565,-1795],[1571,-1791],[1578,-1790],[1586,-1790],[1656,-1800],[1690,-1807],[1722,-1817],[1769,-1836],[1799,-1851],[1826,-1872],[1894,-1937],[1909,-1954],[1920,-1973],[1928,-1994],[1943,-2054],[1946,-2068],[1946,-2083],[1944,-2097],[1940,-2111],[1915,-2175],[1910,-2185],[1902,-2192],[1891,-2200],[1882,-2203],[1873,-2200],[1814,-2160],[1747,-2124],[1716,-2110],[1684,-2100],[1536,-2066],[1410,-2051],[1270,-2051],[1060,-2048],[947,-2068],[930,-2070],[912,-2069],[822,-2062],[804,-2061],[786,-2062],[741,-2068],[626,-2086],[456,-2134],[330,-2150],[296,-2151],[263,-2145],[147,-2111],[34,-2054],[-57,-1999]]},"M4":{"color":"#6ee7d9","stops":[["Рубиновая · спавн",1049,-735],["Главный вокзал",797,-645]],"path":[[1074.5,-668.5],[1074.5,-755.5],[1074.466,-757.025],[1074.363,-758.548],[1074.192,-760.064],[1073.954,-761.571],[1073.648,-763.066],[1073.275,-764.545],[1072.836,-766.007],[1072.332,-767.447],[1071.764,-768.863],[1071.133,-770.252],[1070.44,-771.611],[1069.687,-772.939],[1068.876,-774.231],[1068.007,-775.485],[1067.082,-776.699],[1066.104,-777.87],[1065.075,-778.996],[1063.996,-780.075],[1062.87,-781.104],[1061.699,-782.082],[1060.485,-783.007],[1059.23,-783.875],[1057.939,-784.687],[1056.611,-785.44],[1055.252,-786.133],[1053.863,-786.764],[1052.447,-787.332],[1051.007,-787.836],[1049.545,-788.275],[1048.066,-788.648],[1046.571,-788.954],[1045.064,-789.192],[1043.548,-789.363],[1042.025,-789.466],[1040.5,-789.5],[857.5,-789.5],[855.975,-789.466],[854.452,-789.363],[852.936,-789.192],[851.429,-788.954],[849.934,-788.648],[848.455,-788.275],[846.993,-787.836],[845.553,-787.332],[844.137,-786.764],[842.748,-786.133],[841.389,-785.44],[840.061,-784.687],[838.769,-783.875],[837.515,-783.007],[836.301,-782.082],[835.13,-781.104],[834.004,-780.075],[832.925,-778.996],[831.896,-777.87],[830.918,-776.699],[829.993,-775.485],[829.125,-774.231],[828.313,-772.939],[827.56,-771.611],[826.867,-770.252],[826.236,-768.863],[825.668,-767.447],[825.164,-766.007],[824.725,-764.545],[824.352,-763.066],[824.046,-761.571],[823.808,-760.064],[823.637,-758.548],[823.534,-757.025],[823.5,-755.5],[823.5,-668.5],[823.5,-581.5],[823.534,-579.975],[823.637,-578.452],[823.808,-576.936],[824.046,-575.429],[824.352,-573.934],[824.725,-572.455],[825.164,-570.993],[825.668,-569.553],[826.236,-568.137],[826.867,-566.748],[827.56,-565.389],[828.313,-564.061],[829.125,-562.769],[829.993,-561.515],[830.918,-560.301],[831.896,-559.13],[832.925,-558.004],[834.004,-556.925],[835.13,-555.896],[836.301,-554.918],[837.515,-553.993],[838.769,-553.125],[840.061,-552.313],[841.389,-551.56],[842.748,-550.867],[844.137,-550.236],[845.553,-549.668],[846.993,-549.164],[848.455,-548.725],[849.934,-548.352],[851.429,-548.046],[852.936,-547.808],[854.452,-547.637],[855.975,-547.534],[857.5,-547.5],[1040.5,-547.5],[1042.025,-547.534],[1043.548,-547.637],[1045.064,-547.808],[1046.571,-548.046],[1048.066,-548.352],[1049.545,-548.725],[1051.007,-549.164],[1052.447,-549.668],[1053.863,-550.236],[1055.252,-550.867],[1056.611,-551.56],[1057.939,-552.313],[1059.23,-553.125],[1060.485,-553.993],[1061.699,-554.918],[1062.87,-555.896],[1063.996,-556.925],[1065.075,-558.004],[1066.104,-559.13],[1067.082,-560.301],[1068.007,-561.515],[1068.876,-562.769],[1069.687,-564.061],[1070.44,-565.389],[1071.133,-566.748],[1071.764,-568.137],[1072.332,-569.553],[1072.836,-570.993],[1073.275,-572.455],[1073.648,-573.934],[1073.954,-575.429],[1074.192,-576.936],[1074.363,-578.452],[1074.466,-579.975],[1074.5,-581.5]]}},routesBox=$('transportChoice'),schedule=$('transportLink');
 let ride=null, stopsOnMap=[];
 function drawService(){
  stopsOnMap=[];
  if(!ride)return;
  ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
  ctx.beginPath();
  ride.path.forEach(([x,z],k)=>k?ctx.lineTo(sx(x),sz(z)):ctx.moveTo(sx(x),sz(z)));
  ctx.closePath();
  ctx.lineWidth=7;ctx.strokeStyle='#142327e6';ctx.stroke();
  ctx.lineWidth=3.7;ctx.strokeStyle=ride.color;ctx.stroke();
  ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  ride.stops.forEach(([name,a,b],idx)=>{
   let x=sx(a+.5),y=sz(b+.5);
   if(x<-18||y<-18||x>W+18||y>H+18)return;
   let ox=x,oy=y;
   for(let j=1;j<=16&&stopsOnMap.some(s=>Math.hypot(s.x-x,s.y-y)<21);j++){
    x=ox+Math.cos(j*2.4)*(19+j);y=oy+Math.sin(j*2.4)*(19+j);
   }
   ctx.lineWidth=2;ctx.strokeStyle='#fff9eb';ctx.beginPath();ctx.moveTo(ox,oy);ctx.lineTo(x,y);ctx.stroke();
   ctx.fillStyle='#fffcf4';ctx.beginPath();ctx.arc(x,y,10,0,Math.PI*2);ctx.fill();
   ctx.strokeStyle='#14191d';ctx.stroke();
   ctx.fillStyle='#15171f';ctx.fillText(String(idx+1),x,y+.5);
   stopsOnMap.push({x,y,idx,name});
  });
  // The badge identifies the line at the first stop. It never simulates a live vehicle.
  const first=stopsOnMap.find(s=>s.idx===0);
  if(first){
   const code=routesBox.value,rail=code.startsWith('M'),ship=code==='F'||code==='C';
   const label=ship?(code==='F'?'Острова':'Берег'):code;
   const width=ship?74:49,h=23;
   let dx=first.x+14+width>W-64?first.x-14-width:first.x+14;
   let dy=first.y-12;
   for(const [x,y] of [[dx,dy],[first.x-width/2,first.y+16],[first.x-width/2,first.y-39]]){
    if(x>=3&&x+width<=W-4&&y>=59&&y+h<H-38&&!stopsOnMap.some(s=>s.x>x-11&&s.x<x+width+11&&s.y>y-11&&s.y<y+h+11)){
     dx=x;dy=y;break;
    }
   }
   if(dx>=2&&dy>=55&&dy+h<H-32&&dx+width<W-2&&!stopsOnMap.some(s=>s.x>dx-10&&s.x<dx+width+10&&s.y>dy-10&&s.y<dy+h+10)){
    ctx.save();ctx.translate(dx,dy);ctx.fillStyle='#191920';ctx.lineWidth=1.6;ctx.strokeStyle=ride.color;
    ctx.beginPath();ctx.roundRect(0,0,width,h,7);ctx.fill();ctx.stroke();
    ctx.fillStyle=ride.color;
    if(ship){ctx.beginPath();ctx.moveTo(4,11);ctx.lineTo(20,11);ctx.lineTo(16,16);ctx.lineTo(8,16);ctx.fill();ctx.fillRect(8,7,9,3)}
    else{ctx.beginPath();ctx.roundRect(6,4,13,13,3);ctx.fill();ctx.fillRect(7,16,3,3);ctx.fillRect(15,16,3,3);
     ctx.fillStyle='#191920';ctx.fillRect(8,7,9,5);ctx.fillRect(8,14,2,1.5);ctx.fillRect(15,14,2,1.5);
     if(rail){ctx.fillRect(12,7,1,6);ctx.fillStyle=ride.color;ctx.fillRect(6,19,13,1)}
    }
    ctx.fillStyle='#fff9eb';ctx.font='bold 12px system-ui';ctx.fillText(label,(width+20)/2,h/2+.5);ctx.restore();
    stopsOnMap.push({x:dx+width*.5,y:dy+h*.5,idx:0,left:dx,right:dx+width});
   }
  }
  ctx.restore();
 }
 function pickService(x,y){
  let nearest=null,d=15;
  for(let p of stopsOnMap){
   const q=Math.hypot(x-p.x,y-p.y);
   if(p.left!==undefined&&x>=p.left&&x<=p.right&&Math.abs(y-p.y)<12){nearest=p;break}
   if(q<d){nearest=p;d=q}
  }
  if(!nearest)return false;
  location.href='/transport.html?stop='+(nearest.idx+1)+'#'+routesBox.value;
  return true;
 }
 function selectService(){
  const id=routesBox.value;ride=services[id]||null;
  schedule.href='/transport.html'+(ride?'#'+id:'');
  if(ride){
   stop();
   let xx=ride.path.map(p=>p[0]),zz=ride.path.map(p=>p[1]);
   let x=Math.min(...xx),z=Math.min(...zz),dx=Math.max(...xx)-x,dz=Math.max(...zz)-z;
   view.s=clamp(Math.min(Math.max(125,W-126)/(dx+60),Math.max(124,H-159)/(dz+60)),.03125,5);
   pan(x+dx/2+26/view.s,z+dz/2-8/view.s);
   schedule.textContent='Остановки ↗';
  } else schedule.textContent='Расписание ↗';
  invalidate();
 }
 if(routesBox)routesBox.addEventListener('change',selectService);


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
  if(!ride||focusedPlace)drawPlaces();else placeHits=[];
  drawService();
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
   if(ride&&pickService(x,y)){drag=null;return}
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
