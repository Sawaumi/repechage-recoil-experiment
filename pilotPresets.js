import {unpack,slots,pairs} from './pilotArmor.js';

// ==== SECTION: 单套着甲预设，文件中的左右以穿戴者视角为准 ====
const type='repechage-armor', key=type+'-v1';
const local=['localhost','127.0.0.1'].includes(location.hostname);
const library=new Map();
function pack(name,c){
  const gear={suit:c.suit,mask:c.mask};
  if(!c.suit){
    for(const k in slots)gear[k]=c[k];
    gear.visor=c.helmet===3&&c.visor;
    gear.liner=c.liner;
    gear.sync=c.sync;
    for(const [side,id] of [['left','R'],['right','L']]){
      gear[side]={};
      for(const k in pairs)gear[side][k]=c[k+id];
    }
  }
  return {type,version:1,name,gear};
}
if(local){
  try{
    for(const file of JSON.parse(localStorage.getItem(key)||'[]')){
      library.set(file.name,pack(file.name,unpack(file)));
    }
  }catch{console.warn('着甲预设库读取失败')}
}
function persist(){
  if(local)try{
    localStorage.setItem(key,JSON.stringify([...library.values()]));
    return '已保存到本机';
  }catch{}
  return '仅本页保存，请导出备份';
}
function download(file){
  const blob=new Blob([JSON.stringify(file,null,2)+'\n'],{type:'application/json'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download='armor-'+file.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_')+'.json';
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  return a.download;
}

export function mountPresets(panel,item,apply){
  panel.innerHTML=`
    <label for="armorName">着甲预设名称</label>
    <input id="armorName" maxlength="64" placeholder="输入自定义名称" autocomplete="off">
    <div class="row"><button id="saveArmor">保存</button><button id="exportArmor" class="on">导出单套 JSON</button></div>
    <div class="row"><select id="savedArmor" aria-label="已保存预设"></select><button id="loadArmor">载入</button><button id="deleteArmor">删除</button></div>
    <button id="importArmor">从 JSON 导入</button><input hidden type="file" accept=".json,application/json">
    <div role="status"></div><hr>`;
  const find=s=>panel.querySelector(s),name=find('#armorName'),list=find('select');
  const status=text=>find('[role=status]').textContent=text;
  const remove=find('#deleteArmor');
  const load=find('#loadArmor');
  list.onchange=()=>{remove.disabled=load.disabled=!list.value};
  function update(){
    list.replaceChildren(new Option('已保存预设',''));
    for(const n of library.keys())list.add(new Option(n,n));
    list.value=library.has(name.value.trim())?name.value.trim():'';
    list.onchange();
    find('#saveArmor').textContent=list.value?'更新':'保存';
  }
  name.value=item.title;
  update();
  name.oninput=()=>{
    item.title=name.value;
    item.cell.querySelector('b').textContent=item.title.trim()||item.name;
    update();status('');
  };
  function current(){
    if(!name.value.trim()){status('请先输入预设名称');name.focus();return}
    return pack(name.value.trim(),item.cfg);
  }
  find('#saveArmor').onclick=()=>{
    const file=current();
    if(!file||library.has(file.name)&&!confirm('更新已保存的「'+file.name+'」？'))return;
    library.set(file.name,file);update();status(persist());
  };
  find('#exportArmor').onclick=()=>{
    const file=current();
    if(file)status('已请求下载 '+download(file));
  };
  load.onclick=()=>{
    const file=library.get(list.value);
    if(file)apply(file.name,unpack(file));
    else update();
  };
  remove.onclick=()=>{
    if(!confirm('删除保存的「'+list.value+'」？当前编辑内容会保留。'))return;
    library.delete(list.value);update();status('已从预设库删除 · '+persist());
  };
  const input=find('input[type=file]');
  find('#importArmor').onclick=()=>input.click();
  input.onchange=async()=>{
    const file=input.files[0];
    if(!file)return;
    input.value='';
    try{
      if(file.size>65536)throw Error('文件过大');
      const data=JSON.parse(await file.text());
      if(input.isConnected)apply(data.name.trim(),unpack(data));
    }catch{status('导入失败，请选择 Pilot 单套着甲 JSON')}
  };
}
