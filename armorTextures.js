import * as T from 'three';

// ==== SECTION: 甲片材质与耐久阶段 ====
export const groups = [null,'MAT_POLYMER','MAT_POLYMER','MAT_CERAMIC','MAT_ALLOY_STD','MAT_ALLOY_HEAVY'];
const scales = {
  MAT_POLYMER: [[.8,1],[1.1,1.4],[1.4,1.8]],
  MAT_CERAMIC: [[.9,1.1],[1.2,1.5],[1.5,1.9]],
  MAT_ALLOY_STD: [[.9,1.2],[1.2,1.5],[1.3,1.6]],
  MAT_ALLOY_HEAVY: [[1.1,1.4],[1.3,1.6],[1.4,1.7]]
};
export function damageStage(hp,max) {
  if (hp<=0) return 'BROKEN';
  if (hp>=max) return 'INTACT';
  return hp/max>=.6 ? 'LIGHT' : 'HEAVY';
}
const rand=(lo,hi)=>lo+Math.random()*(hi-lo);
export function markScale(group,stage) {
  const [lo,hi]=scales[group][['LIGHT','HEAVY','BROKEN'].indexOf(stage)];
  const base=(lo+hi)/2;
  return base*rand(Math.max(.85,lo/base),Math.min(1.15,hi/base));
}

const tau=2*Math.PI;
const polar=(a,r)=>[Math.cos(a)*r,Math.sin(a)*r];
const pick=colors=>colors[Math.floor(Math.random()*colors.length)];
function path(c,pts,color,width) {
  c.beginPath();
  for (const p of pts) c.lineTo(...p);
  if (width) {
    c.lineWidth=width;
    c.strokeStyle=color;
    c.stroke();
  } else {
    c.fillStyle=color;
    c.fill();
  }
}
function chip(c,r,color,jitter=.2,n=42) {
  path(c,Array.from({length:n},(_,i)=>polar(tau*i/n,r*rand(1-jitter,1+jitter))),color);
}
function haze(c,r,color) {
  const g=c.createRadialGradient(0,0,r*.2,0,0,r);
  g.addColorStop(0,color);
  g.addColorStop(1,color.slice(0,7)+'00');
  c.fillStyle=g;
  c.fillRect(-r,-r,2*r,2*r);
}
function grit(c,count,inner,outer,size,colors) {
  for(let i=0;i<count;i++) {
    c.save();
    c.rotate(rand(0,tau));
    c.translate(rand(inner,outer),0);
    chip(c,rand(.35,size),pick(colors),.55,5);
    c.restore();
  }
}

// ==== SECTION: 纤维、陶瓷和两类合金的局部断面 ====
function polymer(c,heavy,broken) {
  haze(c,heavy?104:56,heavy?'#22201e66':'#221d19b0');
  chip(c,heavy?36:23,'#302921',.27);
  chip(c,heavy?30:19,'#d8d5cc',.24);
  for(let i=0;i<(broken?125:heavy?78:27);i++) {
    c.save();
    c.rotate(rand(0,tau));
    const len=broken?rand(38,99):heavy?rand(29,72):rand(19,33);
    const bend=rand(-.2,.2)*len;
    const color=pick(['#c8b98a','#cfcfcf','#efe3c8','#655849']);
    path(c,[[12,0],[len*.65,bend],[len,bend*.6],[len*.63,bend+rand(1,4)]],color);
    path(c,[[14,0],[len*.72,bend-1],[len+3,bend+rand(-6,6)]],color,rand(.45,1.2));
    c.restore();
  }
  chip(c,broken?26:heavy?18:13,broken?'#080808':'#1a1a1a',heavy ? .34 : .13);
}

function cracks(c,r,count,rings) {
  const nodes=[];
  for(let i=0;i<count;i++) {
    const a=tau*(i+rand(-.3,.3))/count;
    const pts=[[0,0]];
    for(let j=1;j<=8;j++) pts.push(polar(a+rand(-.065,.065),r*j/8*rand(.94,1.04)));
    nodes.push(pts);
    path(c,pts,'#eceae4ba',2.9);
    path(c,pts,'#2c2c2c',1.55);
    path(c,[pts[5],polar(a+.17,r*.72),polar(a+.22,r*.91)],'#2c2c2c',1);
  }
  for(let j=0;j<rings;j++) for(let i=0;i<count;i++) {
    const k=3+j*2;
    path(c,[nodes[i][k],nodes[(i+1)%count][k]],'#2c2c2c',1.7);
  }
}
function ceramic(c,heavy,broken) {
  haze(c,heavy?98:48,'#d6d4cbbb');
  chip(c,heavy?50:24,'#292723',.28,26);
  const dust=['#e6e6e2','#bdbdb6','#fbfaf4','#888981'];
  if(heavy) {
    chip(c,43,'#d1d0c8',.28,19);
    cracks(c,broken?117:94,Math.floor(rand(6,11)),Math.floor(rand(1,3)));
  }
  grit(c,heavy?180:78,2,heavy?60:21,heavy?4:3,dust);
  grit(c,95,17,heavy?85:44,1.45,dust);
  if(broken) {
    chip(c,30,'#55524c',.32,16);
    chip(c,23,'#131414',.33,17);
    grit(c,42,18,32,3,dust);
  }
}
function pit(c,r,high) {
  const g=c.createLinearGradient(0,-r,0,r);
  for(const [t,col] of [[0,'#ffffff'],[.17,'#505459'],[.48,'#1b2026'],[.8,high],[1,'#fafcff']]) g.addColorStop(t,col);
  chip(c,r,g,.06);
  const floor=c.createRadialGradient(-r*.15,r*.22,0,0,0,r*.72);
  floor.addColorStop(0,'#ffffff');
  floor.addColorStop(.54,high);
  floor.addColorStop(1,'#656e78');
  chip(c,r*.68,floor,.075);
}
function alloy(c,heavy,broken,dense) {
  const metal=dense?'#eef2f7':'#d9dfe6';
  const colors=dense?['#8c9298','#b57b4c','#d6dbe2']:['#a86b3e','#3a3d40','#ceb399'];
  // 计入轻损尺寸中值后，重合金溅射半径约为标准合金的 1.4 倍。
  const reach=dense ? (heavy ? 108 : 77*1.4*1.05/1.25) : 77;
  haze(c,broken?98:reach,broken?'#120f0ef2':dense?'#b9bdc6b0':'#301d16a0');
  const count=Math.floor(dense?rand(16,25):rand(10,16))+(heavy?13:0);
  for(let i=0;i<count;i++) {
    c.save();
    c.rotate(tau*(i+rand(-.42,.42))/count);
    const len=rand(.48,1)*reach, w=rand(1,dense?3:5);
    path(c,[[6,-w],[len*.61,-w*.46],[len,rand(-2,2)],[len*.4,w*.49],[10,w]],pick(colors));
    path(c,[[12,0],[len*.88,-w*.4]],metal,.75);
    c.restore();
  }
  grit(c,dense?340:130,13,reach,1.25,colors);
  if(heavy) {
    grit(c,62,14,49,3.5,[metal,'#90959b','#363d44']);
    if(dense) for(let i=0;i<14;i++) {
      c.save();
      c.translate(rand(-45,45),rand(-33,33));
      path(c,[[-18,7],[rand(9,40),-7]],metal,rand(.7,2));
      if(i<5) pit(c,rand(3,7),metal);
      c.restore();
    }
  }
  if(!broken) pit(c,dense?8:heavy?26:19,metal);
  else if(dense) {
    chip(c,34,'#5a3d2b',.24);
    chip(c,29,'#2d3a4b',.22);
    chip(c,24,metal,.18);
    chip(c,20,'#090a0c',.23);
  } else {
    chip(c,32,'#272626',.13);
    chip(c,26,metal,.065);
    chip(c,21,'#0a0a0a',0,72);
  }
}

const cache=new Map();
function texture(size,paint) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  paint(canvas.getContext('2d'));
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}
export function markMaterial(group,stage) {
  const key=group+stage+Math.floor(rand(0,3));
  if(!cache.has(key)) {
    const heavy=stage!=='LIGHT', broken=stage==='BROKEN';
    const map=texture(256,c=>{
      c.translate(128,128);
      if(group==='MAT_POLYMER') polymer(c,heavy,broken);
      else if(group==='MAT_CERAMIC') ceramic(c,heavy,broken);
      else alloy(c,heavy,broken,group==='MAT_ALLOY_HEAVY');
    });
    const metal=group.startsWith('MAT_ALLOY');
    cache.set(key,new T.MeshStandardMaterial({map,transparent:true,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
      roughness:metal ? .36 : .94,metalness:metal ? .25 : 0,alphaTest:.008,
      bumpMap:map,bumpScale:metal ? .00026 : .00012}));
  }
  return cache.get(key);
}

// ==== SECTION: 整片磨损，白底乘色保留原始涂装和顶点色 ====
export function wearMap(group,broken) {
  const key=group+'wear'+broken;
  if(cache.has(key)) return cache.get(key);
  const map=texture(512,c=>{
    if(broken) {
      c.drawImage(wearMap(group,false).image,0,0);
      c.fillStyle='#48342124';
    } else c.fillStyle='#eeeae7';
    c.fillRect(0,0,512,512);
    // 细颗粒打散平整涂层，裂缝和磨痕集中在局部。
    for(let i=0;i<8000;i++) {
      c.fillStyle=pick(['#00000025','#ffffff85','#49474433']);
      c.fillRect(rand(0,512),rand(0,512),rand(.3,2),rand(.5,2));
    }
    const ceramic=group==='MAT_CERAMIC';
    for(let i=0;i<(ceramic ? 5 : 29);i++) {
      c.save();
      c.translate(rand(0,512),rand(0,512));
      if(group==='MAT_CERAMIC') {
        // 裂纹从断面向外分叉，不在每处生成圆形撞击核。
        for(let j=0;j<4;j++) {
          c.rotate(rand(.7,2.1));
          const pts=[[0,0]];
          let y=0;
          for(let k=1;k<=10;k++) {
            y+=rand(-14,14);
            pts.push([k*15,y]);
            if(Math.random()<.44) path(c,[[k*15,y],[k*15+12,y+15],[k*15+35,y+rand(17,40)]],'#33312ed0',1.25);
          }
          path(c,pts,'#242321',rand(1.1,2.5));
        }
      } else if(group==='MAT_POLYMER') {
        c.scale(rand(.45,1.45),rand(.28,.91));
        haze(c,rand(43,109),'#362b2475');
        c.rotate(rand(-.18,.18));
        for(let j=0;j<8;j++) {
          const y=rand(-16,16);
          path(c,[[-rand(11,65),y],[0,y+rand(-6,6)],[rand(14,83),y]],pick(['#49392c90','#ad9468','#fffbee']),rand(.8,3));
        }
      } else {
        const dense=group==='MAT_ALLOY_HEAVY';
        c.rotate(rand(-.5,.5));
        c.scale(rand(.35,1.25),rand(.21,.94));
        haze(c,rand(35,112),dense?'#56627b61':'#462e2465');
        grit(c,76,2,66,dense?1.8:4,['#545252','#9b948d','#fbfbfb']);
        c.rotate(rand(-.5,.5));
        for(let j=0;j<(dense?10:4);j++) {
          const y=rand(-28,28);
          path(c,[[-rand(10,56),y],[rand(12,85),y-18]],pick(['#fff','#595654','#949599']),rand(.5,2));
        }
      }
      c.restore();
    }
    if(group==='MAT_POLYMER' && broken) {
      for(let i=0;i<4;i++) {
        for(let j=0;j<40;j++) {
          const x=rand(0,512);
          path(c,[[x,0],[x+rand(-40,40),rand(3,27)],[x+rand(14,70),0]],pick(['#584536','#a49168','#fff3d9']));
        }
        c.translate(512,0);
        c.rotate(Math.PI/2);
      }
    }
  });
  cache.set(key,map);
  return map;
}
