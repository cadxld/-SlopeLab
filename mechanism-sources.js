import { describeModeField } from './mode-input.js';
import { linkId } from './mark-book.js';
import { MechanismBook, interval, makeNode } from './mechanism-rules.js';

const pad=n=>String(n).padStart(2,'0');
// Match only one complete, affirmative, named event per clause. Do not inherit dates,
// infer missing years, read photo metadata, or interpret a mention of water as a measurement.
export function datedEvents(text) {
  const rows=[];
  const clauses=text.split(/[。！!\n]/)
    .filter(sentence=>!/[?？]|如果|假设|假如|是否|能否|或许|可能|疑似|据说|尚未核实|待核|有误|作废|计划|拟于|更正|示例/.test(sentence))
    .flatMap(sentence=>sentence.split(/[，,；;]/));
  for (const clause of clauses) {
    const line=clause.trim();
    const match=/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?(?:[ T]*(\d{1,2})[:：时](\d{2})分?)?\s*(?:[：:]\s*)?(.+)$/.exec(line);
    if (!match) continue;
    const [,year,month,day,hour,minute,phrase]=match;
    const start=year+'-'+pad(month)+'-'+pad(day)+(hour?'T'+pad(hour)+':'+minute:'');
    try {interval({start});} catch {continue;}
    const type=[
      ['cut',/^(?:开始|完成)?(?:坡脚|前缘)?(?:分级)?(?:开挖|切坡)(?:坡脚|开始|施工|完成|结束)?$/],
      ['rain',/^(?:开始|发生|出现|持续)?(?:降雨|下雨|暴雨|强降雨|大雨|降水)(?:开始|结束|量?\s*\d+(?:\.\d+)?\s*(?:mm|毫米))?$/i],
      ['crack',/^(?:坡顶|路面|坡脚|后缘|坡肩)?(?:首次|初次|新)?(?:发现|出现|观测到|记录|见到|见|注意到)?(?:坡顶|路面|坡脚|后缘|坡肩)?(?:有|一条)?(?:裂缝|开裂|开口|张裂|裂隙)(?:出现|初见|首次发现|扩大)?$/],
      ['movement',/^(?:坡顶|坡脚|后缘)?(?:首次)?(?:记录|发现|出现|观测到)(?:水平)?位移$/]
    ].find(([,pattern])=>pattern.test(phrase))?.[0];
    if (type) rows.push({type,start,title:phrase,excerpt:line,status:'record'});
  }
  return rows;
}

function references(report,item,round) {
  return (item.citations||[]).flatMap(number=>{
    const ref=report.references.find(r=>r.number===number);
    return ref ? [{...ref,round}] : [];
  });
}
export function photoInputs(history) {
  const items=[],fields=new Map();
  const latest=history.findLastIndex(t=>!t.report.local);
  history.forEach(({site,note,report,id},i)=>{
    const round=i+1;
    const origin=field=>({key:id+':'+field,round,field});
    const record=(field,label,text)=>{
      const base={...origin(field),source:'第 '+round+' 轮 · '+label,text};
      items.push({...base,role:'input'});
      for (const [k,event] of datedEvents(text).entries()) {
        items.push({...base,key:base.key+':'+k,role:'dated',auto:true,...event});
      }
    };
    if (note) record('note','现场说明',note);
    for (const [field,value] of Object.entries(site||{})) {
      if (/^(?:未知|不详|无资料|未提供|unknown)$/i.test(value)) fields.delete(field);
      else fields.set(field,{field,value,record});
    }
    if (i!==latest) return;
    report.observations.forEach((o,k)=>{
      items.push({...origin('photo'),role:'photo',key:linkId(history[i],'observations',k),photo:o.photo,
        source:'第 '+round+' 轮 · 图 '+o.photo+' · '+o.area,text:o.sign,title:o.sign,type:'observation',
        status:'lead',auto:true});
    });
    for (const group of ['factors','scenarios']) {
      report[group].forEach((item,k)=>{
        const factor=group==='factors';
        items.push({...origin(group),key:linkId(history[i],group,k),role:factor?'factor':'scenario',
          source:'第 '+round+' 轮 · '+(factor?'候选因素':'后续情景')+' '+(k+1),
          text:factor?item.basis:item.reason,gap:item.gap,support:item.support,title:item.name,
          type:factor?'site':'effect',status:'lead',refs:references(report,item,round)});
      });
    }
  });
  for (const {field,value,record} of fields.values()) {
    const [label,text]=describeModeField(field,value);
    record(field,label,text);
    if (['profile','structure'].includes(field)) {
      Object.assign(items.find(x=>x.field===field && x.role==='input'),
        {type:'site',title:label,status:'lead',auto:true});
    }
  }
  return items;
}

export function caseInputs(entry,papers) {
  const refs=(entry.evidenceIds||[]).map(id=>({origin:'library',id,title:papers.find(p=>p.id===id)?.title || id}));
  const fields=[];
  const add=(field,label,text,extra={})=>{
    if (text) fields.push({key:field,field,role:'case',source:'案例 · '+label,text,refs,...extra});
  };
  const site=[entry.structure,entry.soil,entry.bedrock,entry.contact].filter(Boolean).join(' · ');
  add('site','地层与结构',site,{auto:true,title:entry.structure||'场地剖面',type:'site',status:'lead'});
  // A case date belongs to the observation, never to the trigger or to crack formation.
  const date=entry.observedAt||'';
  let start='',end='';
  if (/^\d{4}-\d{2}(-\d{2})?$/.test(date)) {
    try {
      start=date.length===7?date+'-01':date;
      if (date.length===7) end=date+'-'+new Date(Date.UTC(+date.slice(0,4),+date.slice(5),0)).getUTCDate();
      interval({start,end});
    } catch {start=end='';}
  }
  const title=(entry.signs||[]).join('、')||'现场观察';
  if (entry.signs?.length || entry.notes) {
    add('signs','现场观察'+(date?' · '+date:''),[title,entry.notes].filter(Boolean).join(' · '),
      {auto:true,type:'observation',status:entry.signs?.length?'record':'lead',start,end,title});
  }
  if (entry.trigger && entry.trigger!=='待核查') add('trigger','触发背景',entry.trigger,
    {role:'factor',type:'event',title:entry.trigger,status:'lead'});
  for (const [i,event] of datedEvents(entry.notes||'').entries()) {
    add('date'+i,'现场观察',event.excerpt,{...event,auto:true,role:'dated'});
  }
  return fields;
}
// Only copy the source pointer and human-readable text, never image buffers or credentials.
export function fromItem(item) {
  return {type:item.type||'observation',title:item.title||item.text,source:item.source,
    status:item.status||'lead',start:item.start,end:item.end,origin:item};
}

export function mergeSources(book,context,reason) {
  const v=book.latest;
  const current=new Map(context.map(item=>[item.key,item]));
  const previous=new Map(v.context.map(item=>[item.key,item]));
  const nodes=v.nodes.map(n=>{
    if (!n.origin || n.stale) return n;
    const updated=current.get(n.origin.key);
    if (updated && JSON.stringify(updated)===JSON.stringify(n.origin)) return n;
    return {...n,stale:true,status:'lead'};
  });
  for (const item of context.filter(x=>x.auto)) {
    if (JSON.stringify(previous.get(item.key))!==JSON.stringify(item)) {
      nodes.push(makeNode(fromItem(item),'N'+ ++book.serial));
    }
  }
  book.save(reason,nodes,v.proposals,context);
}

function sample() {
  const rows=[
    ['site','坡脚有覆盖层','06-01','示例剖面 A'],
    ['cut','坡脚开挖','06-03','示例施工日志'],
    ['release','坡脚约束改变','06-04','示例支挡反力记录'],
    ['rain','场地降雨','06-05','示例雨量站 R1'],
    ['crack','路面首次见缝','06-06','示例巡查表'],
    ['effect','开口可能扩大','','示例推测，需持续变形条件']
  ].map(([type,title,date,source])=>({type,title,start:date?'2025-'+date:'',source}));
  return new MechanismBook('虚构示例 · 路面开口',rows,[],[{
    title:'开挖扰动与路面开口',chain:['N2','N3','N5'],source:'示例日志、支挡记录和巡查表，均为虚构',
    premise:'影响范围重合，支挡反力能反映坡脚约束，开口早期不存在',
    counter:'旧照片已有同一开口，或反力变化源于仪器漂移'
  }]);
}

// Each tab keeps separate books for the current photo analysis, opened cases, and the synthetic example.
export const books=new Map([['photo',new MechanismBook('当前图片解读与现场资料')]]);
export const caseChanges=new EventTarget();
export function syncReview(history) {
  if (!history.length) books.set('photo',new MechanismBook('当前图片解读与现场资料'));
  else mergeSources(books.get('photo'),photoInputs(history),'同步第 '+history.length+' 轮解读');
  caseChanges.dispatchEvent(new Event('change'));
}
export function openCaseBook(entry,papers,publicView) {
  const key=(publicView?'public:':'personal:')+entry.id;
  const context=caseInputs(entry,papers);
  const book=books.get(key);
  if (!book) books.set(key,new MechanismBook(entry.title,context.filter(x=>x.auto).map(fromItem),context));
  else if (JSON.stringify(context)!==JSON.stringify(book.latest.context)) mergeSources(book,context,'重新载入案例资料');
  return key;
}
export function openSample() {
  if (!books.has('sample')) books.set('sample',sample());
  return 'sample';
}
