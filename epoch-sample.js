// Procedural test charts, not field photographs. Distinct geometry is generated at each resolution.
export const charts=['基准','重采样','光照变化','机位平移','局部变化','无共同视场'];
export async function sampleFrame(index) {
  const canvas=document.createElement('canvas');
  const k=index===1?.5:1;
  canvas.width=896*k;canvas.height=704*k;
  const ctx=canvas.getContext('2d');
  ctx.scale(k,k);
  if (index===3) ctx.translate(40,16);
  let seed=index===5?4173:1919;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const rock=['#a6977c','#b8ad97','#c7b392','#9d8c6f','#cbbda7','#887961'];
  const colors=index===5?['#44676b','#5c807f','#7ca1a2','#b4cac0','#587370']:rock;
  ctx.fillStyle='#8eaba9';ctx.fillRect(-60,-40,1060,840);
  ctx.save();
  ctx.beginPath();ctx.moveTo(-60,190);
  for(let x=-60;x<=990;x+=30)ctx.lineTo(x,(index===5?235-x*.22:60+x*.13)+rand()*15);
  ctx.lineTo(990,780);ctx.lineTo(-60,780);ctx.closePath();ctx.clip();
  ctx.fillStyle='#645e51';ctx.fillRect(-60,-40,1060,840);
  for(let j=-3;j<17;j++) {
    let x=-100;
    while(x<970) {
      const width=24+rand()*107,y=j*58+(index===5?-.13:.11)*x,skew=rand()*40-20;
      ctx.fillStyle=colors[Math.floor(rand()*colors.length)];
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+width,y+rand()*8);
      ctx.lineTo(x+width+skew,y+50+rand()*9);ctx.lineTo(x+skew,y+57);
      ctx.closePath();ctx.fill();ctx.strokeStyle='#4c4b3e';ctx.lineWidth=1.8;ctx.stroke();
      x+=width;
    }
  }
  for(let i=0;i<16000;i++){
    ctx.fillStyle=i%2?'#22221c38':'#fffcdb42';
    ctx.fillRect(rand()*1000-50,rand()*730,rand()*7+1,rand()*4+1);
  }
  ctx.restore();
  if (index!==5) {
    for (const [x,y] of [[96,200],[800,200],[96,624],[800,624],[240,312],[656,512]]) {
      ctx.fillStyle='#f8f5e8';ctx.fillRect(x-14,y-14,28,28);
      ctx.fillStyle='#1b302f';ctx.fillRect(x-14,y-14,14,14);ctx.fillRect(x,y,14,14);
    }
    ctx.strokeStyle='#292b24';ctx.lineWidth=7;ctx.lineJoin='round';ctx.beginPath();
    for(const [x,y] of [[440,110],[466,177],[419,230],[433,276],[416,360]]) ctx.lineTo(x,y);
    if(index===4) {ctx.lineTo(448,416);ctx.lineTo(424,488);}
    ctx.stroke();
  }
  if(index===2){ctx.fillStyle='#fffaf440';ctx.fillRect(0,0,896,704);}
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  return {file:blob,label:'样片 '+(index+1)+' · '+charts[index],date:'2025-04-0'+(index+1),synthetic:true};
}
