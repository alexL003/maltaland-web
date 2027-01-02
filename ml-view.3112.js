'use strict';
// A single orthographic scene. A depth buffer, UVs and directional lighting work
// on Android devices and laptops even when WebGL context creation is disabled.
(()=>{
 const F=[[1,0,3],[4,5,6],[0,4,2],[5,1,7],[0,1,4],[6,7,2]];
 // indices use binary corners with bit 0 = high X, bit 1 = low Y, bit 2 = high Z
 const clamp=(n,l,h)=>Math.max(l,Math.min(n,h));
 const rad=Math.PI/180;
 async function texture(source){
  const im=new Image();im.src='data:image/png;base64,'+source;
  await im.decode();
  const c=document.createElement('canvas');c.width=im.width;c.height=im.height;
  const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0);
  const bytes=g.getImageData(0,0,c.width,c.height).data;
  let blend=false;for(let i=3;i<bytes.length;i+=4)if(bytes[i]>12&&bytes[i]<245){blend=true;break}
  return {data:bytes,w:c.width,h:c.height,blend}
 }
 function mesh(textures,blocks){
  const faces=[],bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
  for(const [b,r,m] of blocks){
   const pts=[];
   let [ox,oy,oz,ax,ay,az]=r||[0,0,0,0,0,0];
   let ca=Math.cos(ax*rad),sa=Math.sin(ax*rad),cb=Math.cos(ay*rad),sb=Math.sin(ay*rad),cc=Math.cos(az*rad),sc=Math.sin(az*rad);
   for(let i=0;i<8;i++){
    let x=b[i&1?3:0]-ox,y=b[i&2?1:4]-oy,z=b[i&4?5:2]-oz;
    [z,y]=[z*ca+y*sa,y*ca-z*sa];[x,z]=[x*cb+z*sb,z*cb-x*sb];[x,y]=[x*cc-y*sc,y*cc+x*sc];
    const v=[x+ox,y+oy,z+oz];
    for(let k=0;k<3;k++){bounds[k]=Math.min(bounds[k],v[k]);bounds[k+3]=Math.max(bounds[k+3],v[k])}
    pts.push(v)
   }
   for(let f=0;f<6;f++){
    const slot=typeof m==='number'?m:m[f];if(slot===-1)continue;
    const [tid,u,v,U,V,angle]=Array.isArray(slot)?slot:[slot,0,0,16,16,0];
    const t=textures[tid];if(!t)continue;
    let [a,b,c]=F[f].map(j=>pts[j]);
    const d=a.map((n,j)=>b[j]+c[j]-n);
    let list=[a,b,d,c];const k=((angle/90)%4+4)%4;
    a=list[k];b=list[(k+1)%4];c=list[(k+3)%4];
    const p=b.map((n,j)=>n-a[j]),q=c.map((n,j)=>n-a[j]);
    const normal=[q[1]*p[2]-q[2]*p[1],q[2]*p[0]-q[0]*p[2],q[0]*p[1]-q[1]*p[0]];
    const len=Math.hypot(...normal);if(len<1e-8)continue;
    faces.push({a,p,q,n:normal.map(n=>n/len),t,u:u*t.w/16,v:v*t.h/16,du:(U-u)*t.w/16,dv:(V-v)*t.h/16})
   }
  }
  if(!faces.length)throw Error('empty');
  const dim=bounds.slice(0,3).map((lo,i)=>bounds[i+3]-lo);
  for(const face of faces)face.a=face.a.map((n,i)=>n-bounds[i]-dim[i]/2);
  return {faces,dim}
 }
 function render(model,image,depth,yaw,pitch,zoom,portrait=false){
  const {faces,dim}=model,{width:w,height:h,data}=image;
  data.fill(0);depth.fill(-Infinity);
  const cy=Math.cos(yaw),sy=Math.sin(yaw),ca=Math.cos(pitch),sa=Math.sin(pitch);
  const scale=zoom*Math.min(w*(portrait?.78:.90)/Math.hypot(dim[0],dim[2]),h*(portrait?.88:.81)/(dim[1]+(portrait?.07:.28)*dim[2]));
  const project=(x,y,z)=>{let l=z*cy-x*sy;return [(x*cy+z*sy)*scale,(l*sa-y*ca)*scale,l*ca+y*sa]};
  const blend=[];
  function paint(face,last=false){
   const {a,p,q,n,t,u,v,du,dv}=face;
   const nz=(n[2]*cy-n[0]*sy)*ca+n[1]*sa;if(nz<.00005)return;
   if(t.blend&&!last){blend.push(face);return}
   const [xo,yo,zo]=project(a[0],a[1],a[2]),[xx,xy,xz]=project(p[0],p[1],p[2]),[yx,yy,yz]=project(q[0],q[1],q[2]);
   const det=xx*yy-xy*yx;if(Math.abs(det)<.01)return;
   const x0=xo+w*.5-.5,y0=yo+h*(portrait?.49:.505)-.5;
   let left=Math.max(0,Math.ceil(x0+Math.min(0,xx)+Math.min(0,yx))),right=Math.min(w-1,Math.floor(x0+Math.max(0,xx)+Math.max(0,yx)));
   let top=Math.max(0,Math.ceil(y0+Math.min(0,xy)+Math.min(0,yy))),bot=Math.min(h-1,Math.floor(y0+Math.max(0,xy)+Math.max(0,yy)));
   if(left>right||top>bot)return;
   const is=yy/det,js=-yx/det,it=-xy/det,jt=xx/det;
   const light=clamp(.72+.27*n[1]+.20*nz-.16*(n[0]*cy+n[2]*sy)+.08*a[1]/dim[1],.48,1.20);
   if(!portrait&&!t.blend){
    const rgba=t.data,twidth=t.w,mx=twidth-1,my=t.h-1;
    const zi=xz*is+yz*it;
    for(let y=top;y<=bot;y++){
     const i0=(left-x0)*is+(y-y0)*js,j0=(left-x0)*it+(y-y0)*jt;
     let lo=0,hi=right-left;
     if(is>0){lo=Math.max(lo,(-.00001-i0)/is);hi=Math.min(hi,(1.00001-i0)/is)}
     else if(is<0){lo=Math.max(lo,(1.00001-i0)/is);hi=Math.min(hi,(-.00001-i0)/is)}
     else if(i0<-.00001||i0>1.00001)continue;
     if(it>0){lo=Math.max(lo,(-.00001-j0)/it);hi=Math.min(hi,(1.00001-j0)/it)}
     else if(it<0){lo=Math.max(lo,(1.00001-j0)/it);hi=Math.min(hi,(-.00001-j0)/it)}
     else if(j0<-.00001||j0>1.00001)continue;
     lo=Math.ceil(lo);hi=Math.floor(hi);if(hi<lo)continue;
     let i=i0+lo*is,j=j0+lo*it,z=zo+xz*i+yz*j;
     for(let x=lo,idx=y*w+left+lo;x<=hi;x++,idx++,i+=is,j+=it,z+=zi){
      if(z+.000001<depth[idx])continue;
      let tx=(u+du*i)|0,ty=(v+dv*j)|0;
      const ci=(((ty<0?0:ty>my?my:ty)*twidth+(tx<0?0:tx>mx?mx:tx))<<2);
      const alpha=rgba[ci+3];if(alpha<10)continue;
      depth[idx]=z;const vi=idx<<2;
      data[vi]=rgba[ci]*light;data[vi+1]=rgba[ci+1]*light;data[vi+2]=rgba[ci+2]*light;data[vi+3]=alpha;
     }
    }
    return
   }
   for(let y=top;y<=bot;y++){
    let i=(left-x0)*is+(y-y0)*js,j=(left-x0)*it+(y-y0)*jt;
    for(let x=left,idx=y*w+left;x<=right;x++,idx++,i+=is,j+=it){
     if(i<-.00001||i>1.00001||j<-.00001||j>1.00001)continue;
     const z=zo+xz*i+yz*j;if(z+.000001<depth[idx])continue;
     const ci=(clamp(Math.floor(v+dv*j),0,t.h-1)*t.w+clamp(Math.floor(u+du*i),0,t.w-1))*4;
     const alpha=t.data[ci+3];if(alpha<10)continue;
     depth[idx]=z;
     const vi=idx*4;
     if(alpha>=246||!data[vi+3]){
      data[vi]=t.data[ci]*light;data[vi+1]=t.data[ci+1]*light;data[vi+2]=t.data[ci+2]*light;data[vi+3]=alpha
     }else{
      const k=alpha/255;for(let l=0;l<3;l++)data[vi+l]=data[vi+l]*(1-k)+t.data[ci+l]*k*light;
      data[vi+3]=alpha+(1-k)*data[vi+3]
     }
    }
   }
  }
  for(const f of faces)paint(f);
  for(const f of blend)paint(f,true);
 }
 function character(t,slim){
  const parts=[];
  function part(x,y,z,w,h,d,u,v,inflate=0,mirror=false){
   const face=(a,b,c,e)=>[0,(mirror?a+c:a)/4,b*16/t.h,(mirror?a:a+c)/4,(b+e)*16/t.h,0];
   const uv=[face(u+2*d+w,v+d,w,h),face(u+d,v+d,w,h),face(u,v+d,d,h),face(u+d+w,v+d,d,h),face(u+d,v,w,d),face(u+d+w,v,w,d)];
   if(mirror)[uv[2],uv[3]]=[uv[3],uv[2]];
   parts.push([[x-w/2-inflate,y-inflate,z-d/2-inflate,x+w/2+inflate,y+h+inflate,z+d/2+inflate],null,uv])
  }
  const a=slim?3:4,full=t.h===64;
  part(0,24,0,8,8,8,0,0);part(0,24,0,8,8,8,32,0,.4);
  part(0,12,0,8,12,4,16,16);part(-4-a/2,12,0,a,12,4,40,16);
  part(4+a/2,12,0,a,12,4,full?32:40,full?48:16,0,!full);
  part(-2,0,0,4,12,4,0,16);part(2,0,0,4,12,4,full?16:0,full?48:16,0,!full);
  if(full){
   part(0,12,0,8,12,4,16,32,.21);part(-4-a/2,12,0,a,12,4,40,32,.21);part(4+a/2,12,0,a,12,4,48,48,.21);
   part(-2,0,0,4,12,4,0,32,.21);part(2,0,0,4,12,4,0,48,.21)
  }
  return mesh([t],parts)
 }
 function viewer(c,portrait=false){
  let image,depth,model,frame=0,yaw,pitch,zoom,serial=0;
  const g=c.getContext('2d'),points=new Map();
  function draw(){
   frame=0;if(!model||!c.clientWidth||!c.clientHeight)return;
   let f=Math.min(devicePixelRatio*1.35,points.size?1:1.75, (points.size?520:1150)/c.clientWidth);
   let w=Math.max(1,Math.round(c.clientWidth*f)),h=Math.max(1,Math.round(c.clientHeight*f));
   if(!image||w!==c.width||h!==c.height){c.width=w;c.height=h;image=g.createImageData(w,h);depth=new Float32Array(w*h)}
   render(model,image,depth,yaw,pitch,zoom,portrait);g.putImageData(image,0,0)
  }
  function queue(){if(!frame)frame=requestAnimationFrame(draw)}
  function reset(){yaw=portrait?.30:-.88;pitch=portrait?.05:.22;zoom=1;queue()}
  function move(dx,dy,k=1){yaw+=dx;pitch=clamp(pitch+dy,-1.45,1.45);zoom=clamp(zoom*k,.55,2.5);queue()}
  function distance(){const [a,b]=points.values();return a&&b?Math.hypot(a[0]-b[0],a[1]-b[1]):0}
  c.onpointerdown=e=>{if(e.button!==0)return;c.setPointerCapture(e.pointerId);points.set(e.pointerId,[e.clientX,e.clientY])};
  c.onpointermove=e=>{let b=points.get(e.pointerId);if(!b)return;const d=distance();points.set(e.pointerId,[e.clientX,e.clientY]);if(d)move(0,0,distance()/d);else move((e.clientX-b[0])*.012,(e.clientY-b[1])*.009)};
  c.onpointerup=c.onpointercancel=c.onlostpointercapture=e=>{points.delete(e.pointerId);queue()};
  c.ondblclick=reset;c.onwheel=e=>{if(document.activeElement!==c&&!e.ctrlKey)return;e.preventDefault();move(0,0,e.deltaY<0?1.13:.885)};
  c.onkeydown=e=>{let d={ArrowLeft:[-.2,0],ArrowRight:[.2,0],ArrowUp:[0,.15],ArrowDown:[0,-.15],'+':[0,0,1.15],'-':[0,0,.87]}[e.key];if(e.key==='Home')reset();else if(d)move(...d);else return;e.preventDefault()};
  if(typeof ResizeObserver==='function')new ResizeObserver(queue).observe(c);else window.addEventListener('resize',queue);
  return {reset,move,clear(){serial++;model=null;image=depth=null;g.clearRect(0,0,c.width,c.height)},async load(data,slim=false){
   let id=++serial;
   const next=portrait?character(await texture(data),slim):mesh(await Promise.all(data[0].map(texture)),data[1]);
   if(id!==serial)return;model=next;reset();draw()
  }};
 }
 window.MaltaViewer=viewer;
})();
