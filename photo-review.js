import { api } from './api.js';
import { icon } from './icons.js';
import { chip, escapeHtml as h, externalLink, notice } from './views.js';

const maxPhotos = 4;
const maxRounds = 12;
const photos = [];
const history = [];
let draft = '';
let busy = '';
let errorMessage = '';
let panel;
let session;

// Keep one case in this tab's memory, including while the reader opens the library.
async function preparePhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('支持 JPG、PNG 和 WebP 格式的现场照片。');
  }
  if (!file.size || file.size > 16 * 1024 * 1024) throw new Error('请选择非空且不超过 16 MB 的照片。');
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' })
    .catch(() => { throw new Error('无法读取图片，请检查文件或换一张照片。'); });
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
      if (url.startsWith('data:image/jpeg;base64,') && url.length < 1400000) return url;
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
      <button type="button" class="photo-zoom" data-zoom="${index}" aria-label="放大照片 ${index + 1}">
        <img alt="现场照片 ${index + 1}" src="${photo}"></button>
      <figcaption>图 ${index + 1}${savedCount && index >= savedCount ? ' · 新增' : ''}</figcaption>
      ${index >= savedCount ? `<button type="button" class="photo-remove" data-remove="${index}" aria-label="移除照片 ${index + 1}" ${locked}>${icon('close', 15)}</button>` : ''}
    </figure>`).join('')}</div>` : ''}
    ${photos.length < maxPhotos && history.length < maxRounds ? `<label class="photo-drop${photos.length ? ' compact' : ''}">
      <input type="file" accept="image/jpeg,image/png,image/webp" multiple aria-label="${title}" ${locked}>
      ${icon('upload', photos.length ? 18 : 28)}
      <strong>${title}</strong>
      ${photos.length ? '' : '<span>也可拖入同一边坡的全景、局部或侧视照片</span>'}
    </label>` : ''}
    <p class="photo-meta">JPG、PNG 或 WebP，单张最多 16 MB。点击缩略图可放大。</p>
  </section>`;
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
      ${report.search ? chip(report.search.count ? '知识库与联网文献' : '已核对知识库', 'green') : chip('待补充照片', 'amber')}</div>
    <p class="photo-summary">${h(report.summary)}</p>
    ${report.change ? `<div class="update-note"><strong>本轮变化</strong><p>${h(report.change)}</p></div>` : ''}
    <section class="photo-section"><h3>照片中可见的迹象</h3>
      ${observations.map(item => `<div class="photo-sign"><button type="button" data-zoom="${item.photo - 1}"
        class="button secondary small">图 ${item.photo}</button><p><strong>${h(item.area)}</strong>　${h(item.sign)}</p></div>`).join('')}
      <p class="photo-boundary">${h(report.limitations)}</p>
    </section>
    ${report.kind === 'site' ? `<section class="photo-section"><h3>可能的后续变形与原因</h3>
      ${scenarios.map(item => `<div class="photo-item"><h4>${h(item.name)}</h4>
        <p>${h(item.reason)} ${citations(item, references)}</p></div>`).join('') || '<p>已有证据不足以推断后续变形。</p>'}
    </section>
    <section class="photo-section"><h3>可能的影响因素</h3>
      <p class="photo-meta">按现场证据的支持程度排序，标签表示证据强弱，与危险等级无关。</p>
      ${factors.map(item => `<div class="photo-item"><h4>${chip(item.support, supportStyle[item.support])} ${h(item.name)}</h4>
        <p>${h(item.basis)} ${citations(item, references)}</p>
        <p class="photo-gap">待核对　${h(item.gap)}</p></div>`).join('') || '<p>暂时无法区分各因素的作用。</p>'}
    </section>` : ''}
    ${sources(report)}
  </article>`;
}

function contribution(turn, index) {
  return `<p class="turn-note"><strong>第 ${index + 1} 轮 · ${turn.photoCount} 张照片</strong>　${h(turn.note || '仅提供照片')}</p>`;
}

function render() {
  if (!panel?.isConnected) return;
  const last = history.at(-1);
  const savedCount = last?.photoCount || 0;
  const atLimit = history.length >= maxRounds;
  const locked = busy ? 'disabled' : '';
  const permitted = session.model === 'deepseek' && (session.publicSite || session.canWrite);
  const quota = session.publicSite ? '每次解读或更新计 1 次，与文献问答共享每日额度，同一来源 5 次，全站 30 次。' : '';
  const hasNewInfo = photos.length > savedCount || draft.trim();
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
        <p class="photo-meta">提交后，压缩照片与现场资料会发送给 DeepSeek。联网查文献只用通用专业词。本站仅在当前页面暂存本次分析，刷新后清空。</p>
        ${quota ? `<p class="photo-meta">${quota}</p>` : ''}
        ${!permitted ? notice(session.model !== 'deepseek' ? '图片解读需要连接 DeepSeek 服务。' : '请先通过左下角身份入口加入试用。') : ''}
        ${errorMessage ? `<p class="form-error" role="alert">${h(errorMessage)}</p>` : ''}
        ${busy ? `<div class="photo-busy" role="status"><span class="spinner"></span>${h(busy)}</div>` :
          `<button type="submit" class="button primary" ${!permitted || !photos.length || !hasNewInfo ? 'disabled' : ''}>${icon('image', 18)} ${last ? '更新分析' : '开始解读'}</button>`}`}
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
  try {
    if (photos.length + files.length > maxPhotos) throw new Error('同一组最多上传 4 张照片。');
    const next = [];
    for (const file of files) {
      const photo = await preparePhoto(file);
      if (photos.includes(photo) || next.includes(photo)) throw new Error('已选择过相同照片，请检查后再添加。');
      next.push(photo);
    }
    photos.push(...next);
  } catch (error) {
    errorMessage = error.message;
  } finally {
    busy = '';
    render();
  }
}

async function submitReview() {
  const note = draft.trim();
  if (busy || !photos.length || history.length >= maxRounds || (!note && history.at(-1)?.photoCount === photos.length)) return;
  const rounds = history.map(turn => ({
    note: turn.note, photoCount: turn.photoCount, questions: turn.report.questions,
    ranking: turn.report.factors.map(item => item.name + '（' + item.support + '）')
  }));
  const turn = { note, photoCount: photos.length };
  busy = '正在读图、检索文献并核对依据，请稍候…';
  errorMessage = '';
  render();
  try {
    const report = await api('/api/assistant/photos', 'POST', { photos, rounds: [...rounds, turn] });
    if (!report?.summary || ![report.observations, report.questions, report.scenarios, report.factors, report.references].every(Array.isArray)) {
      throw new Error('返回的解读不完整，请重试。');
    }
    history.push({ ...turn, report });
    draft = '';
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

export function mountPhotoReview(container, currentSession, showDialog) {
  panel = container;
  session = currentSession;
  render();
  container.addEventListener('input', event => {
    if (event.target.name !== 'note') return;
    draft = event.target.value;
    const submit = container.querySelector('[type="submit"]');
    const newPhotos = photos.length > (history.at(-1)?.photoCount || 0);
    if (submit && session.model === 'deepseek' && (session.canWrite || session.publicSite)) {
      submit.disabled = !photos.length || (!newPhotos && !draft.trim());
    }
  });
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
    if (button.hasAttribute('data-zoom')) {
      const index = Number(button.dataset.zoom);
      showDialog('现场照片 ' + (index + 1), `<img class="photo-large" alt="现场照片 ${index + 1}" src="${photos[index]}">`, true);
    } else if (button.hasAttribute('data-remove') && !busy) {
      photos.splice(Number(button.dataset.remove), 1);
      errorMessage = '';
      render();
    } else if (button.hasAttribute('data-reset') && !busy) {
      if (!window.confirm('开始新分析将清空本页的照片和历轮解读，继续吗？')) return;
      photos.length = 0;
      history.length = 0;
      draft = errorMessage = '';
      render();
    } else if (button.hasAttribute('data-reply')) {
      container.querySelector('.photo-question').scrollIntoView({ block: 'start' });
      container.querySelector('textarea')?.focus({ preventScroll: true });
    }
  });
  container.addEventListener('submit', event => {
    event.preventDefault();
    void submitReview();
  });
}
