import test from 'node:test';
import assert from 'node:assert/strict';
import {contrastSignal,correlate,mapPoint,registration,gridWidth as w,gridHeight as h} from '../epoch-registration.js';
import {changes,newPair,orient,markPair,gates,candidate,reviewCandidate,revise,evaluate,pairKey,timeline,updateFrame} from '../epoch-study.js';

const frame=(id,date,width=1000,height=800)=>({id,name:id,date,time:'',sequence:id.charCodeAt(0),width,height,
  scale:'2',tolerance:'1',station:'站位 1',direction:'东'});
function set() {
  const a=frame('A','2026-05-04'),b=frame('B','2026-05-06'),pair=newPair(a,b);
  pair.field='yes';
  return {a,b,pair,ctx:orient(pair,[a,b])};
}
const stable=[[.1,.1],[.9,.1],[.9,.9],[.1,.9]];
function fixture() {
  const f=set(),{a,b,pair,ctx}=f;
  for(const p of stable) markPair(pair,'control',p,p,a,b);
  for(const p of [[.3,.3],[.7,.7]]) markPair(pair,'check',p,p,a,b);
  pair.verify={geometry:'plane',scale:true,stable:true,independent:true,limit:'2',picking:'.5',basis:'模拟正视平面'};
  const reg=registration(pair,a,b),row=candidate(pair,'crack',[.46,.52],[.48,.52],false);
  reviewCandidate(row,pair,ctx,reg,{status:'人工确认',note:'同一点',uncertainty:'人工选点',same:true,interference:[]});
  return {...f,row,reg};
}
function texture(seed) {
  return Float32Array.from({length:w*h},()=>{seed=(seed*16807)%2147483647;return 25+seed%181;});
}
const src=texture(51);
const match=target=>correlate(contrastSignal(src),contrastSignal(target));

test('同图及正向光照变化不产生明显位置偏差，局部改变不左右全局对齐',()=>{
  for(const b of [src,src.map(x=>x*.7+20),src.map((x,i)=>i%w>50&&i%w<70&&i/w>36&&i/w<52?0:x)]) {
    const r=match(b);
    assert.ok(Math.hypot(r.matrix[4]*w,r.matrix[5]*h)<.05);
  }
});
test('机位平移按 B 到 A 的方向返回，不同纹理、平坦和重复纹理拒绝自动配准',()=>{
  const r=match(src.map((x,i)=>i%w>=7 && i>=4*w?src[i-7-4*w]:0));
  assert.ok(Math.abs(r.matrix[4]*w+7)<.1 && Math.abs(r.matrix[5]*h+4)<.1);
  assert.match(match(texture(63)).reason,/停止自动/);
  assert.ok(!match(src.map(()=>50)).matrix);
  const tiled=contrastSignal(src.map((x,i)=>i%5*50));
  assert.ok(!correlate(tiled,tiled).matrix);
});
test('三期与未知日期，人工确认和逆序修订保持照片对应点',()=>{
  const {a,b,pair}=set(),u=frame('C','');
  assert.deepEqual(timeline([u,b,a]).map(x=>x.name),['A','B','C']);
  const other=newPair(a,u);assert.equal(orient(other,[a,u]).ordered,false);
  other.first='C';assert.equal(orient(other,[a,u]).a.id,'C');
  const point=markPair(pair,'control',[.1,.2],[.4,.5],a,b);
  pair.masks=[{side:'a',box:[[0,0],[.1,.2]]}];
  const study={frames:[a,b],pairs:new Map([[pairKey(a,b),pair]])};
  updateFrame(study,a,{name:a.name,date:b.date});
  assert.equal(orient(pair,study.frames).ordered,false);
  updateFrame(study,a,{name:a.name,date:'2026-05-07'});
  assert.equal(orient(pair,study.frames).a.id,'B');
  assert.deepEqual(point.b,[.1,.2]);assert.equal(pair.masks[0].side,'b');
  assert.equal(pairKey(a,b),pairKey(b,a));
});
test('同图重采样与仿射变换，拟合和独立检查严格分离',()=>{
  const {a,b,pair}=set();
  b.width=500;b.height=400;b.scale='4';
  const m=[.9,-.02,.05,.88,.01,.07];
  for(const p of stable) markPair(pair,'control',mapPoint(m,p),p,a,b);
  const q=[.4,.45],p=mapPoint(m,q);p[0]+=.01;
  markPair(pair,'check',p,q,a,b);
  const result=registration(pair,a,b);
  assert.ok(result.fit.max<1e-7);
  assert.ok(Math.abs(result.tests.rms-10)<1e-7);
  assert.ok(!result.visible([.99,.5],[.99,.5]));
  assert.throws(()=>markPair(pair,'check',stable[0],stable[0],a,b),/重复/);
});
test('控制点共线、遮挡与无共同视场都会停止配准',()=>{
  const {a,b,pair}=set();
  for(const p of [[.1,.1],[.5,.5],[.8,.8]]) markPair(pair,'control',p,p,a,b);
  assert.match(registration(pair,a,b).reason,/共线/);
  pair.masks=[{side:'a',box:[[0,0],[.15,.15]]}];
  assert.match(registration(pair,a,b).reason,/遮挡/);
  pair.field='none';pair.auto={matrix:[1,0,0,1,0,0]};
  assert.match(registration(pair,a,b).reason,/无共同视场/);
  assert.equal(registration(pair,a,b).matrix,undefined);
});
test('20 px 人工确认点差只有完整核验后换算，任一条件缺失或高起伏不输出实际长度',()=>{
  const {ctx,pair,row,reg}=fixture();
  const value=evaluate(row,pair,reg,ctx);
  assert.ok(Math.abs(value.px-20)<1e-6 && Math.abs(value.mm-40)<1e-6);
  assert.ok(Math.abs(value.error-2.42)<1e-6);
  for(const change of [{geometry:'relief'},{geometry:'unknown'},{stable:false},{scale:false},{independent:false},{picking:20},{limit:0},{basis:''}]) {
    const alt={...pair,verify:{...pair.verify,...change}};
    assert.equal(evaluate(row,alt,reg,ctx).mm,undefined);
  }
  ctx.a.scale='4';assert.match(gates(pair,reg,ctx).gaps.join(),/不一致/);
  ctx.a.scale='2';pair.points.at(-1).a=[.71,.7];
  assert.match(gates(pair,registration(pair,ctx.a,ctx.b),ctx).gaps.join(),/超限/);
  revise(pair,'测点改变');
  assert.equal(evaluate(row,pair,reg,ctx).mm,undefined);
  assert.equal(evaluate(row,pair,reg,ctx).status,'条件已变，待复核');
  assert.ok(row.reviews[0].result.mm);
});
test('遮挡、视差、单期可见与区域标记均不能变成量测结果',()=>{
  const {ctx,pair,row,reg}=fixture();
  row.reviews[0].interference=['视差'];
  assert.equal(evaluate(row,pair,reg,ctx).mm,undefined);
  pair.masks.push({side:'b',box:[[.45,.5],[.5,.55]]});
  assert.equal(evaluate(row,pair,reg,ctx).px,undefined);
  for (const kind of Object.keys(changes)) {
    const region=[[.35,.4],[.6,.65]];
    const box=candidate(pair,kind,region,region,true);
    assert.match(evaluate(box,pair,reg,ctx).reason,/遮挡/);
    const single=candidate(pair,kind,null,region,true);
    assert.match(evaluate(single,pair,reg,ctx).reason,/单期/);
    assert.throws(()=>reviewCandidate(single,pair,ctx,reg,{status:'人工确认',note:'后来发现',uncertainty:'缺记录'}),/可见性/);
  }
});
