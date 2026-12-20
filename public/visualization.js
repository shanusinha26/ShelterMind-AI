export const zoneColors={private:'#b9d5bc',shared:'#efd4a4',service:'#bad5e9'};
const sideColors={private:'#86ae91',shared:'#c8a56c',service:'#87adcb'};

// Orthographic projection of a normalized schematic footprint. Heights and aspect
// ratio are visual only; no real-world dimensions, structure or loads are inferred.
export function projectPoint(x,y,z,yawDeg,tiltDeg){
  const yaw=yawDeg*Math.PI/180,tilt=tiltDeg*Math.PI/180;
  const u=x*Math.cos(yaw)-y*Math.sin(yaw);
  const v=x*Math.sin(yaw)+y*Math.cos(yaw);
  return {x:u,y:v*Math.sin(tilt)-z*Math.cos(tilt),depth:v*Math.cos(tilt)+z*Math.sin(tilt)};
}

export function prepareCanvas(canvas){
  const {width,height}=canvas.getBoundingClientRect();
  if(width<1||height<1)return null;
  const dpr=Math.min(window.devicePixelRatio||1,2);
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  const ctx=canvas.getContext('2d');if(!ctx)return null;
  ctx.scale(dpr,dpr);return {ctx,width,height};
}
export function drawZoning(canvas,zones,{labels=true}={}){
  const view=prepareCanvas(canvas);if(!view)return;
  const {ctx,width,height}=view,pad=labels?14:4,w=width-pad*2,h=height-pad*2;
  for(const z of zones){
    const x=pad+w*z.x/100,y=pad+h*z.y/100,zw=w*z.width/100,zh=h*z.height/100;
    ctx.fillStyle=zoneColors[z.kind]||'#d8e3dd';ctx.fillRect(x+1,y+1,zw-2,zh-2);
    ctx.strokeStyle='#45645b';ctx.lineWidth=1;ctx.strokeRect(x+1,y+1,zw-2,zh-2);
    if(labels){ctx.fillStyle='#24463f';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='600 12px system-ui';ctx.fillText(z.name,x+zw/2,y+zh/2-8,Math.max(5,zw-8));ctx.font='12px system-ui';ctx.fillText(`${z.area} m\u00b2`,x+zw/2,y+zh/2+9,Math.max(5,zw-8));}
  }
}

export function drawSchematic3D(canvas,zones,yaw=35,tilt=40){
  const view=prepareCanvas(canvas);if(!view)return;
  const {ctx,width,height}=view;
  const project=(x,y,z)=>projectPoint(x-50,(y-50)*.72,z,yaw,tilt);
  const faces=[],labels=[];
  for(const zone of zones){
    const gap=.9,x=zone.x+gap,y=zone.y+gap,w=zone.width-gap*2,h=zone.height-gap*2;
    const xyz=[[x,y,0],[x+w,y,0],[x+w,y+h,0],[x,y+h,0],[x,y,11],[x+w,y,11],[x+w,y+h,11],[x,y+h,11]];
    const points=xyz.map(a=>project(...a));
    const sides=[[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
    for(const indices of sides){
      const polygon=indices.map(i=>points[i]);
      // Cull back-facing walls by signed projected winding; top faces are always visible.
      const signed=polygon.reduce((acc,p,i)=>{const q=polygon[(i+1)%polygon.length];return acc+p.x*q.y-q.x*p.y;},0);
      if(signed>0)faces.push({polygon,color:sideColors[zone.kind]||'#9ab6a5'});
    }
    faces.push({polygon:points.slice(4),color:zoneColors[zone.kind]||'#d8e3dd'});
    labels.push({...project(x+w/2,y+h/2,11),name:zone.name,area:zone.area});
  }
  const vertices=faces.flatMap(f=>f.polygon);
  if(!vertices.length)return;
  const xs=vertices.map(p=>p.x),ys=vertices.map(p=>p.y);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const scale=Math.min((width-34)/(maxX-minX),(height-38)/(maxY-minY));
  const map=p=>({x:width/2+(p.x-(minX+maxX)/2)*scale,y:height/2+(p.y-(minY+maxY)/2)*scale});
  ctx.clearRect(0,0,width,height);
  // Light drafting grid is deliberately unscaled; it does not imply measured dimensions.
  ctx.strokeStyle='#e1e9e2';ctx.lineWidth=1;
  for(let x=0;x<width;x+=22){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,height);ctx.stroke();}
  for(let y=0;y<height;y+=22){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(width,y);ctx.stroke();}
  const depth=f=>f.polygon.reduce((n,p)=>n+p.depth,0)/f.polygon.length;
  faces.sort((a,b)=>depth(a)-depth(b));
  for(const face of faces){
    const p=face.polygon.map(map);ctx.beginPath();ctx.moveTo(p[0].x,p[0].y);for(const q of p.slice(1))ctx.lineTo(q.x,q.y);ctx.closePath();ctx.fillStyle=face.color;ctx.fill();ctx.strokeStyle='#4d6d61';ctx.lineWidth=1.1;ctx.stroke();
  }
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#1d4339';ctx.font='700 11px system-ui';
  for(const label of labels){const p=map(label);ctx.fillText(`${label.area} m\u00b2`,p.x,p.y,Math.max(40,width/4));}
}
