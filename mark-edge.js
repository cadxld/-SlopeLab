// This is a local contrast trace, never an interpretation of what an edge means.
// A single short, user-anchored segment is sampled perpendicular to the stroke.
function traceEdge({width, height, data}, [a,b]) {
  const x = width*a[0], y = height*a[1];
  const dx = width*b[0]-x, dy = height*b[1]-y;
  const length = Math.hypot(dx,dy);
  if (length < 18 || length > 380) throw new Error('请选取一段较短的清晰边缘，两端相距 18 至 380 个预览像素。');
  const tx = dx/length, ty = dy/length;
  const position = (s,t)=>[x+s*tx-t*ty,y+s*ty+t*tx];
  function brightness(s,t) {
    const [u,v] = position(s,t);
    if (u<0 || v<0 || u>=width || v>=height) return NaN;
    const k = 4*(Math.floor(v)*width+Math.floor(u));
    return .299*data[k]+.587*data[k+1]+.114*data[k+2];
  }
  const count = Math.ceil(length/4);
  const result = [a];
  let previous = 0, polarity = 0;
  for (let i=1; i<count; i++) {
    const s=i*length/count;
    let score = 0, offset, direction;
    for (let t=-9;t<=9;t++) {
      if (Math.abs(t-previous)>3 || (i===count-1 && Math.abs(t)>3)) continue;
      const contrasts = [-1,0,1].map(d=>brightness(s+d,t+1)-brightness(s+d,t-1));
      const sign = Math.sign(contrasts[1]);
      if (polarity && sign!==polarity) continue;
      const weakest = Math.min(...contrasts.map(v=>sign*v));
      const value = weakest - 5*Math.abs(t-previous) - Math.abs(t);
      if (weakest>=24 && value>score) {
        score = value; offset = t; direction = sign;
      }
    }
    if (offset===undefined) throw new Error('边缘不连续或对比不足，未生成候选。可分段手绘，留出遮挡处。');
    const [u,v] = position(s,offset);
    result.push([u/width,v/height]);
    previous=offset;
    polarity=direction;
  }
  return [...result,b];
}

function suggestEdge(img, points) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1,1500/Math.max(img.naturalWidth,img.naturalHeight));
  canvas.width = Math.max(1,Math.round(img.naturalWidth*scale));
  canvas.height = Math.max(1,Math.round(img.naturalHeight*scale));
  const context = canvas.getContext('2d');
  context.fillStyle = 'white';
  context.fillRect(0,0,canvas.width,canvas.height);
  context.drawImage(img,0,0,canvas.width,canvas.height);
  return traceEdge(context.getImageData(0,0,canvas.width,canvas.height),points);
}

export { traceEdge, suggestEdge };
