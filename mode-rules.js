import { modeGroups, describeModeField } from './mode-input.js';
import { failureVocabulary } from './mode-vocabulary.js';

// Text matches only supply leads. Subsurface geometry and independent verification
// require explicitly entered fields, never a guessed value from pixels.
const modeTextPatterns = {
  crack:/裂缝|裂隙张开|张裂|线状开口|拉裂/,
  scarp:/浅层滑塌|浅表滑移|滑坡后壁|土层滑坎|浅层滑移/,
  move:/滑移迹象|出现错台|水平位移|错动|发生滑移|向坡外位移/,
  soil:/上覆土|覆盖土|覆土|覆盖层|土层|残积土|填土/,
  contact:/土[岩石][分接]?界面|土[岩石]分界|土[岩石]接触带|土与基岩接触|土岩接触面|基岩面|下伏.{0,5}基岩/,
  contactSign:/沿(?:土岩)?(?:界面|接触带)(?:可见|存在|出现|揭露)?(?:错动|剪切|滑带|滑移|擦痕)/,
  toeCut:/坡脚(?:处|有|曾|被|进行|分级|已)?(?:开挖|切坡|削挖)|开挖坡脚|前缘开挖/,
  toeDamage:/坡脚.{0,7}(?:鼓胀|鼓出|变形|位移|剪出|错动)/,
  headLoad:/(?:坡顶|后缘).{0,5}(?:堆载|堆填|填土)/,
  headDamage:/(?:后缘|坡顶|坡肩).{0,7}(?:张裂|裂缝|错动|位移|沉陷)/,
  block:/孤立岩块|悬空岩块|坡脚.{0,6}(?:块石|碎块|岩块)|临空岩块|危岩块/,
  fall:/落石|掉块|坠落|崩落|岩块脱落/,
  scar:/剥离面|新鲜断口|新鲜剥落面|脱落源区/,
  bedding:/层理|岩层层面|顺层|层间软弱夹层|砂泥岩互层/,
  twoPlanes:/两组.{0,8}(?:结构面|节理)|交叉节理|相交结构面/,
  wedgeMove:/沿交线(?:方向)?(?:发生)?(?:位移|移动|滑移)/,
  stepped:/台阶状滑面|土岩复合滑面|剪切带贯穿土岩/,
  seep:/渗水|渗流出口|出水点|坡面出水|泉点|冒水/,
  fines:/浑水|浑浊|带砂|携砂|细颗粒(?:流失|迁移)|涌砂/,
  crackFirst:/(?:先.{0,3})?(?:张裂|开裂).{0,5}(?:后|随后|继而).{0,4}(?:滑动|滑移)/,
  slideFirst:/(?:滑动|滑移).{0,4}后.{0,3}(?:开裂|张裂)/,
  joint:/确认为(?:既有)?(?:接缝|施工缝|伸缩缝)|(?:裂缝|开口).{0,6}(?:为|系)(?:既有)?(?:施工缝|伸缩缝)/,
  dump:/(?:来源|确认为|系|属于).{0,3}(?:开挖弃料|人工堆料|弃渣)/,
  cutLate:/开挖晚于(?:裂缝|位移|变形)|变形早于开挖/,
  toeFirst:/坡脚先(?:动|位移|变形).{0,9}(?:向后缘|向上坡|后缘随后)/,
  headFirst:/后缘先(?:动|位移|变形).{0,9}(?:向坡脚|向下坡|坡脚随后)/
};
const modeValues = {
  attitude:{unclear:['contact'],compatible:['contact','daylight'],reverse:['contact','reverse'],absent:['absent']},
  shear:{soil:['soil','soilShear'],contact:['contact','contactShear'],mixed:['mixedShear'],bedding:['bedding','bedShear'],away:['away']},
  planes:{bed:['bedding','bedOut'],noBed:['noBed'],wedge:['twoPlanes','wedgeOut'],noWedge:['noWedge']},
  order:{toe:['toeFirst'],head:['headFirst']},
  migration:{internal:['internal','fines'],surface:['surfaceWash']},
  depth:{soil:['soil','soilDepth'],contact:['contactDepth'],mixed:['mixedDepth'],away:['offDepth'],none:['noDeep']},
  independent:{checked:['independent']}
};

function modeSignals(text, photo) {
  const out = new Set();
  for (const sentence of text.split(/[。！；\n!;]/)) {
    if (/[?？]|请问|能否|是否|如果|假设|可否|怎么判断/.test(sentence)) continue;
    for (const s of sentence.split(/[，,]/).map(s=>s.trim()).filter(Boolean)) {
      if (/可能|若|疑似.{0,8}滑移|尚待|待核|不排除|不能排除|无法排除|未排除|未能排除|难以排除|不能.{0,5}排除|没有排除|无法确认|不宜排除|尚难排除|并非|不能确定|无法判断|尚不能|尚未排除|不可排除|吗$/.test(s)) continue;
      if (!photo && /(?:^排除沿|明确排除|已排除|排除了|证实不沿|确认不沿|并未沿|否定了?沿)(?:沿)?(?:土岩)?(?:界面|接触带)(?:滑动|滑移|剪切)|(?:剪切带|滑面|滑带|滑动面|集中带).{0,6}(?:不在|未沿|不沿|远离)(?:土岩)?(?:界面|接触带)|(?:剪切带|滑面|滑带|滑动面|集中带).{0,6}与(?:土岩)?(?:界面|接触带).{0,4}(?:分离|不吻合|不重合|错开)|(?:沿)?土岩界面滑移.{0,4}(?:排除|不成立)/.test(s)) {
        out.add('excluded');continue;
      }
      if (!photo && /不支持沿(?:土岩)?界面滑移|界面倾向与坡向相反/.test(s)) {out.add('reverse');continue;}
      if (!photo && !/未|不在|无|并非/.test(s) && /(?:剪切带|滑动面|滑面|位移集中带).{0,9}(?:上覆土层|覆盖土|浅层土体)内/.test(s)) {
        out.add('inSoil');
      }
      if (!photo && /(?:界面)?产状.{0,3}(?:未知|不明|缺失|不清|未测)|(?:缺少|缺乏|未提供|无)界面产状/.test(s)) out.add('geometryGap');
      if (/未见.{0,5}裂缝|无明显裂缝/.test(s)) out.add('absentCrack');
      if (/没有|未|无法|不明|缺少|缺乏|未能|无|不能|不见|不清|不具|否认|排除|未知|并不|待查|需核实|如何|吗$/.test(s)) continue;
      for (const [key,re] of Object.entries(modeTextPatterns)) {
        if (photo && ['crackFirst','slideFirst','toeFirst','headFirst','cutLate','wedgeMove','joint','dump'].includes(key)) continue;
        if (re.test(s)) out.add(key);
      }
    }
  }
  return [...out];
}

export function collectModeFacts(rounds, observations, photoRound) {
  const evidence = [];
  const current = new Map();
  const add = (record,keys)=>{
    if (keys.length) evidence.push({...record,keys});
  };
  const empty = /^(?:未知|不详|无资料|未提供|unknown)$/i;
  rounds.forEach(({note,site},i)=>{
    const round = i+1;
    if (note) add({round,field:'note',label:'现场说明',value:note},modeSignals(note,false));
    for (const [key,value] of Object.entries(site || {})) {
      if (empty.test(value)) current.delete(key);
      else current.set(key,{round,value});
    }
  });
  for (const [field,{round,value}] of current) {
    const group = modeGroups.find(g=>g.fields.includes(field));
    const [title,meaning] = describeModeField(field,value);
    const source = group && current.get(group.key);
    const keys = group ? [...(modeValues[field][value] || [])] : modeSignals(value,false);
    if ((field==='construction' || field==='monitor') && /(?:\d{1,2}[:月日时]|同步|同一时段|先后)/.test(value)) keys.push('timing');
    add({round,field,label:group?group.label:title,
      value:group?title+' · '+meaning:value,
      record:source?{field:group.key,round:source.round,value:source.value}:undefined},keys);
  }
  observations.forEach((o,i)=>{
    if (!Number.isInteger(o?.photo) || o.photo<1 || o.photo>rounds[photoRound-1]?.photoCount) return;
    add({round:photoRound,field:'photo',photo:o.photo,index:i,label:'图 '+o.photo+' · '+o.area,
      value:o.sign}, modeSignals(o.sign,true));
  });
  return evidence;
}

const modePairs = {
  shallow:['soilShear','soilDepth'], interface:['contactShear','contactDepth'], compound:['mixedShear','mixedDepth']
};

function assessOne(rule, facts) {
  const has = key=>facts.some(f=>f.keys.includes(key));
  const matches = keys=>facts.filter(f=>f.keys.some(k=>keys.includes(k)));
  const supporting = matches(rule.clues);
  const opposing = matches(rule.against);
  const missing = rule.needs.filter(([keys])=>!keys.some(has)).map(([,label])=>label);
  const keySupport = rule.decisive.some(has);
  const isInterface = rule.id==='interface';
  const staleGeometry = isInterface && has('geometryGap') && !facts.some(f=>f.keys.includes('daylight') &&
    facts.filter(x=>x.keys.includes('geometryGap')).every(g=>g.round<f.round));
  if (staleGeometry && has('daylight')) missing.push('复核界面产状资料冲突');
  const withdrawn = isInterface && ['excluded','absent','away','offDepth'].some(has);
  const pair = modePairs[rule.id];
  const specific = pair && pair.map(key=>facts.find(f=>f.keys.includes(key)));
  const independent = pair && has('independent') && specific.every(s=>s?.record) &&
    specific[0].record.value !== specific[1].record.value &&
    specific.every(s=>s.record.round===s.round) &&
    facts.some(f=>f.keys.includes('independent') && f.round>=Math.max(...specific.map(s=>s.round)));
  const relevant = supporting.some(s=>s.keys.some(k=>rule.clues.includes(k) && k!=='soil')) || (isInterface && opposing.length>0);
  let support = '待核实';
  if (relevant && supporting.length && !opposing.length && !staleGeometry) {
    if ((keySupport || (!missing.length && supporting.length>=2)) &&
        (!isInterface || has('daylight'))) support='有限';
    if (pair && keySupport && !missing.length && independent) support='较强';
  }
  if (supporting.length && pair && !independent) missing.push('独立且可对应的剖面与测点原记录');
  if (opposing.length && supporting.length) missing.push('核对相反记录的时段、位置与适用范围');
  const ask = support==='较强'
    ? '是否有独立的邻近剖面或另一时段的测点记录，能检验当前滑带位置的连续性与适用范围？'
    : isInterface && (withdrawn || opposing.length)
    ? '反证对应哪一坡段、深度和时段？此前的分界与集中带记录是否使用同一基准？'
    : isInterface && (!has('daylight') || staleGeometry)
      ? '已有剖面中土岩界面倾向、倾角和坡向分别如何？能否核实其出露条件？'
      : rule.ask;
  // Ordinal ordering for the display only. Literature and case counts are never inputs.
  const band = withdrawn?0:!relevant?1:opposing.length?2:support==='较强'?6:support==='有限'?5:keySupport?4:3;
  return {id:rule.id,support,supporting,opposing,missing,relevant,withdrawn,ask,band};
}

function modeDelta(row, previous, round) {
  const before=previous?.rows.find(item=>item.id===row.id);
  if (!before || (!row.relevant && !before.relevant)) return null;
  let change='保留', why='现有证据未改变支持程度';
  const newAgainst=row.opposing.find(item=>item.round===round);
  const newFor=row.supporting.find(item=>item.round===round);
  if (row.withdrawn && !before.withdrawn) {
    change='撤回'; why='现有记录与沿本段界面滑移不相容，保留此前证据供核查';
  } else if (!row.relevant || row.band<before.band || (newAgainst && before.relevant && !row.withdrawn && !before.opposing.length)) {
    change='削弱'; why=newAgainst?'新资料提供了相反线索':'先前支持条件已改变或不再可核实';
  } else if (!before.relevant || (before.withdrawn && !row.withdrawn)) {
    change='新增'; why=newAgainst?'新资料给出了需要排查的相反线索':'本轮出现可比对的现场依据';
  } else if (row.band>before.band) {
    change='增强'; why='新增资料补足了判别条件';
  } else if (row.withdrawn) why='原反证仍需保留';
  else if (newFor) why='仍有相符迹象，支持程度未变';
  else if (newAgainst) why='仍有相反迹象，需继续核查';
  return {change,why,before:before.withdrawn?'已撤回':before.support,
    evidence:newAgainst || newFor || row.opposing[0] || row.supporting[0] || before.supporting[0]};
}

export function assessModes(rounds, observations=[], photoRound=rounds.length, previous=null) {
  const facts = collectModeFacts(rounds,observations,photoRound);
  const rows=failureVocabulary.map(rule=>{
    const row=assessOne(rule,facts);
    row.delta=modeDelta(row,previous,rounds.length);
    return row;
  }).sort((a,b)=>b.band-a.band);
  const active=rows.filter(row=>row.relevant && !row.withdrawn);
  const leading=active.filter(row=>row.band>=5);
  const status=leading.length?'有可对照的解释':'暂无法判识';
  return {rows,status,active:active.length};
}

// Keep model prose consistent with the evidence gates. No model-generated probability or final decision.
export function modeContext(assessment) {
  return assessment.rows.filter(item=>item.relevant || item.opposing.length).map(item=>({
    name:failureVocabulary.find(rule=>rule.id===item.id).title,
    status:item.withdrawn?'本段已撤回':item.support,
    missing:item.missing,
    contrary:item.opposing.map(e=>e.label)
  }));
}
