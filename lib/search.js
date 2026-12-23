const topics = [
  ['土岩界面', '土岩二元', '上土下岩', '接触带', 'soil-bedrock', 'soil-rock', 'bedrock interface'],
  ['降雨', '雨后', '降雨入渗', 'rainfall', 'precipitation', 'infiltration'],
  ['裂缝', '张裂', '裂隙', 'crack', 'fissure'],
  ['浅层滑坡', '滑移', 'shallow landslide', 'surficial landslide', 'sliding'],
  ['孔隙水压力', '孔压', 'pore pressure', 'pore-water pressure'],
  ['开挖', '坡脚扰动', 'excavation', 'slope cut'],
  ['监测', '实测', '原位', 'monitoring', 'field experiment'],
  ['错台', '变形', 'deformation', 'displacement'],
  ['细粒', '剪切', '抗剪', 'shear strength']
];

const slopeTopics = [
  ['路堑', 'cut slope', 'cutting slope'],
  ['填方', '路堤', 'fill slope', 'embankment'],
  ['顺层', 'bedding slope', 'dip slope'],
  ['库岸', 'reservoir bank', 'reservoir slope'],
  ['水位升降', '水位降落', '降水位', '消落', 'drawdown'],
  ['覆土厚度', '覆盖层厚度', '土层厚度', 'soil thickness'],
  ['黄土', 'loess'],
  ['砂岩', 'sandstone'],
  ['泥岩', 'mudstone'],
  ['花岗岩', 'granite'],
  ['岩溶', 'karst'],
  ['火山灰', '火山碎屑', '浮石', 'pyroclastic', 'pumice'],
  ['优先流', '优势流', 'preferential flow'],
  ['潜蚀', 'suffosion', 'internal erosion'],
  ['基质吸力', '吸力应力', 'matric suction', 'suction stress'],
  ['干湿循环', 'wet-dry cycle', 'wetting-drying cycle'],
  ['降雨阈值', '降雨临界值', 'rainfall threshold'],
  ['预警', 'early warning']
];

const weightedTopics = [
  ...topics.map(group => ({ keys: group.map(searchKey), weight: 3 })),
  ...slopeTopics.map(group => ({ keys: group.map(searchKey), weight: 8 }))
];

export function searchKey(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{Letter}\p{Number}]/gu, '');
}

export function matchingRecords(records, query, searchable) {
  const text = String(query ?? '').normalize('NFKC').trim().toLowerCase();
  if (!text) return records;

  const phrase = searchKey(text);
  if (!phrase) return records;
  const tokens = text.split(/[\s,，、;；/]+/u).map(searchKey).filter(token => token.length > 1);
  const matchingTopics = weightedTopics.filter(({ keys }) => keys.some(key => phrase.includes(key)));
  const scored = records.map(record => {
    const contents = searchKey(searchable(record).filter(Boolean).join(' '));
    const title = searchKey(record.title);
    const exact = contents.includes(phrase) ? 12 : 0;
    const titleScore = title.includes(phrase) ? 8 : 0;
    const tokenScore = tokens.filter(token => contents.includes(token)).length * 2;
    const topicScore = matchingTopics.reduce((total, { keys, weight }) =>
      keys.some(key => contents.includes(key)) ? total + weight : total, 0);
    return { record, score: exact + titleScore + tokenScore + topicScore };
  });
  return scored.filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(item => item.record);
}

export function discoveryQuery(query) {
  const key = searchKey(query);
  const translated = topics.filter(group => group.some(term => key.includes(searchKey(term))))
    .map(group => group.find(term => /^[a-z]/i.test(term)));
  if (!/[\p{Script=Han}]/u.test(query) || !translated.length) return query;
  return [...new Set(translated), 'slope'].join(' ');
}

export async function discoverPapers(query) {
  const submitted = discoveryQuery(query);
  const url = new URL('https://api.crossref.org/v1/works');
  url.searchParams.set('query.bibliographic', submitted);
  url.searchParams.set('rows', '10');
  url.searchParams.set('select', 'DOI,title,author,issued,container-title,language,type');
  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'SlopeLab/0.1 (literature discovery)' },
    signal: AbortSignal.timeout(8500)
  });
  if (!response.ok) throw new Error('Crossref returned ' + response.status);
  const { message } = await response.json();
  if (!Array.isArray(message?.items)) throw new Error('Invalid Crossref response');
  const items = message.items.filter(item => item.title?.[0] && item.DOI).map(item => {
    const title = item.title[0].replace(/<[^>]*>/g, '').slice(0, 500);
    const year = item.issued?.['date-parts']?.[0]?.[0];
    return {
      title, doi: item.DOI, url: 'https://doi.org/' + item.DOI,
      publication: item['container-title']?.[0] ?? 'Crossref',
      authors: (item.author ?? []).slice(0, 10)
        .map(author => [author.given, author.family].filter(Boolean).join(' ')).join(', '),
      year: Number.isInteger(year) ? year : null,
      language: item.language?.startsWith('zh') || /[\p{Script=Han}]/u.test(title) ? 'zh' : 'en',
      kind: item.type === 'report' ? '公开报告' : '期刊论文',
      access: '题录待核实',
      summary: 'Crossref 题录，按检索式匹配后返回，研究对象与原文待核对。',
      tags: [],
      provenance: { source: 'Crossref', query, submitted, searchedAt: new Date().toISOString() }
    };
  });
  return { submitted, items };
}
