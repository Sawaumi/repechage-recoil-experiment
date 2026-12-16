import * as T from 'three';
import { CONFIG } from './config.js';
import { armorNames } from './rangeArmor.js';

// ==== SECTION: 地面世界空间名牌与场内换装 ====
export function initArmorPanel(world, ragdoll) {
  const slots = ['01  左远', '02  左近', '03  中远', '04  右近', '05  右远'];
  const dialog = document.querySelector('#armor-panel');
  const canvas = world.renderer.domElement;
  const {dummies} = ragdoll;
  let selected = 0;
  function button(container, label, action) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = action;
    dialog.querySelector(container).append(b);
    return b;
  }
  const tabs = slots.map((label,i) => button('nav', label, () => select(i)));
  const choices = ['random',...armorNames];
  const buttons = choices.map(name => button('.armor-list',
    name==='random' ? '随机抽选 ↻' : name, () => {
      ragdoll.setArmorChoice(selected,name);
      select(selected);
    }));
  function select(i) {
    selected = i;
    tabs.forEach((tab,j) => {
      const d = dummies[j];
      tab.textContent = slots[j]+'\n'+(d.armorChoice==='random'?'随机 · ':'')+d.runtimePreset;
      tab.setAttribute('aria-pressed',j===i);
    });
    buttons.forEach((b,j) => b.setAttribute('aria-pressed',choices[j]===dummies[i].armorChoice));
  }
  function open(i) {
    if (document.pointerLockElement) document.exitPointerLock();
    select(i);
    dialog.showModal();
    tabs[i].focus();
  }
  document.querySelector('#armor-open').onclick = () => open(selected);
  dialog.querySelector('header button').onclick = () => dialog.close();
  window.addEventListener('keydown', e => {
    if (e.code==='KeyB' && !e.ctrlKey && !e.metaKey && !e.altKey &&
        !e.target.closest('input,textarea,select,[contenteditable]')) {
      e.stopImmediatePropagation();
      if (!e.repeat) dialog.open ? dialog.close() : open(selected);
    } else if (dialog.open) e.stopImmediatePropagation();
  },true);

  const floorGeo = new T.PlaneGeometry(1.75, 0.42);
  const plaques = dummies.map(d => {
    const c = document.createElement('canvas');
    c.width = 700; c.height = 168;
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    const mat = new T.MeshBasicMaterial({
      map, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    const mesh = new T.Mesh(floorGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(d.homeX, 0.014, d.homeZ + 0.62);
    world.scene.add(mesh);
    return mesh;
  });

  const picker = new T.Raycaster();
  canvas.addEventListener('click', e => {
    if (document.pointerLockElement) return;
    const rect = canvas.getBoundingClientRect();
    picker.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},world.camera);
    const hit = picker.intersectObjects(plaques,false)[0];
    if (!hit) return;
    e.stopImmediatePropagation();
    open(plaques.indexOf(hit.object));
  },true);

  dummies.forEach((d,i) => {
    d.barEl?.head.addEventListener('click', e => {
      if (document.pointerLockElement) return;
      e.stopPropagation();
      open(i);
    });
  });

  return function updateSigns() {
    const showFloor = (CONFIG.ui?.dummyHudStyle || 'minimal') !== 'card';
    plaques.forEach((mesh,i) => {
      mesh.visible = showFloor;
      const d = dummies[i];
      const name = d.runtimePreset, random = d.armorChoice === 'random';
      if (mesh.userData.name === name && mesh.userData.random === random) return;
      mesh.userData = {name, random};
      if (d.barEl) {
        d.barEl.name.textContent = name;
        d.barEl.head.classList.toggle('pinned', !random);
      }
      if (dialog.open) select(selected);
      const map = mesh.material.map, ctx = map.image.getContext('2d');
      ctx.clearRect(0, 0, 700, 168);
      // 印在地面的战术地标：上下细线 + 编号 + 配装名（无实体方框）
      const accent = random ? 'rgba(94,227,213,0.88)' : 'rgba(247,192,104,0.92)';
      const grad = ctx.createLinearGradient(0, 0, 700, 0);
      grad.addColorStop(0, 'rgba(8,14,22,0)');
      grad.addColorStop(0.14, 'rgba(8,14,22,0.52)');
      grad.addColorStop(0.86, 'rgba(8,14,22,0.52)');
      grad.addColorStop(1, 'rgba(8,14,22,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 22, 700, 124);
      ctx.fillStyle = accent;
      ctx.fillRect(80, 22, 540, 4);
      ctx.fillRect(80, 142, 540, 4);
      ctx.textBaseline = 'middle';
      ctx.font = '800 54px system-ui, sans-serif';
      ctx.fillStyle = accent;
      ctx.fillText('0' + (i + 1), 94, 86);
      ctx.font = '700 52px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(238,247,255,0.95)';
      ctx.fillText(name, 190, 86, 420);
      map.needsUpdate = true;
    });
  };
}
