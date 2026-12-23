import { icon } from './icons.js';

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

export function externalLink(url, text, style = 'button secondary small') {
  if (!/^https?:\/\//i.test(url ?? '')) return '';
  return `<a class="${style}" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(text)} ${icon('upRight', 14)}</a>`;
}

export function linkButton(href, text, symbol, style = 'secondary') {
  return `<a class="button ${style}" href="${escapeHtml(href)}">${icon(symbol, 17)} ${escapeHtml(text)}</a>`;
}

export function actionButton(action, text, symbol, style = 'secondary', id) {
  return `<button type="button" class="button ${style}" data-action="${action}"${id == null ? '' : ` data-id="${escapeHtml(id)}"`}>
    ${icon(symbol, 17)} <span>${escapeHtml(text)}</span>
  </button>`;
}

export const chip = (label, style = '') => `<span class="chip ${style}">${escapeHtml(label)}</span>`;
export const tags = (values = []) => `<div class="tags">${values.map(value => chip(value)).join('')}</div>`;

export function routeLink(page, params = {}) {
  const search = new URLSearchParams(Object.entries(params).filter(([, value]) => Boolean(value)));
  const suffix = search.toString();
  return '#' + page + (suffix ? '?' + suffix : '');
}

export function empty(title, detail, action = '') {
  return `<div class="empty"><strong>${escapeHtml(title)}</strong>${escapeHtml(detail)}${action ? `<div>${action}</div>` : ''}</div>`;
}

export function notice(text, warn = false) {
  return `<div class="notice${warn ? ' warn' : ''}">${icon('info', 16)}<span>${escapeHtml(text)}</span></div>`;
}

export function options(values, current) {
  return values.map(([value, label]) =>
    `<option value="${escapeHtml(value)}"${value === current ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('');
}

const routes = [
  ['overview', '工作台', 'home'],
  ['library', '文献资料库', 'book'],
  ['cases', '案例对照', 'mountain'],
  ['mine', '个人案例', 'folder'],
  ['assistant', '研究助手', 'spark'],
  ['review', '资料审核', 'review']
];

export function pageName(page) {
  return routes.find(([id]) => id === page)?.[1] ?? '工作台';
}

export function navigation(page, session) {
  const visibleRoutes = session?.publicSite ? routes.filter(([id]) => id !== 'mine' && id !== 'review') : routes;
  const links = visibleRoutes.map(([id, title, symbol]) => `<a class="nav-link" href="#${id}"${id === page ? ' aria-current="page"' : ''}>
      ${icon(symbol, 18)} <span>${title}</span>${id === 'assistant' && session?.model === 'example' ? '<span class="nav-note">示例</span>' : ''}
    </a>`);
  if (session?.publicSite) return `<div class="nav-label">研究空间</div><div class="nav-stack">${links.join('')}</div>`;
  return `<div class="nav-label">研究空间</div><div class="nav-stack">${links.slice(0, 5).join('')}</div>
    <div class="nav-label nav-gap">资料管理</div><div class="nav-stack">${links[5]}</div>`;
}

export function sidebarFooter(session) {
  if (session.publicSite) return `<div class="status-box"><strong><span class="status-dot"></span>公开工作台</strong><small>${session.model === 'deepseek' ? 'DeepSeek · 实时文献问答' : '文献与案例证据'}</small></div>`;
  const name = session?.name || '访客';
  return `<div class="status-box"><strong><span class="status-dot"></span>本地工作区</strong><small>${session?.model === 'deepseek' ? 'DeepSeek · 文献问答' : '模型待配置 · 示例模式'}</small></div>
    <button type="button" class="button ghost account-button" data-action="account"><span class="avatar">${escapeHtml(name[0])}</span>
      <span>${escapeHtml(name)}</span>${icon('down', 13)}</button>`;
}

export function toolbar(session) {
  return `<button type="button" class="button ghost toolbar-search" data-action="quick-search" aria-label="检索文献">
    ${icon('search', 17)} <span class="button-label">检索文献</span><kbd>Ctrl K</kbd></button>
    ${session.publicSite ? '' : actionButton('new-case', '新建案例', 'plus', 'primary')}`;
}

function pageHeading(title, description, actions = '') {
  return `<div class="page-heading"><div><h1>${title}</h1><p>${description}</p></div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;
}

function searchInput(value, placeholder) {
  return `<label class="field search-field"><span>关键词</span><span class="input-shell">${icon('search', 17)}
    <input name="q" type="search" maxlength="160" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}"></span></label>`;
}

export function evidenceRow(record, compact = false) {
  const title = compact ? record.shortTitle || record.title : record.title;
  const category = record.status === 'core' ? '核心证据' : record.status === 'lead' ? '文献线索' : '待审核';
  const label = record.status === 'core' ? 'green' : 'amber';
  return `<article class="evidence-row">
    <div class="record-icon">${icon('text', 17)}</div>
    <div class="record-main">
      <button type="button" class="record-title ${record.language === 'en' && !compact ? 'en-title' : ''}" data-action="publication" data-id="${escapeHtml(record.id)}">${escapeHtml(title)}</button>
      <div class="record-meta"><span>${escapeHtml(record.publication || '刊物待核对')}</span><span>${escapeHtml(record.year || '年份待核对')}</span>${record.kind ? `<span>${escapeHtml(record.kind)}</span>` : ''}</div>
      ${compact ? '' : `<p class="record-summary">${escapeHtml(record.summary || '相关内容待核查。')}</p>${tags(record.tags)}`}
    </div>
    <div class="record-side">${chip(category, label)}${icon('chevron', 15)}</div>
  </article>`;
}

function metricCard(url, label, count, symbol, color = '') {
  return `<a class="metric-card" href="${url}"><span class="metric-icon ${color}">${icon(symbol, 21)}</span>
    <span><span class="metric-name">${label}</span><strong class="metric-number">${count}</strong></span>${icon('chevron', 16)}</a>`;
}

export function caseCover(record) {
  if (record.cover !== 'field') return '';
  const label = escapeHtml(record.coverLabel || '坡面示意');
  return `<div class="case-cover field" role="img" aria-label="${label}"><span>${label}</span></div>`;
}

export function overview(data) {
  const featured = data.featuredCase;
  return `<section class="hero" aria-label="边坡研究工作台">
      <div class="hero-content">
        <a class="hero-topic" href="#cases?trigger=降雨入渗">${icon('rain', 15)} 降雨诱发专题</a>
        <h1>土岩二元结构边坡<br>研究工作台</h1>
        <p>${data.session.publicSite ? '检索国内外文献，对照边坡案例，查看变形证据及其出处。' : '检索国内外文献，对照边坡案例，记录可核实的变形证据。'}</p>
        <div class="hero-actions">
          ${linkButton('#library', '检索文献', 'search', 'hero-primary')}
          ${linkButton('#cases?trigger=降雨入渗', '查看降雨案例', 'right', 'hero-secondary')}
        </div>
      </div>
    </section>
    <section class="metric-row" aria-label="工作区资料数量">
      ${metricCard('#library', '文献条目', data.metrics.publications, 'book')}
      ${metricCard('#cases', '可对照案例', data.metrics.cases, 'layers', 'warm')}
      ${data.session.publicSite
        ? metricCard('#library?status=core', '核心证据', data.metrics.core, 'list', 'blue')
        : metricCard('#mine', '个人案例', data.metrics.personal, 'folder', 'blue')}
    </section>
    <div class="overview-grid">
      <section aria-labelledby="featured-papers">
        <div class="section-heading"><h2 id="featured-papers">研究证据</h2><a class="text-link" href="#library">全部文献 ${icon('right', 16)}</a></div>
        <div class="surface evidence-list compact">${data.featured.map(record => evidenceRow(record, true)).join('')}</div>
      </section>
      <section aria-labelledby="featured-cases">
        <div class="section-heading"><h2 id="featured-cases">专题案例</h2><a class="text-link" href="#cases">全部案例 ${icon('right', 16)}</a></div>
        ${featured ? `<article class="surface case-feature">
          ${caseCover(featured)}
          <div class="case-card-content">
            <button type="button" class="record-title" data-action="case" data-context="public" data-id="${escapeHtml(featured.id)}">${escapeHtml(featured.title)}</button>
            <div class="record-meta inline">${icon('pin', 13)} ${escapeHtml(featured.location)} <span>·</span> ${escapeHtml(featured.method)}</div>
            ${tags([featured.trigger, ...featured.signs])}
          </div>
        </article>` : empty('案例库待补充', '登记可核查的案例后，可在这里查看。')}
      </section>
    </div>`;
}

export function library(items, params, session) {
  const actions = session.publicSite ? '' : actionButton('candidate', '登记文献', 'plus') + actionButton('discover', '文献查新', 'search', 'primary');
  return `${pageHeading('文献资料库', '检索土岩二元结构边坡研究，查看证据位置与适用条件。',
    actions)}
    <form class="filters" data-form="library-filters">
      ${searchInput(params.get('q'), '输入中文、英文题名、作者或 DOI')}
      <label class="field">语言<select name="language">${options([['', '全部语言'], ['zh', '中文'], ['en', '英文']], params.get('language') ?? '')}</select></label>
      <label class="field">文献状态<select name="status">${options([['', '全部状态'], ['core', '核心证据'], ['lead', '文献线索']], params.get('status') ?? '')}</select></label>
      <button type="submit" class="button primary">${icon('search', 17)} 检索</button>
    </form>
    <div class="result-heading"><span role="status">共 <strong>${items.length}</strong> 条记录</span>
      ${params.toString() ? '<a href="#library">清除筛选</a>' : ''}</div>
    ${items.length ? `<div class="surface evidence-list full-list">${items.map(record => evidenceRow(record)).join('')}</div>`
      : empty('未检索到匹配的文献', session.publicSite ? '请缩短检索词，或放宽语言和文献状态筛选。' : '可以缩短检索词，或发起一次文献查新。',
        session.publicSite ? '' : actionButton('discover', '查找新文献', 'search'))}`;
}

const caseLabels = {
  documented: ['文献案例', 'green'], shared: ['共享案例', 'green'],
  example: ['教学示例', 'amber'], personal: ['个人记录', 'neutral']
};

export function caseType(record) {
  const [label, style] = caseLabels[record.kind] ?? caseLabels.documented;
  return chip(label, style);
}

export function caseTile(item, privateView = false, picked = false) {
  const status = { pending: '共享待审核', approved: '已发布共享副本', rejected: '共享申请退回' }[item.reviewStatus];
  const id = escapeHtml(item.id);
  const context = privateView ? 'mine' : 'public';
  return `<article class="surface case-tile">
    <div class="tile-top"><span class="metric-icon tile-icon ${item.kind === 'example' ? 'warm' : ''}">${icon('mountain', 19)}</span>
      ${privateView && status ? chip(status, 'amber') : caseType(item)}</div>
    <div><button type="button" class="record-title" data-action="case" data-context="${context}" data-id="${id}">${escapeHtml(item.title)}</button>
    <div class="record-meta inline">${icon('pin', 13)} ${escapeHtml(item.location || '场地未填写')}</div></div>
    <p>${escapeHtml(item.structure || item.notes || '可继续补充现场资料。')}</p>
    ${tags([item.trigger, ...item.signs].filter(Boolean))}
    <div class="tile-actions"><button type="button" class="button ghost small" data-action="case" data-context="${context}" data-id="${id}">查看记录 ${icon('right', 15)}</button>
    ${privateView ? `<a class="button secondary small" href="/api/cases/${id}/export">${icon('download', 15)} 导出</a>`
      : `<button type="button" class="button secondary small compare-toggle" data-action="compare-toggle" data-id="${id}" aria-pressed="${picked}">${icon(picked ? 'check' : 'compare', 15)} <span>${picked ? '已选' : '加入对照'}</span></button>`}
    </div></article>`;
}

export function caseLibrary(items, params, compareIds) {
  return `${pageHeading('案例对照', '按坡体结构、触发背景和变形迹象筛选，并排核对案例条件。')}
    <form class="filters" data-form="case-filters">
      ${searchInput(params.get('q'), '输入构型、岩性或场地')}
      <label class="field">触发背景<select name="trigger">${options([
        ['', '全部背景'], ['降雨入渗', '降雨入渗'], ['施工扰动', '施工扰动'], ['开挖卸荷', '开挖卸荷'], ['待核查', '待核查']
      ], params.get('trigger') ?? '')}</select></label>
      <label class="field">变形迹象<select name="sign">${options([
        ['', '全部迹象'], ['裂缝', '裂缝'], ['浅层滑移', '浅层滑移'], ['接触带滑移', '接触带滑移'],
        ['渐进变形', '渐进变形'], ['含水率变化', '含水率变化']
      ], params.get('sign') ?? '')}</select></label>
      <button type="submit" class="button primary">${icon('filter', 17)} 筛选</button>
    </form>
    <div class="result-heading"><span role="status">共 <strong>${items.length}</strong> 条案例</span>${params.toString() ? '<a href="#cases">清除筛选</a>' : ''}</div>
    ${items.length ? `<div class="case-grid">${items.map(item => caseTile(item, false, compareIds.includes(item.id))).join('')}</div>`
      : empty('没有匹配的案例', '可以调整结构关键词或清除筛选。', linkButton('#cases', '查看所有案例', 'list'))}
    ${comparisonBar(compareIds)}`;
}

export function comparisonBar(ids) {
  return `<div class="compare-bar" id="compare-bar"${ids.length ? '' : ' hidden'}>
    <span>${icon('compare', 16)} 已选 ${ids.length} 个案例 · 选择 2–3 个进行对照</span>
    <div class="actions">
      ${actionButton('clear-compare', '清空', 'close', 'ghost small')}
      <button type="button" class="button secondary small" data-action="compare"${ids.length < 2 ? ' disabled' : ''}>查看对照 ${icon('right', 16)}</button>
    </div>
  </div>`;
}

export function myCases(items, session) {
  return `${pageHeading('个人案例', '在当前浏览器的工作区保存现场照片、观察、相关文献及待补资料。',
    actionButton('new-case', '新建案例', 'plus', 'primary'))}
    ${notice('个人案例与照片默认仅当前身份可见。共享审核使用你提交的案例快照。')}
    ${session.inviteOnly && !session.canWrite ? notice('此工作区已开启邀请试用。', true) : ''}
    ${items.length ? `<div class="case-grid">${items.map(item => caseTile(item, true)).join('')}</div>`
      : empty('还没有个人案例', '从一个现场名称和一条观察开始，可以随后补充照片与证据。', actionButton('new-case', '新建第一个案例', 'plus', 'primary'))}`;
}

const exampleAnswers = {
  cracks: {
    question: '雨后坡肩裂缝有哪些待核查因素？',
    answer: '记录裂缝位置、方向、发现时间和是否继续发展。先把它作为待解释的现场观察，再核对降雨过程、接触带埋深和坡脚扰动。Ruedlingen 的原位资料可作为降雨与变形观测的对照。',
    next: '补充同一点位的全景和侧视剖面，检查裂缝与土岩界面的空间关系。',
    references: [['ruedlingen-precursors', 'Ruedlingen 自然坡原位试验'], ['gansu-hydrothermal', '双达高速降雨响应监测']]
  },
  contact: {
    question: '土岩界面有哪些水文证据？',
    answer: '先看剖面和岩土接触带位置，再对照渗出点、各深度含水率或孔压记录。Ruedlingen 后续分析把基岩渗出作为该试验的候选解释，论文同时给出了模型边界和原位观测。',
    next: '比较现场和研究场地的基岩构造、上覆土层厚度以及降雨加载条件。',
    references: [['ruedlingen-model', 'Ruedlingen 水力—力学分析'], ['gansu-hydrothermal', '浅层土体温湿响应']]
  },
  comparison: {
    question: '怎样比较两个不同的降雨案例？',
    answer: '先并排核对土层—基岩组合、坡度与汇水条件，再比较降雨过程、变形位置和记录方式。将已有实测记录与文献作者的解释一并保留。',
    next: '打开案例对照页，选一个原位试验和一个灾后调查记录，检查证据是否覆盖同一类因素。',
    references: [['ruedlingen-precursors', '瑞士原位试验'], ['hku-report-276', '香港大学天然山坡调查']]
  }
};

export function sourceLinks(records) {
  return `<div class="source-list">${records.map(([id, title]) =>
    `<button type="button" class="button ghost small inline" data-action="publication" data-id="${escapeHtml(id)}">${icon('book', 15)} ${escapeHtml(title)}</button>`
  ).join('')}</div>`;
}

export function researchAnswer(result) {
  if (!result) return '';
  const answered = result.status === 'answered';
  const evidence = result.status === 'evidence';
  const refs = new Map(result.references.map(reference => [reference.number, reference]));
  return `<section class="research-answer" aria-labelledby="research-answer-title">
    ${chip(answered ? 'DeepSeek · 文献回答' : evidence ? '匹配的文献证据' : '待补充证据', answered || evidence ? 'green' : 'amber')}
    <h3 id="research-answer-title" tabindex="-1">${escapeHtml(result.question)}</h3>
    ${result.notice ? notice(result.notice, true) : ''}
    ${result.points.length ? `<div class="answer-points">${result.points.map(point =>
      `<div class="answer-point"><p>${escapeHtml(point.text)}</p><div class="answer-citations">
       ${point.citations.map(number => {
         const reference = refs.get(number);
         return reference
           ? `<button type="button" class="citation-button" data-action="publication" data-id="${escapeHtml(reference.id)}"
                aria-label="查看文献 ${number} ${escapeHtml(reference.title)}">[${number}]</button>`
           : '';
       }).join('')}</div></div>`).join('')}</div>` : ''}
    ${result.gaps.length ? `<div class="detail-block"><h4>待核查信息</h4>
      <ul class="answer-gaps">${result.gaps.map(gap => `<li>${escapeHtml(gap)}</li>`).join('')}</ul></div>` : ''}
    ${result.references.length ? `<div class="detail-block"><h4>引用与原文位置</h4>
      <div class="answer-sources">${result.references.map(reference => `<article class="answer-source">
        <span class="source-number">${reference.number}</span><div class="record-main">
          <button type="button" class="record-title" data-action="publication" data-id="${escapeHtml(reference.id)}">${escapeHtml(reference.title)}</button>
          <div class="record-meta"><span>${escapeHtml(reference.publication)} ${escapeHtml(reference.year || '')}</span></div>
          ${reference.locator ? `<p>${escapeHtml(reference.locator)}</p>` : ''}
        </div>${externalLink(reference.url, '原文', 'text-link')}</article>`).join('')}</div></div>` : ''}
    ${result.cases.length ? `<div class="detail-block"><h4>相关案例</h4><div class="source-list">
      ${result.cases.map(entry => actionButton('case', entry.title, 'mountain', 'ghost small inline', entry.id)).join('')}
    </div></div>` : ''}
  </section>`;
}

function liveQuestionPanel(session, result) {
  const publicSite = session.publicSite;
  const canAsk = publicSite || session.canWrite;
  const live = session.model === 'deepseek';
  const helper = live ? '提交时会将问题和检索到的证据摘要发送给 DeepSeek。' : '按问题检索文献摘要和原文位置。';
  return `<div class="assistant-grid">
    <section class="surface example-options"><h2>常见研究问题</h2>
      ${Object.values(exampleAnswers).map(item => `<button type="button" class="button ghost" data-action="prefill-question"
        data-question="${escapeHtml(item.question)}">${icon('text', 17)} ${item.question}</button>`).join('')}
      ${linkButton('#library', '浏览文献资料库', 'book', 'ghost')}
    </section>
    <article class="surface assistant-answer">
      <div class="answer-form-heading"><h2>${live ? '向文献库提问' : '按问题查找证据'}</h2>${live ? chip(session.modelName, 'green') : ''}</div>
      <form class="form-stack" data-form="research-answer">
        <label class="field">研究问题
          <textarea name="question" maxlength="800" required placeholder="例如，Ruedlingen 试验如何记录降雨下边坡的变形？">${escapeHtml(result?.question)}</textarea>
        </label>
        <p class="answer-footnote">${helper}${publicSite && live ? '同一访问来源每天可提问 5 次，全站每天可提问 30 次。' : ''}</p>
        ${canAsk ? '' : notice('本工作区已启用邀请试用，可在左下角身份入口加入。')}
        <p class="form-error" role="alert" hidden></p>
        <div class="form-footer"><button type="submit" class="button primary"${canAsk ? '' : ' disabled'}>${icon('spark', 16)} ${live ? '发起问答' : '检索证据'}</button></div>
      </form>
      <div id="research-result" aria-live="polite">${researchAnswer(result)}</div>
    </article>
  </div>`;
}

export function assistantPage(params, session, result) {
  const imageMode = params.get('mode') === 'image';
  const connected = session.model === 'deepseek';
  const canSearch = connected || session.publicSite;
  const currentKey = Object.hasOwn(exampleAnswers, params.get('example')) ? params.get('example') : 'cracks';
  const current = exampleAnswers[currentKey];
  const description = connected ? '从文献与案例检索证据，生成可回查出处的研究回答。' : session.publicSite
    ? '查找支持研究问题的文献、原文位置与对照案例。' : '查看带原文出处的问答示例与现场照片解读流程。';
  return `${pageHeading('研究助手', description)}
    <div class="assistant-tabs actions" aria-label="研究助手模式">
      ${linkButton('#assistant', session.publicSite && !connected ? '证据检索' : '文献问答', 'book', imageMode ? 'secondary' : 'secondary active')}
      ${linkButton('#assistant?mode=image', '图片解读示例', 'image', imageMode ? 'secondary active' : 'secondary')}
    </div>
    ${!canSearch && !imageMode ? notice('配置模型凭据后可使用文献问答。当前展示预设示例。') : ''}
    ${imageMode ? `<div class="assistant-grid">
      <section class="surface example-options"><h2>现场资料</h2>
        ${session.publicSite ? '' : actionButton('new-case', '上传并保存个人照片', 'upload', 'secondary')}
        ${linkButton('#cases?trigger=降雨入渗', '检索降雨案例', 'mountain')}</section>
      <article class="surface assistant-answer">
        ${chip('预设读图示例', 'amber')}
        <h2>雨后坡肩裂缝 · 教学情景</h2>
        ${caseCover({ cover: 'field', coverLabel: '教学情景示意' })}
        <div class="detail-block"><h3>情景观察</h3><p>设定在雨后巡查中，坡肩发现线状裂缝，坡面可见土层与岩体出露。</p></div>
        <div class="detail-block"><h3>可能影响因素</h3><p>留意降雨时序、坡脚近期活动和土岩界面位置。将各候选解释与实际资料逐条对照。</p></div>
        <div class="detail-block"><h3>待补资料</h3><p>裂缝位置与时间、降雨记录，以及能看到接触带的侧视照片或剖面。</p></div>
        <div class="detail-block"><h3>文献出处</h3>${sourceLinks(current.references)}</div>
        <div class="detail-actions">${actionButton('case', '查看完整案例', 'right', 'secondary', 'rainfall-example')}</div>
      </article></div>` : canSearch ? liveQuestionPanel(session, result) : `<div class="assistant-grid">
        <section class="surface example-options"><h2>选择示例问题</h2>
          ${Object.entries(exampleAnswers).map(([key, item]) => linkButton(routeLink('assistant', { example: key }),
            item.question, 'text', key === currentKey ? 'active' : 'ghost')).join('')}
        </section>
        <article class="surface assistant-answer">
          ${chip('预设问答示例', 'amber')}
          <h2>${current.question}</h2><p>${current.answer}</p>
          <div class="detail-block"><h3>后续查证</h3><p>${current.next}</p></div>
          <div class="detail-block"><h3>文献出处</h3>${sourceLinks(current.references)}</div>
          <div class="detail-actions">${linkButton('#library', '查询其他文献', 'search')}</div>
        </article></div>`}`;
}

export function reviewPage(session, queue) {
  return `${pageHeading('资料审核', '核对候选文献的原文、研究条件，以及共享案例的来源。',
    actionButton('candidate', '登记候选文献', 'plus'))}
    ${session.role !== 'editor'
      ? empty('资料审核需要管理员身份', '文献与案例的审核由本机管理员处理。',
        session.canClaim ? actionButton('claim-editor', '认领本机管理员', 'review', 'primary') : '')
      : `<div class="review-grid">
        <section class="surface review-section"><h2>候选文献 · ${queue.publications.length}</h2>
          ${queue.publications.length ? queue.publications.map(item => `<div class="discover-item">
            <h3>${escapeHtml(item.title)}</h3><p class="record-meta">${escapeHtml(item.provenance?.source || '手动登记')} · ${escapeHtml(item.access)}</p>
            <div class="actions">${actionButton('review-publication', '审核记录', 'review', 'secondary small', item.id)}
              ${externalLink(item.url, '打开来源')}</div></div>`).join('')
            : empty('候选队列为空', '登记新文献或从文献查新提交候选。')}
        </section>
        <div class="form-stack">
          <section class="surface review-section"><h2>共享案例 · ${queue.cases.length}</h2>
          ${queue.cases.length ? queue.cases.map(item => `<div class="discover-item"><h3>${escapeHtml(item.title)}</h3>
            ${actionButton('review-case', '查看共享申请', 'review', 'secondary small', item.id)}</div>`).join('')
            : empty('暂无共享申请', '个人案例可由上传者提交共享。')}</section>
          <section class="surface review-section"><h2>试用邀请</h2>
          <form class="form-stack" data-form="invite"><label class="field">备注<input name="label" placeholder="如课题组试用" maxlength="60" required></label>
            <div><button type="submit" class="button secondary small">${icon('plus', 14)} 生成一次性邀请码</button></div>
            <p class="form-error" hidden></p><div id="invite-result"></div></form></section>
          ${queue.searches.length ? `<section class="surface review-section"><h2>本身份查新记录</h2>
            ${queue.searches.map(item => `<div class="discover-item"><h3>${escapeHtml(item.query)}</h3>
            <p class="record-meta">${escapeHtml(item.created_at.slice(0, 10))} · ${item.result_count == null ? '外部服务未响应' : '发现 ' + item.result_count + ' 条候选'}</p>
            <p class="record-meta">实检索式：${escapeHtml(item.submitted)}</p></div>`).join('')}</section>` : ''}
        </div></div>`}`;
}
