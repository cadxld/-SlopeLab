export const groups = {
  site:'场地条件', event:'外部事件', process:'物理过程', response:'观测响应', effect:'可能后果'
};
export const kinds = {
  site:['site','地层或结构条件'],
  pavement:['site','路面结构或既有接缝'],
  cut:['event','开挖'], rain:['event','降雨'], event:['event','其他外部事件'],
  release:['process','坡脚约束变化'], pore:['process','实测孔压响应'],
  local:['process','局部面层变形'], process:['process','其他物理过程'],
  crack:['response','裂缝或开口记录'], movement:['response','位移记录'], observation:['response','其他现场观察'],
  effect:['effect','条件性后果']
};
export const statuses = {record:'已记录', lead:'待核实', contrary:'有反证', possible:'条件假设'};
export const defaults = {
  site:['场地资料可定位到该坡段和层位','邻近剖面揭示条件不连续'],
  event:['事件范围与本坡段对应，记录使用同一时钟','日志被更正或事件位于不同坡段'],
  process:['过程有独立记录，位置、时段及基准可核对','独立记录不符或测量基准漂移'],
  response:['可复核部位、日期及观测方法，发现时间不代表形成时间','早期同位置资料显示为既有特征或观测误差'],
  effect:['仅在指定条件持续且响应得到独立复核时讨论','条件中断或后续观测与假设相反']
};
export const groupOf = node => kinds[node.type][0];
const clean = value => String(value ?? '').trim();
const isRecord = node => node.status === 'record' && !node.stale;

// Calendar intervals in a single site clock. Never convert through the browser's local timezone.
function instant(value, upper) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(value);
  if (!m || +m[1]<1000 || +m[4]>23 || +m[5]>59) throw Error('请填写有效的日期和时刻。');
  const day = Date.UTC(+m[1], +m[2]-1, +m[3]);
  if (new Date(day).toISOString().slice(0,10) !== value.slice(0,10)) throw Error('日历日期无效。');
  return day/60000 + (m[4] ? +m[4]*60 + +m[5] : upper ? 1439 : 0);
}
export function interval({start, end}) {
  if (!start && end) throw Error('请先填写开始日期。');
  if (!start) return null;
  const min = instant(start,false), max = instant(end || start,true);
  if (min>max) throw Error('结束时间不能早于开始时间。');
  return {min,max};
}
export const span = node => node.start ? [node.start,node.end].filter(Boolean).join(' 至 ').replaceAll('T',' ') : '时间未知';
export function order(a,b) {
  const x=interval(a), y=interval(b);
  if (!x || !y) return 'unknown';
  if (x.max < y.min) return 'before';
  if (y.max < x.min) return 'after';
  return 'overlap';
}
export function makeNode(row,id) {
  if (!Object.hasOwn(kinds,row.type)) throw Error('请选择记录类型。');
  const group=groupOf(row);
  const status=group==='effect' ? 'possible' : row.status || 'record';
  if (!Object.hasOwn(statuses,status) || (status==='possible' && group!=='effect')) throw Error('证据状态无效。');
  if (!clean(row.source)) throw Error('请填写可复核的资料来源。');
  if (row.type==='pore' && status==='record' && !row.measured) throw Error('孔压响应需核对原始测点及读数。');
  const node = {...row,id,status,title:clean(row.title)||kinds[row.type][1],source:clean(row.source),
    start:clean(row.start),end:clean(row.end),premise:clean(row.premise)||defaults[group][0],
    counter:clean(row.counter)||defaults[group][1]};
  interval(node);
  return node;
}
const recordedTime = n => isRecord(n) && !!n.start;
const compare = (a,b) => (recordedTime(a)?interval(a).min:Infinity)-(recordedTime(b)?interval(b).min:Infinity);
const refText = node => node.id+' '+node.title;
const shortTime = (a,b) => [span(a),span(b)].join(' → ');
const key = (a,b) => a.id+'>'+b.id;
function timingGap(a,b,temporalOnly=false) {
  const position=order(a,b);
  if (position==='after') return a.id+' 晚于 '+b.id+(temporalOnly?'，原先后顺序反转':'，不能作为该更早记录的起因');
  if (position==='unknown') return '缺少 '+[a,b].filter(x=>!x.start).map(x=>x.id).join('、')+' 的时间';
  if (position==='overlap') return a.start.slice(0,10)===b.start.slice(0,10) && !a.end && !b.end
    ? '同日，时刻不足以区分先后' : '时间范围重叠，先后未定';
  return '';
}

// A cover relation of the interval order. Filtering the display must never reconnect a gap.
function timeline(nodes) {
  const dated = nodes.filter(recordedTime).map(n=>({n,...interval(n)}));
  const links=[];
  for (const a of dated) {
    let earliestEnd=Infinity;
    for (const b of dated) {
      if (b.min<=a.max) continue;
      if (b.min>earliestEnd) break;
      earliestEnd=Math.min(earliestEnd,b.max);
      links.push({id:'T'+(links.length+1),key:'time:'+key(a.n,b.n),kind:'time',from:a.n.id,to:b.n.id,
        title:'记录先后',status:'已记录时序',time:shortTime(a.n,b.n),
        source:a.n.source+' → '+b.n.source,
        premise:'采用同一现场时钟，前一记录最晚时刻早于后一记录最早时刻。仅支持先后。',
        counter:'日期更正、时钟偏差或扩大时间范围后两段重叠或反序'});
    }
  }
  return links;
}

const templates = [
  {id:'cut', title:'开挖先行', trigger:'cut', via:'release', need:'同段开挖日志、坡脚约束变化的独立记录',
    premise:'开挖影响区覆盖响应部位，且有卸荷或约束变化的独立依据',
    counter:'既往同位置已有开口，或开挖范围与响应部位不相交'},
  {id:'rain', title:'降雨先行', trigger:'rain', via:'pore', need:'同段雨量过程、孔压测点与基准读数',
    premise:'测点层位与研究部位相关，孔压实测变化与所提机理相符',
    counter:'校核后的测点未见相应变化，或响应早于本次降雨'},
  {id:'road', title:'局部路面病害', trigger:'pavement', via:'local', need:'路面结构或接缝图、面层局部变形记录',
    premise:'开口位于硬化面，局部面层变形能解释其位置和形态',
    counter:'裂缝跨出硬化面并伴随独立测得的深部位移'}
];

function comparePath(rule, nodes, target) {
  const selected = type => nodes.filter(x=>x.type===type && isRecord(x));
  const triggers=selected(rule.trigger), processes=selected(rule.via);
  const gaps=[];
  if (!triggers.length) gaps.push('缺'+kinds[rule.trigger][1]+'记录');
  if (!processes.length) gaps.push(rule.via==='pore'?'缺孔压记录':'缺'+kinds[rule.via][1]+'记录');
  if (!target || !isRecord(target)) gaps.push('缺有记录的观测响应');
  if (triggers.length>1 || processes.length>1) gaps.push('多期资料需逐段配对');
  const conflicts=[];
  if (target && isRecord(target)) {
    for (const event of triggers) {
      const reason=timingGap(event,target);
      if (reason) conflicts.push(reason.includes('晚于')?reason:event.id+' 与 '+target.id+' · '+reason);
    }
    if (triggers.length===1 && processes.length===1) {
      const p=processes[0];
      for (const [a,b] of [[triggers[0],p],[p,target]]) {
        const reason=timingGap(a,b);
        if (reason) conflicts.push(reason.includes('晚于')?reason:a.id+' 与 '+b.id+' · '+reason);
      }
    }
  }
  const chain=!gaps.length && !conflicts.length ? [triggers[0].id,processes[0].id,target.id] : null;
  const against=nodes.filter(n=>[rule.trigger,rule.via].includes(n.type) && n.status==='contrary');
  if (against.length) gaps.push('复核相反记录 '+against.map(n=>n.id).join('、'));
  return {...rule,chain:against.length?null:chain, gaps, conflicts,
    steps:[triggers,processes,target?[target]:[]].map(arr=>arr.map(n=>n.id))};
}

export function checkChain(chain, byId) {
  const nodes=chain.map(id=>byId.get(id));
  if (nodes.some(x=>!x)) return '原依据已撤回，不能继续连线。';
  if (nodes.length<2 || new Set(chain).size!==chain.length) return '请选取不同记录，反馈需另建后一期节点。';
  for (const [i,n] of nodes.entries()) {
    if (!(isRecord(n) || groupOf(n)==='effect')) return n.id+' 待核实或有反证，不能连线。';
    if (!i) continue;
    const a=nodes[i-1], from=groupOf(a), to=groupOf(n);
    const allowed={site:['process'],event:['process'],process:['process','response','effect'],response:['process','effect'],effect:[]};
    if (!allowed[from].includes(to)) return '不能跳过物理过程或由假设倒推事实。反馈请按观测、后续过程、下一期观测展开。';
    const issue=timingGap(a,n);
    if (issue) return issue;
  }
  return '';
}

// A hypothesis has its own field evidence and explicit dependencies. Adjacency alone creates none.
function causalLinks(proposals,byId) {
  const links=[],blocked=[];
  for (const p of proposals) {
    const issue=checkChain(p.chain,byId) || (p.types.some((type,i)=>byId.get(p.chain[i]).type!==type)
      ? '节点类型已修订，请重新核对机理' : '');
    if (issue) { blocked.push({...p,issue}); continue; }
    for (let i=1;i<p.chain.length;i++) {
      const a=byId.get(p.chain[i-1]), b=byId.get(p.chain[i]);
      links.push({...p,kind:'cause',id:p.id+(p.chain.length>2?'.'+i:''),key:p.id+':'+key(a,b),
        from:a.id,to:b.id,time:shortTime(a,b),status:'因果待验证'});
    }
  }
  return {links,blocked};
}

export function deriveGraph(version, focus='') {
  const nodes=[...version.nodes].sort(compare);
  const byId=new Map(nodes.map(n=>[n.id,n]));
  const responses=nodes.filter(n=>groupOf(n)==='response');
  const target=responses.find(n=>n.id===focus) || responses.find(isRecord) || responses[0];
  const paths=templates.map(t=>comparePath(t,nodes,target));
  const {links,blocked}=causalLinks(version.proposals,byId);
  const phases=[];
  // Only start a new stage when all previous intervals have ended.
  for (const node of nodes.filter(recordedTime)) {
    const range=interval(node), last=phases.at(-1);
    if (!last || last.max<range.min) phases.push({nodes:[node],max:range.max});
    else {last.nodes.push(node);last.max=Math.max(last.max,range.max);}
  }
  return {nodes,byId, edges:[...timeline(nodes),...links], blocked,paths,target,phases};
}

export function filteredGraph(graph,group='',point='') {
  const allowed = new Set(graph.nodes.filter(n=>!group || groupOf(n)===group).map(n=>n.id));
  let edges=graph.edges.filter(e=>allowed.has(e.from)&&allowed.has(e.to));
  if (point) {
    edges=edges.filter(e=>e.from===point||e.to===point);
    const near=new Set([point,...edges.flatMap(e=>[e.from,e.to])]);
    for (const id of allowed) if (!near.has(id)) allowed.delete(id);
  }
  return {...graph,nodes:graph.nodes.filter(n=>allowed.has(n.id)),edges};
}

function lostRelations(old,version) {
  if (!old) return [];
  const next=deriveGraph(version);
  const active=new Set(next.edges.map(e=>e.key));
  return deriveGraph(old).edges.flatMap(e=>{
    if (active.has(e.key)) return [];
    const a=next.byId.get(e.from), b=next.byId.get(e.to);
    const issue=e.kind==='cause'?next.blocked.find(p=>p.id===e.key.split(':')[0])?.issue || '该假设已撤回'
      : a && b && isRecord(a) && isRecord(b) ? timingGap(a,b,true) : '原记录待复核或已撤回';
    return issue ? [{...e,issue}] : []; // A new intermediate event may only hide a redundant time edge.
  });
}

export class MechanismBook {
  constructor(name,nodes=[],context=[],proposals=[]) {
    this.name=name;
    this.versions=[];
    this.serial=0;
    this.nextLink=0;
    const rows=nodes.map(n=>makeNode(n,'N'+ ++this.serial));
    this.save('初始资料',rows,proposals.map(p=>this.proposal(p,rows)),context);
  }
  get latest() {return this.versions.at(-1);}
  save(reason,nodes,proposals=this.latest?.proposals,context=this.latest?.context) {
    const version={number:this.versions.length+1,reason,nodes,proposals,context};
    version.lost=lostRelations(this.latest,version);
    // Snapshots are never edited in place. Node identifiers survive every revision.
    this.versions.push(version);
  }
  put(row,id) {
    const old=this.latest.nodes.find(n=>n.id===id);
    if (id && !old) throw Error('原记录不存在。');
    const next=makeNode({...old,...row,edited:true},id || 'N'+(this.serial+1));
    if (old) {
      const reason='修订 '+id+(span(old)!==span(next)?' · '+span(old)+' → '+span(next):'');
      this.save(reason,this.latest.nodes.map(n=>n===old?next:n));
    } else {
      this.serial++;
      this.save('新增 '+next.id,[...this.latest.nodes,next]);
    }
    return next.id;
  }
  proposal(row,nodes) {
    const map=new Map(nodes.map(n=>[n.id,n]));
    const issue=checkChain(row.chain,map);
    if (issue) throw Error(issue);
    for (const key of ['title','source','premise','counter']) if (!clean(row[key])) throw Error('请补全机理、来源、成立前提和可能反证。');
    if (this.latest?.proposals.some(p=>p.chain.join(',')===row.chain.join(',') && p.title===row.title)) throw Error('该假设已存在。');
    return {...row,id:'H'+ ++this.nextLink,types:row.chain.map(id=>map.get(id).type)};
  }
  propose(row) {
    const proposal=this.proposal(row,this.latest.nodes);
    this.save('提出假设 '+proposal.id,this.latest.nodes,[...this.latest.proposals,proposal]);
  }
  withdraw(id) {
    const v=this.latest;
    if (id.startsWith('H')) this.save('撤回假设 '+id,v.nodes,v.proposals.filter(p=>p.id!==id));
    else this.save('撤回记录 '+id,v.nodes.filter(n=>n.id!==id));
  }
}

export function recordLabel(node) {
  return refText(node)+' · '+span(node);
}
