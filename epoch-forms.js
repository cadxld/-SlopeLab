import {escapeHtml as h, options} from './views.js';
import {changes,interferences,timeLabel} from './epoch-study.js';

function modal(show,title,body,done,submit='保存') {
  show(title,`<form class="ep-form form-stack" autocomplete="off">${body}
    <p role="alert" class="form-error"></p><div class="actions">
    <button class="button primary" type="submit">${submit}</button>
    <button type="button" class="button ghost" data-action="close-dialog">取消</button></div></form>`);
  const form=document.querySelector('#dialog .ep-form');
  const dialog=form.closest('dialog');
  dialog.addEventListener('close',()=>form.remove(),{once:true});
  form.onsubmit=e=>{
    e.preventDefault();
    const data=new FormData(form);
    try {
      done(Object.fromEntries(data),data);
      dialog.close();
    } catch(err) {form.querySelector('.form-error').textContent=err.message;}
  };
}
const input=(row,name,title,type='text',hint='')=>`<label class="field">${title}
  <input name="${name}" type="${type}" maxlength="150" value="${h(row[name])}" placeholder="${hint}"
    ${type==='number'?'min="0" step="any"':''} ${name==='name'?'required':''}></label>`;
const check=(name,label,checked)=>`<label class="ep-check"><input type="checkbox" name="${name}" ${checked?'checked':''}>${label}</label>`;
export function frameDialog(show,frame,done) {
  modal(show,'拍摄资料 · '+frame.name,`
    <p class="ep-note">${frame.width} × ${frame.height} px　基于方向校正后的原图。仅填已核实的资料。</p>
    ${input(frame,'name','图号')}
    <div class="ep-grid">${input(frame,'date','拍摄日期','date')}${input(frame,'time','拍摄时刻','time')}
      ${input(frame,'station','机位','text','如 K2 固定点')}${input(frame,'direction','朝向','text','如 东南 125°')}
      ${input(frame,'scale','局部尺度（mm/原图 px）','number')}${input(frame,'tolerance','尺度相对误差（%）','number')}</div>
    ${input(frame,'calibration','标定数据或依据（可选）','text','如焦距、畸变校正记录、标尺位置及长度')}
    <p class="ep-note">日期不清请留空，随后手动确认先后。标定文字仅存档，不自动校正畸变。修改后受影响图对需要重新复核。</p>`,done);
}
export function verificationDialog(show,pair,context,done) {
  const v=pair.verify;
  modal(show,'量测条件核验',`
    <p class="ep-note">只估算同一局部平面内的表观距离。任何模式均不计算三维位移。高起伏、视差明显或校正条件不明时请保留定性对照。</p>
    ${[context.a,context.b].map(f=>`<p>${h(f.name)} · ${h(timeLabel(f))}<br>${h(f.station||'机位未知')} · ${h(f.direction||'朝向未知')}
      · ${h(f.scale||'尺度未知')} ${f.scale?'mm/px':''}　${h(f.calibration)}</p>`).join('')}
    <label class="field">成像与场地几何<select name="geometry">${options([
      ['unknown','未知或尚未核实'],['relief','高起伏坡面或明显视差'],['plane','已核实同一局部平面、正视尺度和畸变校正']
    ],v.geometry)}</select></label>
    ${check('scale','两期尺度与误差均已核实，标尺和观测点共面',v.scale)}
    ${check('stable','所有控制点位置稳定、分布合理，避开变化区',v.stable)}
    ${check('independent','检查点独立稳定、分布合理，未参与拟合',v.independent)}
    <div class="ep-grid">${input(v,'limit','允许最大残差（A 原图 px）','number')}${input(v,'picking','单期点选误差（原图 px）','number')}</div>
    ${input(v,'basis','核验依据','text','记录标定、稳定性和误差上限的依据')}
    <p class="ep-note">点选误差取两期中较大估值。验收上限应据项目要求事先确定。修改条件后须复核变化记录。</p>`,
    data=>done({...data,scale:!!data.scale,stable:!!data.stable,independent:!!data.independent}));
}
export function reviewDialog(show,row,context,done) {
  const review=row.reviews.at(-1);
  modal(show,'复核 '+row.id+' · '+changes[row.kind][0],`
    <p class="ep-note">从 ${h(context.a.name)} 到 ${h(context.b.name)}。请区分早期不可见、首次发现和真正新增。</p>
    <label class="field">复核结果<select name="status">${options(['待核实','人工确认','排除变化'].map(k=>[k,k]),'待核实')}</select></label>
    <fieldset><legend>仍可能存在的干扰</legend>${interferences.map((x,i)=>`<label class="ep-check">
      <input type="checkbox" name="noise" value="${i}" ${review?.interference.includes(x)?'checked':''}>${x}</label>`).join('')}</fieldset>
    <label class="field">两期所见与依据<textarea name="note" required maxlength="700" placeholder="分别写明前期、后期可见内容及需要核对的资料。"></textarea></label>
    ${input({},'uncertainty','不确定性或可能反证','text','如端点受草木遮挡、仅有单一视角')}
    ${!row.box?check('same','已核实两点为同一物点，排除标记错配',false):''}
    <p class="ep-note">复核时间与结论将记入本图对。区域标记和单期可见部位不做长度换算。</p>`,
    (data,raw)=>done({status:data.status,same:!!data.same,note:data.note,uncertainty:data.uncertainty,
      interference:raw.getAll('noise').map(i=>interferences[+i])}),'记录复核');
}

export function exportStudy(show,study) {
  modal(show,'导出对比记录',`<p>JSON 包含坡段、图号、拍摄与标定资料、图像指纹、同名点、遮挡区、变化标记及人工复核文字。可能含私人信息，请妥善保管。</p>
    <p class="ep-note">文件不含原始照片、文件路径或 EXIF。用于留档，当前版本不支持导回。</p>`,()=>{
    const frames=study.frames.map(({img,url,marks,...meta})=>meta);
    const content=JSON.stringify({schema:'SlopeLab.epochs/1',section:study.section,space:'upright-normalized',
      frames,pairs:[...study.pairs.values()]},null,2);
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([content],{type:'application/json'}));
    link.download='SlopeLab-epochs.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),8000);
  },'保存至本机');
}
