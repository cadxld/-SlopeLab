import { escapeHtml as h, options, chip, externalLink } from './views.js';
import { icon } from './icons.js';
import { MechanismBook, deriveGraph, filteredGraph, groupOf, groups, kinds, span, statuses } from './mechanism-rules.js';
import { books, caseChanges, fromItem, openSample } from './mechanism-sources.js';
import { diagram } from './mechanism-graph.js';
import { exportDiagram, linkEditor, nodeEditor } from './mechanism-forms.js';

function button(action,text,symbol='',style='secondary',value='') {
  return `<button type="button" class="button small ${style}" data-mech="${action}" value="${h(value)}">
    ${symbol?icon(symbol,15):''}${h(text)}</button>`;
}
const pick=(id,text=id)=>`<button type="button" data-pick="${id}" class="mech-inline">${h(text)}</button>`;
const nodeStatus=n=>n.stale?'来源已更新，待复核':statuses[n.status];
const typeName=n=>groups[groupOf(n)]+' · '+kinds[n.type][1];
const timeOrRange=item=>item.kind?item.time:span(item);
const rank=item=>item.kind?item.status:nodeStatus(item);

function citations(item) {
  return (item.refs||[]).map(ref=>{
    const label=ref.round?'第 '+ref.round+' 轮 ['+ref.number+']':'文献 '+ref.id;
    return ref.origin==='library'?`<button type="button" data-action="publication" data-id="${h(ref.id)}" data-locator
      class="mech-inline" title="${h(ref.title)}">${h(label)} ${icon('book',12)}</button>`:externalLink(ref.url,label,'mech-inline');
  }).join('');
}
function provenance(item) {
  if (!item) return '';
  const jump=item.role==='photo' || item.role==='input' || item.role==='dated' && item.round;
  return `<div class="mech-provenance"><strong>${h(item.source)}</strong>
    <p>${h(item.text)}</p>${item.gap?`<p>待核对　${h(item.gap)}</p>`:''}
    ${jump?button('source',item.photo?'回看图 '+item.photo:'回查原记录',item.photo?'image':'text','ghost',item.key):''}
    ${citations(item)}</div>`;
}
function details(item,graph,canEdit) {
  if (!item) return '';
  const edge=item.kind;
  const description=edge?(edge==='time'?'记录时序':'机理假设'):typeName(item);
  const name=edge?`${item.from} → ${item.to} · ${item.title}`:item.title;
  const links=edge?[item.from,item.to].map(id=>pick(id,id+' · '+graph.byId.get(id).title)):
    graph.edges.filter(e=>e.from===item.id || e.to===item.id).map(e=>pick(e.id,e.id+' · '+e.from+' → '+e.to));
  return `<section class="mech-detail" aria-live="polite" tabindex="-1">
    <div class="mech-kicker">${item.id}　${h(description)}</div><h3>${h(name)}</h3>
    ${chip(rank(item),edge==='cause'?'amber':edge==='time'?'green':'neutral')}
    <dl>${[['时间范围',timeOrRange(item)],['来源',item.source],['成立前提',item.premise],['可能反证',item.counter]]
      .map(([label,text])=>`<div><dt>${label}</dt><dd>${h(text)}</dd></div>`).join('')}</dl>
    ${provenance(item.origin)}
    ${links.length?`<div class="mech-related">${links.join('')}</div>`:''}
    ${canEdit && edge!=='time'?`<div class="actions">${!edge?button('edit','修订记录','edit','secondary',item.id):''}
      ${button('remove',edge?'撤回整项假设':'撤回记录','','ghost',edge?item.id.split('.')[0]:item.id)}</div>`:''}
    </section>`;
}

function table(graph,selected) {
  return `<table class="mech-table"><caption>当前视图的节点与有向关系</caption>
    <thead><tr>${['编号与类型','时间范围与状态','来源','成立前提','可能反证'].map(v=>`<th scope="col">${v}</th>`).join('')}</tr></thead>
    <tbody>${[...graph.nodes,...graph.edges].map(item=>`<tr class="${selected===item.id?'chosen':''}">
      <th scope="row">${pick(item.id,item.id+' · '+(item.kind?item.from+' → '+item.to:typeName(item)))}<br>${h(item.title)}</th>
      <td>${h(timeOrRange(item))}<br>${rank(item)}</td>
      <td>${h(item.source)}${item.origin?citations(item.origin):''}</td>
      <td>${h(item.premise)}</td><td>${h(item.counter)}</td></tr>`).join('')}</tbody></table>`;
}
function pathsPanel(graph,canEdit) {
  const responses=graph.nodes.filter(n=>groupOf(n)==='response').map(n=>[n.id,n.id+' · '+n.title]);
  return `<section class="mech-paths surface"><div class="mech-bar"><h2>竞争解释</h2>
    ${responses.length?`<label>对照响应<select data-change="focus">${options(responses,graph.target.id)}</select></label>`:''}</div>
    <p class="mech-note">对照全案资料。各路径可并存，时间相邻只支持时序，首次发现不等于刚刚形成。</p>
    <div class="mech-path-grid">${graph.paths.map(p=>{
      const active=p.chain && graph.edges.find(e=>e.chain?.join(',')===p.chain.join(','));
      const status=active?'因果待验证':p.conflicts.some(c=>c.includes('晚于'))?'存在倒序':p.conflicts.length?'时序未定':p.gaps.length?'链条中断':'可提出假设';
      return `<article data-path="${p.id}"><div class="mech-bar"><h3>${p.title}</h3>${chip(status,p.chain?'green':'amber')}</div>
        <div class="mech-steps">${['起点','过程','响应'].map((name,i)=>`<span>${name} ${p.steps[i].map(id=>pick(id)).join(' ')||'缺记录'}</span>`).join('')}</div>
        ${p.conflicts.map(issue=>`<p class="mech-warn">${h(issue)}</p>`).join('')}
        ${p.gaps.length?`<p class="mech-warn">${h(p.gaps.join('，'))}</p>`:''}
        <p><strong>核对</strong>　${p.need}</p><p><strong>前提</strong>　${p.premise}</p><p><strong>反证</strong>　${p.counter}</p>
        ${active?pick(active.id,'回看假设 '+active.id):canEdit&&p.chain?button('path','核对并提出假设','flow','secondary',p.id):''}</article>`;
    }).join('')}</div></section>`;
}
function casePanel(v,graph,canEdit) {
  const columns=[['site','主控因素候选','核对哪些条件限定变形部位与方式。'],['event','诱发因素候选','核对外部事件的影响范围与发生时间。']];
  const factors=v.context.filter(c=>c.role==='factor');
  const other=v.context.filter(c=>c.role!=='factor');
  const sources=items=>items.map(c=>`<article>
    ${c.title?`<strong>${h(c.title)}</strong>　`:''}${c.support?chip(c.support,'neutral'):''}
    ${provenance(c)}
    ${canEdit?button('use','据此添加记录','plus','ghost',c.key):''}</article>`).join('');
  return `<section class="mech-context surface">
    <h2>主控与诱发因素对照</h2><p class="mech-note">分类供比较，现场作用仍需验证。文献编号沿用对应解读轮次，不参与因果判定。</p>
    <div class="mech-factor-grid">${columns.map(([group,title,hint])=>{
      const nodes=graph.nodes.filter(n=>groupOf(n)===group);
      return `<div><h3>${title}</h3><p class="mech-note">${hint}</p>
        ${nodes.map(n=>`<p>${pick(n.id,n.id+' · '+n.title)} ${h(nodeStatus(n))} · ${h(span(n))}</p>`).join('')||'暂无记录'}</div>`;
    }).join('')}</div>
    ${factors.length?`<h3>待区分的候选因素</h3><div class="mech-sources">${sources(factors)}</div>`:''}
    ${other.length?`<details><summary>本案来源与用户补充 · ${other.length}</summary><div class="mech-sources">${sources(other)}</div></details>`:''}
    </section>`;
}
function changeNotes(v,graph,canEdit) {
  return `<div class="mech-change" role="status">
    <span>V${v.number} · ${h(v.reason)}</span>
    ${!canEdit?button('latest','回到最新版','right','ghost'):''}
    ${v.lost.length?`<div class="mech-alert"><strong>与 V${v.number-1} 相比，${v.lost.length} 条关系失去支持</strong>
      ${v.lost.map(e=>`<p>原 ${e.id} · ${e.from} → ${e.to}　${h(e.title)}　${h(e.issue)}</p>`).join('')}
      ${button('previous','查看修改前','arrowLeft','ghost')}</div>`:''}
    ${graph.blocked.map(p=>`<p class="mech-warn">${p.id} · ${h(p.title)} 已断开　${h(p.issue)}
      ${canEdit?button('remove','撤回假设','','ghost',p.id):''}</p>`).join('')}
  </div>`;
}
function stages(graph) {
  const remaining=graph.nodes.length-graph.phases.reduce((s,p)=>s+p.nodes.length,0);
  return `<section class="mech-stages"><h3>阶段示意</h3><p class="mech-note">按全案记录时间分段，重叠区间归入同一段，不据此认定同时发生。
    ${remaining?'另有 '+remaining+' 项无明确时间、待核或属于假设。':''}</p>
    <div>${graph.phases.map(({nodes},i)=>`<article><strong>阶段 ${i+1}</strong>
      ${nodes.map(n=>`<p>${pick(n.id,n.id+' · '+n.title)}<br>${h(span(n))}</p>`).join('')}</article>`).join('')||'暂无可分段的时间记录'}</div></section>`;
}

export function mountMechanism(root,show,openSource,initial) {
  const narrow=window.matchMedia('(max-width: 660px)');
  let key=books.has(initial)?initial:'photo';
  let book,v,graph,filtered,settings,canEdit;
  let version,group='',point='',focus='',selected='',view='graph';
  const resetView=()=>{version=undefined;group=point=focus=selected='';};
  const current=id=>[...graph.nodes,...graph.edges].find(x=>x.id===id);
  const origin=id=>v.context.find(x=>x.key===id) || v.nodes.find(n=>n.origin?.key===id)?.origin;

  function render() {
    if (!root.isConnected) return;
    book=books.get(key);
    v=book.versions[(version||book.latest.number)-1]||book.latest;
    graph=deriveGraph(v,focus);
    filtered=filteredGraph(graph,group,point);
    canEdit=v===book.latest;
    if (!filtered.nodes.some(n=>n.id===selected) && !filtered.edges.some(e=>e.id===selected)) selected=filtered.nodes[0]?.id||'';
    settings={version:v.number,selected,filtered:!!(group||point),sample:key==='sample',compact:narrow.matches};
    const versions=book.versions.map(t=>[t.number,'V'+t.number+(t===book.latest?' · 最新':' · 只读')]).reverse();
    const oldScroll=root.querySelector('.mech-scroll');
    const opened=!!root.querySelector('.mech-context details')?.open;
    root.innerHTML=`<section class="mech-board surface">
      <div class="mech-bar"><div class="mech-controls">
        <label>案例<select data-change="case">${options([...books].map(([id,b])=>[id,b.name]),key)}</select></label>
        <label>版本<select data-change="version">${options(versions,v.number)}</select></label>
      </div><div class="actions">
        ${canEdit&&graph.nodes.length?button('add','添加记录','plus','primary'):''}
        ${canEdit&&graph.nodes.length>=2?button('link','提出假设','flow'):''}
        ${filtered.nodes.length?button('export','导出 SVG','download'):''}
      </div></div>
      ${changeNotes(v,graph,canEdit)}
      ${key==='sample'?'<p class="mech-tip">虚构示例 · '+(v.number===1?'将 N2 开挖日期改到 2025-06-07，观察时序及假设的变化。':'可切回 V1 对照原始记录。')+'示例与实际资料分开。</p>':''}
      ${!graph.nodes.length?`<section class="mech-welcome">
        <div>${icon('flow',34)}<h2>先记录一次事件或观察</h2>
          <p>添加开挖、降雨或首次见缝的日期，也可沿用图片解读和案例详情里的记录。缺少时刻可以留空。</p>
          <div class="actions">${canEdit?button('add','添加首条记录','plus','primary'):''}
            ${button('sample','试用虚构案例','flow')}<a href="#assistant?mode=image" class="button ghost small">图片解读</a>
            <a href="#cases" class="button ghost small">浏览案例</a></div>
        </div></section>`:
      `<div class="mech-bar mech-tools"><div class="mech-controls" aria-label="事件筛选">
        <label>${icon('filter',16)}<select aria-label="按类别筛选事件" data-change="group">
          ${options([['','全部类型'],...Object.entries(groups)],group)}</select></label>
        <label><select aria-label="聚焦单条记录及相邻事件" data-change="point">
          ${options([['','全部记录'],...graph.nodes.map(n=>[n.id,n.id+' · '+n.title])],point)}</select></label>
        ${group||point?button('clear','清除筛选','','ghost'):''}
      </div><div class="mech-switch">
        ${[['graph','有向图','flow'],['table','文字表格','list']].map(([id,text,symbol])=>
          `<button type="button" data-mech="view" value="${id}" aria-pressed="${view===id}">${icon(symbol,15)}${text}</button>`).join('')}</div></div>
      <div class="mech-note">${filtered.nodes.length} 个节点 · ${filtered.edges.length} 条关系　点击节点或连线查看证据。筛选仅影响图、表与导出。</div>
      <div class="mech-layout ${view==='table'?'is-table':''}">
        <div class="mech-scroll" tabindex="0" aria-label="推演记录，可滚动查看">${!filtered.nodes.length?'<p>当前筛选无记录。</p>':
          view==='table'?table(filtered,selected):diagram(filtered,settings)}</div>
        ${details(current(selected),graph,canEdit)}
      </div>
      ${stages(graph)}`}
      <div class="mech-bar mech-foot"><p>${icon('lock',14)} 资料与版本仅在当前页保留，刷新后清空。推演不上传资料，仅供科研讨论。</p>
        ${key!=='sample'&&graph.nodes.length?button('sample','试用虚构案例','','ghost'):''}
        ${canEdit&&key==='photo'&&book.versions.length>1?button('reset','清空推演修订','','ghost'):''}</div>
    </section>${graph.nodes.length || v.context.length?pathsPanel(graph,canEdit):''}
    ${graph.nodes.length || v.context.length?casePanel(v,graph,canEdit):''}`;
    if (opened && root.querySelector('.mech-context details')) root.querySelector('.mech-context details').open=true;
    if (oldScroll) root.querySelector('.mech-scroll')?.scrollTo(oldScroll.scrollLeft,oldScroll.scrollTop);
  }

  function choose(id) {
    if (!current(id)) return;
    selected=id;
    if (![...filtered.nodes,...filtered.edges].some(i=>i.id===id)) group=point='';
    render();
    const detail=root.querySelector('.mech-detail');
    const chosen=root.querySelector('.mech-scroll [data-pick="'+id+'"]');
    chosen?.scrollIntoView({block:'nearest',inline:'nearest'});
    detail?.focus({preventScroll:true});
    detail?.scrollIntoView({block:'nearest'});
  }

  function commit(fn) {
    const base=v, activeBook=book;
    return data=>{
      if (activeBook.latest!==base || book!==activeBook) throw Error('本案已有更新，请关闭后在新版本上修订。');
      const id=fn(data);
      version=undefined;
      group=point='';
      selected=id||'';
      render();
      if (book.latest.lost.length) root.scrollIntoView({block:'start'});
      else if (id) choose(id);
    };
  }
  function handle(action,value) {
    if (action==='sample') {key=openSample();resetView();view='graph';}
    else if (action==='latest') resetView();
    else if (action==='previous') {version=v.number-1;group=point=focus=selected='';}
    else if (action==='view') view=value;
    else if (action==='clear') group=point='';
    else if (action==='source') return openSource(origin(value),show);
    else if (action==='export') return exportDiagram(show,filtered,settings);
    else if (action==='reset') {
      if (!confirm('清空本案的推演版本与手录资料，保留当前图片解读来源。继续吗？')) return;
      const context=book.latest.context;
      books.set(key,new MechanismBook(book.name,context.filter(x=>x.auto).map(fromItem),context));
      resetView();
    } else if (canEdit) {
      if (['add','edit','use'].includes(action)) {
        const row=action==='use'?fromItem(origin(value)):action==='edit'?current(value):{};
        return nodeEditor(show,row,commit(data=>book.put(data,row.id)));
      }
      if (action==='path'||action==='link') {
        return linkEditor(show,graph,graph.paths.find(t=>t.id===value),commit(data=>book.propose(data)));
      }
      if (action==='remove') {
        if (!confirm('撤回后关联假设可能断开，原记录可在旧版查看。继续吗？')) return;
        book.withdraw(value);resetView();
      }
    }
    render();
    if (action==='sample') root.scrollIntoView({block:'start'});
  }

  root.addEventListener('click',e=>{
    const el=e.target.closest('[data-mech],[data-pick]');
    if (el?.dataset.pick) choose(el.dataset.pick);
    else if (el) handle(el.dataset.mech,el.value);
  });
  root.addEventListener('keydown',e=>{
    const el=e.target.closest('g[data-pick]');
    if (el && ['Enter',' '].includes(e.key)) {e.preventDefault();choose(el.dataset.pick);}
  });
  root.addEventListener('change',e=>{
    const {value,dataset}=e.target;
    switch (dataset.change) {
      case 'case':key=value;resetView();break;
      case 'version':resetView();version=Number(value);break;
      case 'group':group=value;point='';break;
      case 'point':point=value;group='';break;
      case 'focus':focus=value;break;
      default:return;
    }
    render();
    root.querySelector('[data-change="'+dataset.change+'"]')?.focus({preventScroll:true});
  });
  function updated() {if (key==='photo') {resetView();render();}}
  caseChanges.addEventListener('change',updated);
  narrow.addEventListener('change',render);
  render();
  return ()=>{
    caseChanges.removeEventListener('change',updated);
    narrow.removeEventListener('change',render);
  };
}
