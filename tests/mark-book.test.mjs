import assert from 'node:assert/strict';
import test from 'node:test';
import { MarkBook, addCandidates, entriesFor, attachEntry, isHypothesis } from '../mark-book.js';
import { visualHint, validGeometry } from '../mark-geometry.js';
import { traceEdge } from '../mark-edge.js';

const points = [[.1,.2],[.3,.4]];
const hint = {space:'normalized', type:'line', kind:'crack', points, evidence:'两侧有可见轮廓', ambiguity:'可能为接缝'};
const book = ()=>new MarkBook('a'.repeat(64),1200,800);
const review = location=>({kind:'site',observations:[{photo:1,area:'局部',sign:'线状痕迹',location}]});

test('方位文字、格式错误和未知单位均不给出几何',()=>{
  for(const loc of [undefined,null,'左上方',{}, {...hint,space:'pixel'}, {...hint,points:[[.1,.2],[2,3]]},
    {...hint,kind:'direction'}, {...hint,ambiguity:''}, {...hint,kind:'area'}, {...hint,points:[...points,points[0]]}]) {
    assert.equal(visualHint(loc),null);
  }
  assert.deepEqual(visualHint(hint),hint);
});
test('点线面校验过滤退化与自交边界',()=>{
  assert.ok(validGeometry('point',[[0,1]]));
  assert.ok(validGeometry('area',[[0,0],[1,0],[1,1],[0,1]]));
  assert.ok(!validGeometry('area',[[0,0],[1,1],[1,0],[0,1]]));
  assert.ok(!validGeometry('area',[[0,0],[.2,.2],[.4,.4]]));
  assert.ok(!validGeometry('point',[[NaN,1]]));
  assert.ok(!validGeometry('point',[[.1,'2']]));
});
test('逐图模型候选只入账一次，保持未确认并关联分析和文献',()=>{
  const photos=[{book:book()},{book:book()}];
  const turn={id:'round',photoCount:2,report:{...review(hint),scenarios:[],
    factors:[{name:'试验',citations:[1,2]}],references:[{number:1,id:'paper-a'},{number:2,url:'https://doi.org/10.1234/a'}]}};
  addCandidates(photos,turn);
  addCandidates(photos,turn);
  const b=photos[0].book;
  assert.equal(b.active.length,1);
  assert.equal(photos[1].book.active.length,0);
  const [m]=b.active;
  assert.equal(m.source,'model');
  assert.equal(m.confirmed,false);
  const [obs,factor]=entriesFor([turn],0);
  assert.deepEqual(m.links,[obs.id]);
  assert.deepEqual(attachEntry(m,factor).literatureIds,['paper-a','https://doi.org/10.1234/a']);
  assert.equal(entriesFor([turn],1).length,1);
});
test('人工改点保留假设、确认失效，撤销与重做也有独立版本',()=>{
  const b=book();
  const m=b.change('draw',{kind:'contact',points});
  b.change('confirm',{id:m.id,confirmed:true});
  const next=b.change('move',{id:m.id,points:[[.2,.1],[.3,.3]]});
  assert.equal(next.confirmed,false);
  assert.equal(next.layer,'correction');
  assert.ok(isHypothesis(next));
  assert.deepEqual(b.step().points,points);
  assert.deepEqual(b.step(true).points,next.points);
  assert.equal(b.change('delete',{id:m.id,deleted:true}).revision,6);
  assert.equal(b.active.length,0);
  assert.equal(b.step().revision,7);
  assert.equal(b.events[0].annotation.layer,'hypothesis');
  assert.ok(isHypothesis(b.change('draw',{kind:'direction',points})));
});
test('导入精确恢复，拒绝异图、伪造坐标、版本跳号和覆盖分叉，失败不留下部分记录',()=>{
  const b=book();
  const m=b.change('draw',{kind:'point',points:[[.22,.123456]]});
  const before=b.serialize();
  b.change('edit',{id:m.id,description:'修订'});
  const saved=b.serialize();
  const other=book();
  other.import(saved);
  assert.equal(other.serialize(),saved);
  assert.throws(()=>other.import(before),/修订/);
  for(const damage of [d=>d.image.id='other',d=>d.image.height=1,d=>d.events[1].annotation.points[0][0]=-1,
    d=>d.events[1].annotation.id='<script>', d=>d.events[1].annotation.revision=9]) {
    const parsed=JSON.parse(saved);
    damage(parsed);
    const clean=book();
    assert.throws(()=>clean.import(JSON.stringify(parsed)));
    assert.equal(clean.events.length,0);
  }
});
test('贴边仅在连续对比的窄带工作，遮挡和纯色背景拒绝',()=>{
  const width=180,height=96,data=new Uint8ClampedArray(4*width*height);
  const img={width,height,data};
  const anchors=[[.1,.5],[.9,.5]];
  assert.throws(()=>traceEdge(img,anchors),/不足/);
  for(let x=0;x<width;x++){
    const edge=48+Math.round(5*Math.sin(Math.PI*(x-18)/144));
    for(let y=edge;y<height;y++)data.fill(240,4*(y*width+x),4*(y*width+x)+3);
  }
  const curve=traceEdge(img,anchors);
  assert.deepEqual([curve[0],curve.at(-1)],anchors);
  assert.ok(Math.abs(96*curve[18][1]-53)<=1);
  for(let y=0;y<height;y++)data.fill(10,4*(y*width+70),4*(y*width+80));
  assert.throws(()=>traceEdge(img,anchors),/不足/);
});
