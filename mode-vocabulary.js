// The four columns describe a candidate, not facts inferred about this site.
// Only site evidence can affect ranking. Cases and papers are attached after assessment.
export const failureVocabulary = [
  {
    id:'shallow', title:'上覆土层浅层滑移', axis:'破坏位置',
    traits:['浅部覆盖土内','滑移','待辨','土内剪切'],
    clues:['soil','scarp','soilShear','soilDepth','inSoil'], decisive:['soilShear','soilDepth'],
    against:['contactShear','contactDepth','mixedShear','bedShear'],
    needs:[[['soil'],'核实上覆土层范围'],[['soilShear','soilDepth'],'浅部剪切或位移集中深度'],[['move','scarp','soilDepth'],'滑移形态或变形记录']],
    ask:'已有剖面或测斜曲线能否把变形集中带限定在覆盖土内，并与基岩面分开？',
    cases:['ruedlingen-field','pok-fu-lam-2008'], paper:'ruedlingen-precursors',
    compare:'对照浅层滑移和覆盖层条件，注意原位降雨试验与天然场地的差异。'
  },
  {
    id:'interface', title:'沿土岩界面滑移', axis:'破坏位置',
    traits:['土岩接触带','沿界面滑移','待辨','接触带剪切'],
    clues:['contact','daylight','contactShear','contactDepth','contactSign'], decisive:['contactShear','contactDepth'],
    against:['reverse','absent','away','offDepth','soilShear','soilDepth','inSoil','mixedShear','bedShear','excluded','noDeep'],
    needs:[[['contact'],'同一坡段有可定位的土岩分界'],[['daylight'],'界面产状、坡向与出露关系'],[['contactShear'],'剖面或钻探约束接触带剪切'],[['contactDepth'],'独立测点的集中深度与界面对应']],
    ask:'能否用同一基准的剖面和测斜记录对照界面埋深与剪切深度，并核实界面向哪里出露？',
    cases:['linda-slip-zone','high-fill-embankment','shek-o-road-2023'], paper:'loess-mudstone-shear',
    compare:'对照接触带揭露与剪切证据。滑带土试验或填方路堤的结果不能替代本场地剖面。'
  },
  {
    id:'tension', title:'上覆土层拉裂—滑移', axis:'运动方式',
    traits:['上覆土层','拉裂与滑移','先裂后滑','开裂后剪切'],
    clues:['crack','crackFirst','soilShear','soilDepth'], decisive:['crackFirst'],
    against:['joint','slideFirst','absentCrack'],
    needs:[[['soil'],'裂缝位于覆盖土而非硬化面'],[['crack'],'可辨的张裂形态'],[['move','soilDepth','soilShear'],'裂缝之外有独立滑移证据'],[['crackFirst'],'拉裂早于滑移的时序记录']],
    ask:'有无同位置早期影像或测点资料，可区分土层新张裂、旧施工缝和滑移之后的开裂？',
    cases:['dingjiapo-two-sectors','loess-fill-heavy-rainfall-test'],paper:'dingjiapo-matric-suction-2022',
    compare:'对照后缘裂缝及变形记录，不能用裂缝外观推定先后。'
  },
  {
    id:'toe', title:'坡脚牵引', axis:'发展顺序',
    traits:['坡脚至后缘','牵引式发展','前部先动','向上坡扩展'],
    clues:['toeCut','toeDamage','toeFirst'], decisive:['toeFirst'], against:['headFirst','cutLate'],
    needs:[[['toeDamage','toeFirst'],'坡脚起动证据'],[['toeFirst'],'不同部位的记录支持向后缘传播'],[['timing'],'有共同时间基准的观测记录']],
    ask:'已有坡脚和后缘记录中哪处最先发生位移？开挖时间能否与首次发现时间分开？',
    cases:['tanglang-quarry-case'], paper:'laomiao-loess-toe-excavation-2022',
    compare:'仅对照开挖背景。不同采区及不同材料的响应不能证明牵引顺序。'
  },
  {
    id:'head', title:'后缘推移', axis:'发展顺序',
    traits:['后缘至坡脚','推移式发展','后部先动','向下坡扩展'],
    clues:['headLoad','headDamage','headFirst'], decisive:['headFirst'], against:['toeFirst'],
    needs:[[['headDamage','headFirst'],'后缘起动证据'],[['headFirst'],'由后向前的传播时序'],[['timing'],'前后部可对时的记录']],
    ask:'后缘活动是否早于坡脚响应？能否用同一时段多个测点核实传播方向？',
    cases:['dingjiapo-two-sectors'],paper:'dingjiapo-matric-suction-2022',
    compare:'仅比较后缘迹象。后缘裂缝本身不能确定推移过程。'
  },
  {
    id:'compound', title:'岩土复合滑移', axis:'破坏位置',
    traits:['土体与岩体','复合滑移','待辨','跨材料剪切'],
    clues:['mixedShear','mixedDepth','stepped'], decisive:['mixedShear','mixedDepth'],
    against:['soilShear','contactShear','bedShear'],
    needs:[[['mixedShear'],'连续滑带穿过两种材料的剖面约束'],[['mixedDepth'],'不同深度的位移响应'],[['move','mixedDepth'],'土岩两段共同运动的依据']],
    ask:'剖面上两个材料中的剪切段能否连通，还是两个互不相连的局部变形？',
    cases:['tanglang-quarry-case'],paper:'shenshan-bedding-wu-2022',
    compare:'对比风化分带和滑面路径，台阶状滑面仍需单独核实其穿过的材料。'
  },
  {
    id:'fall', title:'局部崩塌', axis:'运动方式',
    traits:['局部临空体','脱离、坠落或倾倒','局部脱离在前','块体解体'],
    clues:['block','fall','scar'], decisive:['fall','scar'], against:['dump'],
    needs:[[['block','scar'],'可定位的母体或剥离源区'],[['fall'],'脱离、坠落的影像或记录'],[['scar'],'源区与掉块的新鲜面对应']],
    ask:'现有记录能否将坡脚块石与上部脱离部位对应，并排除开挖弃料？',
    cases:['tanglang-quarry-case'],paper:'tanglang-quarry-excavation-2026',
    compare:'只对照临空岩体与节理组合，库中这一案例没有为当前掉块提供直接来源。'
  },
  {
    id:'bedding', title:'顺层滑移', axis:'运动方式',
    traits:['层面或层间弱带','顺层滑动','待辨','层间剪切'],
    clues:['bedding','bedOut','bedShear'], decisive:['bedShear'], against:['noBed','contactShear','soilShear'],
    needs:[[['bedding','bedShear'],'确认岩层层面或夹层'],[['bedOut'],'坡向、层面产状及临空关系'],[['bedShear'],'沿层剪切位置或位移依据']],
    ask:'测得的层面与坡向、坡角关系如何？沿层剪切和沿土岩接触带剪切能否区分？',
    cases:['tanglang-quarry-case'],paper:'shenshan-bedding-wu-2022',
    compare:'暂无直接同类案例。可对照采石场不同节理组合控制的路径，再核对层面与节理的差异。'
  },
  {
    id:'wedge', title:'楔形体破坏', axis:'运动方式',
    traits:['相交结构面围限块体','沿交线滑移','待辨','块体分离'],
    clues:['twoPlanes','wedgeOut','wedgeMove'], decisive:['wedgeMove'], against:['noWedge'],
    needs:[[['twoPlanes'],'两组不同的结构面及空间交切'],[['wedgeOut'],'交线方向与临空出口'],[['wedgeMove'],'与交线相符的实际运动证据']],
    ask:'有无两组结构面的实测产状及交线出露记录，实际位移是否与交线方向相符？',
    cases:['tanglang-quarry-case'],paper:'tanglang-quarry-excavation-2026',
    compare:'可比交叉节理和潜在楔体。几何条件与实际运动要分别核实。'
  },
  {
    id:'suffusion', title:'界面潜蚀', axis:'伴随过程',
    traits:['土岩接触带附近','可伴随不同运动','先后待辨','细颗粒随渗流迁移'],
    clues:['seep','fines','internal'], decisive:['internal'], against:['surfaceWash'],
    needs:[[['contact'],'接触带位置'],[['seep'],'渗流路径及出口'],[['internal'],'细颗粒来源与沿界面的迁移依据']],
    ask:'浑水或带砂出口能否追溯至土岩接触带？能否区分表面冲刷、排水系统来砂与内部颗粒迁移？',
    cases:['shek-o-road-2023'],paper:'granite-interface-suffusion-dou-2024',
    compare:'暂无直接同类案例。石澳道第二次事件用于对照表面冲刷。残积土数值研究不能作为现场潜蚀实证。'
  }
];
