import * as THREE from 'three';
import { CONFIG } from './config.js';

export function initFeedback() {
  const targetFlash = [];
  function flashTarget(mesh) {
    const mat = mesh.material;
    // 控制在 Bloom 阈值之下，保留清晰闪白反馈而不触发过曝泛光
    mat.emissive.setHex(0xc8d2de);
    mat.emissiveIntensity = 0.65;
    targetFlash.push({ mat: mat, until: performance.now() + 80 });
  }

  function updateTargetFlash() {
    const nowMs = performance.now();
    for (let i = targetFlash.length - 1; i >= 0; i--) {
      const entry = targetFlash[i];
      if (nowMs >= entry.until) {
        entry.mat.emissive.setHex(0x000000);
        entry.mat.emissiveIntensity = 1;
        targetFlash.splice(i, 1);
      }
    }
  }

  /* ---------- HUD 引用 ---------- */
  const crosshairEl = document.getElementById('crosshair');
  const hitmarkerEl = document.getElementById('hitmarker');
  const armorBreakBadgeEl = document.getElementById('armor-break-badge');
  const killVignetteEl = document.getElementById('kill-vignette');
  const killBannerEl = document.getElementById('kill-banner');
  // ==== SECTION: 命中标记 / 击杀横幅 / Toast ====
  const hmArms = [
    document.getElementById('hm-a1'),
    document.getElementById('hm-a2'),
    document.getElementById('hm-a3'),
    document.getElementById('hm-a4')
  ];
  const HM_SIGNS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];

  const hmState = {
    active: false,
    timer: 0,
    duration: 0.13,
    spread: 4.8,
    spreadVel: 0,
    restSpread: 4.8,
    armLen: 6.6,
    armorLevel: 0,
    isHead: false,
    isArmor: false,
    isKill: false
  };
  let armorBadgeTimer = 0;
  let killBannerTimer = 0;
  let killVignetteAlpha = 0;

  function showHitmarker(opts) {
    if (!CONFIG.impact.hitmarkerEnabled) return;
    const o = typeof opts === 'boolean' ? { isHead: opts } : (opts || {});
    const isHead = !!o.isHead;
    const isArmorBreak = !!o.isArmorBreak;
    const isKill = !!o.isKill;
    const armorLevel = typeof o.armorLevel === 'number' ? o.armorLevel : (o.isArmor ? 1 : 0);
    const isArmor = armorLevel >= 1 && !isKill;

    let duration = 0.13;
    let baseKickVel = 105;
    let minSpread = 5.0;
    let restSpread = 4.8;
    let armLen = 6.6;
    let tierClass = '';

    if (isKill) {
      duration = 0.26;
      baseKickVel = 215;
      minSpread = 6.8;
      restSpread = 6.8;
      armLen = 10.2;
      tierClass = 'tier-kill';
    } else if (isHead) {
      duration = 0.175;
      baseKickVel = 160;
      minSpread = 5.6;
      restSpread = 5.8;
      armLen = 8.4;
      tierClass = 'tier-head';
    } else if (armorLevel >= 1) {
      duration = 0.115;
      baseKickVel = armorLevel >= 3 ? 55 : 65;
      minSpread = 4.2;
      restSpread = 4.2;
      armLen = 5.6;
      tierClass = 'tier-armor';
    }

    const kick = THREE.MathUtils.clamp(CONFIG.impact.hitmarkerKick ?? 1.0, 0, 2.0);
    const wasActive = hmState.active;
    hmState.active = true;
    hmState.timer = 0;
    hmState.isHead = isHead;
    hmState.isArmor = isArmor;
    hmState.isKill = isKill;
    hmState.armorLevel = armorLevel;
    hmState.duration = duration;
    hmState.restSpread = restSpread;
    hmState.armLen = armLen;

    // 每次命中都注入向外急扩速度，形成连发节拍脉冲
    hmState.spread = wasActive ? Math.max(hmState.spread, minSpread) : minSpread;
    hmState.spreadVel = baseKickVel * kick;

    hitmarkerEl.classList.toggle('hm-kill', isKill);
    hitmarkerEl.classList.toggle('hm-armor-heavy', !isKill && armorLevel >= 3);
    hitmarkerEl.classList.toggle('hm-armor', !isKill && armorLevel >= 1 && armorLevel < 3);
    hitmarkerEl.classList.toggle('tier-kill', tierClass === 'tier-kill');
    hitmarkerEl.classList.toggle('tier-head', tierClass === 'tier-head');
    hitmarkerEl.classList.toggle('tier-armor', tierClass === 'tier-armor');
    hitmarkerEl.style.opacity = '1';

    if (isArmorBreak && armorBreakBadgeEl) {
      armorBreakBadgeEl.classList.add('show');
      clearTimeout(armorBadgeTimer);
      armorBadgeTimer = setTimeout(() => {
        armorBreakBadgeEl.classList.remove('show');
      }, 320);
    }
  }

  function updateHitmarker(dt) {
    if (killVignetteAlpha > 0.001) {
      killVignetteAlpha *= Math.exp(-16 * dt);
      if (killVignetteAlpha < 0.002) killVignetteAlpha = 0;
      killVignetteEl.style.opacity = killVignetteAlpha.toFixed(3);
    }

    if (!hmState.active) return;
    hmState.timer += dt;

    // 弹性回弹至基准间距
    const restSpread = hmState.restSpread;
    const acc = -520 * (hmState.spread - restSpread) - 28 * hmState.spreadVel;
    hmState.spreadVel += acc * dt;
    hmState.spread = Math.max(3.2, hmState.spread + hmState.spreadVel * dt);

    const scale = THREE.MathUtils.clamp(CONFIG.impact.hitmarkerScale ?? 1.0, 0.6, 1.8);
    const inner = hmState.spread * scale;
    const len = hmState.armLen * scale;
    const outer = inner + len;

    for (let i = 0; i < 4; i++) {
      const sx = HM_SIGNS[i][0];
      const sy = HM_SIGNS[i][1];
      hmArms[i].setAttribute('x1', (sx * inner).toFixed(2));
      hmArms[i].setAttribute('y1', (sy * inner).toFixed(2));
      hmArms[i].setAttribute('x2', (sx * outer).toFixed(2));
      hmArms[i].setAttribute('y2', (sy * outer).toFixed(2));
    }

    const tNorm = hmState.timer / hmState.duration;
    if (tNorm >= 1) {
      hmState.active = false;
      hitmarkerEl.style.opacity = '0';
    } else if (tNorm > 0.62) {
      const fade = 1 - (tNorm - 0.62) / 0.38;
      hitmarkerEl.style.opacity = (fade * fade).toFixed(3);
    } else {
      hitmarkerEl.style.opacity = '1';
    }
  }

  function showKillBanner(html, isArmorBreak, isStunned = false, hitBars = null) {
    if (!CONFIG.impact.showKillFeed || !killBannerEl) return;
    const isHit = Array.isArray(hitBars);
    const barsHtml = isHit ? hitBars.map(b =>
      `<div class="hd-hp-track"><div class="hd-hp-fill ${b.cls}" style="width:${b.pct.toFixed(1)}%"></div></div>`
    ).join('') : '';
    killBannerEl.innerHTML = isHit ? `<div>${html}</div>${barsHtml}` : html;
    killBannerEl.classList.toggle('armor-break', !!isArmorBreak);
    killBannerEl.classList.toggle('stunned', !!isStunned);
    killBannerEl.classList.toggle('hit-mode', isHit);
    killBannerEl.style.transition = 'none';
    killBannerEl.style.opacity = '1';
    killBannerEl.style.transform = 'translate(-50%, 6px)';
    void killBannerEl.offsetWidth;
    killBannerEl.style.transition = 'transform .16s cubic-bezier(.16,1,.3,1), opacity .22s ease-out';
    killBannerEl.style.transform = 'translate(-50%, 0)';
    clearTimeout(killBannerTimer);
    killBannerTimer = setTimeout(() => {
      killBannerEl.style.opacity = '0';
    }, isHit ? 1600 : 900);
  }

  function triggerKillPulse(punchFov) {
    if (!CONFIG.impact.killPulseEnabled) return;
    const pulse = THREE.MathUtils.clamp(CONFIG.impact.killFovPulse ?? 0.45, 0, 1.5);
    punchFov(pulse);
    killVignetteAlpha = 0.55;
  }
  const impactEl = document.getElementById('impact');
  const centerCrossEl = document.getElementById('center-cross');
  const stanceEl = document.getElementById('stance');
  const aimstateEl = document.getElementById('aimstate');
  const hintEl = document.getElementById('hint');
  const toastEl = document.getElementById('toast');
  const approachDebugEl = document.getElementById('debug-approach');

  let toastTimer = 0;

  function showToast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1400);
  }

  return {
    approachDebugEl, showToast, showKillBanner, showHitmarker, triggerKillPulse,
    impactEl, hintEl, updateHitmarker, crosshairEl, centerCrossEl, stanceEl,
    aimstateEl, updateTargetFlash
  };
}
