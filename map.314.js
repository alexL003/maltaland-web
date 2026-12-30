'use strict';
(() => {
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
  c.width=W*dpr;c.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);invalidate()};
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
 function draw(now){
  frame=0;if(!W||!H)return;
  let target=people.find(p=>p.n===follow);
  if(target){const v=pos(target,now);pan(v.x,v.z)}
  ctx.clearRect(0,0,W,H);ctx.save();clipTerrain();const msg=ground();ctx.restore();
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
  let id=JSON.stringify([q,online,errors>0||missed,errors>=2,follow,visible.map(p=>[p.n,p.x,p.z])]);if(lastList===id)return;lastList=id;
  let box=$('list'),old=box.scrollTop,focused=document.activeElement&&document.activeElement.getAttribute('data-nick');
  $('count').textContent=online?String(people.length):'—';let frag=document.createDocumentFragment();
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
 $('search').onsubmit=e=>{e.preventDefault();find()};
 $('nickname').oninput=()=>{wanted='';renderList()};$('following').onclick=stop;
 $('home').onclick=$('spawn').onclick=home;
 function zoom(f,x=W*.5,y=H*.5){let [px,pz]=world(x,y);view.s=clamp(view.s*f,.03125,9);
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
  const text=online?(fresh&&!backup?'В эфире':fresh?'Часть карты из копии':backup?'Копия · игроки в сети':'Игроки в сети'):
   errors||missed?(backup?'Копия карты':'Нет связи'):'Подключение';
  const label=$('state');
  if(label.textContent!==text)label.textContent=text;
  label.className=online?'live':'';
  const info=(online?(source.live===ALTERNATE?'Позиции игроков поступают напрямую с Survival. ':'Позиции игроков обновляются через основной адрес. '):'Позиции игроков пока недоступны. ')+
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
  if(livePending||document.hidden)return;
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
  const start=new URLSearchParams(location.hash.slice(1)).get('player')||new URLSearchParams(location.search).get('player');
  if(nickOK(start)){
   $('nickname').value=start;wanted=start.toLowerCase();select('');
   if(people.some(p=>p.n.toLowerCase()===wanted))find()
  }else if(!location.hash){$('nickname').value='';home()}
 }
 addEventListener('hashchange',readLink);readLink();
 if(typeof ResizeObserver==='function')new ResizeObserver(resize).observe(c);
 window.addEventListener('resize',resize);
 window.addEventListener('orientationchange',()=>setTimeout(resize,250));
 resize();refreshAtlas();refresh()
})();
