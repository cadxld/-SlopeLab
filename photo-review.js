import { api } from './api.js';
import { icon } from './icons.js';
import { chip, escapeHtml as h, externalLink, notice } from './views.js';
import { MarkBook, addCandidates, linkId, isHypothesis } from './mark-book.js';
import { openMarkEditor, previewOverlay } from './mark-editor.js';
import { markKinds } from './mark-geometry.js';
import { assessModes } from './mode-rules.js';
import { readModeFields } from './mode-input.js';
import { syncReview } from './mechanism-sources.js';
import { modeForm, modePanel, siteList, openModeSource, changeMode } from './mode-panel.js';

export function openReviewSource(item,showDialog) {
  if (item.photo && photos[item.photo-1]) {
    openMarkEditor(photos,history,item.photo-1,()=>{},{link:item.key});
  } else if (item.round && history[item.round-1]) {
    openModeSource({dataset:{round:item.round,modeSource:item.field}},history,showDialog);
  }
}
const maxPhotos = 4;
const maxRounds = 12;
const photos = [];
const history = [];
let draft = '';
let siteDraft = {};
let formExpanded = false;
const catalog={cases:new Map(),papers:new Map()};

async function loadComparisons() {
  const load = async (path,target,include)=>{
    if (target.size) return;
    const items=await api(path);
    for (const item of items.filter(include)) target.set(item.id,item);
  };
  await Promise.allSettled([
    load('/api/cases?scope=public',catalog.cases,c=>c.kind==='documented'),
    load('/api/publications?status=core',catalog.papers,p=>p.status==='core')
  ]);
}
let busy = '';
let errorMessage = '';
let panel;
let session;

// Keep one case in this tab's memory, including while the reader opens the library.
export function reviewPhotosForComparison() {
  return photos.map(({file,book},i)=>({file,book,label:'图 '+(i+1)}));
}

export async function uprightPhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('支持 JPG、PNG 和 WebP 格式的现场照片。');
  }
  if (!file.size || file.size > 16 * 1024 * 1024) throw new Error('请选择非空且不超过 16 MB 的照片。');
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' })
    .catch(() => { throw new Error('无法读取图片，请检查文件或换一张照片。'); });
  try {
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    const id = Array.from(new Uint8Array(digest), b=>b.toString(16).padStart(2,'0')).join('');
    return {image,book:new MarkBook(id,image.width,image.height)};
  } catch (error) {
    image.close();
    throw error;
  }
}

async function preparePhoto(file) {
  const {image,book}=await uprightPhoto(file);
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1500 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d', { alpha: false });
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    // Re-encode pixels only, leaving original filenames and EXIF outside the request.
    for (const quality of [0.88, 0.75, 0.6]) {
      const url = canvas.toDataURL('image/jpeg', quality);
      if (url.startsWith('data:image/jpeg;base64,') && url.length < 1400000) {
        return { file, url, original: URL.createObjectURL(file), book };
      }
    }
    throw new Error('图片压缩后仍过大，请选择较小的照片。');
  } finally {
    image.close();
  }
}

function uploadArea(savedCount) {
  const locked = busy ? 'disabled' : '';
  const title = photos.length ? '添加照片' : '选择现场照片';
  return `<section class="photo-inputs">
    <div class="photo-line"><h2>现场照片</h2><span>${photos.length} / ${maxPhotos}</span></div>
    ${photos.length ? `<div class="photo-gallery">${photos.map((photo, index) => `<figure>
      <button type="button" class="photo-zoom" data-zoom="${index}" aria-label="放大并标注图 ${index + 1}" ${locked}>
        <img alt="现场照片 ${index + 1}" src="${photo.url}">${previewOverlay(photo.book)}</button>
      <figcaption>图 ${index + 1}${savedCount && index >= savedCount ? ' · 新增' : ''}</figcaption>
      <button type="button" class="open-marks" data-zoom="${index}" ${locked}>${icon('edit',14)} 标注${photo.book.active.length?' · '+photo.book.active.length:''}</button>
      ${index >= savedCount ? `<button type="button" class="photo-remove" data-remove="${index}" aria-label="移除照片 ${index + 1}" ${locked}>${icon('close', 15)}</button>` : ''}
    </figure>`).join('')}</div>` : ''}
    ${photos.length < maxPhotos && history.length < maxRounds ? `<label class="photo-drop${photos.length ? ' compact' : ''}">
      <input type="file" accept="image/jpeg,image/png,image/webp" multiple aria-label="${title}" ${locked}>
      ${icon('upload', photos.length ? 18 : 28)}
      <strong>${title}</strong>
      ${photos.length ? '' : '<span>也可拖入同一边坡的全景、局部或侧视照片</span>'}
    </label>` : ''}
    <p class="photo-meta">JPG、PNG 或 WebP，单张最多 16 MB。点击照片即可放大和标注。</p>
    ${photos.length ? '<p class="photo-meta">智能标注只显示有坐标的候选，请逐一复核。纯文字观察可手工定位。刷新前请逐图导出 JSON。</p>' : ''}
    ${photos.length>=2?'<a class="text-link" href="#assistant?mode=compare">'+icon('compare',15)+' 打开多期对比，可在本地引入这些照片</a>':''}
    ${annotationList(locked)}
  </section>`;
}

function annotationList(locked) {
  const rows = photos.flatMap(({book},i)=>book.active.map(m=>
    `<button type="button" data-zoom="${i}" data-id="${m.id}" ${locked}>
      图 ${i+1} · #${book.serial(m.id)} ${isHypothesis(m)?'假设 · ':''}${markKinds[m.kind].name}
      <small>v${m.revision} · ${m.confirmed?'已确认':'待复核'}</small></button>`));
  if (!rows.length) return '';
  const confirmed = photos.some(p=>p.book.active.some(m=>m.confirmed));
  return `<div class="photo-records"><strong>本地标注 · ${rows.length}</strong>${rows.join('')}
    ${confirmed && history.length < maxRounds ? '<button type="button" data-append-marks '+locked+'>将已确认标注写入下方文字草稿</button>' : ''}
    <p class="photo-meta">标注不会自动发给模型。修改关联标注后，请复核对应解读。</p></div>`;
}

function relatedMarks(number,group,i) {
  const key = linkId(history[number-1], group, i);
  return photos.flatMap(({book},n)=>[...book.latest.values()].filter(m=>m.links.includes(key))
    .map(m=>`<button type="button" class="mark-link" data-zoom="${n}" data-id="${m.id}" data-link="${key}">
      图 ${n+1} #${book.serial(m.id)} · ${m.deleted?'已删除，复核解读':m.revision>1 && !m.confirmed?'修订后待复核':m.confirmed?'已确认':'待复核'} · v${m.revision}</button>`)).join('');
}

function citations(item, references) {
  if (!item.citations.length) return '<small class="uncited">暂无直接匹配的文献</small>';
  return item.citations.map(n => {
    const ref = references.find(record => record.number === n);
    if (!ref) return '';
    return ref.origin === 'library'
      ? `<button type="button" class="citation-button" data-action="publication" data-id="${h(ref.id)}"
            aria-label="查看知识库文献 ${n} ${h(ref.title)}">[${n}]</button>`
      : `<a class="citation-button" href="${h(ref.url)}" target="_blank" rel="noopener noreferrer"
            aria-label="查看联网文献 ${n} ${h(ref.title)}">[${n}]</a>`;
  }).join('');
}

function sources(report) {
  const { references, search } = report;
  if (!search) return '';
  const date = new Date(search.time).toLocaleString('zh-CN', { hour12: false });
  const status = search.indexes.length
    ? `已检索 ${search.indexes.join('、')}，筛得 ${search.count} 条相关摘要。`
    : '联网检索暂时不可用，本轮仅比对知识库。';
  const cited = references.filter(ref => ref.cited);
  const related = references.filter(ref => !ref.cited);
  return `<section class="photo-section"><h3>文献与检索记录</h3>
    <p class="photo-meta">${h(status)} ${h(date)}</p>
    <p class="photo-meta">检索词　${h(search.query)}</p>
    <div class="answer-sources">${cited.map(ref => `<article class="answer-source">
      <span class="source-number">${ref.number}</span><div class="record-main">
        ${ref.origin === 'library' ? `<button type="button" class="record-title" data-action="publication" data-id="${h(ref.id)}">${h(ref.title)}</button>` : externalLink(ref.url, ref.title, 'record-title')}
        <div class="record-meta">${ref.origin === 'library' ? '知识库' : '联网检索'} · ${h(ref.publication)} ${h(ref.year)}</div>
        ${ref.locator ? `<p>${h(ref.locator)}</p>` : ''}
      </div>${externalLink(ref.url, '原文', 'text-link')}</article>`).join('')}</div>
    ${related.length ? `<details class="photo-related"><summary>其他检索结果 · 未引用（${related.length}）</summary>
      ${related.map(ref => externalLink(ref.url, ref.title, 'text-link')).join('')}</details>` : ''}
  </section>`;
}

function photoReport(report, number) {
  const { observations, scenarios, factors, references } = report;
  const supportStyle = { '较强': 'green', '有限': 'amber', '待核实': 'neutral' };
  return `<article class="photo-analysis">
    <div class="photo-line"><h2 tabindex="-1">第 ${number} 轮解读</h2>
      ${report.local ? chip('本地判识','green') : report.search ? chip(report.search.count ? '知识库与联网文献' : '已核对知识库', 'green') : chip('待补充照片', 'amber')}</div>
    <p class="photo-summary">${h(report.summary)}</p>
    ${number===history.length?'<a class="text-link" href="#assistant?mode=mechanism">'+icon('flow',16)+' 转到机理推演，核对本案时序</a>':''}
    ${report.localContext?'<p class="mode-hint">候选模式包含本页的本地记录。在线解读只收到已提交的在线资料，两者的证据范围不同。</p>':''}
    ${report.change ? `<div class="update-note"><strong>本轮变化</strong><p>${h(report.change)}</p></div>` : ''}
    ${report.local?'':`<section class="photo-section"><h3>照片中可见的迹象</h3>
      ${observations.map((item,i) => `<div class="photo-sign"><button type="button" data-zoom="${item.photo - 1}"
        data-link="${linkId(history[number-1],'observations',i)}" class="button secondary small">图 ${item.photo} · 标注</button>
        <p><strong>${h(item.area)}</strong>　${h(item.sign)}
          ${relatedMarks(number,'observations',i) || '<small class="needs-position">待定位 · 可手工标注</small>'}</p></div>`).join('')}
      <p class="photo-boundary">${h(report.limitations)}</p>
    </section>`}
    ${modePanel(history[number-1],number,history,catalog)}
    ${report.kind === 'site' ? `<section class="photo-section"><h3>可能的后续变形与原因</h3>
      ${scenarios.map((item,i) => `<div class="photo-item"><h4>${h(item.name)}</h4>
        <p>${h(item.reason)} ${citations(item, references)}</p>${relatedMarks(number,'scenarios',i)}</div>`).join('') || '<p>已有证据不足以推断后续变形。</p>'}
    </section>
    <section class="photo-section"><h3>可能的影响因素</h3>
      <p class="photo-meta">按现场证据的支持程度排序，标签表示证据强弱，与危险等级无关。</p>
      ${factors.map((item,i) => `<div class="photo-item"><h4>${chip(item.support, supportStyle[item.support])} ${h(item.name)}</h4>
        <p>${h(item.basis)} ${citations(item, references)}</p>
        <p class="photo-gap">待核对　${h(item.gap)}</p>${relatedMarks(number,'factors',i)}</div>`).join('') || '<p>暂时无法区分各因素的作用。</p>'}
    </section>` : ''}
    ${sources(report)}
  </article>`;
}

function contribution(turn, index) {
  return `<p class="turn-note"><strong>第 ${index + 1} 轮 · ${turn.report.local?'仅本地':'读图'} · ${turn.photoCount} 张照片</strong>　${h(turn.note)}</p>${siteList(turn.site)}`;
}

function canSubmit(local) {
  const previous=local?history.at(-1):history.findLast(turn=>!turn.report.local);
  const hasText=draft.trim() || Object.values(siteDraft).some(v=>v.trim());
  if (local) return !!hasText;
  return photos.length>0 && (hasText || photos.length>(previous?.photoCount || 0)) &&
    session.model==='deepseek' && (session.publicSite || session.canWrite);
}

function render() {
  if (!panel?.isConnected) return;
  const last = history.at(-1);
  const savedCount = history.findLast(turn=>!turn.report.local)?.photoCount || 0;
  const atLimit = history.length >= maxRounds;
  const locked = busy ? 'disabled' : '';
  const permitted = session.model === 'deepseek' && (session.publicSite || session.canWrite);
  const quota = session.publicSite ? '每次解读或更新计 1 次，与文献问答共享每日额度，同一来源 5 次，全站 30 次。' : '';
  panel.innerHTML = `<div class="review-layout${last ? ' with-result' : ''}">
    <form class="surface review-form" aria-busy="${Boolean(busy)}">
      ${uploadArea(savedCount)}
      <section class="photo-question form-stack">
        ${last ? `<div class="photo-line"><h2>补充现场资料</h2><button type="button" class="button ghost small" data-reset ${locked}>开始新分析</button></div>
          <ol class="photo-questions">${last.report.questions.map(question => `<li>${h(question)}</li>`).join('')}</ol>
          <details class="photo-history"><summary>已提供的资料（${history.length} 轮）</summary>${history.map(contribution).join('')}</details>` : '<h2>现场背景</h2>'}
        ${atLimit ? notice('本组已完成 12 轮解读。请开始新分析。') : `<label class="field">
          ${last ? '回复助手或提出追问' : '已知情况或想了解的问题（可选）'}
          <textarea name="note" maxlength="1200" ${locked} placeholder="${last ? '按问题编号作答，或补充已有照片、监测数据与现场变化。' : '例如，图 1 是坡脚全景，图 2 是雨后新出现的裂缝。'}">${h(draft)}</textarea>
        </label>
        ${modeForm(siteDraft,locked,!!last,formExpanded)}
        <p class="photo-meta">在线解读会将全部压缩照片、本轮输入和此前在线资料发送给 DeepSeek。联网查文献只用通用专业词。本页暂存，刷新清空。</p>
        ${quota ? `<p class="photo-meta">${quota}</p>` : ''}
        ${!permitted ? notice(session.model !== 'deepseek' ? '图片解读需要连接 DeepSeek 服务。' : '请先通过左下角身份入口加入试用。') : ''}
        ${errorMessage ? `<p class="form-error" role="alert">${h(errorMessage)}</p>` : ''}
        ${busy ? `<div class="photo-busy" role="status"><span class="spinner"></span>${h(busy)}</div>` :
          `<button type="submit" class="button primary" ${!canSubmit(false)?'disabled':''}>${icon('image', 18)} ${last ? '更新分析' : '开始解读'}</button>
          <button type="button" data-local-mode class="button secondary" ${!canSubmit(true)?'disabled':''}>${icon('layers',18)} 仅本地判识</button>
          <p class="photo-meta">本地判识使用已读图的观察和填写的资料，不上传新内容，不识别新照片。仅本地轮次不会随以后在线解读发送。</p>`}`}
      </section>
    </form>
    ${last ? `<section class="surface review-results" aria-live="polite">
      ${photoReport(last.report, history.length)}
      <button type="button" class="button secondary" data-reply>${icon('edit', 16)} 回答助手的追问</button>
      ${history.slice(0, -1).map((turn, i) => `<details class="photo-previous">
        <summary>回看第 ${i + 1} 轮解读</summary>${contribution(turn, i)}${photoReport(turn.report, i + 1)}
        <h3>当时的追问</h3><ol class="photo-questions">${turn.report.questions.map(q => `<li>${h(q)}</li>`).join('')}</ol>
      </details>`).reverse().join('')}
    </section>` : ''}
  </div>
  <p class="photo-safety">解读用于科研讨论，现场安全和处置需专业人员核查。若发现裂缝迅速扩大、持续掉块或明显位移，请远离危险区域并联系当地应急部门。</p>`;
}

async function addPhotos(files) {
  if (busy || !files.length || history.length >= maxRounds) return;
  busy = '正在处理照片';
  errorMessage = '';
  render();
  const next = [];
  try {
    if (photos.length + files.length > maxPhotos) throw new Error('同一组最多上传 4 张照片。');
    for (const file of files) {
      const photo = await preparePhoto(file);
      next.push(photo);
      if ([...photos,...next.slice(0,-1)].some(p=>p.url===photo.url)) throw new Error('已选择过相同照片，请检查后再添加。');
    }
    photos.push(...next);
  } catch (error) {
    for (const photo of next) URL.revokeObjectURL(photo.original);
    errorMessage = error.message;
  } finally {
    busy = '';
    render();
  }
}

async function submitReview(local=false) {
  const note = draft.trim();
  if (busy || history.length >= maxRounds || !canSubmit(local)) return;
  const site=readModeFields(siteDraft);
  const online=history.filter(turn=>!turn.report.local);
  const rounds = online.map(turn => ({
    note: turn.note, site:turn.site, photoCount: turn.photoCount, questions: turn.report.questions,
    ranking: turn.report.factors.map(item => item.name + '（' + item.support + '）')
  }));
  const turn = { note, site, photoCount: local?(online.at(-1)?.photoCount || 0):photos.length };
  busy = local ? '正在核对现场资料…' : '正在读图、检索文献并核对依据，请稍候…';
  errorMessage = '';
  render();
  try {
    const comparisons=loadComparisons();
    const photoRound=local?history.findLastIndex(t=>!t.report.local)+1:history.length+1;
    const report = local ? {
      local:true, kind:'local', summary:photoRound
        ? '沿用第 '+photoRound+' 轮照片观察，结合补充资料重新对照。未重新读图。'
        : '仅依据已填写的现场资料。未读取照片内容。',
      observations:[],questions:[],scenarios:[],factors:[],references:[]
    } : await api('/api/assistant/photos', 'POST', { photos: photos.map(photo=>photo.url), rounds: [...rounds, turn] });
    if (!report?.summary || ![report.observations, report.questions, report.scenarios, report.factors, report.references].every(Array.isArray)) {
      throw new Error('返回的解读不完整，请重试。');
    }
    const visual=local?online.at(-1)?.report:report;
    const assessment=assessModes([...history,turn],visual?.kind==='site'?visual.observations:[],
      photoRound,history.at(-1)?.assessment);
    const priority=assessment.rows.filter(row=>row.relevant && !row.withdrawn);
    const changed=assessment.rows.find(row=>row.delta?.change==='撤回'||row.delta?.change==='削弱');
    const picked=[...new Set([priority[0],changed,priority[1],assessment.rows.find(r=>r.withdrawn)]
      .filter(Boolean).map(row=>row.id))].slice(0,2);
    if (local) {
      report.questions=assessment.rows.filter(row=>picked.includes(row.id)).map(row=>row.ask);
      if (!report.questions.length) report.questions=['现有资料能否定位变形部位、层位与首次发现时间？'];
    }
    if (!local && online.length!==history.length) report.localContext=true;
    await comparisons;
    const saved = { ...turn, id:crypto.randomUUID(), report, assessment, picked, flags:[] };
    history.push(saved);
    syncReview(history);
    try { addCandidates(photos,saved); } catch (err) { errorMessage = '解读已保留，部分标注未添加。'+err.message; }
    draft = '';
    siteDraft = {};
    formExpanded = false;
  } catch (error) {
    errorMessage = error instanceof TypeError || error.name === 'TimeoutError' ?
      '图片解读服务暂时无法连接，已保留当前资料，请稍后重试。' : error.message;
  } finally {
    busy = '';
    render();
    if (panel?.isConnected && !errorMessage) {
      const heading = panel.querySelector('.photo-analysis h2');
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: 'start' });
    }
  }
}

function writeMarks() {
  const lines = photos.flatMap(({book},i)=>book.active.filter(m=>m.confirmed).map(m=>{
    const center = [0,1].map(axis=>Math.round(100*m.points.reduce((sum,p)=>sum+p[axis],0)/m.points.length));
    return `图${i+1} 标注#${book.serial(m.id)} v${m.revision}（${isHypothesis(m)?'假设':'观察'}，顶点平均位置从左${center[0]}%、从上${center[1]}%）${markKinds[m.kind].name}。${m.description}${m.evidence?' 依据为'+m.evidence:''}${m.ambiguity?' 局限为'+m.ambiguity:''}`;
  }));
  const next = [draft,...lines.filter(line=>!draft.includes(line))].filter(Boolean).join('\n');
  if (next.length > 1200) { window.alert('合并后超过 1200 字，请精简草稿或手动摘录标注。');return; }
  const input = panel.querySelector('textarea[name="note"]');
  input.value = next;
  input.dispatchEvent(new Event('input',{bubbles:true}));
  input.focus();
}

export function mountPhotoReview(container, currentSession, showDialog) {
  panel = container;
  session = currentSession;
  render();
  function readDraft(event) {
    if (event.target.name === 'note') draft = event.target.value;
    else if (event.target.dataset.site) siteDraft[event.target.dataset.site]=event.target.value;
    else return;
    formExpanded=!!container.querySelector('.mode-form')?.open;
    const submit = container.querySelector('[type="submit"]');
    const local=container.querySelector('[data-local-mode]');
    if (submit) submit.disabled=!canSubmit(false);
    if (local) local.disabled=!canSubmit(true);
  }
  container.addEventListener('input',readDraft);
  container.addEventListener('change',readDraft);
  container.addEventListener('change', event => {
    if (event.target.type === 'file') void addPhotos([...event.target.files]);
  });
  container.addEventListener('dragover', event => {
    if (event.target.closest('.review-form')) event.preventDefault();
  });
  container.addEventListener('drop', event => {
    if (!event.target.closest('.review-form')) return;
    event.preventDefault();
    void addPhotos([...event.dataTransfer.files]);
  });
  container.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-local-mode')) {
      void submitReview(true);
    } else if (button.hasAttribute('data-compare-mode') || button.hasAttribute('data-flag-mode')) {
      changeMode(button,history,catalog);
    } else if (button.hasAttribute('data-mode-source')) {
      openModeSource(button,history,showDialog);
    } else if (button.hasAttribute('data-zoom') && !busy) {
      const index = Number(button.dataset.zoom);
      if (!photos[index]) return;
      const expanded = [...container.querySelectorAll('details')].map(el=>el.open);
      openMarkEditor(photos,history,index,active=>{
        if (!container.isConnected) return;
        render();
        container.querySelectorAll('details').forEach((el,i)=>el.open=!!expanded[i]);
        container.querySelector('.photo-zoom[data-zoom="'+active+'"]')?.focus({preventScroll:true});
      },button.dataset);
    } else if (button.hasAttribute('data-append-marks') && !busy) {
      writeMarks();
    } else if (button.hasAttribute('data-remove') && !busy) {
      const index=Number(button.dataset.remove);
      if (photos[index].book.events.length && !window.confirm('移除照片将同时清空本图的标注与修订。已导出备份并继续吗？')) return;
      URL.revokeObjectURL(photos[index].original);
      photos.splice(index, 1);
      errorMessage = '';
      render();
    } else if (button.hasAttribute('data-reset') && !busy) {
      if (!window.confirm('将清空照片、标注修订、历轮解读和本案机理推演版本。需要保留请先导出。继续吗？')) return;
      for (const photo of photos) URL.revokeObjectURL(photo.original);
      photos.length = 0;
      history.length = 0;
      syncReview(history);
      siteDraft = {};
      formExpanded = false;
      draft = errorMessage = '';
      render();
    } else if (button.hasAttribute('data-reply')) {
      container.querySelector('.photo-question').scrollIntoView({ block: 'start' });
      container.querySelector('textarea[name="note"]')?.focus({ preventScroll: true });
    }
  });
  container.addEventListener('submit', event => {
    event.preventDefault();
    void submitReview();
  });
}
