import { markKinds, validGeometry, visualHint } from './mark-geometry.js';

export const layers = { observation: '观测', hypothesis: '推测', correction: '人工修正' };
export const operations = {
  model: '模型候选', draw: '手工绘制', move: '调整顶点', edit: '修改记录', confirm: '确认',
  delete: '删除', undo: '撤销', redo: '重做', restore: '恢复该版', trace: '采用贴边候选'
};

const version = 'SlopeLab.annotations/1';
export const maxFileBytes = 8 * 1024 * 1024;
const maxEvents = 2000;
const idPattern = /^[a-z0-9-]{1,70}$/i;
const text = (s, length) => typeof s === 'string' && s.length <= length;
const list = (a, n, check) => Array.isArray(a) && a.length <= n && a.every(check);
const unique = values => [...new Set(values)];
const byteLength = value => new TextEncoder().encode(JSON.stringify(value)).length;

export function linkId(turn, group, index) {
  return turn.id + ':' + group + ':' + index;
}

// Links refer to immutable analysis turns, never to the current rank or a displayed photo number.
export function entriesFor(history, index) {
  return history.flatMap((turn, round) => {
    if (index >= turn.photoCount) return [];
    const report = turn.report;
    return ['observations', 'scenarios', 'factors'].flatMap(group =>
      report[group].flatMap((row, i) => {
        if (group === 'observations' && row.photo !== index+1) return [];
        const name = { observations: '观察', scenarios: '演化', factors: '因素' }[group];
        const refs = (row.citations || []).map(n => report.references.find(ref => ref.number === n))
          .map(ref => ref?.id || ref?.url).filter(Boolean);
        return [{ id: linkId(turn, group, i), label: '第 ' + (round+1) + ' 轮 · ' + name + (i+1),
          title: row.name || row.area, detail: row.sign || row.reason || row.basis, refs, group }];
      }));
  });
}

export function isHypothesis(mark) {
  return mark.layer === 'hypothesis' || mark.hypothesis || !!markKinds[mark.kind].hypothesis;
}

function validate(event, imageId, previous) {
  const m = event?.annotation;
  if (!m || typeof event.action !== 'string' || !Object.hasOwn(operations, event.action) ||
      !text(event.at, 32) || !Number.isFinite(Date.parse(event.at)) ||
      !text(m.id, 70) || !idPattern.test(m.id) || m.imageId !== imageId ||
      m.revision !== (previous?.revision || 0) + 1 ||
      !['user','model','correction'].includes(m.source) ||
      typeof m.kind !== 'string' || !validGeometry(m.kind, m.points) || m.type !== markKinds[m.kind].type ||
      typeof m.layer !== 'string' || !Object.hasOwn(layers, m.layer) ||
      ![m.confirmed,m.deleted,m.hypothesis].every(b => typeof b === 'boolean') ||
      (m.confirmed && m.deleted) || m.hypothesis !== isHypothesis(m) ||
      !text(m.description, 900) || !text(m.evidence, 900) || !text(m.ambiguity, 900) ||
      !list(m.links, 200, id => text(id,100) && /^[a-z0-9-]+:(observations|scenarios|factors):\d+$/i.test(id)) ||
      !list(m.literatureIds, 80, id => text(id,300) && !!id.trim())) {
    throw new Error('标注数据无效。请核对坐标、类型、图像编号及版本顺序。');
  }
  // Only take the fields used by the editor, even for a file from another author.
  const {id, revision, source, kind, type, points, layer, hypothesis, confirmed, deleted,
    description, evidence, ambiguity, links, literatureIds} = m;
  return { action: event.action, at: event.at,
    annotation: {id, imageId, revision, source, kind, type, points, layer, hypothesis, confirmed, deleted,
      description, evidence, ambiguity, links, literatureIds} };
}

export class MarkBook {
  constructor(id, width, height) {
    this.image = { id, width, height };
    this.events = [];
    this.latest = new Map();
    this.undoStack = [];
    this.redoStack = [];
    this.bytes = 512;
  }

  get active() { return [...this.latest.values()].filter(m => !m.deleted); }

  serial(id) { return [...this.latest.keys()].indexOf(id)+1; }

  append(event) {
    const clean = validate(event, this.image.id, this.latest.get(event.annotation?.id));
    const bytes = byteLength(clean)+1;
    if (this.events.length >= maxEvents || this.bytes + bytes > maxFileBytes) {
      throw new Error('本图修订记录已达上限，请导出备份。');
    }
    this.bytes += bytes;
    this.latest.set(clean.annotation.id, clean.annotation);
    this.events.push(clean);
    return clean.annotation;
  }

  change(action, data, undoable = true) {
    const prev = this.latest.get(data.id);
    const next = {
      id: crypto.randomUUID(), imageId: this.image.id, source: 'user', layer: 'observation', hypothesis: false,
      description: '', evidence: '', ambiguity: '', links: [], literatureIds: [], deleted: false,
      ...prev, confirmed: false, ...data, revision: (prev?.revision || 0)+1
    };
    next.type = markKinds[next.kind].type;
    next.hypothesis = isHypothesis(next);
    if (next.layer === 'observation' && next.hypothesis) next.layer = 'hypothesis';
    if (action === 'edit' || action === 'move') {
      next.source = 'correction';
      if (action === 'move' || data.layer === undefined) next.layer = 'correction';
    }
    const saved = this.append({ action, at: new Date().toISOString(), annotation: next });
    if (undoable) {
      this.undoStack.push({ before: prev || { ...saved, confirmed: false, deleted: true }, after: saved });
      this.redoStack.length = 0;
    }
    return saved;
  }

  step(redo = false) {
    const from = redo ? this.redoStack : this.undoStack;
    const pair = from.at(-1);
    if (!pair) return;
    const next = this.change(redo ? 'redo' : 'undo', redo ? pair.after : pair.before, false);
    from.pop();
    (redo ? this.undoStack : this.redoStack).push(pair);
    return next;
  }

  serialize() {
    return JSON.stringify({ format: version, image: this.image, events: this.events });
  }

  // Check the entire timeline before making any changes. Never erase diverging local revisions.
  import(content) {
    let data;
    try { data = JSON.parse(content); } catch { throw new Error('无法读取 JSON 标注文件。'); }
    if (data?.format !== version || !Array.isArray(data.events) || data.events.length > maxEvents) {
      throw new Error('请使用坡研导出的单图标注 JSON。');
    }
    if (['id','width','height'].some(k => this.image[k] !== data.image?.[k])) {
      throw new Error('照片不匹配，请打开导出时的原始文件。');
    }
    const next = new MarkBook(this.image.id, this.image.width, this.image.height);
    for (const event of data.events) next.append(event);
    if (this.events.some((entry,i) => JSON.stringify(entry) !== JSON.stringify(next.events[i]))) {
      throw new Error('当前修订与文件不一致。请先备份，再在新标签页打开同一原图导入。');
    }
    if (this.events.length !== next.events.length) Object.assign(this, next);
  }
}

export function addCandidates(photos, turn) {
  if (turn.report.kind !== 'site') return;
  turn.report.observations.forEach((o, i) => {
    const position = visualHint(o.location);
    if (!position || !Number.isInteger(o.photo) || !photos[o.photo-1]) return;
    const { kind, points, evidence, ambiguity } = position;
    const book = photos[o.photo-1].book;
    const link = linkId(turn,'observations',i);
    if (book.events.some(event => event.annotation.links.includes(link))) return;
    book.change('model', { kind, points, source: 'model', description: String(o.sign).slice(0,900),
      evidence, ambiguity, links: [link] }, false);
  });
}

export function attachEntry(mark, entry) {
  return { links: unique([...mark.links, entry.id]), literatureIds: unique([...mark.literatureIds, ...entry.refs]) };
}
