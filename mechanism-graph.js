import {escapeHtml as h} from './views.js';
import {groups,groupOf,kinds,span,statuses} from './mechanism-rules.js';

const palette={site:'#466150',event:'#98521e',process:'#6d528e',response:'#24658b',effect:'#83525c'};
const xml=text=>h(String(text).replace(/[\u0000-\u001f\ufffe\uffff]/g,' '));
const truncate=(text,n)=>Array.from(text).length>n?Array.from(text).slice(0,n-1).join('')+'…':text;
const ink='#193b31', muted='#566b62';
const colors={time:'#267055',cause:'#a55520'};
const box=(x,y,w,r,fill,stroke='none',radius=9,weight=1)=>
  '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+r+'" rx="'+radius+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+weight+'"/>';
const label=(x,y,value,size,color=ink,weight=500,align='start')=>
  '<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'" font-weight="'+weight+'" text-anchor="'+align+'">'+xml(value)+'</text>';

// Reserve a lane on each side for the entire vertical extent of a relation.
// Short adjacent links can share one lane. Lines never pass through a node.
function route(edges,positions) {
  const used={time:[],cause:[]};
  const lines=edges.map(edge=>{
    const levels=used[edge.kind], a=positions.get(edge.from), b=positions.get(edge.to);
    const lo=Math.min(a,b), hi=Math.max(a,b);
    let lane=levels.findIndex(bands=>bands.every(([start,end])=>end<=lo || start>=hi));
    if (lane===-1) {lane=levels.length;levels.push([]);}
    levels[lane].push([lo,hi]);
    return {edge,lane,a,b};
  });
  return {lines,left:Math.max(1,used.time.length),right:Math.max(1,used.cause.length)};
}

export function diagram(graph,{selected='',exporting=false,includeDetails=false,version=1,filtered=false,sample=false,compact=false}={}) {
  const masked=exporting && !includeDetails;
  const narrow=compact && !exporting;
  const top=exporting?116:44, width=narrow?204:376, pitch=narrow?107:87;
  const cardHeight=narrow?88:68;
  const positions=new Map(graph.nodes.map((n,i)=>[n.id,i*pitch+top+cardHeight/2]));
  const {lines,left,right}=route(graph.edges,positions);
  const gap=narrow?46:61, pad=narrow?13:44, badge=narrow?40:52;
  const x=pad+left*gap, full=x+width+pad+right*gap, height=top+graph.nodes.length*pitch+16;
  const heading=(sample?'虚构示例 · ':'')+'机理推演 · V'+version+(filtered?' · 筛选视图':'');
  const hit=(item,name)=>exporting?'':(' role="button" tabindex="0" aria-label="'+xml(name)+'" aria-pressed="'+(item.id===selected)+'" data-pick="'+item.id+'"');
  const markers=Object.entries(colors).map(([kind,color])=>
    '<marker id="sl-'+kind+'" markerWidth="7" markerHeight="7" refX="6.5" refY="3.5" orient="auto"><path fill="'+color+'" d="M0 0 7 3.5 0 7Z"/></marker>').join('');
  const lineParts=lines.map(({edge:e,lane,a,b})=>{
    const side=e.kind==='time'?-1:1, base=side===1?x+width:x;
    const turn=base+side*((narrow?35:46)+gap*lane);
    const color=colors[e.kind], active=!exporting && selected===e.id;
    const y1=a+14, y2=b-14, y=(y1+y2)/2;
    const path='M'+base+' '+y1+' H'+(turn-side*12)+' Q'+turn+' '+y1+' '+turn+' '+(y1+12)+
      ' V'+(y2-12)+' Q'+turn+' '+y2+' '+(turn-side*12)+' '+y2+' H'+(base+side*2);
    const name=e.id+' · '+e.status+' · '+e.from+' → '+e.to;
    return '<g'+hit(e,name)+'><title>'+xml(name)+'</title>'+
      (!exporting?'<path d="'+path+'" fill="none" stroke="transparent" stroke-width="14"/>':'')+
      '<path fill="none" d="'+path+'" stroke="'+color+'" stroke-width="'+(active?3:2)+'" '+
      (side===1?'stroke-dasharray="6 4" ':'')+'marker-end="url(#sl-'+e.kind+')"/>'+
      box(turn-badge/2,y-12,badge,24,active?color:'#fff',color,12)+label(turn,y+4,e.id,narrow?11:12,active?'#fff':color,700,'middle')+'</g>';
  }).join('');
  const nodeParts=graph.nodes.map(n=>{
    const group=groupOf(n), color=palette[group], y=positions.get(n.id)-cardHeight/2;
    const active=!exporting && selected===n.id;
    const title=masked?kinds[n.type][1]:n.title;
    const time=masked?'时间已隐藏':span(n);
    const status=n.stale?'来源已更新':statuses[n.status];
    const name=[n.id,groups[group],title,status,time].join(' · ');
    const header='<g'+hit(n,name)+'><title>'+xml(name)+'</title>'+
      box(x,y,width,cardHeight,active?'#ecf5ee':'#fff',active?'#1e5741':'#cedbd3',10,active?2:1);
    if (narrow) return header+label(x+9,y+19,n.id+' · '+groups[group],11,color,650)+
      label(x+width-9,y+19,status,11,color,500,'end')+label(x+9,y+41,truncate(title,13),13,ink,700)+
      time.split(' 至 ').map((part,i)=>label(x+9,y+61+i*16,(i?'至 ':'')+part,12,muted)).join('')+'</g>';
    return header+
      label(x+13,y+24,n.id,12,color,700)+label(x+54,y+24,groups[group],12,color,650)+
      label(x+128,y+24,truncate(title,15),14,ink,700)+
      label(x+13,y+50,status,12,color)+label(x+width-13,y+50,time,12,muted,500,'end')+'</g>';
  }).join('');
  const style=narrow && left===1 && right===1?'mech-svg compact':'mech-svg';
  return '<svg class="'+style+'" xmlns="http://www.w3.org/2000/svg" width="'+full+'" height="'+height+
    '" viewBox="0 0 '+full+' '+height+'" role="group" aria-label="'+xml(heading)+'" font-family="Microsoft YaHei UI, PingFang SC, sans-serif">'+
    '<title>'+xml(heading)+'</title><defs>'+markers+'</defs>'+
    box(0,0,full,height,'#f5f8f5','none',12)+
    (exporting?label(22,33,heading,18,ink,700)+label(22,57,
      '仅供科研讨论。记录先后不能证明因果，未连线的记录需补证。'+(masked?'已隐藏自定义标题与时间。':''),12,muted):'')+
    label(narrow?8:20,top-17,narrow?'实线 · 时序':'实线 · 记录先后',12,colors.time,700)+
    label(full/2,top-17,narrow?'位置不代表先后':'节点位置不代表因果或先后',12,muted,500,'middle')+
    label(full-(narrow?8:20),top-17,narrow?'虚线 · 假设':'虚线 · 因果待验证',12,colors.cause,700,'end')+
    lineParts+nodeParts+'</svg>';
}
