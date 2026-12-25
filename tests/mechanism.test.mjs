import test from 'node:test';
import assert from 'node:assert/strict';
import { MechanismBook, deriveGraph, filteredGraph, interval, order, span } from '../mechanism-rules.js';
import { caseInputs, datedEvents, mergeSources, photoInputs } from '../mechanism-sources.js';
import { diagram } from '../mechanism-graph.js';

const row=(type,date,other={})=>({type,start:date?'2025-05-'+date:'',source:'合成资料 A',...other});
const chain=(...chain)=>({title:'力学解释',chain,source:'反力表',premise:'同一坡段',counter:'仪器漂移'});
const edges=g=>g.edges.map(e=>e.kind+':'+e.from+'>'+e.to);
const rule=(g,id)=>g.paths.find(r=>r.id===id);

test('开挖晚于裂缝，只有裂缝在先的时序，禁止回指',()=>{
  const b=new MechanismBook('',[row('cut','06'),row('crack','03'),row('release','07')]);
  const g=deriveGraph(b.latest);
  assert.deepEqual(edges(g),['time:N2>N1','time:N1>N3']);
  assert.match(rule(g,'cut').conflicts.join(),/晚于/);
  assert.equal(rule(g,'cut').chain,null);
  assert.throws(()=>b.propose(chain('N1','N3','N2')),/晚于/);
  assert.throws(()=>b.propose(chain('N1','N2')),/物理过程/);
});
test('雨量、湿迹与缺测说明不能生成孔压节点或因果边',()=>{
  const b=new MechanismBook('');
  const context=photoInputs([{id:'round1',note:'2025年5月1日 降雨，2025-05-04 首次发现裂缝。',site:{water:'未测孔压。坡脚渗水。'},report:{local:true}}]);
  mergeSources(b,context,'补充');
  const g=deriveGraph(b.latest);
  assert.deepEqual(g.nodes.map(n=>n.type),['rain','crack']);
  assert.deepEqual(edges(g),['time:N1>N2']);
  assert.match(rule(g,'rain').gaps.join(),/缺孔压记录/);
  assert.doesNotMatch(JSON.stringify(g),/孔压上升/);
  assert.throws(()=>b.put(row('pore','02')),/读数/);
  b.put(row('pore','02',{measured:true}));
  const next=deriveGraph(b.latest);
  assert.deepEqual(rule(next,'rain').chain,['N1','N3','N2']);
  assert.ok(next.edges.every(e=>e.kind==='time'));
  assert.deepEqual(b.latest.lost,[]);
});
test('同日未知时刻、部分时刻、相同分钟、区间相交或无日期均不定序',()=>{
  for (const [a,b] of [['03','03'],['03','03T13:20'],['03T09:13','03T09:13'],['','04']]) {
    const g=deriveGraph(new MechanismBook('',[row('cut',a),row('crack',b)]).latest);
    assert.deepEqual(edges(g),[]);
    assert.match(rule(g,'cut').conflicts.join(),/同日|缺少/);
  }
  const window=row('rain','01',{end:'2025-05-04'});
  assert.equal(order(window,row('crack','04T23:59')),'overlap');
  assert.equal(order(window,row('crack','05T00:00')),'before');
  assert.equal(order(row('cut','04T18:01'),row('crack','04T18:02')),'before');
  assert.throws(()=>interval({start:'2025-02-29'}));
  assert.throws(()=>interval(row('cut','03',{end:'2025-05-02'})));
});
test('时间修订使假设整链失去支持，保留旧版及证据指针',()=>{
  const b=new MechanismBook('',[row('cut','01'),row('release','02'),row('crack','04')]);
  b.propose(chain('N1','N2','N3'));
  const snapshot=structuredClone(b.latest);
  assert.equal(deriveGraph(b.latest).edges.length,4);
  b.put({start:'2025-05-05'},'N1');
  const g=deriveGraph(b.latest);
  assert.deepEqual(edges(g),['time:N2>N3','time:N3>N1']);
  assert.equal(g.blocked.length,1);
  assert.deepEqual(b.latest.lost.map(e=>e.id),['T1','H1.1','H1.2']);
  assert.match(b.latest.reason,/2025-05-01 → 2025-05-05/);
  assert.deepEqual(b.versions[1],snapshot);
  b.put({start:'2025-05-01'},'N1');
  assert.equal(deriveGraph(b.latest).edges.length,4);
  b.put({status:'contrary'},'N2');
  assert.equal(deriveGraph(b.latest).edges.length,1);
  assert.match(deriveGraph(b.latest).blocked[0].issue,/反证/);
});
test('反馈必须另建下一时段，筛选不跨越隐藏节点连边',()=>{
  const b=new MechanismBook('',[row('crack','01'),row('process','02'),row('crack','04')]);
  b.propose(chain('N1','N2'));
  b.propose(chain('N2','N3'));
  assert.throws(()=>b.propose(chain('N2','N1')),/晚于/);
  assert.throws(()=>b.propose(chain('N1','N2','N1')),/反馈/);
  const g=deriveGraph(b.latest);
  assert.deepEqual(edges(filteredGraph(g,'response')),[]);
  assert.equal(filteredGraph(g,'','N1').nodes.length,2);
  assert.deepEqual(g.phases.map(p=>p.nodes.length),[1,1,1]);
  for(const n of [...g.nodes,...g.edges]) {
    for(const k of ['source','premise','counter','status']) assert.ok(n[k]);
    assert.ok(n.kind?n.time:span(n));
  }
});
test('旧日照片、问句、否定、假设、相对日期和年不明不自动生成事件',()=>{
  assert.deepEqual(datedEvents('昨晚下雨，今天发现裂缝。2025-05-09 未见裂缝；2025-05-08 可能开挖。5月6日下雨；2025-05-08 开挖？'),[]);
  assert.equal(datedEvents('2025年5月4日8时30分 坡脚开挖')[0].start,'2025-05-04T08:30');
  assert.deepEqual(datedEvents('2025-02-31 降雨；2025-05-07 下雨后开裂'),[]);
  assert.deepEqual(datedEvents('如果，2025-05-04 开挖，2025-05-06 发现裂缝，能否作为依据？'),[]);
  assert.equal(caseInputs({observedAt:'2025-08-03',signs:[]},[]).length,0);
});
test('解读来源保留图号、资料轮次与文献号，更新既有字段使旧依据待复核',()=>{
  const report={observations:[{photo:2,area:'坡顶',sign:'可能开口'}],
    factors:[{name:'雨水',support:'有限',citations:[3]}],scenarios:[],references:[{number:3,id:'paper-1'}]};
  const h=[{id:'test',site:{construction:'2025-05-03 坡脚开挖'},report}];
  const b=new MechanismBook('');
  mergeSources(b,photoInputs(h),'1');
  const v1=b.latest;
  h.push({id:'test2',site:{construction:'unknown'},report:{local:true}});
  mergeSources(b,photoInputs(h),'2');
  const x=b.latest.context.find(i=>i.role==='factor');
  assert.equal(x.refs[0].number,3);
  assert.equal(x.refs[0].id,'paper-1');
  assert.equal(x.refs[0].round,1);
  assert.equal(b.latest.nodes.filter(n=>n.origin.photo===2).length,1);
  assert.equal(b.latest.nodes.find(n=>n.type==='cut').stale,true);
  assert.equal(v1.nodes.find(n=>n.type==='cut').status,'record');
  assert.equal(deriveGraph(b.latest).edges.length,0);
});
test('既有案例按整月保留观察时间，触发背景没有借用观察日期',()=>{
  const items=caseInputs({observedAt:'2024-02',signs:['裂缝'],evidenceIds:['abc'],trigger:'降雨入渗'},[]);
  const obs=items.find(i=>i.field==='signs'), event=items.find(i=>i.field==='trigger');
  assert.equal(obs.end,'2024-02-29');assert.equal(obs.refs[0].id,'abc');
  assert.equal(event.start,undefined);assert.equal(event.auto,undefined);
});

test('施工时序被改为未知时，自动导入的旧值和关联假设在最新版断开',()=>{
  const h=[{id:'a',site:{construction:'2025-05-01 坡脚开挖'},report:{local:true}}];
  const book=new MechanismBook('');
  mergeSources(book,photoInputs(h),'施工记录');
  book.put(row('release','03'));book.put(row('crack','04'));
  book.propose(chain('N1','N2','N3'));
  const before=book.latest;
  h.push({id:'b',site:{construction:'未知'},report:{local:true}});
  mergeSources(book,photoInputs(h),'撤回施工记录');
  assert.deepEqual(edges(deriveGraph(book.latest)),['time:N2>N3']);
  assert.equal(book.latest.lost.length,3);
  assert.equal(deriveGraph(before).edges.length,4);
});

test('条件性后果不能倒作事实，路面替代解释要求直接的过程资料',()=>{
  const b=new MechanismBook('',[row('pavement','01'),row('local','02'),row('crack','03'),row('effect','04')]);
  const graph=deriveGraph(b.latest);
  assert.deepEqual(rule(graph,'road').chain,['N1','N2','N3']);
  assert.deepEqual(edges(graph),['time:N1>N2','time:N2>N3']);
  assert.equal(graph.byId.get('N4').status,'possible');
  b.propose(chain('N3','N4'));
  assert.throws(()=>b.propose(chain('N4','N2')),/假设/);
  b.withdraw('N3');
  assert.match(deriveGraph(b.latest).blocked[0].issue,/撤回/);
});
test('SVG 默认隐藏自由文字、日期及来源，显式包含时保持 XML 转义',()=>{
  const b=new MechanismBook('私有名',[row('cut','01',{title:'特殊<&文字'}),row('release','02')]);
  b.propose(chain('N1','N2'));
  const g=deriveGraph(b.latest);
  const svg=diagram(g,{exporting:true});
  assert.doesNotMatch(svg,/特殊|2025|合成|反力表|私有名|data-pick|<script/);
  assert.match(svg,/stroke-dasharray/);assert.match(svg,/marker-end/);
  const visible=diagram(g,{exporting:true,includeDetails:true});
  assert.match(visible,/特殊&lt;&amp;文字/);assert.doesNotMatch(visible,/合成|反力表/);
});
