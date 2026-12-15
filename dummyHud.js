import * as THREE from 'three';
import { CONFIG, DEFAULT_CONFIG } from './config.js';
import { balanceSides } from './balance.js';

export function initDummyHud(ragdoll, world) {
  const _tmpProj = new THREE.Vector3();
  const _barPos = new THREE.Vector3();
  const _dummyCamPos = new THREE.Vector3();
  const balanceLabels = { stand: '战斗站姿', step: '修正', plant: '跨步', hold: '撑停', settle: '收稳', fallen: '倒地', rise: '起身' };
  function drawDummyBalance(d, cfg) {
    const a = d.balance;
    if (!cfg.dummyBalanceDebug || !a) {
      if (d.balanceHud) d.balanceHud.root.hidden = true;
      return;
    }
    if (!d.balanceHud) {
      const root = document.createElement('div');
      const add = className => {
        const el = document.createElement('div');
        el.className = className;
        root.appendChild(el);
        return el;
      };
      d.balanceHud = {
        root, label: add('balance-label'), com: add('balance-point balance-com'),
        pred: add('balance-point balance-pred'), L: add('balance-point balance-foot'), R: add('balance-point balance-foot')
      };
      ragdoll.dummyBarsLayer.appendChild(root);
    }
    const hud = d.balanceHud;
    hud.root.hidden = false;
    const place = (el, x, z, visible = true) => {
      _tmpProj.set(x, 0, z).project(world.camera);
      el.hidden = !visible || Math.abs(_tmpProj.z) > 1;
      el.style.left = (50 + 50 * _tmpProj.x) + '%';
      el.style.top = (50 - 50 * _tmpProj.y) + '%';
    };
    for (const side of balanceSides) {
      const pos = a[side].position;
      place(hud[side], pos.x, pos.z, a.contacts.includes(side));
    }
    place(hud.com, a.x, a.z);
    place(hud.pred, a.predX, a.pred);
    place(hud.label, a.x, a.z);
    const swing = a.swing || '';
    const limit = cfg.dummyStepLimit;
    hud.label.style.marginTop = (d.index * 30) + 'px';
    hud.label.textContent = `#${d.index + 1} ${balanceLabels[a.phase]}${swing} · ${a.steps}/${limit} 步 · 接地 ${a.contacts || '无'}`;
    if (cfg.dummyStrongAssist) hud.label.textContent += ` · 池 ${d.pool.length().toFixed(2)}/${cfg.dummyPoolThreshold.toFixed(2)}`;
  }

  function updateDummyBars() {
    if (!ragdoll.dummies.length) return;
    const dCfg = CONFIG.dummy || DEFAULT_CONFIG.dummy;
    const curScale = THREE.MathUtils.clamp(dCfg.dummyScale ?? 1.0, 0.5, 2.0);
    world.camera.updateMatrixWorld(true);
    world.camera.getWorldPosition(_dummyCamPos);
    const fovFactor = 1.09 / Math.max(0.25, Math.tan(THREE.MathUtils.degToRad(world.camera.fov * 0.5)));

    for (const d of ragdoll.dummies) {
      drawDummyBalance(d, dCfg);
      if (!d.barEl) continue;
      const { maxHp, maxStamina: maxStam } = ragdoll.getDummyMaxStats(d);
      const showBars = (dCfg.dummyShowBars ?? true) && d.state !== 'dead';
      if (!showBars) {
        d.barEl.wrap.style.display = 'none';
        continue;
      }
      const hb = d.parts.head.body;
      _barPos.set(hb.position.x, hb.position.y + 0.21 * curScale, hb.position.z);
      const dist = _dummyCamPos.distanceTo(_barPos);
      _tmpProj.copy(_barPos).project(world.camera);
      if (_tmpProj.z > 1 || _tmpProj.z < -1) {
        d.barEl.wrap.style.display = 'none';
        continue;
      }
      const barW = Math.round(THREE.MathUtils.clamp((680 / Math.max(dist, 2.5)) * fovFactor, 34, 78));
      const sx = (_tmpProj.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-_tmpProj.y * 0.5 + 0.5) * window.innerHeight;
      d.barEl.wrap.style.display = 'flex';
      d.barEl.wrap.style.width = `${barW}px`;
      d.barEl.wrap.style.left = `${sx.toFixed(1)}px`;
      d.barEl.wrap.style.top = `${sy.toFixed(1)}px`;
      const hpPct = THREE.MathUtils.clamp((d.hp / maxHp) * 100, 0, 100);
      const stamPct = THREE.MathUtils.clamp((d.stamina / maxStam) * 100, 0, 100);
      d.barEl.hpFill.style.width = `${hpPct}%`;
      d.barEl.hpTrail.style.width = `${hpPct}%`;
      d.barEl.stamFill.style.width = `${stamPct}%`;
      d.barEl.stamTrail.style.width = `${stamPct}%`;
      if (d.state !== 'alive') {
        const rising = d.state === 'recovering';
        const stunned = d.state === 'stunned';
        const bracing = d.state === 'knocked' && d.fall?.catching && d.fall.caught > 0;
        d.barEl.stunBadge.textContent = rising ? 'RISING' : stunned ? (d.neckFatal ? 'BLEEDING' : 'STUNNED') : bracing ? 'BRACE' : 'DOWN';
        d.barEl.stunBadge.style.display = 'block';
        d.barEl.stunBar.style.display = stunned || rising ? 'block' : 'none';
        const progress = rising ? d.recoverTimer / d.riseDuration : stunned ? d.stunTimer / d.stunDuration : 0;
        d.barEl.stunFill.style.width = (100 * THREE.MathUtils.clamp(progress, 0, 1)) + '%';
      } else {
        d.barEl.stunBadge.style.display = 'none';
        d.barEl.stunBar.style.display = 'none';
      }
    }
  }

  return {
    updateDummyBars
  };
}
