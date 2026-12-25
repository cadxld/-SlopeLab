import {chip,escapeHtml as h,options} from './views.js';
import {icon} from './icons.js';
import {reviewPhotosForComparison,uprightPhoto} from './photo-review.js';
import {registration,corners} from './epoch-registration.js';
import {newPair,orient,pairKey,revise,timeline,timeLabel,updateFrame,markPair,candidate,changes,
  gates,evaluate,reviewCandidate} from './epoch-study.js';
import {attachStage,matchFrames,startView} from './epoch-stage.js';
import {frameDialog,verificationDialog,reviewDialog,exportStudy} from './epoch-forms.js';
import {validGeometry} from './mark-geometry.js';
import {charts,sampleFrame} from './epoch-sample.js';

const study={section:'',sequence:0,frames:[],pairs:new Map(),selection:[],busy:false};
const btn=(cmd,text,symbol='',value='',style='secondary',attr='')=>
  `<button type="button" class="button small ${style}" data-ep="${cmd}" value="${h(value)}" ${attr}>${symbol?icon(symbol,15):''}${h(text)}</button>`;
const pressed=b=>'aria-pressed="'+b+'"';
const tools={pan:'移动',control:'控制点',check:'检查点',mask:'遮挡区',change:'变化点',area:'变化范围',single:'仅后期可见'};
const modes={side:'原图并排',swipe:'左右滑动',blend:'透明叠加'};
const grade=reg=>!reg.matrix?'未配准':reg.mode==='manual'?'控制点配准':'自动预览';
const format=n=>Number.isFinite(n)?n.toFixed(2):'未知';
const pixel=n=>format(n)+' px';
const stepTip=view=>{
  const k=view.draft.length;
  if(view.tool==='pan') return '拖动平移，滚轮或下方滑杆同步缩放。';
  if(view.tool==='mask') return k?'在同一幅图点击矩形对角。':'在任一图点选遮挡区的两个对角。';
  if(view.tool==='area'||view.tool==='single') return ((view.tool==='area'&&k<2)?'A':'B')+' 图 · 点选矩形的第 '+(k%2+1)+' 个对角。';
  return (k?'B 图 · 点击同一部位完成配对。':'A 图 · 先点击要配对的部位。')+
    (view.tool==='check'?'检查点不得与控制点共用。':'');
};

async function readFrame({file,book,label,date='',synthetic=false},sequence) {
  if (!book) {
    const upright=await uprightPhoto(file);
    upright.image.close();
    book=upright.book;
  }
  const url=URL.createObjectURL(file);
  try {
    const img=new Image();img.src=url;await img.decode();
    const {width,height,id}=book.image;
    if (img.naturalWidth!==width || img.naturalHeight!==height) throw Error('浏览器方向校正不一致，请换用方向已校正的照片。');
    return {url,img,id:crypto.randomUUID(),imageId:id,sequence,width,height,
      marks:book.active.filter(m=>m.confirmed).map(m=>({serial:book.serial(m.id),kind:m.kind,type:m.type,points:m.points})),
      name:label||'图 '+sequence,date,time:'',station:'',direction:'',scale:'',tolerance:'',calibration:'',synthetic};
  } catch(err) {URL.revokeObjectURL(url);throw err;}
}

function heading() {
  const count=study.frames.length;
  return `<section class="surface ep-head"><div class="ep-line">
    <label class="ep-section">坡段<input aria-label="坡段编号" maxlength="72" placeholder="输入坡段编号或别名" value="${h(study.section)}"></label>
    <div class="actions">
      ${count?btn('export','导出记录','download'):''}
      ${count?btn('reset','清空本组','','','ghost'):''}
      ${reviewPhotosForComparison().length&&!study.frames[0]?.synthetic?btn('review','引入解读照片','image'):''}
      ${study.frames[0]?.synthetic?'':`
      <label class="button small primary ep-upload">${icon('plus',16)}${study.busy?'读取中…':'添加照片'}
        <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="添加多期照片" multiple ${study.busy?'disabled':''}></label>`}
    </div></div>
    <p class="ep-note">${icon('lock',13)} 本地处理，不上传照片。每组仅比较同一坡段，刷新前请导出记录。${count?'点击缩略图切换图对，点击资料设置日期。':''}</p>
    ${study.frames[0]?.synthetic?'<p class="ep-hint">合成验收图，日期为虚构。保留基准 A，依次切换 B 查看五种情况。清空本组后可使用真实照片。</p>':''}
    ${count?`<div class="ep-timeline" aria-label="拍摄时间轴">${timeline(study.frames).map(f=>{
      const pos=study.selection.indexOf(f.id);
      return `<article class="${pos>=0?'selected':''}"><button class="ep-thumb" data-ep="select" value="${f.id}" ${pressed(pos>=0)}>
        <img src="${f.url}" alt="${h(f.name)}">${pos>=0?'<b>'+(pos?'B':'A')+'</b>':''}
        <strong>${h(f.name)}</strong><span>${h(timeLabel(f))}</span></button>
        <div>${btn('frame','资料','edit',f.id,'ghost')}${btn('removeFrame','','close',f.id,'ghost','aria-label="移除此期"')}</div></article>`;
    }).join('')}</div>`:''}
    </section>`;
}

function selectors(ctx,pair) {
  const entries=timeline(study.frames).map(f=>[f.id,f.name+' · '+timeLabel(f)]);
  return `<div class="ep-line ep-pair"><div class="ep-options">${['a','b'].map(side=>`<label>
      ${side.toUpperCase()}<select data-side="${side}">${options(entries,ctx[side].id)}</select></label>`).join('')}</div>
    ${ctx.ordered?chip(ctx.manual?'人工确认顺序':'已按拍摄时间排序','green'):chip('时序待确认','amber')}</div>
    ${ctx.manual&&ctx.ordered?btn('reorder','重新确认先后','','','ghost'):''}
    ${ctx.a.imageId===ctx.b.imageId?'<div class="ep-hint">两期来自相同文件，可用于对齐检查，不能作为独立的变化证据。</div>':''}
    ${ctx.ordered?'':`<div class="ep-hint"><span>日期未知或同日先后不明。确认前仅供对照。</span>
      ${btn('first','A 在前','','a')}${btn('first','B 在前','','b')}</div>`}
    <div class="ep-line ep-field"><div class="ep-options">
      <label>共同视场<select data-ep-field>${options([['unknown','尚未核实'],['yes','已核实有重叠'],['none','无共同视场']],pair.field)}</select></label>
      ${btn('match','自动对齐','compare','','secondary',pair.field==='none'||pair.points.some(p=>p.role==='control')?'disabled':'')}
      </div><span class="ep-note">自动对齐只检查平移与重采样，须人工核实。</span></div>`;
}
const range=(key,label,min,max)=>`<label>${label}<input type="range" data-range="${key}" min="${min}" max="${max}" aria-label="${label}"><span></span></label>`;

function workbench(ctx,pair,reg,view) {
  const side=view.mode==='side';
  const frame=which=>`<div class="ep-frame">
    <span>${which==='mix'?'A / B · 仅叠加可比区':which.toUpperCase()+' · '+h(ctx[which].name)+'　'+(ctx.ordered?(which==='a'?'前期':'后期'):'时序未定')}</span>
    <canvas data-canvas="${which}" aria-label="${which==='mix'?'配准视图':which.toUpperCase()+' 图'}"></canvas></div>`;
  return `<section class="surface ep-board">${selectors(ctx,pair)}
    <div class="ep-line"><div class="ep-seg">${Object.entries(modes).map(([k,label])=>
      btn('mode',label,'',k,'ghost',pressed(view.mode===k)+(!reg.matrix&&k!=='side'?' disabled':''))).join('')}</div>
      ${chip(grade(reg),reg.matrix?'green':'neutral')}</div>
    <div class="ep-bars">${Object.entries(tools).map(([k,label])=>btn('tool',label,'',k,'ghost',pressed(view.tool===k)+
      (k!=='pan'&&k!=='mask'&&pair.field==='none'?' disabled':''))).join('')}
      <select data-ep-kind aria-label="候选变化类别" ${pair.field==='none'?'disabled':''}>${options(Object.entries(changes).map(([k,[title]])=>[k,title]),view.kind)}</select>
      ${view.draft.length?btn('cancel','取消选点','','','secondary'):''}</div>
    ${pair.field==='none'||pair.auto?.reason||pair.points.some(p=>p.role==='control')&&!reg.matrix?`<p class="ep-hint" role="status">${h(reg.reason)}</p>`:''}
    <p class="ep-prompt" role="status">${side?stepTip(view):'A 为底图，B 仅显示在青色虚线范围内。'+(view.mode==='swipe'?'拖动白色分界线左右查看。':'拖动透明度滑杆对照。')}</p>
    <div class="ep-stage ${side?'split':''}">${side?frame('a')+frame('b'):frame('mix')}</div>
    <div class="ep-line ep-zoom">${range('zoom','同步缩放',100,1200)}
      ${side?'':view.mode==='swipe'?range('split','分界位置',0,100):range('alpha','B 图不透明度',0,100)}
      ${btn('fit','适应窗口','','','ghost')}
      ${ctx.a.marks.length||ctx.b.marks.length?btn('marks','原图已确认标注','','','ghost',pressed(view.showMarks)):''}</div>
    <div class="ep-legend"><span>C · 控制点</span><span>K · 独立检查点</span><span>V · 候选变化</span><span>青色虚线 · 可比范围</span><span>粉色斜纹 · 遮挡</span></div>
    </section>`;
}
function statusPanel(ctx,pair,reg) {
  const metrics=reg.matrix?`<p class="ep-status">${reg.mode==='manual'?'两期控制点凸包的相交区':'图像重叠预览 · 相关系数 '+pair.auto.score.toFixed(3)}
    <br>覆盖 A 图 ${format(reg.ratio*100)}%（扣除遮挡前）</p>`:`<p class="ep-status warn">${h(reg.reason)}</p>`;
  const stat=(title,data)=>`<div><dt>${title} · ${data?.n||0} 对</dt><dd>${data?'均方根 '+pixel(data.rms)+'，最大 '+pixel(data.max):'误差未知'}</dd></div>`;
  const {gaps}=gates(pair,reg,ctx);
  return `<section class="surface ep-info">
    <h2>配准与量测范围</h2>${metrics}
    <dl>${stat('控制点',reg.fit)}${stat('独立检查',reg.tests)}</dl>
    ${reg.omitted?`<p class="ep-status warn">${reg.omitted} 对检查点超出有效区或被遮挡，未纳入误差。</p>`:''}
    <p class="ep-note">残差均以 A 原图像素计。控制点拟合残差不能替代独立检查。遮挡区不参与比较。</p>
    ${pair.points.map(p=>{
      const extra=(p.role==='check'?reg.tests:reg.fit)?.residuals.find(r=>r.id===p.id);
      return `<div class="ep-line ep-row">${p.id} · ${p.role==='check'?'检查点':'控制点'} · ${extra?pixel(extra.error):'未评估'}
        ${btn('remove','移除','close',p.id,'ghost')}</div>`;
    }).join('')}
    ${pair.masks.map(m=>`<div class="ep-line ep-row">${m.id} · ${m.side.toUpperCase()} 图遮挡区
      ${btn('remove','移除','close',m.id,'ghost')}</div>`).join('')}
    <div class="ep-line ep-rule"><h3>${gaps.length?'只做定性或像素对照':'局部量测条件已核对'}</h3>
      ${btn('verify','核验条件','review')}</div>
    <p class="ep-note" data-gaps>${gaps.length?h(gaps.join(' · ')):'仍须确认同一物点，排除干扰，并复核误差大小。'}</p>
    <p class="ep-note">高起伏坡面不能由整幅平面配准推算三维位移。即使量测条件齐全，平面距离也不等于裂缝实际增长量。</p>
    ${pair.verify.basis?`<details><summary>本图对核验依据</summary><p class="ep-note">${h(pair.verify.basis)}</p>
      <p class="ep-note">允许最大残差 ${h(pair.verify.limit||'未知')} px · 单期点选误差 ${h(pair.verify.picking||'未知')} px</p></details>`:''}
    </section>`;
}
function resultText(result) {
  return (result.px!=null?'配准后图像点差 '+pixel(result.px)+'（A 原图）':'')+
    (result.mm!=null?' × '+h(result.scale)+' mm/px · 局部平面表观距离 '+format(result.mm)+' mm，误差参考量 '+format(result.error)+' mm':'')+
    (result.reason?'　'+h(result.reason):'');
}
function reviewPanel(ctx,pair,reg) {
  return `<section class="surface ep-log"><div class="ep-line"><h2>候选变化 · ${pair.candidates.length}</h2>
    <span class="ep-note">图对修订 ${pair.rev}</span></div>
    <div class="ep-kinds">${Object.entries(changes).map(([id,[name,color]])=>
      `<button type="button" data-ep="kind" value="${id}"><i style="background:${color}"></i>${name} ${pair.candidates.filter(c=>c.kind===id).length}</button>`).join('')}</div>
    <p class="ep-note">选择类别，在两期标同一部位或分别框选范围。请检查阴影、植被、施工和视差。首次可见不代表刚刚形成。</p>
    ${pair.candidates.map(row=>{
      const result=evaluate(row,pair,reg,ctx);
      return `<article class="ep-change" data-candidate="${row.id}"><div class="ep-line">
        <h3>${row.id} · ${changes[row.kind][0]} · ${row.box?'范围':'点'}</h3>${chip(result.status,result.status==='人工确认'?'green':'amber')}</div>
        <p>${resultText(result)}</p>
        <div class="actions">${btn('reviewMark','人工复核','review',row.id)}
        ${btn('remove','撤回','',''+row.id,'ghost')}</div>
        ${row.reviews.length?`<details><summary>复核记录 · ${row.reviews.length}</summary>${[...row.reviews].reverse().map(r=>
          `<div class="ep-record">图对修订 ${r.rev} · ${h(r.status)} · ${h(new Date(r.at).toLocaleString('zh-CN'))}
          <p>${h(r.frames.map(([,n,t])=>n+' '+t).join(' → '))}</p><p>${h(r.note)}</p>
          <p>干扰　${h(r.interference.join('、')||'未勾选')}</p><p>不确定性　${h(r.uncertainty)}</p>
          <p>当时结果　${resultText(r.result)}</p></div>`).join('')}</details>`:''}
      </article>`;
    }).join('')}
    ${pair.history.length?`<details><summary>图对修订记录 · ${pair.history.length}</summary>${[...pair.history].reverse().map(e=>
      `<p class="ep-note">版本 ${e.rev} · ${h(e.reason)} · ${h(new Date(e.at).toLocaleString('zh-CN'))}</p>`).join('')}</details>`:''}
    </section>`;
}

function intro() {
  return `<section class="surface ep-intro"><div>${icon('compare',34)}
    <h2>${study.frames.length?'再添加一张不同时期的照片':'先选择同一坡段的两期照片'}</h2>
    <p>可拖入 JPG、PNG 或 WebP。每张不超过 16 MB。保留原图，按拍摄时间对照，不使用文件修改时间推断先后。</p>
    ${btn('pick','选择照片','image','','primary')}
    ${!study.frames.length?btn('demo','试用合成样片','compare'):''}
    <a href="#assistant?mode=image" class="button small ghost">前往图片解读</a></div>
    <ol><li><strong>核对时序</strong>填写图号、日期、机位、朝向与尺度。</li>
    <li><strong>检查重叠</strong>对齐同名点，标出遮挡及可比范围。</li>
    <li><strong>标记候选变化</strong>区分现场迹象、影像干扰及量测误差。</li></ol></section>`;
}

export function mountEpochs(root,show,notify) {
  let view=startView(),pair,ctx,reg,stage;
  function render() {
    stage?.stop();
    if (!root.isConnected) return;
    const [a,b]=study.selection.map(id=>study.frames.find(f=>f.id===id));
    let main='';
    if (a&&b) {
      const key=pairKey(a,b);
      if (!study.pairs.has(key)) study.pairs.set(key,newPair(a,b));
      pair=study.pairs.get(key);
      ctx=orient(pair,study.frames);
      study.selection=[ctx.a.id,ctx.b.id];
      reg=registration(pair,ctx.a,ctx.b);
      if (!reg.matrix) view.mode='side';
      main=workbench(ctx,pair,reg,view)+
        '<div class="ep-columns">'+statusPanel(ctx,pair,reg)+reviewPanel(ctx,pair,reg)+'</div>';
    } else {pair=ctx=reg=null;main=intro();}
    const previous=root.querySelector('.ep-timeline')?.scrollLeft||0;
    root.innerHTML=heading()+main;
    const timelineEl=root.querySelector('.ep-timeline');
    if (timelineEl) timelineEl.scrollLeft=previous;
    if (ctx) stage=attachStage(root,ctx,pair,reg,view,onPoint);
  }
  async function add(entries) {
    if(study.busy || !entries.length || study.frames[0]?.synthetic) return;
    const next=[];
    study.busy=true;render();
    try {
      for(const nextItem of entries) {
        const item=typeof nextItem==='number'?await sampleFrame(nextItem):nextItem;
        const n=study.sequence+next.length+1;
        const f=await readFrame(item,n);
        const existing=[...study.frames,...next];
        if (item.book && existing.some(e=>e.imageId===f.imageId)) {
          URL.revokeObjectURL(f.url);continue;
        }
        while (existing.some(e=>e.name===f.name)) f.name+=' 副本';
        next.push(f);
      }
      study.frames.push(...next);study.sequence+=next.length;
      if (!next.length) notify('解读照片已在时间轴内。');
      if (study.selection.length<2) study.selection=study.frames.slice(0,2).map(f=>f.id);
      view=startView();
    } catch(e) {
      for(const f of next) URL.revokeObjectURL(f.url);
      notify(e.message,true);
    } finally {study.busy=false;render();}
  }

  function onPoint(side,p) {
    const {tool,draft,kind}=view;
    try {
      const expected=tool==='mask'?draft[0]?.side:tool==='single'?'b':
        draft.length<(tool==='area'?2:1)?'a':'b';
      if (expected && side!==expected) throw Error('请在 '+expected.toUpperCase()+' 图选择下一点。');
      draft.push({side,p});
      const coords=draft.map(d=>d.p);
      if (tool==='mask' && draft.length===2) {
        if (!validGeometry('area',corners(...coords))) throw Error('请重新选择矩形的两个对角。');
        const id='M'+ ++pair.serial;
        pair.masks.push({id,side,box:coords});
        pair.auto=null;revise(pair,'添加遮挡区 '+id);
      } else if (tool==='area' && draft.length===4) {
        candidate(pair,kind,coords.slice(0,2),coords.slice(2),true);
      } else if (tool==='single' && draft.length===2) {
        candidate(pair,kind,null,coords,true);
      } else if (['control','check','change'].includes(tool)&&draft.length===2) {
        markPair(pair,tool,...coords,ctx.a,ctx.b,kind);
      } else {render();return;}
      view.draft=[];
    } catch(e) {
      if (e.message.indexOf('下一点')<0) view.draft=[];
      notify(e.message,true);
    }
    render();
  }
  function select(id,index) {
    const other=study.selection[1-index];
    if(id===other) return render();
    study.selection[index]=id;
    view=startView();render();
  }
  function remove(id) {
    const row=pair.candidates.find(r=>r.id===id);
    if (row) {
      if(row.reviews.length&&!confirm('撤回后，已复核的历史仅保留在导出记录中。继续吗？')) return;
      (pair.withdrawn??=[]).push({...row,withdrawnAt:new Date().toISOString()});
      pair.candidates=pair.candidates.filter(r=>r.id!==id);
    } else {
      pair.points=pair.points.filter(p=>p.id!==id);
      pair.masks=pair.masks.filter(m=>m.id!==id);
      pair.verify.stable=pair.verify.independent=false;
      pair.auto=null;revise(pair,'移除 '+id);
    }
    view.draft=[];
  }
  function act(cmd,value) {
    if (study.busy) return;
    const f=study.frames.find(x=>x.id===value);
    switch(cmd) {
      case 'pick':return root.querySelector('input[type=file]').click();
      case 'demo':if(!study.frames.length)return add(charts.map((_,i)=>i));break;
      case 'review':return add(reviewPhotosForComparison());
      case 'export':return exportStudy(show,study);
      case 'reset':
        if(!confirm('清空本组照片、图对和复核记录？需要保留请先导出。原始文件与图片解读不受影响。')) return;
        for(const e of study.frames) URL.revokeObjectURL(e.url);
        study.frames=[];study.sequence=0;study.selection=[];study.pairs.clear();study.section='';
        view=startView();break;
      case 'removeFrame':
        if(!confirm('移除这期及所有关联图对记录？原始文件不受影响。')) return;
        for(const [key,item] of study.pairs) if([item.a,item.b].includes(value))study.pairs.delete(key);
        study.frames=study.frames.filter(x=>x!==f);URL.revokeObjectURL(f.url);
        study.selection=study.frames.slice(0,2).map(x=>x.id);view=startView();break;
      case 'frame':return frameDialog(show,f,data=>{updateFrame(study,f,data);view=startView();render();});
      case 'select':
        if (study.selection.includes(value)) return act('frame',value);
        return select(value,1);
      case 'first':
        pair.first=ctx[value].id;revise(pair,'人工确认 '+ctx[value].name+' 在前');view=startView();break;
      case 'reorder':
        pair.first='';revise(pair,'撤回人工顺序');view=startView();break;
      case 'mode':
        view.mode=value;view.tool='pan';view.draft=[];break;
      case 'tool':
        if (pair.field==='none' && !['mask','pan'].includes(value)) return notify('无共同视场，不能建立对应点。',true);
        if (value==='single' && !ctx.ordered) return notify('请先确认前后期。',true);
        if (value==='control' && pair.field!=='yes') notify('请核实共同视场后，将上方选项设为「已核实有重叠」。');
        if (value!=='pan') view.mode='side';
        view.draft=[];view.tool=value;break;
      case 'kind':
        if (pair.field==='none') return notify('没有共同视场，不能标记跨期变化。',true);
        view.kind=value;act('tool',['crack','drain','support'].includes(value)?'change':'area');
        root.querySelector('.ep-board')?.scrollIntoView({block:'start'});
        return;
      case 'cancel':view.draft=[];break;
      case 'fit':Object.assign(view,{cx:.5,cy:.5,zoom:1});return stage.paint();
      case 'marks':view.showMarks=!view.showMarks;break;
      case 'remove':remove(value);break;
      case 'match':
        if (pair.field==='none' || pair.points.some(p=>p.role==='control')) return;
        pair.auto=matchFrames(pair,ctx.a,ctx.b);
        revise(pair,pair.auto.matrix?'自动对齐，仅供预览':'停止自动配准');
        view.draft=[];view.tool='pan';view.mode=pair.auto.matrix?'swipe':'side';
        break;
      case 'verify':return verificationDialog(show,pair,ctx,data=>{
        pair.verify=data;revise(pair,'更新量测核验依据');render();
      });
      case 'reviewMark':{
        const row=pair.candidates.find(r=>r.id===value);
        return reviewDialog(show,row,ctx,data=>{reviewCandidate(row,pair,ctx,reg,data);render();});
      }
    }
    render();
  }
  root.addEventListener('click',e=>{
    const b=e.target.closest('button[data-ep]');
    if (b&&!b.disabled) act(b.dataset.ep,b.value);
  });
  root.addEventListener('input',e=>{
    if (e.target.matches('.ep-section input')) study.section=e.target.value;
  });
  root.addEventListener('change',e=>{
    const el=e.target;
    if (el.type==='file') return add([...el.files].map(file=>({file})));
    if (el.dataset.side) return select(el.value,el.dataset.side==='a'?0:1);
    if (el.hasAttribute('data-ep-kind')) {
      view.kind=el.value;
      return act('tool',view.tool==='area'||view.tool==='single'?view.tool:'change');
    }
    if (el.hasAttribute('data-ep-field')) {
      pair.field=el.value;
      if (el.value==='none') pair.auto=null;
      revise(pair,'共同视场 · '+el.selectedOptions[0].textContent);view=startView();render();
    }
  });
  root.addEventListener('dragover',e=>e.preventDefault());
  root.addEventListener('drop',e=>{
    e.preventDefault();void add([...e.dataTransfer.files].map(file=>({file})));
  });
  render();
  if (!study.frames.length && location.hash.includes('&sample=1')) act('demo');
  return ()=>stage?.stop();
}
