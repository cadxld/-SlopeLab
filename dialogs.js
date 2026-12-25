import { icon } from './icons.js';
import {
  actionButton, caseCover, caseType, chip, escapeHtml, externalLink, linkButton, notice,
  options, routeLink, sourceLinks
} from './views.js';

const h = escapeHtml;

function input(label, name, value, config = {}) {
  const { max = 160, type = 'text', required = false, placeholder = '' } = config;
  return `<label class="field">${label}<input name="${name}" type="${type}" value="${h(value)}"
    maxlength="${max}"${required ? ' required' : ''}${placeholder ? ` placeholder="${h(placeholder)}"` : ''}></label>`;
}

function area(label, name, value, max, placeholder = '', required = false) {
  return `<label class="field">${label}<textarea name="${name}" maxlength="${max}"${required ? ' required' : ''}
    placeholder="${h(placeholder)}">${h(value)}</textarea></label>`;
}

function select(label, name, items, value) {
  return `<label class="field">${label}<select name="${name}">${options(items, value)}</select></label>`;
}

function errorLine() {
  return '<p class="form-error" role="alert" hidden></p>';
}

function submit(text, symbol = 'check') {
  return `<button type="submit" class="button primary">${icon(symbol, 16)} ${text}</button>`;
}

function block(label, value) {
  return value ? `<div class="detail-block"><h3>${label}</h3><p>${h(value)}</p></div>` : '';
}

function detailRows(fields) {
  return `<dl class="details-grid">${fields.filter(([, value]) => Boolean(value)).map(([label, value]) =>
    `<dt>${label}</dt><dd>${h(value)}</dd>`).join('')}</dl>`;
}

export function quickSearch() {
  return `<form class="form-stack" data-form="quick-search">
    ${input('在文献资料库查找', 'q', '', { max: 160, type: 'search', required: true, placeholder: '如 土岩界面、rainfall、文献 DOI' })}
    ${errorLine()}<div>${submit('检索文献', 'search')}</div></form>`;
}

export function accountPanel(session) {
  const role = { guest: '访客', member: '受邀成员', editor: '管理员' }[session.role];
  const model = session.model === 'deepseek' ? 'DeepSeek · ' + session.modelName : '待配置 · 示例模式';
  return `${detailRows([['工作区身份', session.name], ['权限', role], ['文献问答', model]])}
    ${session.role === 'guest' ? `<form class="form-stack" data-form="redeem">
      ${input('一次性邀请码', 'code', '', { max: 40, required: true })}
      ${input('称呼', 'name', '', { max: 60 })}
      ${errorLine()}<div>${submit('加入试用', 'user')}</div></form>` : ''}
    <div class="detail-block"><p>个人案例与照片保存在此工作区，由当前浏览器的身份访问。</p></div>`;
}

export function paperDetail(record) {
  return `<div class="dialog-subtitle">${h(record.publication)} ${record.year ? '· ' + h(record.year) : ''}</div>
    <div class="tags">${chip(record.status === 'core' ? '核心证据' : record.status === 'lead' ? '文献线索' : '待审核', record.status === 'core' ? 'green' : 'amber')}
      ${chip(record.access, 'neutral')}${(record.tags ?? []).map(tag => chip(tag)).join('')}</div>
    ${detailRows([['原始题名', record.title], ['作者', record.authors], ['DOI', record.doi],
      ['资料类型', record.kind], ['检索来源', record.provenance?.source], ['检索式', record.provenance?.submitted],
      ['检索日期', record.provenance?.searchedAt?.slice(0, 10)], ['本机归档文件', record.archiveFile]])}
    ${block('相关内容', record.summary)}
    ${block('研究对象', record.slope)}
    ${block('证据说明', record.evidence)}
    ${record.locator ? `<div class="detail-block" data-paper-position tabindex="-1"><h3>原文位置</h3><p>${h(record.locator)}</p></div>` : ''}
    ${block('适用条件', record.applicability)}
    <div class="detail-actions">${externalLink(record.url, '查看原文', 'button primary')}${record.fulltextUrl && record.fulltextUrl !== record.url ? externalLink(record.fulltextUrl, '全文 PDF') : ''}</div>`;
}

function photoGallery(entry, asPublic = false) {
  if (!entry.photos?.length) return '';
  return `<div class="photo-grid">${entry.photos.map(photo => {
    const src = '/api/cases/' + encodeURIComponent(entry.id) + '/photos/' + encodeURIComponent(photo.id) + (asPublic ? '?view=public' : '');
    return `<figure><a href="${src}" target="_blank" rel="noopener noreferrer"><img alt="${h(photo.name)}" src="${src}" loading="lazy"></a><figcaption>${h(photo.name)}</figcaption></figure>`;
  }).join('')}</div>`;
}

function evidenceLinks(entry, publications) {
  return sourceLinks((entry.evidenceIds ?? []).map(id => {
    const paper = publications.find(item => item.id === id);
    return [id, paper?.shortTitle || paper?.title || '查看关联文献'];
  }));
}

export function caseDetail(entry, publications, asPublic, session) {
  const exportUrl = '/api/cases/' + encodeURIComponent(entry.id) + '/export' + (asPublic ? '?view=public' : '');
  return `<div class="tags">${caseType(entry)} ${chip(entry.trigger)} ${(entry.signs ?? []).map(sign => chip(sign)).join('')}</div>
    ${entry.cover ? `<div class="detail-block">${caseCover(entry)}</div>` : ''}
    ${photoGallery(entry, asPublic)}
    ${detailRows([['场地', entry.location], ['观察日期', entry.observedAt], ['研究方法', entry.method],
      ['坡体结构', entry.structure], ['上覆土层', entry.soil], ['下伏基岩', entry.bedrock], ['土岩界面', entry.contact]])}
    ${block('现场观察', entry.notes)}
    ${block('待补资料', entry.followUp)}
    ${entry.sourceNote ? block('提交来源', entry.sourceNote) : ''}
    ${entry.evidenceIds?.length ? `<div class="detail-block"><h3>关联文献</h3>${evidenceLinks(entry, publications)}</div>` : ''}
    <div class="detail-actions">
      ${actionButton('case-mechanism','机理推演','flow','secondary',entry.id)}
      ${entry.owned ? actionButton('edit-case', '编辑记录', 'edit', 'primary', entry.id) : ''}
      ${entry.owned ? linkButton(routeLink('cases', { trigger: entry.trigger === '待核查' ? '' : entry.trigger }), '找相似案例', 'compare') : ''}
      ${session?.publicSite ? '' : `<a class="button secondary" href="${exportUrl}">${icon('download', 17)} 导出记录</a>`}
      ${externalLink(entry.figureUrl, '查看原文图件', 'button secondary')}
      ${entry.owned && ['private', 'rejected'].includes(entry.reviewStatus) ? actionButton('share-case', '提交共享审核', 'upRight', 'secondary', entry.id) : ''}
      ${entry.owned && entry.reviewStatus === 'pending' ? chip('共享待审核', 'amber') : ''}
      ${entry.owned && entry.reviewStatus === 'approved' ? chip('共享副本已发布', 'green') : ''}
    </div>`;
}

const triggers = [['待核查', '待核查'], ['降雨入渗', '降雨入渗'], ['施工扰动', '施工扰动'], ['开挖卸荷', '开挖卸荷'], ['其他', '其他']];

export function caseForm(entry = {}, publications = []) {
  const count = entry.photos?.length ?? 0;
  const existingTrigger = entry.trigger && !triggers.some(([key]) => key === entry.trigger) ? [entry.trigger, entry.trigger] : null;
  const triggerOptions = existingTrigger ? [...triggers, existingTrigger] : triggers;
  return `<form class="form-stack" data-form="save-case" data-id="${h(entry.id)}" data-updated-at="${h(entry.updatedAt)}" data-photo-count="${count}">
    ${input('案例名称', 'title', entry.title, { max: 120, required: true, placeholder: '如 雨后坡肩裂缝巡查' })}
    <div class="form-row">
      ${input('场地', 'location', entry.location, { max: 100, placeholder: '可填写地区或匿名坡段' })}
      ${input('观察日期', 'observedAt', entry.observedAt, { type: 'date', max: 28 })}
    </div>
    <div class="form-row">
      ${select('触发背景', 'trigger', triggerOptions, entry.trigger || '待核查')}
      ${input('变形迹象', 'signs', entry.signs?.join('、'), { max: 410, placeholder: '如 裂缝、错台、渗水' })}
    </div>
    ${area('现场观察', 'notes', entry.notes, 2600, '记录位置、形态、时间和已知背景')}
    <details class="form-details"${entry.structure || entry.soil || entry.bedrock || entry.contact ? ' open' : ''}>
      <summary>坡体结构与土岩界面</summary><div class="form-stack">
        ${input('坡体结构', 'structure', entry.structure, { max: 160, placeholder: '如 上土下岩路堑边坡' })}
        <div class="form-row">${input('上覆土层', 'soil', entry.soil, { max: 140 })}${input('下伏基岩', 'bedrock', entry.bedrock, { max: 140 })}</div>
        ${area('土岩界面', 'contact', entry.contact, 650, '位置、形态和可确认的证据')}
      </div>
    </details>
    ${area('待补资料', 'followUp', entry.followUp, 2000, '如 侧视剖面、降雨记录、同一点位复拍')}
    <details class="form-details"${entry.evidenceIds?.length ? ' open' : ''}><summary>关联文献</summary>
      <div class="form-stack">${publications.map(item => `<label class="check-field">
        <input type="checkbox" name="evidenceIds" value="${h(item.id)}"${entry.evidenceIds?.includes(item.id) ? ' checked' : ''}>
        <span>${h(item.shortTitle || item.title)}</span></label>`).join('')}</div>
    </details>
    ${photoGallery(entry)}
    <label class="field">现场照片<input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple${count >= 4 ? ' disabled' : ''}>
      <small>已保存 ${count} 张，最多 4 张。单张最大 3 MB，接受 JPG、PNG、WebP。</small></label>
    <p class="dialog-subtitle" data-selected-photos hidden></p>
    ${errorLine()}<div class="form-footer">${submit('保存个人案例')}</div>
  </form>`;
}

export function shareForm(entry) {
  return `${notice('将当前记录的文字提交审核。你可以在下面选择是否一同提交照片。审核发布后，共享库使用这次提交的副本。')}
    <form class="form-stack" data-form="share-case" data-id="${h(entry.id)}">
      ${area('照片与内容的来源及可公开范围', 'sourceNote', '', 500, '如 自行拍摄，已将场地写为匿名坡段', true)}
      ${entry.photos.length ? '<label class="check-field"><input type="checkbox" name="includePhotos"> 一并提交当前照片</label>' : ''}
      <label class="check-field"><input type="checkbox" name="confirm" required> 我确认有权公开提交的内容</label>
      ${errorLine()}<div>${submit('提交共享审核')}</div>
    </form>`;
}

export function reviewCaseDialog(entry, publications) {
  return `${notice('以下为提交审核的案例资料。通过后，提交的副本会出现在共享案例库。')}
    ${caseDetail({ ...entry, owned: false }, publications, false)}
    <form class="form-stack detail-block" data-form="review-case" data-id="${h(entry.id)}">
      ${select('审核结果', 'decision', [['approved', '通过并发布'], ['rejected', '退回']], 'approved')}
      ${errorLine()}<div>${submit('保存审核结果')}</div>
    </form>`;
}

export function compareDialog(cases, publications) {
  const rows = [
    ['场地', 'location'], ['触发背景', 'trigger'], ['坡体结构', 'structure'], ['上覆土层', 'soil'],
    ['下伏基岩', 'bedrock'], ['土岩界面', 'contact'], ['变形迹象', 'signs'], ['现场观察', 'notes'], ['待补资料', 'followUp']
  ];
  return `<div class="table-scroll"><table class="compare-table"><thead><tr><th scope="col">对照项目</th>${cases.map(item =>
    `<th scope="col">${h(item.title)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(([label, key]) => `<tr><th scope="row">${label}</th>${cases.map(item =>
      `<td>${h((Array.isArray(item[key]) ? item[key].join('、') : item[key]) || '待核查')}</td>`).join('')}</tr>`).join('')}
    <tr><th scope="row">关联文献</th>${cases.map(item => `<td>${evidenceLinks(item, publications)}</td>`).join('')}</tr></tbody>
    </table></div>`;
}

export function candidateForm(record = {}) {
  return `<form class="form-stack" data-form="candidate">
    ${input('论文或报告题名', 'title', record.title, { max: 500, required: true })}
    <div class="form-row">
      ${input('作者', 'authors', record.authors, { max: 550 })}
      ${input('发表年份', 'year', record.year, { type: 'number' })}
    </div>
    <div class="form-row">
      ${input('刊物或发布机构', 'publication', record.publication, { max: 250 })}
      ${select('语言', 'language', [['zh', '中文'], ['en', '英文']], record.language || 'zh')}
    </div>
    ${input('DOI', 'doi', record.doi, { max: 340 })}
    ${input('原文链接', 'url', record.url, { type: 'url', max: 1800 })}
    <div class="form-row">
      ${select('资料类型', 'kind', [
        ['期刊论文', '期刊论文'], ['公开报告', '公开报告'], ['现场监测', '现场监测'], ['室内试验', '室内试验'], ['其他', '其他']
      ], record.kind || '期刊论文')}
      ${select('全文状态', 'access', [
        ['题录待核实', '题录待核实'], ['仅摘要', '仅摘要'], ['公开全文', '公开全文'], ['已获取全文', '已获取全文']
      ], record.access || '题录待核实')}
    </div>
    ${input('主题标签', 'tags', record.tags?.join('、'), { max: 290, placeholder: '如 降雨、土岩界面、原位监测' })}
    ${area('为何相关', 'summary', record.summary, 1500)}
    ${errorLine()}
    <div class="form-footer">${submit('加入审核队列')}</div>
  </form>`;
}

export function discoverForm(query) {
  return `<form class="filters discover-bar" data-form="discover">
    <label class="field search-field">检索词<span class="input-shell">${icon('search', 17)}
      <input name="q" type="search" value="${h(query)}" maxlength="160" placeholder="如 土岩界面 降雨 浅层滑坡" required></span></label>
    ${submit('查找新文献', 'search')}${errorLine()}
  </form>
  <div id="discovery-results" aria-live="polite">${notice('查新使用 Crossref 的公开论文题录。可将有价值的题录加入审核。')}</div>`;
}

export function discoveryResults(result, query) {
  const crossrefUrl = 'https://search.crossref.org/?q=' + encodeURIComponent(result.submitted || query);
  const doiButton = externalLink(crossrefUrl, '在 Crossref 核查');
  if (result.status !== 'ok') return `${notice('Crossref 暂未返回结果。你可使用公开检索入口，或手动登记题录。', true)}
    <div class="actions">${doiButton} ${actionButton('candidate', '手动登记', 'plus')}</div>`;
  return `<div class="result-heading"><span>${h(result.submitted)} · ${result.items.length} 条新候选</span></div>
    ${result.items.length ? result.items.map((item, index) => `<article class="discover-item">
      <h3>${h(item.title)}</h3>
      <div class="record-meta">${h(item.publication)} · ${h(item.year ?? '年份待核对')} · ${chip('题录待核实', 'amber')}</div>
      <div class="actions">${actionButton('candidate-result', '登记候选', 'plus', 'secondary small', index)}
        ${externalLink(item.url, '打开原文')}</div>
    </article>`).join('') : notice('没有返回新的候选。可以换一组关键词，或查看已有文献。')}
    <div class="detail-actions">${doiButton}</div>`;
}

export function reviewPublicationForm(record) {
  return `${detailRows([['题名', record.title], ['作者', record.authors], ['刊物', record.publication], ['相关理由', record.summary]])}
    <div class="detail-actions">${externalLink(record.url, '核对原文', 'button secondary')}</div>
    <form class="form-stack detail-block" data-form="review-publication" data-id="${h(record.id)}">
      <div class="form-row">
        ${select('审核结果', 'status', [
          ['core', '纳入核心库'], ['lead', '保留为检索线索'], ['rejected', '退回']
        ], 'lead')}
        ${select('全文状态', 'access', [
          ['题录待核实', '题录待核实'], ['仅摘要', '仅摘要'], ['公开全文', '公开全文'], ['已获取全文', '已获取全文']
        ], record.access)}
      </div>
      ${area('研究对象', 'slope', '', 700)}
      ${area('研究证据', 'evidence', '', 1600, '简要记录已核对的观测、试验或分析结果')}
      ${input('原文位置', 'locator', '', { max: 260, placeholder: '图号、页码或章节' })}
      ${area('适用条件', 'applicability', '', 900)}
      ${area('审核备注', 'reviewNote', '', 650)}
      ${errorLine()}<div>${submit('保存审核结果')}</div>
    </form>`;
}
