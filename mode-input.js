// Partial updates. Empty fields keep the earlier value, "unknown" explicitly resets it.
export const modeGroups = [
  {key:'profile', label:'地层剖面', hint:'如 A–A′ 剖面、ZK1 钻孔，覆土厚度及基岩埋深', fields:['attitude','shear']},
  {key:'structure', label:'结构面', hint:'如层面、节理组产状及与坡面临空方向的关系', fields:['planes']},
  {key:'construction', label:'施工与变形时序', hint:'如分级开挖、堆载、支护和首次发现变形的日期', fields:['order']},
  {key:'water', label:'地下水与出水', hint:'如出水点、孔压、水位及颗粒来源记录', fields:['migration']},
  {key:'monitor', label:'监测资料', hint:'如 CX-03，观测日期、测斜深度与剖面对应关系', fields:['depth','independent']}
];

export const modeFields = {
  attitude: ['界面产状与坡向', {
    unclear:'有土岩分界，产状不明', compatible:'已核对产状，具备顺坡出露条件',
    reverse:'已核对，与顺坡滑出条件不符', absent:'该段揭露范围无土岩接触带'
  }],
  shear: ['剖面或钻探见到的剪切带', {
    soil:'局限于上覆土层内', contact:'沿土岩接触带', mixed:'连续穿过土层与岩体',
    bedding:'沿岩层层面', away:'已查明与土岩界面分离'
  }],
  planes: ['结构面几何复核', {
    bed:'层面顺坡且向坡外出露', noBed:'层面不具顺坡滑出条件',
    wedge:'两组面相交且交线向坡外出露', noWedge:'交线无临空出口'
  }],
  order: ['不同部位的变形先后', {
    toe:'坡脚先动，向后缘发展', head:'后缘先动，向坡脚发展', simultaneous:'起动时刻无法区分'
  }],
  migration: ['细颗粒来源', {
    internal:'有记录支持沿接触带迁移', surface:'核实为地表冲刷来砂'
  }],
  depth: ['同一坡段测斜或位移集中带', {
    soil:'集中在浅部土层内', contact:'与土岩界面深度吻合', mixed:'跨土层和岩体',
    away:'实测集中带与界面分离', none:'本时段未检出明显深部变形'
  }],
  independent: ['证据来源', {checked:'剖面与测点资料独立，已核对同一坡段及基准'}]
};

export function readModeFields(value) {
  if (value == null) return {};
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('现场资料格式有误。');
  const result = {};
  for (const [key,raw] of Object.entries(value)) {
    if (typeof raw !== 'string' || raw.length > 500) throw new Error('单项现场资料需为不超过 500 字的文字。');
    const item = raw.trim();
    if (!item) continue;
    if (Object.hasOwn(modeFields,key)) {
      if (item !== 'unknown' && !Object.hasOwn(modeFields[key][1],item)) throw new Error('资料选项无效。');
    } else if (!modeGroups.some(group=>group.key===key)) throw new Error('现场资料中有未知字段。');
    result[key] = item;
  }
  return result;
}

export function describeModeField(key, value) {
  return Object.hasOwn(modeFields,key)
    ? [modeFields[key][0],modeFields[key][1][value] || '未知']
    : [modeGroups.find(g=>g.key===key).label,value];
}

export function describeSite(site) {
  return Object.entries(site || {}).map(([key,value])=>describeModeField(key,value).join(' · ')).join('\n');
}
