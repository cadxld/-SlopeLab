import {mapPoint, corners, contrastSignal, correlate, gridWidth, gridHeight, masked} from './epoch-registration.js';
import {changes} from './epoch-study.js';
import {markKinds} from './mark-geometry.js';

function signal(frame,masks,side) {
  const canvas=document.createElement('canvas'),w=gridWidth,h=gridHeight;
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d');
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(frame.img,0,0,w,h);
  const pixels=ctx.getImageData(0,0,w,h).data;
  const gray=new Float32Array(w*h);
  for (let i=0;i<gray.length;i++) {
    const k=i*4;
    gray[i]=pixels[k+3]<240 || masked(masks,side,[(i%w+.5)/w,(Math.floor(i/w)+.5)/h])
      ? NaN : pixels[k]*.299+pixels[k+1]*.587+pixels[k+2]*.114;
  }
  return contrastSignal(gray);
}
export function matchFrames(pair,a,b) {
  if (pair.field==='none') return {reason:'无共同视场，已停止自动配准。'};
  if (Math.abs(a.width*b.height/(a.height*b.width)-1)>.035) {
    return {reason:'宽高比差异较大，停止自动配准。若有局部重叠，请手动标记。'};
  }
  return correlate(signal(a,pair.masks,'a'),signal(b,pair.masks,'b'));
}

const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
export const startView=()=>({zoom:1,cx:.5,cy:.5,split:50,alpha:50,mode:'side',tool:'pan',kind:'crack',draft:[],showMarks:true});
function viewport(frame,w,h,view) {
  const fit=Math.min(w/frame.width,h/frame.height)*view.zoom;
  const width=frame.width*fit, height=frame.height*fit;
  const left=w/2-view.cx*width,top=h/2-view.cy*height;
  return {left,top,width,height,
    point:([x,y])=>[left+x*width,top+y*height],
    read:(x,y)=>[(x-left)/width,(y-top)/height]};
}
function path(ctx,points,close=true) {
  ctx.beginPath();
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  if(close) ctx.closePath();
}
function outline(ctx,points,color,dash=[],closed=true) {
  ctx.save();
  path(ctx,points,closed);
  ctx.lineWidth=4;ctx.strokeStyle='#10231d99';ctx.stroke();
  ctx.setLineDash(dash);
  ctx.lineWidth=2;ctx.strokeStyle=color;ctx.stroke();
  ctx.restore();
}
function pin(ctx,[x,y],name,color) {
  ctx.save();
  ctx.fillStyle=color;ctx.lineWidth=2;ctx.strokeStyle='#0b201b';
  ctx.beginPath();ctx.arc(x,y,4.7,0,2*Math.PI);ctx.fill();ctx.stroke();
  ctx.font='bold 12px sans-serif';
  const w=ctx.measureText(name).width+10;
  ctx.fillStyle='#10231ded';
  ctx.fillRect(x+6,y-21,w,18);
  ctx.fillStyle=color;ctx.fillText(name,x+11,y-8);
  ctx.restore();
}
function hatch(ctx,pts) {
  ctx.save();
  path(ctx,pts);ctx.clip();
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
  ctx.fillStyle='#27172788';ctx.fillRect(x,y,w,h);
  ctx.strokeStyle='#ffb2d8';ctx.lineWidth=1.5;
  ctx.beginPath();
  for(let i=-h;i<w;i+=10) {ctx.moveTo(x+i,y+h);ctx.lineTo(x+i+h,y);}
  ctx.stroke();ctx.restore();
  outline(ctx,pts,'#ffb2d8',[6,3]);
}

function display(canvas,context,pair,reg,view) {
  const {width:w,height:h}=canvas.getBoundingClientRect();
  if (!w||!h) return;
  const side=canvas.dataset.canvas,over=side==='mix',frame=over?context.a:context[side];
  const ratio=Math.min(2,window.devicePixelRatio||1);
  const c=canvas.getContext('2d');
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  c.scale(ratio,ratio);
  const v=viewport(frame,w,h,view);
  c.drawImage(frame.img,v.left,v.top,v.width,v.height);
  if (over&&reg.matrix) {
    c.save();
    path(c,reg.region.map(v.point));c.clip();
    if (view.mode==='swipe') {
      const div=w*view.split/100;
      c.beginPath();c.rect(div,0,w-div,h);c.clip();
    } else c.globalAlpha=view.alpha/100;
    c.translate(v.left,v.top);c.scale(v.width,v.height);
    c.transform(...reg.matrix);c.drawImage(context.b.img,0,0,1,1);
    c.restore();
  }
  c.save();
  c.beginPath();c.rect(v.left,v.top,v.width,v.height);c.clip();
  if (reg.matrix) outline(c,reg.region.map(p=>v.point(side==='b'?mapPoint(reg.back,p):p)),'#64f5e3',[7,5]);
  for(const which of over?['a','b']:[side]) {
    const pos=p=>v.point(which==='b'&&over?mapPoint(reg.matrix,p):p);
    if (view.showMarks) for (const m of context[which].marks||[]) {
      const pts=m.points.map(pos);
      if (pts.length>1) outline(c,pts,markKinds[m.kind].color,[3,3],m.type==='polygon');
      pin(c,pts[0],'原'+m.serial,markKinds[m.kind].color);
    }
    for(const p of pair.points) pin(c,pos(p[which]),p.id,p.role==='control'?'#79ffe0':'#ffeb8c');
    for(const row of pair.candidates) {
      if (!row[which]) continue;
      const pts=row.box?corners(...row[which]):[row[which]];
      const color=changes[row.kind][1];
      if (row.box) outline(c,pts.map(pos),color,which==='a'?[6,3]:[]);
      pin(c,pos(pts[0]),row.id+(over?which.toUpperCase():''),color);
    }
    for(const m of pair.masks.filter(m=>m.side===which)) hatch(c,corners(...m.box).map(pos));
    for(const d of view.draft.filter(d=>d.side===which)) pin(c,pos(d.p),'待配对','#fff');
  }
  c.restore();
  if (over && view.mode==='swipe') {
    const x=w*view.split/100;
    c.strokeStyle='white';c.lineWidth=2;c.fillStyle='#123d34';
    c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke();
    c.beginPath();c.arc(x,h/2,16,0,2*Math.PI);c.fill();c.stroke();
    c.fillStyle='#fff';c.font='bold 17px sans-serif';c.fillText('↔',x-9,h/2+5);
  }
  return v;
}

export function attachStage(root,context,pair,reg,view,onPoint) {
  const els=[...root.querySelectorAll('[data-canvas]')];
  const inputs=root.querySelectorAll('[data-range]');
  const boxes=new Map();
  function paint() {
    for(const el of els) boxes.set(el,display(el,context,pair,reg,view));
    for(const input of inputs) {
      const key=input.dataset.range;
      input.value=key==='zoom'?Math.round(view.zoom*100):view[key];
      input.nextElementSibling.textContent=input.value+'%';
    }
  }
  for (const input of inputs) input.oninput=()=>{
    if (input.dataset.range==='zoom') view.zoom=+input.value/100;
    else view[input.dataset.range]=+input.value;
    paint();
  };
  const observer=new ResizeObserver(paint);
  for (const el of els) {
    observer.observe(el);
    const local=e=>{
      const rect=el.getBoundingClientRect();
      return [e.clientX-rect.left,e.clientY-rect.top];
    };
    let drag;
    el.onwheel=e=>{
      e.preventDefault();
      const [x,y]=local(e),before=boxes.get(el).read(x,y);
      view.zoom=clamp(view.zoom*Math.exp(-e.deltaY*.0015),1,12);
      const v=viewport(context[el.dataset.canvas]||context.a,el.clientWidth,el.clientHeight,view);
      const after=v.read(x,y);
      view.cx=clamp(view.cx+before[0]-after[0],0,1);
      view.cy=clamp(view.cy+before[1]-after[1],0,1);
      if (view.zoom===1) view.cx=view.cy=.5;
      paint();
    };
    el.onpointerdown=e=>{
      if (!e.isPrimary||e.button!==0) return;
      const [x,y]=local(e);
      const split=view.mode==='swipe' && Math.abs(x-view.split*el.clientWidth/100)<24;
      drag={x,y,split,cx:view.cx,cy:view.cy};
      el.setPointerCapture(e.pointerId);
    };
    el.onpointermove=e=>{
      if (!drag || !e.isPrimary) return;
      const [x,y]=local(e),v=boxes.get(el);
      if (Math.hypot(x-drag.x,y-drag.y)>4) drag.moved=true;
      if (drag.split) view.split=clamp(Math.round(x*100/el.clientWidth),0,100);
      else if (drag.moved) {
        view.cx=clamp(drag.cx-(x-drag.x)/v.width,0,1);
        view.cy=clamp(drag.cy-(y-drag.y)/v.height,0,1);
      }
      paint();
    };
    el.onpointercancel=()=>{drag=null;};
    el.onpointerup=e=>{
      if (!drag || !e.isPrimary) return;
      const d=drag;drag=null;
      if (d.split||d.moved||view.tool==='pan'||view.mode!=='side') return;
      const coords=boxes.get(el).read(...local(e));
      if(coords.every(t=>t>=0&&t<=1)) onPoint(el.dataset.canvas,coords);
    };
  }
  paint();
  return {paint,stop:()=>observer.disconnect()};
}
