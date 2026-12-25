import { icon } from './icons.js';
import { api } from './api.js';
import { mountPhotoReview, openReviewSource } from './photo-review.js';
import { mountMechanism } from './mechanism-panel.js';
import { mountEpochs } from './epoch-panel.js';
import { openCaseBook, openSample } from './mechanism-sources.js';
import {
  assistantPage, caseLibrary, comparisonBar, empty, escapeHtml, library, myCases,
  navigation, overview, pageName, researchAnswer, reviewPage, routeLink, sidebarFooter, toolbar
} from './views.js';
import {
  accountPanel, candidateForm, caseDetail, caseForm, compareDialog, discoverForm,
  discoveryResults, paperDetail, quickSearch, reviewCaseDialog, reviewPublicationForm, shareForm
} from './dialogs.js';

const main = document.querySelector('#main-content');
const dialog = document.querySelector('#dialog');
let openedCase, caseBookKey, unmountAssistant;
const nav = document.querySelector('#navigation');
const sidebar = document.querySelector('#sidebar');
const toast = document.querySelector('#toast');
const mobileMenu = document.querySelector('#mobile-menu');
const mobileShade = document.querySelector('#mobile-shade');
const state = {
  data: null, routeVersion: 0, dialogVersion: 0, toastTimer: null, compareIds: [],
  bibliography: null, discovered: [], queue: null, candidateProvenance: null, lastResearchAnswer: null
};
const pages = ['overview', 'library', 'cases', 'mine', 'assistant', 'review'];
const loader = '<div class="loading" role="status"><span class="spinner"></span> 正在读取资料</div>';

function currentRoute() {
  const [fragment, rawParams = ''] = location.hash.slice(1).split('?');
  return { page: pages.includes(fragment) ? fragment : 'overview', params: new URLSearchParams(rawParams) };
}

function go(page, params) {
  const hash = routeLink(page, params);
  if (hash === location.hash) return renderRoute();
  location.hash = hash;
}

function notify(message, error = false) {
  clearTimeout(state.toastTimer);
  toast.textContent = message;
  toast.classList.toggle('error', error);
  toast.hidden = false;
  state.toastTimer = setTimeout(() => { toast.hidden = true; }, 4400);
}

async function bootstrap() {
  state.data = await api('/api/bootstrap');
  const { session } = state.data;
  document.querySelector('#sidebar-footer').innerHTML = sidebarFooter(session);
  document.querySelector('#topbar-actions').innerHTML = toolbar(session);
  return state.data;
}

async function getPublications() {
  if (!state.bibliography) state.bibliography = await api('/api/publications');
  return state.bibliography;
}

async function renderRoute() {
  unmountAssistant?.();
  unmountAssistant=undefined;
  const version = ++state.routeVersion;
  const { page, params } = currentRoute();
  nav.innerHTML = navigation(page, state.data?.session);
  document.querySelector('#page-label').textContent = pageName(page);
  document.title = pageName(page) + ' · 坡研 SlopeLab';
  main.setAttribute('aria-busy', 'true');
  main.innerHTML = loader;
  const query = params.size ? '?' + params.toString() : '';
  try {
    const data = state.data || await bootstrap();
    if (data.session.publicSite && (page === 'mine' || page === 'review')) {
      if (version === state.routeVersion) go(page === 'mine' ? 'cases' : 'library');
      return;
    }
    let content;
    switch (page) {
      case 'overview':
        content = overview(data);
        break;
      case 'library':
        content = library(await api('/api/publications' + query), params, data.session);
        break;
      case 'cases':
        content = caseLibrary(await api('/api/cases' + query), params, state.compareIds);
        break;
      case 'mine':
        content = myCases(await api('/api/cases?scope=mine'), data.session);
        break;
      case 'assistant':
        content = assistantPage(params, data.session, state.lastResearchAnswer);
        break;
      case 'review':
        state.queue = data.session.role === 'editor' ? await api('/api/review') : null;
        content = reviewPage(data.session, state.queue);
        break;
    }
    if (version === state.routeVersion) {
      nav.innerHTML = navigation(page, data.session);
      main.innerHTML = content;
      const workspace = main.querySelector('#photo-workspace');
      if (workspace) mountPhotoReview(workspace, data.session, showDialog);
      const mechanism=main.querySelector('#mechanism-workspace');
      if (mechanism) {
        const source=params.get('source');
        const key=source==='case'?caseBookKey:source==='sample'?openSample():'photo';
        unmountAssistant=mountMechanism(mechanism,showDialog,openReviewSource,key);
      }
      const epochs=main.querySelector('#epoch-workspace');
      if (epochs) unmountAssistant=mountEpochs(epochs,showDialog,notify);
    }
  } catch (error) {
    if (version === state.routeVersion) main.innerHTML = empty('工作台暂时无法读取', error.message,
      '<button type="button" class="button secondary" data-action="retry">重新加载</button>');
  } finally {
    if (version === state.routeVersion) main.setAttribute('aria-busy', 'false');
  }
}

function toggleMenu(force) {
  const open = typeof force === 'boolean' ? force : !sidebar.classList.contains('open');
  sidebar.classList.toggle('open', open);
  mobileMenu.setAttribute('aria-expanded', String(open));
  mobileShade.hidden = !open;
  if (open) nav.querySelector('a[aria-current="page"]')?.focus();
}

function putDialog(title, content, wide = false) {
  dialog.classList.toggle('wide', wide);
  dialog.innerHTML = `<header class="dialog-heading"><h2 id="dialog-title">${escapeHtml(title)}</h2>
    <button type="button" class="icon-button" data-action="close-dialog" aria-label="关闭面板">${icon('close', 19)}</button></header>
    <div class="dialog-body">${content}</div>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  const firstField = dialog.querySelector('form input:not([type="checkbox"]):not([type="file"]), form textarea, form select');
  if (firstField) firstField.focus({ preventScroll: true });
  else dialog.querySelector('[data-action="close-dialog"]').focus({ preventScroll: true });
}

function showDialog(title, content, wide = false) {
  state.dialogVersion++;
  putDialog(title, content, wide);
}

async function loadDialog(title, fetchContent, wide = false) {
  const version = ++state.dialogVersion;
  putDialog(title, loader, wide);
  try {
    const { heading, content } = await fetchContent();
    if (dialog.open && state.dialogVersion === version) putDialog(heading || title, content, wide);
  } catch (error) {
    if (dialog.open && state.dialogVersion === version) putDialog(title, empty('暂无法打开', error.message), wide);
  }
}

function beginCaseForm(id) {
  if (state.data?.session && !state.data.session.canWrite) {
    showDialog('加入试用', accountPanel(state.data.session));
    return;
  }
  return loadDialog(id ? '编辑个人案例' : '新建个人案例', async () => {
    const [entry, papers] = await Promise.all([id ? api('/api/cases/' + encodeURIComponent(id)) : {}, getPublications()]);
    return { content: caseForm(entry, papers) };
  });
}

function showCase(id, asPublic) {
  return loadDialog('案例记录', async () => {
    const [entry, papers] = await Promise.all([
      api('/api/cases/' + encodeURIComponent(id) + (asPublic ? '?view=public' : '')), getPublications()
    ]);
    openedCase={entry,papers,asPublic};
    return { heading: entry.title, content: caseDetail(entry, papers, asPublic, state.data?.session) };
  });
}

async function showPublication(id, locate=false) {
  const version=state.dialogVersion+1;
  await loadDialog('文献证据', async () => {
    const entry = await api('/api/publications/' + encodeURIComponent(id));
    return { heading: entry.shortTitle || entry.title, content: paperDetail(entry) };
  });
  if (locate && dialog.open && state.dialogVersion===version) {
    const locator=dialog.querySelector('[data-paper-position]');
    locator?.focus({preventScroll:true});
    locator?.scrollIntoView({block:'center'});
  }
}

function updateComparison() {
  for (const button of main.querySelectorAll('[data-action="compare-toggle"]')) {
    const picked = state.compareIds.includes(button.dataset.id);
    button.setAttribute('aria-pressed', String(picked));
    button.innerHTML = icon(picked ? 'check' : 'compare', 15) + (picked ? ' <span>已选</span>' : ' <span>加入对照</span>');
  }
  const bar = main.querySelector('#compare-bar');
  if (bar) bar.outerHTML = comparisonBar(state.compareIds);
}

function chooseComparison(id) {
  if (state.compareIds.includes(id)) state.compareIds = state.compareIds.filter(item => item !== id);
  else if (state.compareIds.length === 3) return notify('一次最多对照 3 个案例。');
  else state.compareIds.push(id);
  updateComparison();
}

async function refresh(message) {
  await bootstrap();
  await renderRoute();
  if (message) notify(message);
}

async function onAction(button) {
  const { action, id, context } = button.dataset;
  switch (action) {
    case 'toggle-menu':
      toggleMenu();
      break;
    case 'close-dialog':
      dialog.close();
      break;
    case 'retry':
      await renderRoute();
      break;
    case 'account':
      if (state.data) showDialog('工作区身份', accountPanel(state.data.session));
      break;
    case 'quick-search':
      showDialog('检索文献', quickSearch());
      break;
    case 'publication':
      await showPublication(id,button.hasAttribute('data-locator'));
      break;
    case 'prefill-question': {
      const input = main.querySelector('form[data-form="research-answer"] textarea[name="question"]');
      if (input) {
        input.value = button.dataset.question || '';
        input.focus();
      }
      break;
    }
    case 'new-case':
    case 'edit-case':
      await beginCaseForm(id);
      break;
    case 'case':
      await showCase(id, context === 'public');
      break;
    case 'case-mechanism':
      if (openedCase?.entry.id!==id) return notify('请重新打开案例记录。',true);
      caseBookKey=openCaseBook(openedCase.entry,openedCase.papers,openedCase.asPublic);
      dialog.close();
      go('assistant',{mode:'mechanism',source:'case'});
      break;
    case 'candidate':
      state.candidateProvenance = null;
      showDialog('登记候选文献', candidateForm());
      break;
    case 'discover':
      state.discovered = [];
      showDialog('文献查新', discoverForm(currentRoute().params.get('q') || ''));
      break;
    case 'candidate-result': {
      const item = state.discovered[Number(id)];
      if (!item) throw new Error('找不到该候选，请重新查新。');
      state.candidateProvenance = item.provenance;
      showDialog('登记候选文献', candidateForm(item));
      break;
    }
    case 'compare-toggle':
      chooseComparison(id);
      break;
    case 'clear-compare':
      state.compareIds = [];
      updateComparison();
      break;
    case 'compare':
      if (state.compareIds.length < 2) break;
      await loadDialog('相似案例对照', async () => {
        const [cases, papers] = await Promise.all([
          Promise.all(state.compareIds.map(caseId => api('/api/cases/' + encodeURIComponent(caseId) + '?view=public'))),
          getPublications()
        ]);
        return { content: compareDialog(cases, papers) };
      }, true);
      break;
    case 'share-case':
      await loadDialog('提交共享案例', async () => {
        const entry = await api('/api/cases/' + encodeURIComponent(id));
        return { content: shareForm(entry) };
      });
      break;
    case 'review-publication':
      await loadDialog('审核文献', async () => {
        const record = await api('/api/publications/' + encodeURIComponent(id));
        return { content: reviewPublicationForm(record) };
      });
      break;
    case 'review-case':
      await loadDialog('审核共享案例', async () => {
        const item = state.queue?.cases.find(entry => entry.id === id);
        if (!item) throw new Error('没有找到该共享申请。');
        return { heading: item.title, content: reviewCaseDialog(item, await getPublications()) };
      });
      break;
    case 'claim-editor':
      button.disabled = true;
      try {
        await api('/api/editor/claim', 'POST', {});
        await refresh('当前浏览器已认领本机管理员。');
      } finally { button.disabled = false; }
      break;
    case 'copy-code': {
      const code = document.querySelector('#invite-code')?.textContent;
      if (code) {
        await navigator.clipboard.writeText(code);
        notify('邀请码已复制。');
      }
      break;
    }
  }
}

function separate(text) {
  return String(text || '').split(/[、，,；;\n]+/u).map(part => part.trim()).filter(Boolean);
}

async function encodePhotos(files, alreadySaved) {
  if (files.length + alreadySaved > 4) throw new Error('每个案例最多保存 4 张照片。');
  return Promise.all(files.map(file => {
    if (file.size > 3 * 1024 * 1024) throw new Error('照片“' + file.name + '”超过 3 MB。');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('请上传 JPG、PNG 或 WebP 格式的照片。');
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ name: file.name, data: reader.result });
      reader.onerror = () => reject(new Error('无法读取照片“' + file.name + '”。'));
      reader.readAsDataURL(file);
    });
  }));
}

async function submitForm(form) {
  const fields = new FormData(form);
  const data = Object.fromEntries(fields);
  const { form: kind, id } = form.dataset;
  switch (kind) {
    case 'library-filters':
      go('library', data);
      break;
    case 'case-filters':
      go('cases', data);
      break;
    case 'quick-search':
      dialog.close();
      go('library', data);
      break;
    case 'research-answer': {
      const resultPanel = main.querySelector('#research-result');
      resultPanel.setAttribute('aria-busy', 'true');
      const status = state.data.session.model === 'deepseek' ? '正在检索证据并等待模型回答' : '正在检索文献证据';
      resultPanel.innerHTML = `<div class="loading" role="status"><span class="spinner"></span> ${status}</div>`;
      state.lastResearchAnswer = null;
      try {
        const result = await api('/api/assistant/answer', 'POST', { question: data.question });
        state.lastResearchAnswer = result;
        if (resultPanel.isConnected) resultPanel.innerHTML = researchAnswer(result);
      } catch (error) {
        if (resultPanel.isConnected) resultPanel.replaceChildren();
        throw error;
      } finally {
        resultPanel.setAttribute('aria-busy', 'false');
      }
      break;
    }
    case 'save-case': {
      const files = [...(form.elements.photos.files ?? [])];
      const photos = await encodePhotos(files, Number(form.dataset.photoCount));
      const entry = await api('/api/cases' + (id ? '/' + encodeURIComponent(id) : ''), id ? 'PUT' : 'POST', {
        ...data, photos, signs: separate(data.signs), evidenceIds: fields.getAll('evidenceIds'),
        updatedAt: form.dataset.updatedAt
      });
      dialog.close();
      await bootstrap();
      go('mine');
      notify('已保存案例：' + entry.title);
      break;
    }
    case 'share-case':
      await api('/api/cases/' + encodeURIComponent(id) + '/share', 'POST', {
        sourceNote: data.sourceNote, includePhotos: data.includePhotos === 'on', confirm: data.confirm === 'on'
      });
      dialog.close();
      await refresh('已提交共享审核。');
      break;
    case 'candidate':
      await api('/api/publications', 'POST', { ...data, tags: separate(data.tags), provenance: state.candidateProvenance });
      dialog.close();
      await refresh('文献已加入候选审核队列。');
      break;
    case 'discover': {
      const container = dialog.querySelector('#discovery-results');
      container.innerHTML = loader;
      state.discovered = [];
      try {
        const result = await api('/api/discover?q=' + encodeURIComponent(data.q));
        if (!container.isConnected) return;
        state.discovered = result.items;
        container.innerHTML = discoveryResults(result, data.q);
      } catch (error) {
        if (container.isConnected) container.innerHTML = empty('暂无法完成查新', error.message);
        throw error;
      }
      break;
    }
    case 'review-publication':
      await api('/api/review/publications/' + encodeURIComponent(id), 'POST', data);
      state.bibliography = null;
      dialog.close();
      await refresh('文献审核结果已保存。');
      break;
    case 'review-case':
      await api('/api/review/cases/' + encodeURIComponent(id), 'POST', { approved: data.decision === 'approved' });
      dialog.close();
      await refresh('共享案例审核结果已保存。');
      break;
    case 'invite': {
      const { code } = await api('/api/invitations', 'POST', data);
      form.reset();
      form.querySelector('#invite-result').innerHTML = `<div class="invite-code"><code id="invite-code">${escapeHtml(code)}</code>
        ${icon('lock', 16)} ${escapeHtml(data.label)} <button type="button" class="button secondary small" data-action="copy-code">复制</button></div>`;
      break;
    }
    case 'redeem':
      await api('/api/invitations/redeem', 'POST', data);
      dialog.close();
      await refresh('已加入试用工作区。');
      break;
  }
}

mobileMenu.innerHTML = icon('menu', 21);
document.querySelector('.skip-link').addEventListener('click', event => {
  event.preventDefault();
  main.focus();
});

window.addEventListener('hashchange', () => {
  if (dialog.open) dialog.close();
  toggleMenu(false);
  window.scrollTo(0, 0);
  void renderRoute();
});
dialog.addEventListener('close', () => { state.dialogVersion++; });
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    showDialog('检索文献', quickSearch());
  }
  if (event.key === 'Escape' && sidebar.classList.contains('open')) {
    toggleMenu(false);
    mobileMenu.focus();
  }
});
document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button || button.disabled) return;
  void onAction(button).catch(error => notify(error.message, true));
});
document.addEventListener('change', event => {
  if (!(event.target instanceof HTMLInputElement) || event.target.name !== 'photos') return;
  const note = event.target.form.querySelector('[data-selected-photos]');
  if (!note) return;
  note.hidden = event.target.files.length === 0;
  note.textContent = [...event.target.files].map(file => file.name).join('、');
});
document.addEventListener('submit', async event => {
  const form = event.target;
  if (!form.matches('form[data-form]')) return;
  event.preventDefault();
  const button = form.querySelector('button[type="submit"]');
  const errorLine = form.querySelector('.form-error');
  if (button?.disabled) return;
  if (button) button.disabled = true;
  if (errorLine) errorLine.hidden = true;
  try {
    await submitForm(form);
  } catch (error) {
    if (errorLine?.isConnected) {
      errorLine.textContent = error.message;
      errorLine.hidden = false;
    } else notify(error.message, true);
  } finally {
    if (button) button.disabled = false;
  }
});

void renderRoute();
