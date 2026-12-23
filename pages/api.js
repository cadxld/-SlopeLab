import { matchingRecords, searchKey } from '../lib/search.js';

const session = { role: 'guest', name: '访客', publicSite: true, model: 'evidence', canWrite: false, canClaim: false };
let catalog;

async function loadCatalog() {
  if (catalog) return catalog;
  const response = await fetch(new URL('../catalog.json', import.meta.url));
  if (!response.ok) throw new Error('公开文献和案例暂时无法读取。');
  catalog = await response.json();
  return catalog;
}

function publicationFields(paper) {
  return [paper.title, paper.shortTitle, paper.authors, paper.publication, paper.doi,
    paper.summary, paper.slope, paper.evidence, ...paper.tags];
}

function caseFields(entry) {
  return [entry.title, entry.location, entry.structure, entry.trigger, entry.contact,
    entry.soil, entry.bedrock, entry.notes, ...entry.signs];
}

function evidenceForQuestion(question, publications, cases) {
  const text = String(question ?? '').trim().slice(0, 800);
  if (!searchKey(text)) throw new Error('请在研究问题中加入文字或数字。');
  const papers = matchingRecords(publications.filter(paper => paper.status === 'core'), text, publicationFields).slice(0, 5);
  const references = papers.map((paper, index) => ({
    number: index + 1, id: paper.id, title: paper.shortTitle || paper.title,
    publication: paper.publication, year: paper.year, url: paper.url, locator: paper.locator
  }));
  const cited = new Set(references.map(reference => reference.id));
  return {
    question: text, status: papers.length ? 'evidence' : 'evidence-gap',
    points: papers.map((paper, index) => ({ text: `${paper.evidence} ${paper.applicability}`, citations: [index + 1] })),
    references,
    cases: cases.filter(entry => entry.kind === 'documented' && entry.evidenceIds.some(id => cited.has(id))).slice(0, 4),
    gaps: papers.length ? [] : ['核心文献库暂无匹配证据。请补充岩性、边坡结构或工况后再检索。']
  };
}

async function postLive(endpoint, payload, timeout) {
  const response = await fetch(endpoint, {
    method: 'POST', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(timeout),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  let answer;
  try { answer = await response.json(); } catch { throw new Error('实时问答服务暂未返回可读取的内容。'); }
  if (!response.ok) throw new Error(answer.error || '实时问答暂不可用。');
  return answer;
}

async function askLive(endpoint, question) {
  const answer = await postLive(endpoint, { question }, 40000);
  if (!['answered', 'evidence-gap'].includes(answer.status) ||
      ![answer.points, answer.references, answer.cases, answer.gaps].every(Array.isArray)) {
    throw new Error('实时问答服务暂未返回完整的引用。');
  }
  return answer;
}

export async function api(path, method = 'GET', body) {
  const { pathname, searchParams } = new URL(path, 'https://slopelab.invalid');
  const { publications, cases, answerEndpoint } = await loadCatalog();
  if (method === 'POST' && pathname === '/api/assistant/photos') {
    if (!answerEndpoint) throw new Error('图片解读服务尚未配置。');
    return postLive(new URL('/api/assistant/photos', answerEndpoint), body, 85000);
  }
  if (method === 'POST' && pathname === '/api/assistant/answer') {
    const question = String(body?.question ?? '').trim();
    if (!searchKey(question)) throw new Error('请在研究问题中加入文字或数字。');
    if (answerEndpoint) {
      try {
        return await askLive(answerEndpoint, question);
      } catch (error) {
        const fallback = evidenceForQuestion(question, publications, cases);
        const message = error instanceof TypeError || error.name === 'TimeoutError' ? '实时问答服务暂时无法连接。' : error.message;
        return { ...fallback, notice: `${message}已显示本地证据检索结果。` };
      }
    }
    return evidenceForQuestion(question, publications, cases);
  }
  if (method !== 'GET') throw new Error('此操作需连接坡研后端。');

  const query = searchParams.get('q') ?? '';
  switch (pathname) {
    case '/api/bootstrap':
      return {
        session: answerEndpoint ? { ...session, model: 'deepseek', modelName: 'DeepSeek' } : session,
        metrics: {
          publications: publications.length,
          core: publications.filter(paper => paper.status === 'core').length,
          cases: cases.filter(entry => entry.kind === 'documented').length
        },
        featured: publications.filter(paper => paper.featured).slice(0, 3),
        featuredCase: cases.find(entry => entry.featured) ?? cases[0]
      };
    case '/api/publications': {
      const status = searchParams.get('status');
      const language = searchParams.get('language');
      const topic = searchParams.get('topic');
      const items = publications.filter(paper => (!status || paper.status === status) &&
        (!language || paper.language === language) && (!topic || paper.tags.includes(topic)));
      return matchingRecords(items, query, publicationFields);
    }
    case '/api/cases': {
      const trigger = searchParams.get('trigger');
      const sign = searchParams.get('sign');
      const items = cases.filter(entry => (!trigger || entry.trigger === trigger) && (!sign || entry.signs.includes(sign)));
      return matchingRecords(items, query, caseFields);
    }
  }

  const detail = /^\/api\/(publications|cases)\/([\w-]+)$/.exec(pathname);
  const record = detail && (detail[1] === 'publications' ? publications : cases).find(item => item.id === detail[2]);
  if (!record) throw new Error('未找到这条公开资料。');
  return record;
}
