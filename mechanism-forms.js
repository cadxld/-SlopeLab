import { escapeHtml as h, options } from './views.js';
import { defaults, groups, kinds, recordLabel, statuses } from './mechanism-rules.js';
import { diagram } from './mechanism-graph.js';

function field(name,label,value='',required=true,placeholder='') {
  return `<label class="field">${label}<input name="${name}" maxlength="500" value="${h(value)}"
    ${required?'required':''} placeholder="${h(placeholder)}"></label>`;
}
function timeFields(name,label,value='') {
  const [date,time]=value.split('T');
  return `<div class="mech-pair">
    <label class="field">${label}日期<input type="date" name="${name}" value="${h(date)}"></label>
    <label class="field">${label}时刻（可留空）<input type="time" name="${name}Time" value="${h(time)}"></label></div>`;
}
function readWhen(data,key) {
  if (data[key+'Time'] && !data[key]) throw Error('填写时刻时须包含同一栏的日期。');
  return data[key]+(data[key+'Time']?'T'+data[key+'Time']:'');
}
function popup(show,title,html,submit,accept) {
  show(title,`<form class="form-stack mech-form" autocomplete="off">${html}
    <p class="form-error" role="alert"></p><div class="actions">
    <button type="submit" class="button primary">${submit}</button>
    <button type="button" class="button ghost" data-action="close-dialog">取消</button></div></form>`);
  const form=document.querySelector('#dialog form.mech-form');
  form.closest('dialog').addEventListener('close',()=>form.remove(),{once:true});
  form.addEventListener('submit',e=>{
    e.preventDefault();
    try {
      accept(Object.fromEntries(new FormData(form)));
      form.closest('dialog').close();
    } catch(err) {
      form.querySelector('.form-error').textContent=err.message;
    }
  });
  return form;
}

export function nodeEditor(show,row,save) {
  const type=row.type||'cut';
  const categories=Object.entries(groups).map(([key,label])=>
    `<optgroup label="${label}">${options(Object.entries(kinds).filter(([,v])=>v[0]===key)
      .map(([value,label])=>[value,label[1]]),type)}</optgroup>`).join('');
  const form=popup(show,row.id?'修订记录 '+row.id:'添加事件或条件',`
    ${row.origin?`<p class="mech-tip">${h(row.origin.source)}　${h(row.origin.text)}</p>`:''}
    <div class="mech-pair"><label class="field">记录类型<select name="type">${categories}</select></label>
    <label class="field">证据状态<select name="status">${options(Object.entries(statuses)
      .filter(([k])=>k!=='possible'),row.status||'record')}<option value="possible" disabled>条件假设</option></select></label></div>
    ${field('title','记录名称（留空使用类型名）',row.title,false,'如 K3 坡脚开挖')}
    ${timeFields('start','记录',row.start)}
    ${timeFields('end','结束',row.end)}
    <p class="mech-tip">用同一现场时钟。日期留空表示未知，未填时刻按整日处理。单次记录可不填结束日期。发现裂缝的时间不能代替形成时间。</p>
    ${field('source','资料来源',row.source,true,'如施工日志第 4 页、测点编号或图号')}
    <label class="mech-check" hidden><input type="checkbox" name="measured" ${row.measured?'checked':''}>
      已核对本时段孔压测点、基准与实测读数，并在来源中注明</label>
    ${field('premise','成立前提',row.premise)}
    ${field('counter','可能反证',row.counter)}
    <p class="mech-tip">仅在本页保存，刷新会清空。请复核默认的成立条件与反证。</p>`,
  '保存新版本',data=>save({title:data.title,source:data.source,type:data.type,
    status:data.status,premise:data.premise,counter:data.counter,measured:!!data.measured && data.type==='pore',
    origin:row.origin,stale:false,start:readWhen(data,'start'),end:readWhen(data,'end')}));
  const el=form.elements;
  let oldType=type;
  function refresh() {
    const current=el.type.value;
    const group=kinds[current][0];
    if (group==='effect') el.status.value='possible';
    else if (el.status.value==='possible') el.status.value='lead';
    el.status.disabled=group==='effect';
    el.measured.parentElement.hidden=current!=='pore' || el.status.value!=='record';
    for (const [i,key] of ['premise','counter'].entries()) {
      if (!el[key].value || el[key].value===defaults[kinds[oldType][0]][i]) el[key].value=defaults[group][i];
    }
    oldType=current;
  }
  el.type.addEventListener('change',refresh);
  el.status.addEventListener('change',refresh);
  refresh();
}

export function linkEditor(show,graph,rule,save) {
  const rows=graph.nodes.map(n=>[n.id,recordLabel(n)]);
  const chain=rule?.chain;
  const path=chain?`<p class="mech-tip">${chain.map(id=>h(recordLabel(graph.byId.get(id)))).join(' → ')}</p>`:
    ['from','to'].map((key,i)=>`<label class="field">${i?'终点':'起点'}<select name="${key}" required>
      <option value="">请选择记录</option>${options(rows,'')}</select></label>`).join('');
  popup(show,'提出待验证的机理假设',`${path}
    <p class="mech-tip">只连接时间可区分的记录。外部事件须经过物理过程才能解释响应。反馈请另建后一期记录。</p>
    ${field('title','机理解释',rule?.title)}
    ${field('source','独立于时间先后的现场依据',undefined,true,'填写同一坡段的证据编号、机制依据')}
    ${field('premise','成立前提',rule?.premise)}
    ${field('counter','可能反证',rule?.counter)}
    <label class="mech-check"><input type="checkbox" name="checked" required>已核对同一坡段、层位和时间基准，有独立于先后的证据。连线仅作假设。</label>`,
    '加入假设',({from,to,title,source,premise,counter})=>save({chain:chain||[from,to],title,source,premise,counter}));
}

export function exportDiagram(show,graph,settings) {
  popup(show,'导出 SVG',`<p class="mech-tip">导出当前筛选的 ${graph.nodes.length} 个节点和 ${graph.edges.length} 条连线。
    默认用类型名代替自定义标题，隐藏全部日期。文件始终不包含照片、资料原文、来源链接和案例名。</p>
    <label class="mech-check"><input type="checkbox" name="full">包含自定义标题和日期，可能含私人信息</label>`,
    '下载 SVG',({full})=>{
      const svg=diagram(graph,{...settings,includeDetails:!!full,exporting:true});
      const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
      const a=document.createElement('a');
      a.download='SlopeLab-mechanism-v'+settings.version+'.svg';
      a.href=url;
      a.click();
      setTimeout(()=>URL.revokeObjectURL(url),5000);
    });
}
