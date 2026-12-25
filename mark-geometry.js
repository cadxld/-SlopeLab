// Shared by the browser, local vision endpoint and bundled answer service.
export const markKinds = {
  point: { name: '观察点', type: 'point', color: '#22d3c5' },
  crest: { name: '坡顶', type: 'line', color: '#3595ff' },
  toe: { name: '坡脚', type: 'line', color: '#3595ff', dash: '10 4 2 4' },
  contact: { name: '疑似接触带', type: 'line', color: '#ffcf33', dash: '9 6', hypothesis: true },
  plane: { name: '结构面', type: 'line', color: '#bb80ff' },
  crack: { name: '疑似裂缝', type: 'line', color: '#ff4654' },
  debris: { name: '堆积候选', type: 'polygon', color: '#ff902f', hypothesis: true },
  seepage: { name: '渗水候选', type: 'polygon', color: '#34a6ff', hypothesis: true },
  direction: { name: '假设方向', type: 'line', color: '#f4ce58', hypothesis: true },
  line: { name: '其他线迹', type: 'line', color: '#45d6bf' },
  area: { name: '观察范围', type: 'polygon', color: '#45d6bf' }
};

export function validGeometry(kind, points) {
  if (!Object.hasOwn(markKinds, kind) || !Array.isArray(points) || points.length > 100) return false;
  const { type } = markKinds[kind];
  if (type === 'point' ? points.length !== 1 : points.length < (type === 'line' ? 2 : 3)) return false;
  if (kind === 'direction' && points.length !== 2) return false;
  if (!points.every(p => Array.isArray(p) && p.length === 2 &&
    p.every(n => Number.isFinite(n) && n >= 0 && n <= 1))) return false;
  if (new Set(points.map(p => p.join(','))).size !== points.length) return false;
  if (type !== 'polygon') return true;
  const cross = ([x,y], [u,v], [a,b]) => (u-x)*(b-y) - (v-y)*(a-x);
  const overlap = (a,b,c,d) => Math.max(Math.min(a,b), Math.min(c,d)) <= Math.min(Math.max(a,b), Math.max(c,d));
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i+1) % points.length];
    area += a[0]*b[1] - a[1]*b[0];
    for (let j = i+2; j < points.length; j++) {
      if (i === 0 && j === points.length-1) continue;
      const c = points[j], d = points[(j+1) % points.length];
      if (overlap(a[0],b[0],c[0],d[0]) && overlap(a[1],b[1],c[1],d[1]) &&
        cross(a,b,c)*cross(a,b,d) <= 0 && cross(c,d,a)*cross(c,d,b) <= 0) return false;
    }
  }
  return Math.abs(area) > 1e-10;
}

// Never construct a bounding box or line from prose. An invalid hint must not discard the observation.
export function visualHint(hint) {
  if (hint?.space !== 'normalized' || typeof hint.kind !== 'string' ||
      !Object.hasOwn(markKinds, hint.kind) || hint.kind === 'direction' ||
      hint.type !== markKinds[hint.kind].type || !validGeometry(hint.kind, hint.points) ||
      hint.points.length > 16 || ![hint.evidence, hint.ambiguity].every(value =>
        typeof value === 'string' && value.trim() && value.length <= 320 && !/https?:\/\//i.test(value))) return null;
  return { space: 'normalized', kind: hint.kind, type: hint.type, points: hint.points,
    evidence: hint.evidence.trim(), ambiguity: hint.ambiguity.trim() };
}
