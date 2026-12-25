// All transforms map upright B coordinates to upright A, each in the unit square.
// Residuals are in original A pixels, never CSS pixels or thumbnail pixels.
export const mapPoint=([a,b,c,d,e,f],[x,y])=>[a*x+c*y+e,b*x+d*y+f];
export function inverse([a,b,c,d,e,f]) {
  const k=a*d-b*c;
  return [d/k,-b/k,-c/k,a/k,(c*f-d*e)/k,(b*e-a*f)/k];
}
export const corners=([a,b],[c,d])=>[[Math.min(a,c),Math.min(b,d)],[Math.max(a,c),Math.min(b,d)],
  [Math.max(a,c),Math.max(b,d)],[Math.min(a,c),Math.max(b,d)]];
const unit=corners([0,0],[1,1]);
const cross=([x,y],[a,b],[c,d])=>(a-x)*(d-y)-(b-y)*(c-x);
export const inside=(poly,p)=>poly.length>=3 && poly.every((a,i)=>cross(a,poly[(i+1)%poly.length],p)>=-1e-9);
export const area=poly=>Math.abs(poly.reduce((s,p,i)=>s+cross([0,0],p,poly[(i+1)%poly.length]),0)/2);

function hull(pts) {
  function half(points) {
    const out=[];
    for (const p of points) {
      while(out.length>1 && cross(out.at(-2),out.at(-1),p)<=0) out.pop();
      out.push(p);
    }
    return out.slice(0,-1);
  }
  const s=[...pts].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  return [...half(s),...half(s.reverse())];
}
function clip(subject,boundary) {
  let out=subject;
  for (let i=0;i<boundary.length && out.length;i++) {
    const side=p=>cross(boundary[i],boundary[(i+1)%boundary.length],p);
    const vertices=out;
    out=[];
    let prev=vertices.at(-1), before=side(prev);
    for (const p of vertices) {
      const now=side(p);
      if ((now<0)!==(before<0)) {
        const t=before/(before-now);
        out.push([prev[0]+t*(p[0]-prev[0]),prev[1]+t*(p[1]-prev[1])]);
      }
      if (now>=0) out.push(p);
      prev=p;before=now;
    }
  }
  return out;
}
export function masked(masks,side,[x,y]) {
  return masks.some(m=>m.side===side && inside(corners(...m.box),[x,y]));
}
export function distance(a,b,frame) {
  return Math.hypot((a[0]-b[0])*frame.width,(a[1]-b[1])*frame.height);
}
function stats(pairs,matrix,frame) {
  const residuals=pairs.map(p=>({id:p.id,error:distance(p.a,mapPoint(matrix,p.b),frame)}));
  return residuals.length?{n:residuals.length,residuals,max:Math.max(...residuals.map(p=>p.error)),
    rms:Math.sqrt(residuals.reduce((s,p)=>s+p.error*p.error,0)/residuals.length)}:null;
}

// Centered two-predictor least squares. Check points never enter the fit.
function affine(points) {
  const n=points.length;
  const mean=(side,i)=>points.reduce((s,p)=>s+p[side][i],0)/n;
  const cx=mean('b',0), cy=mean('b',1);
  const rows=points.map(p=>[p.b[0]-cx,p.b[1]-cy,p.a]);
  const dot=(i,j)=>rows.reduce((s,r)=>s+r[i]*r[j],0);
  const xx=dot(0,0), xy=dot(0,1), yy=dot(1,1), det=xx*yy-xy*xy;
  if (det<=1e-6*(xx+yy)**2) return null;
  function fit(i) {
    const m=mean('a',i);
    const dx=rows.reduce((s,[x,,a])=>s+x*(a[i]-m),0);
    const dy=rows.reduce((s,[,y,a])=>s+y*(a[i]-m),0);
    const u=(dx*yy-dy*xy)/det, v=(dy*xx-dx*xy)/det;
    return [u,v,m-u*cx-v*cy];
  }
  const [a,c,e]=fit(0),[b,d,f]=fit(1);
  return a*d-b*c>1e-8?[a,b,c,d,e,f]:null;
}

export function registration(pair,a,b) {
  const fail=reason=>({reason,region:[]});
  if (pair.field==='none') return fail('无共同视场，已停止配准。请改选能看见同一坡段的照片。');
  const controls=pair.points.filter(p=>p.role==='control');
  const check=pair.points.filter(p=>p.role==='check');
  const obscured=p=>masked(pair.masks,'a',p.a)||masked(pair.masks,'b',p.b);
  if (controls.some(obscured)) return fail('控制点位于遮挡区内，请重新选点。');
  let matrix,region,mode;
  if (controls.length) {
    if (controls.length<3) return fail('手动配准还需要 '+(3-controls.length)+' 对分散、非共线的稳定控制点。');
    if (pair.field!=='yes') return fail('请先核实两期确实覆盖同一坡段。');
    const ha=hull(controls.map(p=>p.a)), hb=hull(controls.map(p=>p.b));
    if (Math.min(area(ha),area(hb))<0.002) return fail('控制点共线或覆盖范围过小，无法可靠配准。');
    matrix=affine(controls);
    if (!matrix) return fail('几何关系退化或镜像，请核对同名点顺序。');
    region=clip(ha,hb.map(p=>mapPoint(matrix,p)));
    mode='manual';
  } else {
    if (!pair.auto?.matrix) return fail(pair.auto?.reason || '尚未配准。可尝试自动对齐，或手动选取稳定控制点。');
    matrix=pair.auto.matrix;
    region=clip(unit,unit.map(p=>mapPoint(matrix,p)));
    mode='auto';
  }
  if (area(region)<0.001) return fail('有效重叠区域过小，已停止配准。');
  const back=inverse(matrix);
  const visible=(p,q)=>[p,mapPoint(matrix,q)].every(t=>inside(region,t) &&
    !masked(pair.masks,'a',t) && !masked(pair.masks,'b',mapPoint(back,t)));
  const validChecks=check.filter(p=>!obscured(p)&&visible(p.a,p.b));
  const fit=stats(controls,matrix,a), tests=stats(validChecks,matrix,a);
  return {mode,matrix,back,region,visible,fit,tests,validChecks,
    controls,omitted:check.length-validChecks.length,ratio:area(region)};
}

export const gridWidth=112, gridHeight=88;
// A high pass reduces the effect of exposure and broad sky/ground gradients.
export function contrastSignal(gray,w=gridWidth,h=gridHeight) {
  const out=new Float32Array(w*h).fill(NaN);
  for (let y=2;y<h-2;y++) for (let x=2;x<w-2;x++) {
    const i=y*w+x;
    out[i]=gray[i]-(gray[i-2]+gray[i+2]+gray[i-2*w]+gray[i+2*w])/4;
  }
  return out;
}

// B translated by (dx,dy) into A. Require a distinct peak and spatially distributed texture.
export function correlate(a,b,w=gridWidth,h=gridHeight) {
  function score(dx,dy,quadrant=-1) {
    let n=0,sx=0,sy=0,xx=0,yy=0,xy=0;
    for (let j=Math.max(0,-dy);j<Math.min(h,h-dy);j++) {
      if (quadrant>=0 && +(j>=h/2)!==(quadrant>>1)) continue;
      for (let i=Math.max(0,-dx);i<Math.min(w,w-dx);i++) {
        if (quadrant>=0 && +(i>=w/2)!==(quadrant&1)) continue;
        const x=a[(j+dy)*w+i+dx],y=b[j*w+i];
        if (!Number.isFinite(x+y)) continue;
        n++;sx+=x;sy+=y;xx+=x*x;yy+=y*y;xy+=x*y;
      }
    }
    if (n<w*h*(quadrant<0?.4:.06)) return -1;
    const u=xx-sx*sx/n,v=yy-sy*sy/n;
    return Math.min(u,v)<4*n?-1:(xy-sx*sy/n)/Math.sqrt(u*v);
  }
  const rw=Math.floor(w*.22),rh=Math.floor(h*.22);
  let best={value:-2};
  const scores=[];
  for(let y=-rh;y<=rh;y++) for(let x=-rw;x<=rw;x++) {
    const item={x,y,value:score(x,y)};
    scores.push(item);
    if (item.value>best.value) best=item;
  }
  const {x,y,value}=best;
  const rival=scores.some(p=>(Math.abs(p.x-x)>2||Math.abs(p.y-y)>2)&&p.value>value-.07);
  const blocks=[0,1,2,3].filter(k=>score(x,y,k)>.55).length;
  if (value<.72 || rival || blocks<3 || Math.abs(x)===rw || Math.abs(y)===rh) {
    return {reason:'未找到可靠的共同视场，已停止自动配准。可能无重叠、纹理重复、遮挡或机位差异过大。请核对原图。'};
  }
  const refine=(l,r)=>(l-r)/(2*(l+r-2*value)||1);
  return {matrix:[1,0,0,1,(x+refine(score(x-1,y),score(x+1,y)))/w,
    (y+refine(score(x,y-1),score(x,y+1)))/h],score:value,blocks};
}
