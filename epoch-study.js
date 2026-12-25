import { distance, mapPoint, inside, corners } from './epoch-registration.js';
import { validGeometry, markKinds } from './mark-geometry.js';

export const changes={
  crack:['裂缝扩展',markKinds.crack.color], flake:['局部剥落','#e78cff'],
  debris:['堆积范围',markKinds.debris.color], interface:['界面出露',markKinds.contact.color],
  drain:['排水变化','#57bdff'],support:['支护变化','#71eabd']
};
export const interferences=['阴影','植被','施工','视差','遮挡','光照变化'];
export const timeLabel=f=>f.date ? f.date+(f.time?' '+f.time:'') : '日期未知';
const early=(a,b)=>a.date&&b.date&&(a.date<b.date || (a.date===b.date&&a.time&&b.time&&a.time<b.time));
export function timeline(frames) {
  return [...frames].sort((a,b)=>!a.date-!b.date || (a.date||'').localeCompare(b.date||'') ||
    (a.time||'').localeCompare(b.time||'') || a.sequence-b.sequence);
}
export const pairKey=(a,b)=>[a.id,b.id].sort().join('|');
export function newPair(a,b) {
  return {a:a.id,b:b.id,first:'',field:'unknown',rev:1,serial:0,points:[],masks:[],candidates:[],
    verify:{geometry:'unknown'},history:[]};
}
export function revise(pair,reason) {
  pair.rev++;
  pair.history.push({rev:pair.rev,at:new Date().toISOString(),reason});
}
// Preserve screen-independent correspondences when a date correction reverses the two epochs.
export function orient(pair,frames) {
  let a=frames.find(f=>f.id===pair.a),b=frames.find(f=>f.id===pair.b);
  const certain=early(a,b)||early(b,a);
  if (early(b,a) || (!certain && pair.first===b.id)) {
    for(const p of [...pair.points,...pair.candidates]) [p.a,p.b]=[p.b,p.a];
    for(const m of pair.masks) m.side=m.side==='a'?'b':'a';
    [pair.a,pair.b]=[pair.b,pair.a]; [a,b]=[b,a];
    pair.auto=null;
    pair.verify={geometry:'unknown'};
    revise(pair,'前后期互换，原复核和标定条件需重查');
  }
  return {a,b,ordered:!!(certain || pair.first),manual:!certain};
}
export function updateFrame(study,frame,meta) {
  if (!meta.name.trim() || study.frames.some(f=>f!==frame && f.name===meta.name.trim())) throw Error('请填写不重复的图号。');
  if (meta.time && !meta.date) throw Error('有时刻时需先填写拍摄日期。');
  const old=timeLabel(frame);
  Object.assign(frame,meta,{name:meta.name.trim()});
  for(const pair of study.pairs.values()) {
    if (pair.a!==frame.id && pair.b!==frame.id) continue;
    if (old!==timeLabel(frame)) pair.first='';
    pair.verify={geometry:'unknown'};
    revise(pair,'修改图号或拍摄资料，复核条件已重置');
  }
}
const close=(p,q,frame)=>distance(p,q,frame)<Math.max(2,.005*Math.min(frame.width,frame.height));
export function markPair(pair,role,p,q,a,b,kind) {
  if (![p,q].every(pt=>validGeometry('point',[pt]))) throw Error('请在两幅原图内部选点。');
  if (role!=='change' && pair.points.some(r=>close(r.a,p,a)||close(r.b,q,b))) {
    throw Error('同名点过近或重复。检查点必须独立于控制点。');
  }
  if (role==='change') return candidate(pair,kind,p,q,false);
  const row={id:(role==='control'?'C':'K')+ ++pair.serial,role,a:p,b:q};
  pair.points.push(row);
  pair.auto=null;
  pair.verify.stable=pair.verify.independent=false;
  revise(pair,'增加同名点 '+row.id);
  return row;
}
export function candidate(pair,kind,a,b,box) {
  if (!Object.hasOwn(changes,kind) || !b) throw Error('请指定变化类别及后期部位。');
  for(const p of [a,b].filter(Boolean)) {
    if (box?!validGeometry('area',corners(...p)):!validGeometry('point',[p])) throw Error('标记范围无效。');
  }
  const row={id:'V'+ ++pair.serial,kind,a,b,box,reviews:[]};
  pair.candidates.push(row);
  return row;
}

// Singular values of the B-pixel to A-pixel linear map, independent of display scale.
function scales([u,v,w,z],a,b) {
  const x=u*a.width/b.width, y=v*a.height/b.width, r=w*a.width/b.height, s=z*a.height/b.height;
  const p=Math.hypot(x+s,y-r),q=Math.hypot(x-s,y+r);
  return [(p-q)/2,(p+q)/2];
}
const positive=n=>Number.isFinite(+n)&&+n>0;
export function gates(pair,reg,{a,b,ordered}) {
  const v=pair.verify, gaps=[];
  if (!ordered) gaps.push('确认前后期');
  if (a.imageId && a.imageId===b.imageId) gaps.push('需使用两期独立照片');
  if (pair.field!=='yes') gaps.push('核实共同视场');
  if (v.geometry!=='plane') gaps.push(v.geometry==='relief'?'高起伏坡面仅作图像对照':'核实同一局部平面与成像几何');
  if (![a,b].every(f=>f.station?.trim()&&f.direction?.trim())) gaps.push('补齐两期机位与朝向');
  if (!v.scale || ![a,b].every(f=>positive(f.scale)&&positive(f.tolerance)&&+f.tolerance<100)) gaps.push('核实两期局部尺度与相对误差');
  if (!v.stable || reg.mode!=='manual' || !(reg.fit?.n>=4)) gaps.push('核实至少 4 对稳定控制点');
  if (!v.independent || !(reg.tests?.n>=2) || reg.omitted) gaps.push('至少 2 对独立检查点，均须在可比区');
  if (!positive(v.limit)) gaps.push('指定验收误差上限');
  else if (reg.tests?.max>+v.limit || reg.fit?.max>+v.limit) gaps.push('检查或控制点最大误差超限');
  if (!positive(v.picking)) gaps.push('指定单期点选误差');
  if (!v.basis?.trim()) gaps.push('补充核验依据');
  let stretch=0;
  if (reg.matrix && positive(a.scale) && positive(b.scale)) {
    const factors=scales(reg.matrix,a,b);
    stretch=factors[1];
    const tol=(+a.tolerance + +b.tolerance)/100;
    if (factors.some(f=>Math.abs(f*a.scale/b.scale-1)>tol)) gaps.push('比例尺与两轴几何缩放不一致');
  }
  return {gaps,stretch};
}
export function evaluate(row,pair,reg,context) {
  const review=row.reviews.at(-1);
  const current=review?.rev===pair.rev;
  const result={status:current?review.status:review?'条件已变，待复核':'候选待核实'};
  const stop=reason=>({...result,reason});
  if (!context.ordered) return stop('时序未确认，不判定趋势');
  if (pair.field==='none') return stop('没有共同视场，不可比');
  if (!row.a || !row.b) return stop('仅单期可见，不能认定为新增');
  if (!reg.matrix) return stop('仅作定性记录，缺可靠配准');
  if (row.box) {
    const vertices=[...corners(...row.a),...corners(...row.b).map(p=>mapPoint(reg.matrix,p))];
    const masked=pair.masks.some(m=>{
      const box=corners(...m.box);
      const points=m.side==='a'?vertices:vertices.map(p=>mapPoint(reg.back,p));
      return [0,1].every(i=>Math.min(...points.map(p=>p[i]))<=box[2][i]&&Math.max(...points.map(p=>p[i]))>=box[0][i]);
    });
    return stop(masked || !vertices.every(p=>inside(reg.region,p))?'范围可能被遮挡或超出可比区':'范围标记仅供定性比较');
  }
  if (!reg.visible(row.a,row.b)) return stop('位于遮挡区或超出可比范围');
  result.px=distance(row.a,mapPoint(reg.matrix,row.b),context.a);
  if (!current||review.status!=='人工确认'||!review.same || review.interference.length) {
    return stop('须确认同一物点且排除干扰');
  }
  const {gaps,stretch}=gates(pair,reg,context);
  if (gaps.length) return stop('未通过量测核验');
  const {a}=context;
  const uncertainty=Math.max(reg.fit.max,reg.tests.max)+(+pair.verify.picking)*(1+stretch);
  const estimate=result.px*a.scale;
  const error=uncertainty*a.scale+ (result.px+uncertainty)*a.scale*a.tolerance/100;
  if (!Number.isFinite(estimate+error) || estimate<=error) return stop('差值未超过误差参考量，不报告实际长度');
  return {...result,mm:estimate,error,scale:+a.scale};
}
export function reviewCandidate(row,pair,context,reg,data) {
  if (!data.note.trim() || !data.uncertainty.trim()) throw Error('请填写对照依据及不确定性。');
  if (data.status==='人工确认' && context.a.imageId && context.a.imageId===context.b.imageId) {
    throw Error('同一文件不能作为两期独立变化的依据。');
  }
  if (data.status==='人工确认' && (!context.ordered || !row.a || !row.b ||
      pair.field!=='yes' || pair.masks.length && !reg.matrix || /遮挡|超出/.test(evaluate(row,pair,reg,context).reason||''))) {
    throw Error('须确认时序、共同视场和两期可见性，不能确认被遮挡或区外的变化。');
  }
  const {a,b}=context;
  const inputs={verify:{...pair.verify},field:pair.field,ordered:context.ordered,
    scales:[a,b].map(f=>[f.scale,f.tolerance]),matrix:reg.matrix,region:reg.region,
    fit:reg.fit,checks:reg.tests,points:structuredClone(pair.points),masks:structuredClone(pair.masks)};
  row.reviews.push({...data,rev:pair.rev,at:new Date().toISOString(),frames:[a,b].map(f=>[f.id,f.name,timeLabel(f)]),inputs});
  row.reviews.at(-1).result=evaluate(row,pair,reg,context);
}
