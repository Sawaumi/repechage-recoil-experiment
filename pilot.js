import * as T from 'three';
import {mountPresets} from './pilotPresets.js';
import {pose} from './pilotPose.js';
import {makePilot,disposePilot,preset,slots,pairs} from './pilotArmor.js';
const $=s=>document.querySelector(s), main=$('main');
const renderer=new T.WebGLRenderer({canvas:$('canvas'),antialias:true,alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
const camera=new T.OrthographicCamera(-1,1,1,-1,1,8000);
camera.position.z=4000;
const scene=new T.Scene();
scene.add(new T.HemisphereLight(0xf3f8ff,0xb4aba0,1.65));
for(const [x,y,z,power,color] of [[-3,5,4,2.5,0xfff4dc],[2,3,-2,3,0xe0edff],[3,1,3,.72,0xffffff]]){
 const light=new T.DirectionalLight(color,power);
 light.position.set(x,y,z);
 scene.add(light);
}
const shadow=document.createElement('canvas');
shadow.width=shadow.height=128;
const ctx=shadow.getContext('2d'),grad=ctx.createRadialGradient(64,64,0,64,64,64);
grad.addColorStop(0,'#17212bc0');grad.addColorStop(1,'#17212b00');
ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
const floor=new T.Mesh(new T.PlaneGeometry(890,115),new T.MeshBasicMaterial({map:new T.CanvasTexture(shadow),transparent:true,depthWrite:false}));
floor.position.z=-600;scene.add(floor);

const view=$('#view'),motion=$('#motion'),timeline=$('#timeline'),aside=$('aside'),hint=$('#hint');
const colors=['#909ba3','#8ce1a9','#64bcff','#bc8cff','#ffad49','#f45c62'];
const gradeMats=colors.map(color=>new T.MeshStandardMaterial({color,side:T.DoubleSide}));
let solo=-1,angle=0,detail=false,removing=false,start,playing=false,last=0;
const removals=[];
const models=['无甲素体','轻型','模块护甲','重型','外置重甲','防爆套装'].map((name,i)=>{
 const cfg=preset(i),cell=document.createElement('button');
 cell.className='cell';
 cell.innerHTML='<i>0'+i+'</i><b>'+name+'</b><span></span>';
 main.append(cell);
 cell.onpointerdown=e=>{start=[e.clientX,e.clientY,angle];cell.setPointerCapture(e.pointerId)};
 cell.onpointermove=e=>{if(start)setAngle(start[2]+(e.clientX-start[0])*.55)};
 cell.onpointercancel=()=>start=null;
 cell.onpointerup=e=>{
   const click=start&&Math.hypot(start[0]-e.clientX,start[1]-e.clientY)<5;
   start=null;
   if(!click)return;
   if(removing)removeAt(i,e);
   else select(solo===i?-1:i);
 };
 cell.onclick=e=>{if(!e.detail)select(solo===i?-1:i)};
 return {cfg,cell,name,title:name,model:makePilot(cfg),hidden:new Set()};
});
function label(item){
 const {cfg,cell}=item;
 cell.querySelector('b').textContent=item.title.trim()||item.name;
 const values=[...Object.keys(slots).slice(1),...Object.keys(pairs).flatMap(k=>[k+'L',k+'R'])].map(k=>cfg[k]);
 const body=cfg.suit?4.5:new Set(values).size===1?values[0]:'MIX';
 cell.querySelector('span').textContent='HEAD '+(cfg.suit?5:cfg.helmet)+' / BODY '+body+(cfg.mask?' + MASK':'');
}
function select(i){
 solo=i;
 main.classList.toggle('solo',i>=0);
 $('#all').classList.toggle('on',i<0);
 models.forEach(({cell},k)=>cell.hidden=i>=0&&k!==i);
 editor();draw();
}

// ==== SECTION: 单人装备编辑 ====
function editor(){
 aside.hidden=solo<0;
 if(solo<0)return;
 const item=models[solo],c=item.cfg;
 function toggle(key,title){
   return '<label>'+title+'<input type="checkbox" data-key="'+key+'" '+(c[key]?'checked':'')+'></label>';
 }
 function level(key,title){
   return '<select aria-label="'+title+'" data-key="'+key+'">'+['无','1级','2级','3级','4级'].map((name,i)=>
     '<option value="'+i+'" '+(i===c[key]?'selected':'')+'>'+name+'</option>').join('')+'</select>';
 }
 let html='<small>0'+solo+'　装备编辑</small>'+toggle('suit','5 级防爆套装')+toggle('mask','1 级贴脸面具')+'<hr>';
 if(c.suit)html+='整套穿戴 · 5 级盔<br>4.5 级金属板 ＋ 3 级亚克力<br>身体外 4.5 级 / 内 3 级';
 else{
   html+=toggle('liner','1 级基层护甲');
   for(const [k,title] of Object.entries(slots)){
     html+='<label>'+title+level(k,title)+'</label>';
     if(k==='helmet')html+=c.helmet===3?toggle('visor','2 级亚克力面罩'):c.helmet===4?'<small>固定 4 级金属面罩</small>':'';
   }
   html+='<hr>'+toggle('sync','左右同步');
   if(!c.sync)html+='<div class="row"><span>部位</span>左侧　　 右侧　</div>';
   for(const [k,title] of Object.entries(pairs)){
     html+='<div class="row"><span>'+title+'</span>'+level(k+'R','左'+title)+(c.sync?'':level(k+'L','右'+title))+'</div>';
   }
   html+='<small>手套随前臂、鞋甲随小腿 ≥ 2 级</small>';
 }
 aside.innerHTML='<div id="armorLibrary"></div>'+html+'<button id="reset">重置本套装备</button>';
 mountPresets($('#armorLibrary'),item,(title,cfg)=>{
   item.title=title;item.cfg=cfg;rebuild(item);
   aside.scrollTop=0;
 });
 $('#reset').onclick=()=>{item.cfg=preset(solo);item.title=item.name;rebuild(item)};
 aside.onchange=e=>{
   const el=e.target;
   if(!el.dataset.key)return;
   c[el.dataset.key]=el.type==='checkbox'?el.checked:+el.value;
   if(c.sync)for(const k in pairs)c[k+'L']=c[k+'R'];
   rebuild(item);
 };
}
function rebuild(item){
 const fresh=makePilot(item.cfg);
 disposePilot(item.model);
 item.model=fresh;
 item.hidden.clear();
 for(let i=removals.length-1;i>=0;i--)if(removals[i].item===item)removals.splice(i,1);
 label(item);editor();refresh();
}
function refresh(){
 const mode=view.value;
 $('#legend').innerHTML=mode==='grade'?colors.slice(1).map((c,i)=>'<span style="color:'+c+'">■ '+(i+1)+' 级</span>').join(''):'';
 for(const {model,hidden} of models){
   const {parts,plates}=model.userData;
   for(const p of Object.values(parts))for(const child of p.children)if(child.isMesh)child.visible=!['armor','base','liner'].includes(mode);
   for(const plate of plates){
     const data=plate.userData,owner=data.owner||plate;
     plate.visible=(mode!=='liner'||!!data.fixed)&&!(data.grade===0&&['armor','base','grade'].includes(mode))
       &&!hidden.has(owner.name)&&!(hidden.has('头盔')&&plate.name.includes('面罩'))
       &&!(data.outer&&['inner','base'].includes(mode));
     plate.traverse(m=>{if(m.isMesh)m.material=mode==='grade'?gradeMats[Math.floor(data.grade)]:m.userData.original});
   }
 }
 $('#undo').disabled=!removals.length;
 draw();
}

// ==== SECTION: 视口命中与可逆拆片 ====
function removeAt(i,e){
 const item=models[i],b=item.cell.getBoundingClientRect();
 setupCamera(b.width,b.height-78,item.model);
 const ray=new T.Raycaster();
 ray.setFromCamera({x:2*(e.clientX-b.left)/b.width-1,y:1-2*(e.clientY-b.top-25)/(b.height-78)},camera);
 const targets=[];
 item.model.traverseVisible(m=>{if(m.isMesh&&m.userData.plate?.userData.grade!==0)targets.push(m)});
 const hit=ray.intersectObjects(targets,false)[0]?.object.userData.plate;
 if(hit?.userData.fixed){hint.textContent='基层护甲不可破坏 · 可在装备编辑中卸下';return}
 if(!hit){hint.textContent='未选中甲片 · 可旋转或切换到仅护甲';return}
 const name=(hit.userData.owner||hit).name;
 item.hidden.add(name);removals.push({item,name});
 hint.textContent='0'+i+' 已拆下 '+name+' · '+hit.userData.grade+' 级';
 refresh();
}
$('#remove').onclick=e=>{
 removing=!removing;
 main.classList.toggle('removing',removing);
 e.target.classList.toggle('on',removing);
 hint.textContent=removing?'点击甲片拆下 · 再点拆片退出':'拖动旋转 · 点击单人编辑 · Esc 返回';
};
$('#undo').onclick=()=>{
 const {item,name}=removals.pop();item.hidden.delete(name);
 hint.textContent='已恢复 '+name;refresh();
};
$('#restore').onclick=()=>{
 removals.length=0;models.forEach(item=>item.hidden.clear());
 hint.textContent='已复原全部甲片';refresh();
};

// ==== SECTION: 同步视角与动作播放 ====
function setAngle(n){
 angle=(n%360+360)%360;
 $('output').textContent=String(Math.round(angle)%360).padStart(3,'0')+'°';
 document.querySelectorAll('[data-angle]').forEach(b=>b.classList.toggle('on',+b.dataset.angle===angle));
 draw();
}
function setupCamera(w,h,model){
 const explode=view.value==='explode',active=motion.value!=='stand';
 const tilt=$('#tilt').classList.contains('on')?Math.PI/6:0;
 const scale=Math.min(w/(explode?1960:detail?720:active?1450:1010),h/(explode?2550:detail?710:1970));
 camera.left=-(camera.right=w/scale/2);
 camera.bottom=-(camera.top=h/scale/2);
 const center=explode?1000:detail?model.userData.parts.head.position.y*model.scale.y-155:918;
 camera.rotation.x=-tilt;
 camera.position.set(0,center+4000*Math.sin(tilt),4000*Math.cos(tilt));
 camera.updateProjectionMatrix();camera.updateMatrixWorld();
}
function draw(){
 const box=main.getBoundingClientRect();
 renderer.setScissorTest(true);
 floor.visible=!detail&&view.value!=='explode'&&!$('#tilt').classList.contains('on');
 for(const {cell,model} of models){
   if(cell.hidden)continue;
   pose(model,motion.value,timeline.value/1000,view.value==='explode');
   const b=cell.getBoundingClientRect(),w=b.width,h=b.height-78;
   setupCamera(w,h,model);
   const rect=[b.left-box.left,box.bottom-b.bottom+53,w,h];
   renderer.setViewport(...rect);renderer.setScissor(...rect);
   model.rotation.y=angle*Math.PI/180;
   scene.add(model);renderer.render(scene,camera);scene.remove(model);
 }
}
function frame(now){
 if(!playing)return;
 timeline.value=(+timeline.value+Math.min(now-last,100)/3)%1000;
 last=now;draw();requestAnimationFrame(frame);
}
function play(on){
 if(on===playing)return;
 playing=on;$('#play').textContent=on?'暂停':'播放';
 if(on){last=performance.now();requestAnimationFrame(frame)}
}
motion.onchange=()=>{
 play(false);timeline.disabled=$('#play').disabled=motion.value==='stand';
 timeline.value=timeline.disabled?0:['turn','walk'].includes(motion.value)?250:500;
 draw();
};
timeline.oninput=()=>{play(false);draw()};
$('#play').onclick=()=>play(!playing);
view.onchange=refresh;
for(const b of document.querySelectorAll('[data-angle]'))b.onclick=()=>setAngle(+b.dataset.angle);
$('#all').onclick=()=>select(-1);
$('#tilt').onclick=e=>{e.target.classList.toggle('on');draw()};
$('#focusView').onclick=e=>{detail=!detail;e.target.classList.toggle('on',detail);e.target.textContent=detail?'恢复全身':'头肩细节';draw()};
window.onkeydown=e=>{
 if(e.key==='Escape')select(-1);
 if(!e.target.matches('select,input')&&['ArrowLeft','ArrowRight'].includes(e.key))setAngle(angle+(e.key==='ArrowLeft'?-15:15));
};
new ResizeObserver(()=>{
 renderer.setSize(main.clientWidth,main.clientHeight);
 draw();
}).observe(main);
models.forEach(label);
refresh();
