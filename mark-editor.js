import { icon } from './icons.js';
import { escapeHtml as h } from './views.js';
import { markKinds, validGeometry } from './mark-geometry.js';
import { suggestEdge } from './mark-edge.js';
import { attachEntry, entriesFor, isHypothesis, layers, operations, maxFileBytes } from './mark-book.js';

const buttons = {
  select:'<path d="M4 3l15 10-7 1-3 7z"/>', line:'<path d="M5 17l6-11 8 9"/><circle cx="5" cy="17" r="2"/><circle cx="11" cy="6" r="2"/><circle cx="19" cy="15" r="2"/>',
  area:'<path d="M4 6l10-3 7 10-5 8-13-4z" fill="currentColor" fill-opacity=".15"/>',
  undo:'<path d="M4 9h10a6 6 0 010 12h-3M9 4L4 9l5 5"/>',
  redo:'<path d="M20 9H10a6 6 0 000 12h3M15 4l5 5-5 5"/>',
  delete:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 5v5m4-5v5"/>',
  fit:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  minus:'<path d="M5 12h14"/>'
};
const names = { select:'选取', point:'点', line:'折线', area:'区域', direction:'方向' };
const sources = { user:'手工绘制', model:'模型候选', correction:'人工修正' };
const clamp = (v, a, b) => Math.max(a, Math.min(v,b));
const svgIcon = key => buttons[key]
  ? `<svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">${buttons[key]}</svg>`
  : icon(key,17);
function button(cmd, title, symbol, label = '', attr = '') {
  return `<button type="button" class="mk-btn" data-cmd="${cmd}" title="${title}" aria-label="${title}" ${attr}>${symbol ? svgIcon(symbol) : ''}${label}</button>`;
}
const markOptions = (kind, type) => Object.entries(markKinds).filter(([key,d]) =>
  !type || (d.type === type && (key !== 'direction' || kind === key)))
  .map(([key,d]) => `<option value="${key}" ${kind === key ? 'selected' : ''}>${d.name}</option>`).join('');
const command = kind => kind === 'direction' ? kind : markKinds[kind].type === 'polygon' ? 'area' : markKinds[kind].type;

function swatch(kind) {
  const k = markKinds[kind];
  const shape = k.type === 'line' ? `<path d="M1 7h23" stroke-width="3" stroke-dasharray="${k.dash || (k.hypothesis ? '4 3' : 'none')}"/>` :
    k.type === 'point' ? '<circle cx="12" cy="7" r="4"/>' : '<rect x="3" y="2" width="18" height="10" rx="2" stroke-dasharray="4 2" stroke-width="2" fill-opacity=".35"/>';
  return `<svg width="25" height="14" viewBox="0 0 25 14" stroke="${k.color}" fill="${k.color}" aria-hidden="true">${shape}</svg>`;
}

function saveDownload(blob, name) {
  const a = document.createElement('a');
  a.download = name;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 15000);
}

function drawRecords(marks, book, w, hgt, scale = 1, selected, bounds) {
  const layout = {
    bounds:bounds || [0,0,w,hgt], labels:[],
    vertices:marks.flatMap(m=>m.points.map(([x,y])=>[x*w,y*hgt]))
  };
  return marks.map(m=>paths(m,w,hgt,m.id===selected,book.serial(m.id),layout,scale)).join('');
}

// Try both sides of the first visible vertex, then progressively larger offsets.
function placeLabel(layout, pts, label, scale) {
  const [l,t,r,b]=layout.bounds;
  const anchor=pts.find(([x,y])=>x>=l && x<=r && y>=t && y<=b);
  if (!anchor) return '';
  const [x,y]=anchor;
  const width=Math.min(r-l,(18+Array.from(label,c=>c.charCodeAt(0)>255?12:7).reduce((a,b)=>a+b,0))*scale);
  const height=23*scale, margin=10*scale;
  let best;
  for (let step=0;step<4;step++) {
    for (const dy of [-height-margin-step*height, margin+step*height]) {
      for (const dx of [margin,-width-margin,-width/2]) {
        const u=clamp(x+dx,l,r-width),v=clamp(y+dy,t,b-height);
        let cost=0;
        for (const [a,c] of layout.vertices) {
          if (a>u-margin && a<u+width+margin && c>v-margin && c<v+height+margin) cost++;
        }
        for (const [x1,y1,x2,y2] of layout.labels) {
          if (u<x2+3 && v<y2+3 && u+width>x1-3 && v+height>y1-3) cost+=10;
        }
        if (!best || cost<best.cost) best={u,v,cost};
        if (!cost) break;
      }
      if (!best.cost) break;
    }
    if (!best.cost) break;
  }
  const {u,v}=best;
  layout.labels.push([u,v,u+width,v+height]);
  return {x,y,u,v,width};
}

// SVG coordinates and pointer coordinates both use displayed CSS pixels in the oriented photo.
function paths(mark, w, hgt, selected, number, layout, scale = 1) {
  const def = markKinds[mark.kind];
  const pts = mark.points.map(([x,y]) => [x*w, y*hgt]);
  if (!pts.length) return '';
  const [x,y] = pts[0];
  const hypo = isHypothesis(mark);
  const dash = def.dash || (hypo ? '6 4' : '');
  const area = def.type === 'polygon' && pts.length >= 3;
  const shape = def.type === 'point' ? `circle cx="${x}" cy="${y}" r="${5*scale}"` :
    `${area?'polygon':'polyline'} points="${pts.join(' ')}"`;
  const fill = area || def.type === 'point' ? def.color : 'none';
  const under = `<${shape} stroke="#10261f" stroke-opacity=".73" stroke-width="${5*scale}" fill="none"/>`;
  const stroke = `<${shape} stroke="${def.color}" stroke-width="${3*scale}" ${dash ? `stroke-dasharray="${dash.split(' ').map(v=>+v*scale).join(' ')}"` : ''} fill="${fill}" fill-opacity="${area ? .28 : 1}"/>`;
  let extra = '';
  if (mark.kind === 'direction' && pts.length === 2) {
    const [u,v] = pts[1];
    extra = `<path d="M-14 -7L1 0l-15 7" transform="translate(${u} ${v}) rotate(${Math.atan2(v-y,u-x)*180/Math.PI}) scale(${scale})" fill="none" stroke="${def.color}" stroke-width="3"/>`;
  }
  const label = `${number} ${hypo && mark.kind!=='direction'?'假设 · ':''}${def.name}${mark.confirmed?' ✓':' ?'}`;
  const pos = layout && placeLabel(layout,pts,label,scale);
  if (pos) {
    const {u,v,width}=pos;
    extra += `<path d="M${pos.x} ${pos.y}L${clamp(pos.x,u,u+width)} ${v+11*scale}" stroke="${def.color}" stroke-width="${scale}"/>
      <g transform="translate(${u} ${v}) scale(${scale})">
      <rect width="${width/scale}" height="23" rx="5" fill="#122922" fill-opacity=".94" stroke="${selected?'white':def.color}"/>
      <text x="7" y="16" font-size="12" font-family="Microsoft YaHei, sans-serif" fill="white">${label}</text></g>`;
  }
  const handles = selected || !layout ? pts.map(([u,v],i) =>
    `<circle cx="${u}" cy="${v}" r="6" fill="white" stroke="#123f32" stroke-width="2"/>
     <circle data-vertex="${i}" cx="${u}" cy="${v}" r="12" fill="transparent"/>`).join('') : '';
  return `<g data-mark="${mark.id}" stroke-linejoin="round" stroke-linecap="round">
    <${shape} fill="none" stroke="transparent" stroke-width="16"/>${under}${stroke}${extra}${handles}</g>`;
}

export function previewOverlay(book) {
  const active = book.active;
  if (!active.length) return '';
  const {width,height} = book.image;
  const scale = Math.max(width,height)/620;
  return `<svg class="thumbnail-marks" aria-hidden="true" viewBox="0 0 ${width} ${height}">
    ${drawRecords(active,book,width,height,scale)}</svg>`;
}

async function exportPicture(src, book, marks, name) {
  const image = new Image();
  image.src = src;
  const {width,height} = book.image;
  const ratio = Math.min(1, 4096/Math.max(width,height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width*ratio);
  canvas.height = Math.round(height*ratio);
  const w = canvas.width, hgt = canvas.height;
  const data = drawRecords(marks,book,w,hgt,Math.max(1,Math.min(w,hgt)/700));
  const overlay = new Image();
  overlay.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${hgt}">${data}</svg>`);
  await Promise.all([image.decode(),overlay.decode()]);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image,0,0,w,hgt);
  ctx.drawImage(overlay,0,0);
  const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/png'));
  if (!blob) throw new Error('导出失败，请改用标注 JSON。');
  saveDownload(blob,name+'.png');
}

export function openMarkEditor(photos, history, start, onClose, target = {}) {
const modal = document.createElement('dialog');
  modal.className = 'mark-editor';
  modal.setAttribute('aria-labelledby','mark-title');
  modal.innerHTML = `
    <header class="mk-head">
      <h2 id="mark-title">${icon('layers',20)}照片标注</h2>
      <div class="mk-photos">${photos.map((photo,i)=>button('photo','切换图 '+(i+1),'',`<img src="${photo.url}" alt="">图 ${i+1}`,`data-index="${i}"`)).join('')}</div>
      <div class="mk-files">
        <input hidden type="file" accept="application/json,.json" id="mk-import">
        ${button('import','导入当前照片的标注 JSON','upload','导入')}
        ${button('export','导出当前照片的标注 JSON，含修订记录，不含原图','download','标注 JSON')}
        ${button('picture','导出带当前可见标注的图片，包含照片','image','图片 PNG')}
      </div>
      ${button('close','完成标注并返回读图','check','完成')}
    </header>
    <div class="mk-main">
      <div class="mk-board">
        <div class="mk-tools">
          ${Object.entries(names).map(([key,label])=>button(key,label,key==='point'?'pin':key==='direction'?'upRight':key,label)).join('')}
          <div class="mk-actions">
            ${button('undo','撤销 (Ctrl+Z)','undo')}${button('redo','重做 (Ctrl+Y)','redo')}${button('delete','删除所选标注','delete')}
          </div>
        </div>
        <div class="mk-stage" tabindex="0" role="group" aria-label="原图标注区，滚轮缩放，选取模式拖动空白可平移">
          <div class="mk-frame"><img draggable="false" alt="方向校正后的现场原图"><svg xmlns="http://www.w3.org/2000/svg" class="mk-overlay"></svg></div>
          <div class="mk-legend"></div>
          <div class="mk-zoom">${button('original','切换显示原图','','原图')}${button('out','缩小','minus')}<output></output>
            ${button('in','放大','plus')}${button('fit','适应窗口','fit')}</div>
        </div>
        <div class="mk-info" aria-live="polite"></div>
        <div class="mk-draw"></div>
      </div>
      <aside class="mk-aside">
        <div class="mk-layers"><strong>图层</strong>${Object.entries(layers).map(([key,label])=>`<label><input type="checkbox" data-layer="${key}" checked>${label}</label>`).join('')}</div>
        <nav class="mk-tabs" aria-label="标注资料"></nav>
        <div class="mk-scroll"></div>
      </aside>
    </div>
    <div class="mk-notice" role="status" hidden></div>`;
  document.body.append(modal);
  const $ = selector => modal.querySelector(selector);
  const stage = $('.mk-stage'), frame = $('.mk-frame'), img = $('.mk-frame img');
  const svg = $('.mk-overlay'), side = $('.mk-scroll');
  const cmd = key => $(`[data-cmd="${key}"]`);
  const hidden = new Set();
  let index, book, entries, selected, draft, pendingEntry, drag, tab, timer;
  let view, original = false;
  const visible = () => original ? [] : book.active.filter(m=>!hidden.has(m.layer));
  const current = () => book.latest.get(selected);
  const tabName = () => ({ marks:`标注 ${book.active.length}`, entries:`解读 ${entries.length}`, revisions:'修订记录' });
  function alertUser(message) {
    clearTimeout(timer);
    const box = $('.mk-notice');
    box.textContent = message;
    box.hidden = false;
    timer = setTimeout(()=>{box.hidden = true;},3600);
  }

  function reveal(layer) {
    original = false;
    hidden.delete(layer);
    $(`[data-layer="${layer}"]`).checked = true;
  }
  function setPhoto(next, focus = {}) {
    index = next;
    book = photos[index].book;
    entries = entriesFor(history,index).reverse();
    const requested = book.latest.get(focus.id);
    selected = (requested && !requested.deleted) ? requested.id : book.active.find(m=>m.links.includes(focus.link))?.id;
    pendingEntry = entries.find(item=>item.id === focus.link);
    tab = requested?.deleted ? 'revisions' : pendingEntry && !selected ? 'entries' : 'marks';
    if (current()) reveal(current().layer);
    draft = drag = null;
    original = false;
    img.src = photos[index].original;
    img.alt = `图 ${index+1} · 校正方向后的现场原图`;
    view = {zoom:1, x:0.5, y:0.5};
    modal.querySelectorAll('[data-index]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.index)===index));
    render();
  }

  function layout() {
    const W = stage.clientWidth, H = stage.clientHeight;
    const {width,height} = book.image;
    const fit = Math.min(W / width, H / height);
    const w = width*fit*view.zoom, hgt = height*fit*view.zoom;
    if (!w || !hgt) return;
    const offset = (s,t,center) => s <= t ? (t-s)/2 : clamp(t/2-s*center,t-s,0);
    const left=offset(w,W,view.x), top=offset(hgt,H,view.y);
    Object.assign(view,{ w, hgt, left, top, x:(W/2-left)/w, y:(H/2-top)/hgt });
    Object.assign(frame.style,{ width:w+'px', height:hgt+'px', left:left+'px', top:top+'px' });
    $('.mk-zoom output').textContent = Math.round(view.zoom*100)+'%';
    cmd('in').disabled = view.zoom >= 12;
    cmd('out').disabled = view.zoom <= 1;
    paint();
  }
  function pointAt(e, allowOutside) {
    const rect = frame.getBoundingClientRect();
    const x = (e.clientX-rect.left)/rect.width, y = (e.clientY-rect.top)/rect.height;
    if (!allowOutside && (x<0 || y<0 || x>1 || y>1)) return null;
    return [clamp(x,0,1),clamp(y,0,1)];
  }
  function zoom(factor, event) {
    const [x,y] = event ? pointAt(event,true) : [view.x,view.y];
    const next = clamp(view.zoom*factor,1,12);
    view.x = x + (view.x-x)*view.zoom/next;
    view.y = y + (view.y-y)*view.zoom/next;
    view.zoom = next;
    layout();
  }
  function paint() {
    const {w,hgt,left,top} = view;
    const active = visible().map(m=>drag?.mark?.id===m.id?drag.mark:m)
      .sort((a,b)=>Number(a.id===selected)-Number(b.id===selected));
    const bounds=[Math.max(0,-left),Math.max(0,-top),Math.min(w,stage.clientWidth-left),Math.min(hgt,stage.clientHeight-top)];
    svg.innerHTML = drawRecords(active,book,w,hgt,1,selected,bounds)+
      (draft && !original ? paths(draft,w,hgt,false,0) : '');
    if (draft?.trace && !original) {
      const pts = draft.trace.map(([x,y])=>[x*w,y*hgt]).join(' ');
      svg.innerHTML += `<polyline points="${pts}" stroke="white" stroke-width="2" stroke-dasharray="5 3" fill="none"/>`;
    }
  }

  function recordCard(m) {
    return `<button type="button" data-cmd="pick" class="mk-card" data-id="${m.id}">
      <span class="mk-card-title">${swatch(m.kind)} ${book.serial(m.id)} · ${markKinds[m.kind].name}
      <small>${m.confirmed?'已确认':'待复核'}</small></span>
      ${m.description?`<span>${h(m.description)}</span>`:''}
      <small>${layers[m.layer]} · ${sources[m.source]} · v${m.revision}${hidden.has(m.layer)?' · 已隐藏':''}</small>
    </button>`;
  }
  function inspector(m) {
    const fields = {description:'所见描述',evidence:'支持依据',ambiguity:'歧义与遮挡'};
    return `<div class="mk-record">
      <div class="mk-row">${button('back','标注清单','arrowLeft','清单')}
        <strong>#${book.serial(m.id)} · v${m.revision}</strong>
        ${button('confirm','确认当前标注','check',m.confirmed?'已确认':'确认标注',m.confirmed?'disabled':'')}
      </div>
      <p class="mk-note">${sources[m.source]} · ${m.confirmed?'已人工确认位置与记录':'待复核，拖动白色顶点可修正位置'}${m.hypothesis?' · 假设':''}</p>
      <div class="mk-pair"><label>类别<select data-field="kind">${markOptions(m.kind,m.type)}</select></label>
        <label>图层<select data-field="layer">${Object.entries(layers).map(([id,label])=>`<option value="${id}" ${id===m.layer?'selected':''}>${label}</option>`).join('')}</select></label>
      </div>
      ${Object.entries(fields).map(([key,title])=>`<label>${title}<textarea rows="2" maxlength="900" data-field="${key}" placeholder="${key==='description'?'只写可见形态及位置':'可选'}">${h(m[key])}</textarea></label>`).join('')}
      <label>文献 ID 或 DOI<input data-field="literatureIds" value="${h(m.literatureIds.join('，'))}" placeholder="用中文逗号分隔多个编号"></label>
      <div class="mk-row"><strong>关联解读 · ${m.links.length}</strong>${button('associate','关联分析条目','link','选择条目')}</div>
      ${m.links.map(id=>{
        const e=entries.find(e=>e.id===id);
        return `<div class="mk-linked">${e?h(e.label+' · '+e.title):'其他会话的条目 · '+h(id.slice(-18))}
         ${button('unlink','解除关联','close','',`data-link="${id}"`)}</div>`;
      }).join('')}
      <p class="mk-note">改变位置或说明后需重新确认。修订只更新本地标注，原解读会保留。</p>
    </div>`;
  }
  function analysisEntries(m) {
    if (!entries.length) return `<p class="mk-note">还没有本图的解读记录。可先手动画图，完成解读后再关联观察、演化或影响因素。</p>`;
    return `<p class="mk-note">${m?'选取与本标注有关的条目。关联因素或演化时，同时记录引用的文献 ID。':'只有文字方位的观察需要手动定位。选择一条观察，再在图上标注。'}</p>`+
      [...entries].sort((a,b)=>Number(b.id===pendingEntry?.id)-Number(a.id===pendingEntry?.id)).map(entry=>{
        const linked=book.active.filter(row=>row.links.includes(entry.id));
        const attached=m?.links.includes(entry.id);
        const attrs=`data-link="${entry.id}"`;
        return `<article class="mk-entry ${entry===pendingEntry?'is-current':''}">
          <small>${h(entry.label)}</small><strong>${h(entry.title)}</strong><p>${h(entry.detail)}</p>
          <div class="mk-row">
          ${linked.map(mark=>button('pick','查看标注 '+book.serial(mark),'pin','#'+book.serial(mark),`data-id="${mark.id}"`)).join('')}
          ${m ? button(attached?'unlink':'link',attached?'解除关联':'关联所选标注','link',attached?'解除关联':'关联 #'+book.serial(m.id),attrs)
            : button('from','根据此条手工定位','edit','手工定位',attrs)}
          </div></article>`;
      }).join('');
  }
  function revisionList() {
    if (!book.events.length) return `<p class="mk-note">绘制、移动顶点、修改内容、确认和删除等操作会在这里保留各自的版本。</p>`;
    return `<p class="mk-note">图 ${index+1} 的修订记录 · 恢复时会新增一个待复核版本。</p>`+
      book.events.map(({action,at,annotation:m},i)=>`<details class="mk-rev">
        <summary>#${book.serial(m.id)} · v${m.revision}　${operations[action]} · ${markKinds[m.kind].name}
        <small>${h(new Date(at).toLocaleString('zh-CN',{hour12:false}))} · ${layers[m.layer]}${m.deleted?' · 已删除':''}</small></summary>
        <p>${sources[m.source]} · ${m.confirmed?'已确认':'待复核'} · ${m.links.length} 条关联</p>
        <p>描述　${h(m.description || '未填')}</p><p>依据　${h(m.evidence || '未填')}</p>
        <p>歧义　${h(m.ambiguity || '未填')}</p><p>文献　${h(m.literatureIds.join('，')||'未关联')}</p>
        <p>归一化坐标　${m.points.map(p=>p.map(n=>n.toFixed(4)).join(', ')).join(' / ')}</p>
        ${!m.deleted?button('restore','恢复该版','undo','恢复该版',`data-version="${i}"`):''}
        </details>`).reverse().join('');
  }
  function renderSide() {
    $('.mk-tabs').innerHTML = Object.entries(tabName()).map(([key,title])=>
      button('tab',title,'',title,`data-tab="${key}" aria-pressed="${key===tab}"`)).join('');
    const m = current();
    if (tab === 'entries') side.innerHTML = analysisEntries(m);
    else if (tab === 'revisions') side.innerHTML = revisionList();
    else if (m) side.innerHTML = inspector(m);
    else {
      side.innerHTML = `<div class="mk-row"><strong>图 ${index+1} · ${book.active.length} 条标注</strong>
        <small>${book.active.filter(m=>!m.confirmed).length} 待复核</small></div>`+
        (draft ? `<p class="mk-note">${pendingEntry?`正在关联 ${h(pendingEntry.title)}。`:''}完成绘制后可补充所见、依据和歧义。</p>`:'')+
        (book.active.length ? book.active.map(recordCard).join('') :
        `<div class="mk-empty">${icon('edit',25)}<strong>从一处可见迹象开始</strong>
         <p>选择下方图例或上方工具，在原图上逐点绘制。未知或遮挡的部分可以留空。</p></div>`) +
        `<p class="mk-note">“?” 表示待复核，“✓” 表示已人工确认。假设保留虚线与文字提示。位置仅供照片编录。</p>
         <p class="mk-note">本页暂存，刷新将清空。标注 JSON 含全部修订与说明，不含照片。PNG 含原图画面与可见标注。请妥善保管。</p>`;
    }
    side.scrollTop = 0;
  }

  function controls() {
    const kind = draft?.kind;
    for (const key of Object.keys(names)) cmd(key).setAttribute('aria-pressed',(kind ? command(kind) : 'select') === key);
    cmd('undo').disabled = draft ? !draft.points.length : !book.undoStack.length;
    cmd('redo').disabled = !!draft || !book.redoStack.length;
    cmd('delete').disabled = !selected || original;
    cmd('original').setAttribute('aria-pressed',original);
    cmd('original').textContent = original?'看标注':'原图';
    for (const key of ['import','export','picture']) cmd(key).disabled = !!draft;
    stage.dataset.mode = draft ? 'draw' : 'view';
    const {width,height} = book.image;
    $('.mk-info').textContent = original ? '原图对照中 · 点击“看标注”恢复' :
      draft?.trace ? '白虚线为明暗边缘候选，可能是阴影或植被。请对照原图核实。' :
      draft ? `${markKinds[kind].name} · ${draft.points.length} 点　`+
        (draft.type === 'point'?'点击定位':kind==='direction'?'依次点起点和终点':
          draft.type==='line'?'逐点绘制，选 2 点可沿边试绘':'逐点绘制，至少 3 点') :
        `图 ${index+1}　${width} × ${height}　·　${selected?'拖动白点调整顶点':'选择图例开始标注'}　·　滚轮缩放，拖动平移`;
    $('.mk-draw').innerHTML = draft?.trace ?
      button('reject-edge','返回手绘线','undo','返回手绘线')+button('accept-edge','采用候选','check','采用候选') :
      draft ? `<select aria-label="绘制类别" data-type>${markOptions(kind,draft.type)}</select>
      ${draft.type==='line' && kind!=='direction' && draft.points.length===2 ? button('edge','沿两个端点之间的明暗边缘试绘','','沿边试绘') : ''}
      ${button('cancel','取消绘制','','取消')}${button('finish','完成绘制','check','完成绘制',validGeometry(kind,draft.points)?'':'disabled')}` :
      `<div class="mk-key">${Object.entries(markKinds).filter(([key])=>!['area','line'].includes(key))
        .map(([key,d])=>button('kind','绘制'+d.name,'',swatch(key)+d.name,`data-kind="${key}"`)).join('')}</div>`;
    $('.mk-legend').textContent = original ? '原图' : draft ? '绘制中 · '+markKinds[kind].name :
      `图 ${index+1}　·　${visible().length} 条可见`;
  }
  function render() {
    controls();
    layout();
    renderSide();
  }
  function select(m) {
    selected = m && !m.deleted ? m.id : null;
    if (selected) reveal(m.layer);
    draft = pendingEntry = null;
    tab = 'marks';
    render();
  }
  function begin(kind, entry) {
    selected = null;
    pendingEntry = entry;
    tab = 'marks';
    original = false;
    draft = { id:'draft', kind, type:markKinds[kind].type, points:[] };
    render();
  }
  function finish() {
    if (!draft || !validGeometry(draft.kind,draft.points)) {
      alertUser('请核对点数，避免重复顶点、零面积或交叉边界。');
      return;
    }
    const {kind,points} = draft;
    const extra = pendingEntry ? { links:[pendingEntry.id], literatureIds:pendingEntry.refs,
      description:pendingEntry.group==='observations'?pendingEntry.detail:'', evidence:pendingEntry.label,
      hypothesis:pendingEntry.group!=='observations' } : {};
    const initial = book.change('draw',{kind,points,...extra});
    if (draft.trace) {
      select(book.change('trace',{id:initial.id,points:draft.trace,source:'correction',layer:'correction',
        ambiguity:'本地明暗边缘辅助，需核对阴影、植被和非地质边界。'}));
    } else select(initial);
  }
  function remove() {
    if (selected && !original) select(book.change('delete',{ id:selected,deleted:true }));
  }
  function undo(redo) {
    if (draft) {
      if (draft.trace) delete draft.trace;
      else if (!redo) draft.points.pop();
      controls();
      paint();
    } else {
      const m = book.step(redo);
      if (m) select(m);
    }
  }
  function discardDraft() {
    return !draft?.points.length || window.confirm('未完成的绘制将丢失，继续吗？');
  }
  function changedField(input) {
    const m = current(), field = input.dataset.field;
    if (!m || !field) return;
    const value = field === 'literatureIds' ?
      [...new Set(input.value.split(/[，\n]/).map(s=>s.trim()).filter(Boolean))] : input.value;
    if (JSON.stringify(value) === JSON.stringify(m[field])) return;
    const update = {id:m.id,[field]:value};
    if (field === 'layer') {
      if (value === 'observation' && markKinds[m.kind].hypothesis) {
        input.value = m.layer;
        alertUser('该类型属于假设，需要保留假设提示。');
        return;
      }
      update.hypothesis = value==='correction'?m.hypothesis:value==='hypothesis';
    }
    const saved=book.change('edit',update);
    reveal(saved.layer);
    // Keep focused controls in place across blur, in particular a click on Confirm.
    $('[data-field="layer"]').value=saved.layer;
    $('.mk-record .mk-row strong').textContent=`#${book.serial(saved.id)} · v${saved.revision}`;
    $('.mk-record .mk-note').textContent=`人工修正 · 待复核${saved.hypothesis?' · 假设':''}`;
    cmd('confirm').disabled=false;
    cmd('confirm').innerHTML=icon('check',17)+'确认标注';
    cmd('undo').disabled=false;
    cmd('redo').disabled=true;
    cmd('original').setAttribute('aria-pressed','false');
    cmd('original').textContent='原图';
    paint();
  }

  async function loadFile(file) {
    if (!file) return;
    const target = book;
    if (file.size > maxFileBytes) throw new Error('标注文件超过 8 MB。');
    const content = await file.text();
    if (book !== target || !modal.open) return;
    book.import(content);
    select(null);
    alertUser('已校验原图并载入 '+book.active.length+' 条标注。历史版本可在修订记录中恢复。');
  }

  async function perform(b) {
    const key=b.dataset.cmd, m=current();
    if (draft && !['in','out','fit','original','finish','undo','cancel','edge','reject-edge','accept-edge'].includes(key) && !discardDraft()) return;
    const name = `SlopeLab-图${index+1}-${book.image.id.slice(0,8)}`;
    const entry = entries.find(e=>e.id===b.dataset.link);
    switch (key) {
      case 'close': modal.close(); break;
      case 'photo': setPhoto(Number(b.dataset.index)); break;
      case 'export': saveDownload(new Blob([book.serialize()],{type:'application/json'}),name+'.json'); break;
      case 'picture': await exportPicture(img.src,book,visible(),name); break;
      case 'import': $('#mk-import').click(); break;
      case 'in': zoom(1.35); break;
      case 'out': zoom(1/1.35); break;
      case 'fit': view.zoom=1; layout(); break;
      case 'original': original=!original; controls(); paint(); break;
      case 'select': case 'back': case 'cancel': original=false; select(null); break;
      case 'point': case 'line': case 'area': case 'direction': begin(key,pendingEntry); break;
      case 'kind': begin(b.dataset.kind,pendingEntry); break;
      case 'from': begin('point',entry); break;
      case 'edge': original=false; draft.trace=suggestEdge(img,draft.points); controls(); paint(); break;
      case 'reject-edge': delete draft.trace; controls(); paint(); break;
      case 'accept-edge': case 'finish': finish(); break;
      case 'undo': case 'redo': undo(key==='redo'); break;
      case 'delete': remove(); break;
      case 'pick': select(book.latest.get(b.dataset.id)); break;
      case 'restore': select(book.change('restore',{...book.events[Number(b.dataset.version)].annotation,confirmed:false})); break;
      case 'tab': case 'associate':
        draft=null;
        tab=b.dataset.tab || 'entries';
        if (tab==='marks' && key==='tab') { selected=null; pendingEntry=null; }
        render(); break;
      case 'confirm': select(book.change('confirm',{ id:m.id,confirmed:true })); break;
      case 'link': select(book.change('edit',{id:m.id,...attachEntry(m,entry)})); break;
      case 'unlink': select(book.change('edit',{id:m.id,links:m.links.filter(id=>id!==b.dataset.link)})); break;
    }
  }

  function error(err) {
    alertUser(err.message || '操作未完成。');
  }
  modal.addEventListener('click',e=>{
    const b=e.target.closest('button[data-cmd]');
    if (b && !b.disabled) perform(b).catch(error);
  });
  modal.addEventListener('change',e=>{
    const input=e.target;
    try {
      if (input.dataset.layer) {
        const layer=input.dataset.layer;
        if (input.checked) hidden.delete(layer); else hidden.add(layer);
        original=false;
        if (hidden.has(current()?.layer)) selected=null;
        render();
      } else if (input.matches('[data-type]')) {
        draft.kind=input.value;
        controls(); paint();
      } else if (input.id==='mk-import') {
        void loadFile(input.files[0]).catch(error);
        input.value='';
      } else changedField(input);
    } catch (err) {error(err);render();}
  });
  stage.addEventListener('wheel',e=>{
    if (drag) return;
    e.preventDefault();
    zoom(Math.exp(-e.deltaY*0.0015),e);
  },{passive:false});
  stage.addEventListener('pointerdown',e=>{
    if (drag || !e.isPrimary || e.button!==0 || e.target.closest('.mk-zoom')) return;
    stage.focus({preventScroll:true});
    const vertex = e.target.dataset.vertex;
    const markId = e.target.closest('[data-mark]')?.dataset.mark;
    const edit = !original && !draft && vertex !== undefined && markId===selected;
    drag = {pointer:e.pointerId, clientX:e.clientX,clientY:e.clientY, x:view.x, y:view.y,
      index:Number(vertex), mark:edit?structuredClone(current()):null, markId};
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove',e=>{
    if (!drag || drag.pointer!==e.pointerId) return;
    const dx=e.clientX-drag.clientX, dy=e.clientY-drag.clientY;
    if (!drag.moved && Math.hypot(dx,dy)<3) return;
    drag.moved=true;
    if (drag.mark) {
      drag.mark.points[drag.index]=pointAt(e,true);
      paint();
    } else {
      view.x=drag.x-dx/view.w;
      view.y=drag.y-dy/view.hgt;
      layout();
    }
  });
  stage.addEventListener('pointerup',e=>{
    if (!drag || drag.pointer!==e.pointerId) return;
    const d=drag;
    drag=null;
    try {
      if (d.moved) {
        if (d.mark) {
          if (validGeometry(d.mark.kind,d.mark.points)) select(book.change('move',{id:d.mark.id,points:d.mark.points}));
          else {paint();alertUser('边界交叉或顶点重复，已恢复移动前的位置。');}
        }
        return;
      }
      if (original || draft?.trace) return;
      if (!draft) {
        if (d.markId || current()) select(book.latest.get(d.markId));
        return;
      }
      const p=pointAt(e,false);
      if (!p) { alertUser('请在照片范围内落点。'); return; }
      if (draft.points.length >= 100 || draft.points.some(([x,y])=>Math.hypot((x-p[0])*view.w,(y-p[1])*view.hgt)<2)) {
        alertUser('请避免重复点，每条最多 100 个顶点。');return;
      }
      draft.points.push(p);
      if (draft.type==='point' || (draft.kind==='direction' && draft.points.length===2)) finish();
      else {controls();paint();}
    } catch (err) {error(err);render();}
  });
  stage.addEventListener('lostpointercapture',()=>{if(drag){drag=null;paint();}});
  modal.addEventListener('keydown',e=>{
    if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='k') {
      e.stopPropagation();e.preventDefault();return;
    }
    if (e.target.matches('input,textarea,select')) return;
    try {
      const key=e.key.toLowerCase();
      if ((e.ctrlKey||e.metaKey) && ['z','y'].includes(key)) {e.preventDefault();undo(key==='y'||e.shiftKey);}
      else if (key==='delete') {e.preventDefault();remove();}
      else if (key==='enter' && draft && e.target===stage) {e.preventDefault();finish();}
    } catch(err) {error(err);}
  });
  modal.addEventListener('cancel',e=>{if(draft){e.preventDefault();select(null);}});
  const closeOnNavigation = ()=>modal.close();
  const observer = new ResizeObserver(()=>layout());
  window.addEventListener('hashchange',closeOnNavigation);
  modal.addEventListener('close',()=>{
    clearTimeout(timer);
    window.removeEventListener('hashchange',closeOnNavigation);
    observer.disconnect();
    modal.remove();
    onClose(index);
  },{once:true});
  modal.showModal();
  setPhoto(start,target);
  observer.observe(stage);
}
