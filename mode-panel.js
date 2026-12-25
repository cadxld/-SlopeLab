import { escapeHtml as h, chip } from './views.js';
import { icon } from './icons.js';
import { describeModeField, modeFields, modeGroups } from './mode-input.js';
import { failureVocabulary } from './mode-vocabulary.js';
import { linkId } from './mark-book.js';

const byId = new Map(failureVocabulary.map(item=>[item.id,item]));
const axes = ['破坏位置','运动方式','发展顺序','伴随过程'];

function fieldSelect(key, value, disabled) {
  const [title,options] = modeFields[key];
  return `<label class="mode-select">${title}
    <select data-site="${key}" ${disabled}>
      <option value="">未补充</option>
      ${Object.entries({unknown:'未知 / 清除旧值',...options}).map(([id,label])=>
        `<option value="${id}" ${id===value?'selected':''}>${label}</option>`).join('')}
    </select>
  </label>`;
}
function modeForm(draft, disabled, hasHistory, expanded) {
  return `<details class="mode-form" ${expanded?'open':''}>
    <summary>${icon('layers',17)}<span>破坏模式判识资料<small>剖面、结构面、施工、地下水与监测</small></span>${icon('down',16)}</summary>
    <p>全部选填。${hasHistory?'空白沿用上轮。选“未知”或在文字栏写“未知”可清除旧值。':'不清楚的项目留空即可。'}按同一坡段记录，选择项只填写已有依据的事实。</p>
    ${modeGroups.map((group,i)=>`<fieldset>
      <legend>0${i+1}　${group.label}</legend>
      <textarea data-site="${group.key}" aria-label="${group.label}" rows="2" maxlength="500" placeholder="${group.hint}" ${disabled}>${h(draft[group.key])}</textarea>
      ${group.fields.map(key=>fieldSelect(key,draft[key],disabled)).join('')}
    </fieldset>`).join('')}
  </details>`;
}

function siteList(site) {
  return Object.entries(site || {}).map(([key,value])=>{
    const [label,detail]=describeModeField(key,value);
    return `<p class="mode-supplied"><strong>${label}</strong>　${h(detail)}</p>`;
  }).join('');
}

function evidenceLink(source, history) {
  if (!source) return '';
  const {field,round,photo,index,value,label,record}=source;
  const turn=history[round-1];
  if (!turn) return '';
  const tags=field==='photo'
    ? `data-zoom="${photo-1}" data-link="${linkId(turn,'observations',index)}"`
    : `data-mode-source="${field}" data-round="${round}"`;
  const point=record?.field==='monitor' ? record.value.split(/[ ，,。:：\n]/)[0].slice(0,24) : '';
  return `<button type="button" class="mode-source" ${tags}>
    <span>${icon(field==='photo'?'image':'text',13)}第 ${round} 轮 · ${h(label)}${point?' · '+h(point):''}</span>
    <span>${h(value)}</span></button>`;
}

function openModeSource(button,history,showDialog) {
  const field=button.dataset.modeSource, round=Number(button.dataset.round);
  const turn=history[round-1];
  const group=modeGroups.find(g=>g.key===field || g.fields.includes(field));
  const parts=field==='note'?['note']:[group.key,...group.fields];
  const content=parts.map(key=>{
    let i=round;
    while (i>0 && !(key==='note'?history[i-1].note:history[i-1].site?.[key])) i--;
    if (!i) return '';
    const item=history[i-1];
    const [name,value]=key==='note'?['现场说明',item.note]:describeModeField(key,item.site[key]);
    return `<div class="mode-detail ${key===field?'focus':''}"><small>第 ${i} 轮 · ${name}</small><p>${h(value)}</p></div>`;
  }).join('');
  showDialog(`第 ${round} 轮 · ${group?.label || '现场说明'}`,`<p class="photo-meta">以下为当时已提供的原始记录，供复核测点、时间和适用范围。</p>${content}`);
}

function renderCases(rule,catalog) {
  const cases=rule.cases.map(id=>catalog.cases.get(id)).filter(Boolean);
  const paper=catalog.papers.get(rule.paper);
  return `<div class="mode-comparisons">
    ${cases.length?cases.map(c=>`<button type="button" data-action="case" data-id="${h(c.id)}" data-context="public">
      ${icon('folder',14)}${h(c.title)}</button>`).join('') : '<span>暂无已核实的直接可比案例</span>'}
    <p>${rule.compare}</p>
    ${paper?`<button type="button" class="mode-paper" data-action="publication" data-locator="true" data-id="${h(paper.id)}">
      ${icon('book',15)}<span>${h(paper.shortTitle||paper.title)}<small>${h(paper.locator||'原文定位待补')}</small></span></button>`:
      '<small>本轮未取得对应的库内文献。</small>'}
  </div>`;
}

function badge(row) {
  return chip(row.support,{'较强':'green','有限':'amber','待核实':'neutral'}[row.support]);
}
function traits(row) {
  const rule=byId.get(row.id);
  return `<dl class="mode-traits">${axes.map((name,i)=>`<div><dt>${name}</dt><dd>${rule.traits[i]}</dd></div>`).join('')}</dl>`;
}
function compareRows(rows,history,catalog,flags) {
  const sources=(list,nothing)=>list.length?list.map(s=>evidenceLink(s,history)).join(''):`<span>${nothing}</span>`;
  const lines = [
    ['假设特征',traits],
    ['支持证据',r=>sources(r.supporting,'暂无直接支持')],
    ['反证或相反线索',r=>sources(r.opposing,'尚未提供可核对的反证')],
    ['仍需核实',r=>r.missing.length?`<ul>${r.missing.map(s=>`<li>${s}</li>`).join('')}</ul>`:'已列条件有记录，仍需复核其质量与代表性'],
    ['案例与文献',r=>renderCases(byId.get(r.id),catalog)],
    ['关键追问',r=>`<p>${r.ask}</p>`]
  ];
  return `<div class="mode-matrix ${rows.length===2?'pair':''}">
    <div class="mode-pair-head">${rows.map(row=>`<div><strong>${byId.get(row.id).title}</strong>${badge(row)}${row.withdrawn?' · 已撤回':''}
      <button type="button" class="mode-flag" data-flag-mode="${row.id}" aria-pressed="${flags.includes(row.id)}">${flags.includes(row.id)?'取消标记':'＋ 标记备选'}</button></div>`).join('')}</div>
    ${lines.map(([heading,render])=>`<section><h5>${heading}</h5><div class="mode-cells">${rows.map(r=>`<div>${render(r)}</div>`).join('')}</div></section>`).join('')}
  </div>`;
}

function renderModeChanges(rows,history) {
  const items=rows.filter(row=>row.delta);
  if (!items.length) return '';
  const important=items.filter(row=>row.delta.change!=='保留');
  return `<details class="mode-deltas" ${important.length?'open':''}>
    <summary>与上轮对照 · ${important.length} 项变化，${items.length-important.length} 项保留</summary>
    ${items.map(row=>{
      const {change,why,before,evidence}=row.delta;
      const status=row.withdrawn?'已撤回':!row.relevant?'暂无支持':row.support;
      return `<section><strong>${change} · ${byId.get(row.id).title}</strong>
        <small>${before} → ${status}</small><p>${why}</p>
        ${change!=='保留'&&evidence?evidenceLink(evidence,history):''}</section>`;
    }).join('')}
  </details>`;
}

function modeRow(row,selected) {
  const rule=byId.get(row.id), included=selected.includes(row.id);
  return `<button type="button" data-compare-mode="${row.id}" aria-pressed="${included}" class="mode-row">
    <span class="mode-tick">${included?icon('check',13):''}</span>
    <span class="mode-name"><strong>${rule.title}</strong><small>${rule.axis}${row.withdrawn?' · 已撤回':row.opposing.length?' · 有相反线索':!row.relevant?' · 暂无直接支持':''}</small></span>
    ${badge(row)}</button>`;
}

function modePanel(turn,number,history,catalog) {
  const {rows,active,status}=turn.assessment;
  const first=rows.filter(row=>row.relevant || row.delta?.change==='削弱');
  const rest=rows.filter(row=>!first.includes(row));
  const picked=turn.picked.map(id=>rows.find(r=>r.id===id));
  return `<section class="photo-section mode-panel" data-mode-round="${number}">
    <div class="photo-line"><h3>候选破坏模式</h3>${chip(status,status==='暂无法判识'?'neutral':'green')}</div>
    <p class="photo-meta">${active?active+' 项有现场线索。':'尚无可排序的现场线索。'}标签只表示证据支持程度。不同部位、时序和伴随过程可以并存。</p>
    ${renderModeChanges(rows,history)}
    ${turn.flags.length?`<div class="mode-flags">本轮手工标记 · 不改变证据排序
      <div>${turn.flags.map(id=>`<button type="button" data-flag-mode="${id}">${byId.get(id).title} ×</button>`).join('')}</div></div>`:''}
    <div class="mode-choice-head"><strong>选择 1 至 2 项对照</strong><span>已选 ${picked.length} / 2</span></div>
    <div class="mode-choices">${first.map(row=>modeRow(row,turn.picked)).join('')}</div>
    ${rest.length?`<details class="mode-rest" ${!first.length || rest.some(row=>turn.picked.includes(row.id))?'open':''}>
      <summary>查看其余模式 · ${rest.length}</summary>
      <div class="mode-choices">${rest.map(row=>modeRow(row,turn.picked)).join('')}</div></details>`:''}
    ${picked.length?compareRows(picked,history,catalog,turn.flags):'<p class="mode-hint">点选模式可查看该解释成立所需的条件、可比案例和关键问题。</p>'}
    <p class="mode-foot">判识依据为本轮可用的照片观察和现场资料。案例与论文用于对照，不参与支持程度排序。资料缺失不计作反证。</p>
  </section>`;
}

function changeMode(button,history,catalog) {
  const section=button.closest('[data-mode-round]');
  const number=Number(section.dataset.modeRound);
  const turn=history[number-1];
  const id=button.dataset.compareMode || button.dataset.flagMode;
  if (button.dataset.flagMode) {
    turn.flags=turn.flags.includes(id)?turn.flags.filter(key=>key!==id):[...turn.flags,id];
  } else turn.picked=turn.picked.includes(id)?turn.picked.filter(key=>key!==id):[...turn.picked,id].slice(-2);
  const next=document.createElement('template');
  next.innerHTML=modePanel(turn,number,history,catalog);
  const panel=next.content.firstElementChild;
  for (const selector of ['.mode-rest','.mode-deltas']) {
    const details=panel.querySelector(selector);
    if (details && section.querySelector(selector)) details.open=section.querySelector(selector).open;
  }
  section.replaceWith(panel);
  panel.querySelector('[data-compare-mode="'+id+'"]')?.focus({preventScroll:true});
}

export { modeForm, modePanel, siteList, openModeSource, changeMode };
