import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {cases:initialCases,publications:initialPublications}=JSON.parse(readFileSync(new URL('../catalog.json',import.meta.url),'utf8'));
import {failureVocabulary} from '../mode-vocabulary.js';
import {assessModes} from '../mode-rules.js';

const closeup=[{photo:1,area:'局部近照',sign:'可见一条裂缝，两侧有轻微错动'}];
const base={photoCount:1,note:''};
const unknown={...base,site:{profile:'ZK-01，覆盖土与下伏风化基岩接触，产状不明',attitude:'unclear'}};
const aligned={...base,site:{profile:'A-A′ 剖面揭露接触面，埋深 4 m',attitude:'compatible',
  shear:'contact',depth:'contact',monitor:'CX-03，4 m 附近位移集中',independent:'checked'}};
const rebuttal={...base,site:{monitor:'CX-03，深度基准更正后集中带与界面分离。',depth:'away'}};
const row=(result,id='interface')=>result.rows.find(item=>item.id===id);

test('验收一 • 单一裂缝近照不推定滑面或发生概率',()=>{
  const r=assessModes([base],closeup);
  assert.equal(r.status,'暂无法判识');
  assert.equal(row(r).relevant,false);
  assert.equal(row(r,'tension').support,'待核实');
  assert.equal(row(r,'tension').supporting[0].photo,1);
  assert.equal(row(r,'tension').supporting[0].index,0);
  assert.ok(r.rows.every(m=>m.support==='待核实' && !('probability' in m)));
});
test('验收二 • 缺少界面产状时保持待核实，明确追问产状',()=>{
  const r=assessModes([base,unknown],closeup,1,assessModes([base],closeup));
  assert.equal(r.status,'暂无法判识');
  assert.equal(row(r).delta.change,'新增');
  assert.equal(row(r,'tension').delta.change,'保留');
  assert.equal(row(r).opposing.length,0);
  assert.ok(row(r).missing.some(s=>s.includes('产状')));
  assert.match(row(r).ask,/倾向/);
  const noGeometry={...aligned,site:{...aligned.site,attitude:'unknown'}};
  assert.equal(row(assessModes([noGeometry],closeup)).support,'待核实');
});
test('验收三 • 补充反证撤回，原始轮次仍可回看',()=>{
  const first=assessModes([aligned],closeup);
  const before=JSON.stringify(first);
  assert.equal(row(first).support,'较强');
  assert.equal(first.rows[0].id,'interface');
  const after=assessModes([aligned,rebuttal],closeup,1,first);
  const revised=row(after);
  assert.equal(revised.support,'待核实');
  assert.equal(revised.delta.change,'撤回');
  assert.equal(revised.withdrawn,true);
  assert.ok(revised.opposing.some(s=>s.round===2 && s.field==='depth' && s.record.value.includes('CX-03')));
  assert.notEqual(after.rows[0].id,'interface');
  assert.equal(JSON.stringify(first),before);
  const weaker=assessModes([aligned,{...base,site:{depth:'none'}}],closeup,1,first);
  assert.equal(row(weaker).delta.change,'削弱');
  assert.equal(row(weaker).withdrawn,false);
});
test('无信息、反问、否定和双重否定不创建强证据',()=>{
  for(const note of ['未知','是否已排除沿土岩界面滑移？','不能排除沿土岩界面滑移','未见裂缝','无明显变形','可否排除沿界面滑移？']) {
    const result=assessModes([{...base,note}]);
    assert.equal(row(result).withdrawn,false);
    assert.equal(result.status,'暂无法判识');
  }
  for(const note of ['测斜已排除沿土岩界面滑移','剪切带并不在土岩界面','滑面与土岩界面明显不吻合','排除沿土岩界面滑移']) {
    assert.ok(row(assessModes([aligned,{...base,note}])).withdrawn,note);
  }
  assert.equal(row(assessModes([aligned,{...base,site:{attitude:'unknown'}}])).support,'待核实');
  assert.equal(row(assessModes([aligned,{...base,note:'补充核对，界面产状未知。'}])).support,'待核实');
});
test('十项词表完整，潜蚀与滑移、时序可以并存，案例和文献均有实源',()=>{
  const result=assessModes([{...base,site:{...aligned.site,migration:'internal',water:'出水点有渗水带砂',order:'toe'}}]);
  assert.equal(failureVocabulary.length,10);
  assert.equal(new Set(result.rows.map(m=>m.id)).size,10);
  for (const id of ['suffusion','interface','toe']) assert.ok(row(result,id).relevant);
  for(const mode of failureVocabulary) {
    assert.equal(mode.traits.length,4);
    assert.ok(mode.cases.length);
    assert.ok(mode.ask && mode.needs.length && mode.against.length);
    assert.ok(initialPublications.some(p=>p.id===mode.paper && p.status==='core' && p.locator),mode.paper);
    for(const id of mode.cases) assert.ok(initialCases.some(c=>c.id===id && c.kind==='documented'));
  }
  assert.equal(row(assessModes([{...base,site:{...aligned.site,independent:'unknown'}}])).support,'有限');
  assert.equal(row(assessModes([{...base,site:{...aligned.site,monitor:aligned.site.profile}}])).support,'有限');
});
test('各类模式有可触发的线索，观察无关时十类均不强猜',()=>{
  const inputs={
    shallow:{depth:'soil'},interface:{shear:'contact'},tension:{profile:'土层张裂'},
    toe:{order:'toe'},head:{order:'head'},compound:{shear:'mixed'},fall:{construction:'见新鲜断口和落石'},
    bedding:{planes:'bed'},wedge:{planes:'wedge'},suffusion:{water:'出水点带砂'}
  };
  for (const [id,site] of Object.entries(inputs)) assert.ok(row(assessModes([{...base,site}]),id).relevant,id);
  assert.equal(assessModes([base],[]).active,0);
});
