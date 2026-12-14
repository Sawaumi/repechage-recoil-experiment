import * as THREE from 'three';
import { CONFIG } from './config.js';

/* =====================================================================
   5. 计时弹簧（临界阻尼，解析解）
   ===================================================================== */
// ω 由计时反解：临界阻尼下 t = T 时已到位约 99.3%（ω·T = 7），
// 上升和回归分别使用各自的计时，保证在计时内播完且不振荡、不积分发散。
const SPRING_SETTLE = 7.0;

class TimedSpring {
  constructor() {
    this.value = 0;
    this.velocity = 0;
    this.target = 0;
    this.rest = 0;       // 回归目标（底值）
    this.phase = 0;      // 0 = 静止, 1 = 上升, 2 = 回归
    this.t = 0;
    this.x0 = 0;
    this.v0 = 0;
  }
  kick(target, rest = 0) {
    this.x0 = this.value;
    this.v0 = this.velocity;
    this.target = target;
    this.rest = rest;
    this.phase = 1;
    this.t = 0;
  }
  update(dt, attackMs, returnMs) {
    if (this.phase === 0) return this.value;

    const attack = attackMs ?? CONFIG.viewmodel.kickTime;
    const release = returnMs ?? CONFIG.viewmodel.returnTime;
    const duration = (this.phase === 1 ? attack : release) / 1000;
    const omega = SPRING_SETTLE / Math.max(0.02, duration);
    this.t += dt;

    // 临界阻尼解析解：x(t) = target + (A + Bt)e^(-ωt)
    const a = this.x0 - this.target;
    const b = this.v0 + omega * a;
    const e = Math.exp(-omega * this.t);
    this.value = this.target + (a + b * this.t) * e;
    this.velocity = (b - omega * (a + b * this.t)) * e;

    if (this.t >= duration) {
      if (this.phase === 1) {
        this.phase = 2;
        this.x0 = this.value;
        this.v0 = this.velocity;
        this.target = this.rest;
        this.t = 0;
      } else {
        this.phase = 0;
        this.value = this.rest;
        this.velocity = 0;
      }
    }
    return this.value;
  }
}

// Viewmodel 六轴使用可叠加包络：每一发追加一条独立包络，总值为所有活动包络之和。
// 开火时，所有仍活动的旧包络会被重绘：从当前位置出发，在「新包络时长 × ratio」
// 的时间点回到 0；旧包络此后的斜率立即作废。
class StackedTimedSpring {
  constructor() {
    this.value = 0;
    this.velocity = 0;
    this.target = 0;
    this.envelopes = [];
  }

  _valueAt(env, attack, release) {
    if (env.retarget) {
      const end = Math.max(0.001, env.retarget.end);
      if (env.t >= end) return 0;
      const omega = SPRING_SETTLE / end;
      const a = env.retarget.x0;
      const b = omega * a;
      return (a + b * env.t) * Math.exp(-omega * env.t);
    }
    if (env.t < attack) {
      const omega = SPRING_SETTLE / attack;
      const e = Math.exp(-omega * env.t);
      return env.amount * (1 - (1 + omega * env.t) * e);
    }
    const tr = env.t - attack;
    if (tr >= release) return 0;
    const omega = SPRING_SETTLE / release;
    const riseEnd = Math.exp(-SPRING_SETTLE);
    const x0 = env.amount * (1 - (1 + SPRING_SETTLE) * riseEnd);
    const v0 = env.amount * (SPRING_SETTLE * SPRING_SETTLE / attack) * riseEnd;
    const e = Math.exp(-omega * tr);
    const a = x0;
    const b = v0 + omega * a;
    return (a + b * tr) * e;
  }

  kick(amount, attackMs, returnMs, retargetEnabled = true) {
    if (!Number.isFinite(amount) || Math.abs(amount) < 1e-9) return;

    const attack = Math.max(0.001, (attackMs ?? CONFIG.viewmodel.kickTime) / 1000);
    const release = Math.max(0.001, (returnMs ?? CONFIG.viewmodel.returnTime) / 1000);

    if (!retargetEnabled) {
      let currentTotal = 0;
      for (const env of this.envelopes) {
        currentTotal += this._valueAt(env, attack, release);
      }
      this.envelopes.push({ amount, t: 0, retarget: null });
      this.value = currentTotal;
      this.target = currentTotal + amount;
      return;
    }

    const ratio = THREE.MathUtils.clamp(CONFIG.viewmodel.envelopeRetargetRatio ?? 0.5, 0, 3);
    const retargetEnd = Math.max(0.001, ratio * (attack + release));

    let currentTotal = 0;
    const next = [];
    for (const env of this.envelopes) {
      const current = this._valueAt(env, attack, release);
      currentTotal += current;
      if (Math.abs(current) < 1e-9) continue;
      next.push({
        amount: env.amount,
        t: 0,
        retarget: { x0: current, end: retargetEnd }
      });
    }
    next.push({ amount, t: 0, retarget: null });

    this.envelopes = next;
    this.value = currentTotal;
    this.target = currentTotal + amount;
  }

  update(dt, attackMs, returnMs) {
    if (this.envelopes.length === 0) {
      this.value = 0;
      this.velocity = 0;
      this.target = 0;
      return 0;
    }

    const attack = Math.max(0.001, (attackMs ?? CONFIG.viewmodel.kickTime) / 1000);
    const release = Math.max(0.001, (returnMs ?? CONFIG.viewmodel.returnTime) / 1000);
    const omegaA = SPRING_SETTLE / attack;
    const omegaR = SPRING_SETTLE / release;
    const riseEnd = Math.exp(-SPRING_SETTLE);
    let total = 0;
    let velocity = 0;

    for (let i = this.envelopes.length - 1; i >= 0; i--) {
      const env = this.envelopes[i];
      env.t += dt;
      let value;
      let v;

      if (env.retarget) {
        const end = Math.max(0.001, env.retarget.end);
        if (env.t >= end) {
          this.envelopes.splice(i, 1);
          continue;
        }
        const omega = SPRING_SETTLE / end;
        const a = env.retarget.x0;
        const b = omega * a;
        const e = Math.exp(-omega * env.t);
        value = (a + b * env.t) * e;
        v = (b - omega * (a + b * env.t)) * e;
      } else if (env.t < attack) {
        // 上升：从 0 到 amount，临界阻尼解析解
        const e = Math.exp(-omegaA * env.t);
        value = env.amount * (1 - (1 + omegaA * env.t) * e);
        v = env.amount * omegaA * omegaA * env.t * e;
      } else {
        const tr = env.t - attack;
        if (tr >= release) {
          this.envelopes.splice(i, 1);
          continue;
        }
        // 回归：接上升段末端的值与速度，自然衰减到 0
        const x0 = env.amount * (1 - (1 + SPRING_SETTLE) * riseEnd);
        const v0 = env.amount * (SPRING_SETTLE * SPRING_SETTLE / attack) * riseEnd;
        const e = Math.exp(-omegaR * tr);
        const a = x0;
        const b = v0 + omegaR * a;
        value = (a + b * tr) * e;
        v = (b - omegaR * (a + b * tr)) * e;
      }

      total += value;
      velocity += v;
    }

    this.value = total;
    this.velocity = velocity;
    this.target = total;
    return total;
  }
}

export { StackedTimedSpring, TimedSpring };
