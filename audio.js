import * as THREE from 'three';
import { CONFIG } from './config.js';

export function initAudio(world, ragdoll) {
  /* =====================================================================
     6. 音效（干湿分离 5.56mm 步枪开火 + 低频胸腔冲击 + 42ms 单复音枪机 Foley）
     ===================================================================== */
  const SHOT_DRY_URL = 'audio/m4_556_dry.wav';
  const SHOT_TAIL_URL = 'audio/m4_556_tail.wav';
  // ==== SECTION: 音频资源、声部与开火/命中/弹着音效 ====
  const BOLT_FOLEY_URLS = [
    'audio/m4_bolt_fast_01.wav',
    'audio/m4_bolt_fast_02.wav'
  ];
  const HK416_1M_URLS = [
    'audio/hk416_1m_01.wav',
    'audio/hk416_1m_02.wav',
    'audio/hk416_1m_03.wav'
  ];
  const HK416_ONGUN_URLS = [
    'audio/hk416_ongun_01.wav',
    'audio/hk416_ongun_02.wav',
    'audio/hk416_ongun_03.wav'
  ];
  const SHELL_DROP_URLS = [
    'audio/m4_shell_drop_01.wav',
    'audio/m4_shell_drop_02.wav',
    'audio/m4_shell_drop_03.wav'
  ];
  const IMPACT_METAL_URLS = [
    'audio/impact_metal_01.wav',
    'audio/impact_metal_02.wav',
    'audio/impact_metal_03.wav',
    'audio/impact_metal_04.wav'
  ];
  const IMPACT_CONCRETE_URLS = [
    'audio/impact_concrete_01.wav',
    'audio/impact_concrete_02.wav',
    'audio/impact_concrete_03.wav'
  ];
  const HIT_BODY_URLS = [
    'audio/hit_body_01.wav',
    'audio/hit_body_02.wav'
  ];
  const HIT_HEAD_URLS = [
    'audio/hit_head_01.wav',
    'audio/hit_head_02.wav'
  ];
  const HIT_ARMOR_URLS = [
    'audio/hit_armor_01.wav',
    'audio/hit_armor_02.wav'
  ];
  const HIT_ARMOR_BREAK_URL = 'audio/hit_armor_break.wav';
  const HIT_KILL_URL = 'audio/hit_kill.wav';
  // 跳过各采样的前置静音段，保留约 2-4ms 自然起振
  const IMPACT_START_OFFSETS = {
    'audio/impact_metal_01.wav': 0.0,
    'audio/impact_metal_02.wav': 0.0,
    'audio/impact_metal_03.wav': 0.0,
    'audio/impact_metal_04.wav': 0.0,
    'audio/impact_concrete_01.wav': 0.002,
    'audio/impact_concrete_02.wav': 0.0,
    'audio/impact_concrete_03.wav': 0.013
  };
  const ALL_AUDIO_URLS = [
    SHOT_DRY_URL,
    SHOT_TAIL_URL,
    ...BOLT_FOLEY_URLS,
    ...HK416_1M_URLS,
    ...HK416_ONGUN_URLS,
    ...SHELL_DROP_URLS,
    ...IMPACT_METAL_URLS,
    ...IMPACT_CONCRETE_URLS,
    ...HIT_BODY_URLS,
    ...HIT_HEAD_URLS,
    ...HIT_ARMOR_URLS,
    HIT_ARMOR_BREAK_URL,
    HIT_KILL_URL
  ];
  const SHOT_START_OFFSET = 0.006; // 跳过 Snake 5.56 前 6ms 前置底噪
  const BOLT_CYCLE_DELAY = 0.014;  // 击发后 14ms 触发快枪机瞬态

  let audioCtx = null;
  let masterGain = null;
  let shotBusGain = null;
  let hitSaturatorCurve = null;
  let noiseBuffer = null;
  const rawAudioCache = new Map();
  const decodedAudioCache = new Map();
  const pendingDecodes = new Set();
  const activeDryVoices = [];
  const activeTailVoices = [];
  const activeShellDropVoices = [];
  let activeBoltVoice = null;
  let mainVariantCursor = 0;
  let boltVariantCursor = 0;
  let shellDropVariantCursor = 0;
  let metalImpactVariantCursor = 0;
  let concreteImpactVariantCursor = 0;
  let hitBodyCursor = 0;
  let hitHeadCursor = 0;
  let hitArmorCursor = 0;

  const _shellCamPos = new THREE.Vector3();
  const _shellCamRight = new THREE.Vector3();
  const _shellToPos = new THREE.Vector3();
  const _shellAudioQuat = new THREE.Quaternion();
  const _listenerPos = new THREE.Vector3();
  const _listenerForward = new THREE.Vector3();
  const _listenerUp = new THREE.Vector3();
  const _listenerQuat = new THREE.Quaternion();

  function updateAudioListener() {
    if (!audioCtx || !audioCtx.listener) return;
    const listener = audioCtx.listener;
    // 先刷新相机完整世界矩阵，避免转身/平移后延迟一帧导致声像偏移或反向
    world.yawObject.updateMatrixWorld(true);
    const e = world.camera.matrixWorld.elements;
    _listenerPos.set(e[12], e[13], e[14]);
    _listenerForward.set(-e[8], -e[9], -e[10]).normalize();
    _listenerUp.set(e[4], e[5], e[6]).normalize();

    if (listener.positionX) {
      // 直接写入 .value，避免每帧 setValueAtTime 堆积自动化事件队列造成相位滞后
      listener.positionX.value = _listenerPos.x;
      listener.positionY.value = _listenerPos.y;
      listener.positionZ.value = _listenerPos.z;
      listener.forwardX.value = _listenerForward.x;
      listener.forwardY.value = _listenerForward.y;
      listener.forwardZ.value = _listenerForward.z;
      listener.upX.value = _listenerUp.x;
      listener.upY.value = _listenerUp.y;
      listener.upZ.value = _listenerUp.z;
    } else if (listener.setPosition) {
      listener.setPosition(_listenerPos.x, _listenerPos.y, _listenerPos.z);
      listener.setOrientation(
        _listenerForward.x, _listenerForward.y, _listenerForward.z,
        _listenerUp.x, _listenerUp.y, _listenerUp.z
      );
    }
  }

  // 创建锚定在 3D 命中点的空间音频节点（HRTF + 距离衰减 + 空气高频吸收）
  function createWorldPanner(worldPos, distance, startAt) {
    const input = audioCtx.createGain();
    input.gain.value = 1;

    // 随距离模拟空气高频吸收
    const airLpf = audioCtx.createBiquadFilter();
    airLpf.type = 'lowpass';
    const airCut = THREE.MathUtils.clamp(18000 / (1 + Math.max(0, distance) * 0.045), 3400, 18000);
    airLpf.frequency.value = airCut;

    const panner = audioCtx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 3.5;
    panner.maxDistance = 120;
    panner.rolloffFactor = 1.1;
    panner.channelCount = 1;
    panner.channelCountMode = 'explicit';

    const px = worldPos ? worldPos.x : 0;
    const py = worldPos ? worldPos.y : 1.5;
    const pz = worldPos ? worldPos.z : -10;
    // 必须立即写入命中点坐标（不可延迟到 startAt），防止 k-rate 量子边界在起音瞬间仍处于默认 (0,0,0) 导致左右声像反向
    if (panner.positionX) {
      panner.positionX.value = px;
      panner.positionY.value = py;
      panner.positionZ.value = pz;
    } else if (panner.setPosition) {
      panner.setPosition(px, py, pz);
    }

    input.connect(airLpf);
    airLpf.connect(panner);
    panner.connect(masterGain);

    return {
      input,
      dispose() {
        try { input.disconnect(); } catch (_) { /* ignore */ }
        try { airLpf.disconnect(); } catch (_) { /* ignore */ }
        try { panner.disconnect(); } catch (_) { /* ignore */ }
      }
    };
  }

  function decodeAudioAsset(url) {
    if (!audioCtx || decodedAudioCache.has(url) || pendingDecodes.has(url)) return;
    const raw = rawAudioCache.get(url);
    if (!raw) return;
    pendingDecodes.add(url);
    audioCtx.decodeAudioData(raw.slice(0))
      .then((buf) => {
        decodedAudioCache.set(url, buf);
        pendingDecodes.delete(url);
      })
      .catch(() => {
        pendingDecodes.delete(url);
      });
  }

  function decodeAllAudioAssets() {
    for (const url of ALL_AUDIO_URLS) decodeAudioAsset(url);
  }

  // 页面启动时非阻塞预取 5.56mm 步枪开火与枪机 Foley 采样，首次锁鼠标后立即解码
  for (const url of ALL_AUDIO_URLS) {
    fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((ab) => {
        if (!ab) return;
        rawAudioCache.set(url, ab);
        decodeAudioAsset(url);
      })
      .catch(() => { /* 静默回退到程序化合成 */ });
  }

  function initAudio() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended') audioCtx.resume();
      decodeAllAudioAssets();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      audioCtx = new AC();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.5;
      const comp = audioCtx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;
      masterGain.connect(comp);
      comp.connect(audioCtx.destination);

      shotBusGain = audioCtx.createGain();
      shotBusGain.gain.value = 1.0;
      shotBusGain.connect(masterGain);

      hitSaturatorCurve = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        const x = (i * 2) / 255 - 1;
        hitSaturatorCurve[i] = Math.tanh(x * 2.4);
      }

      const len = Math.floor(audioCtx.sampleRate * 0.25);
      noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      decodeAllAudioAssets();
    } catch (e) {
      audioCtx = null;
    }
  }

  function playFallbackShot(vol) {
    if (!noiseBuffer) return;
    const t = audioCtx.currentTime;

    // 低频冲击
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(40, t + 0.06);
    g.gain.setValueAtTime(0.9 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.0015, t + 0.13);
    osc.connect(g);
    g.connect(shotBusGain);
    osc.start(t);
    osc.stop(t + 0.15);

    // 高频脆响
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;
    const bp = audioCtx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1200;
    bp.Q.value = 1.2;
    const ng = audioCtx.createGain();
    ng.gain.setValueAtTime(0.55 * vol, t);
    ng.gain.exponentialRampToValueAtTime(0.0015, t + 0.09);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(shotBusGain);
    src.start(t);
    src.stop(t + 0.1);
  }

  function playShotSubPunch(t, vol) {
    const a = CONFIG.audio;
    if (!a.subPunchEnabled) return;
    const layerVol = Math.max(0, Math.min(2, a.subPunchVolume ?? 1));
    if (layerVol <= 0) return;

    const startAt = t + Math.max(0, (a.subPunchDelayMs ?? 0) / 1000);
    // 紧致低频胸腔冲击层：补足实录户外枪声 <120Hz 能量，90ms 内收干净保证 800+ RPM 不浑浊
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, startAt);
    osc.frequency.exponentialRampToValueAtTime(44, startAt + 0.042);

    const lpf = audioCtx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(180, startAt);

    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.001, startAt);
    g.gain.linearRampToValueAtTime(0.56 * vol * layerVol, startAt + 0.002);
    g.gain.exponentialRampToValueAtTime(0.001, startAt + 0.09);

    osc.connect(lpf);
    lpf.connect(g);
    g.connect(shotBusGain);
    osc.start(startAt);
    osc.stop(startAt + 0.1);
  }

  function playBoltFoley(t, vol) {
    const a = CONFIG.audio;
    if (!a.boltFoleyEnabled) return;
    const layerVol = Math.max(0, Math.min(2, a.boltFoleyVolume ?? 1));
    if (layerVol <= 0) return;

    const isSonniss = a.soundPack === 'sonniss_hk416';
    const urls = isSonniss ? HK416_ONGUN_URLS : BOLT_FOLEY_URLS;
    const ready = urls
      .map((u) => decodedAudioCache.get(u))
      .filter(Boolean);
    if (!ready.length) return;

    const buf = ready[boltVariantCursor % ready.length];
    boltVariantCursor = (boltVariantCursor + 1) % ready.length;

    const delayS = Math.max(0, (a.boltFoleyDelayMs ?? (BOLT_CYCLE_DELAY * 1000)) / 1000);
    const startAt = t + delayS;

    // 严格单复音（Monophonic Voice Steal）：下一发到来时 6ms 内截断上一发残余机械声
    if (activeBoltVoice && activeBoltVoice.endAt > startAt) {
      try {
        activeBoltVoice.gainNode.gain.cancelScheduledValues(startAt);
        activeBoltVoice.gainNode.gain.setTargetAtTime(0.0001, startAt, 0.002);
        activeBoltVoice.src.stop(startAt + 0.008);
      } catch (_) { /* ignore already stopped */ }
      activeBoltVoice = null;
    }

    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const rate = 1 + (Math.random() * 2 - 1) * 0.04;
    src.playbackRate.setValueAtTime(rate, startAt);

    // 滤除低频避免与胸腔冲击层打架，保持枪机金属撞击清脆清晰
    const hpf = audioCtx.createBiquadFilter();
    hpf.type = 'highpass';
    hpf.frequency.setValueAtTime(isSonniss ? 300 : 420, startAt);

    const g = audioCtx.createGain();
    const jitter = 1 + (Math.random() * 2 - 1) * 0.06;
    const baseBoltGain = isSonniss ? 0.62 : 0.52;
    g.gain.setValueAtTime(baseBoltGain * vol * layerVol * jitter, startAt);

    src.connect(hpf);
    hpf.connect(g);
    if (audioCtx.createStereoPanner) {
      const panner = audioCtx.createStereoPanner();
      panner.pan.setValueAtTime(0.14, startAt);
      g.connect(panner);
      panner.connect(shotBusGain);
    } else {
      g.connect(shotBusGain);
    }
    src.start(startAt);

    const voice = { src, gainNode: g, endAt: startAt + buf.duration / rate };
    activeBoltVoice = voice;
    src.onended = () => {
      if (activeBoltVoice === voice) activeBoltVoice = null;
    };
  }

  function playShellDropSound(impactSpeed = 2.5, worldPos = null) {
    if (!audioCtx || !masterGain) return;
    const a = CONFIG.audio;
    if (!a.shotEnabled) return;
    const vol = Math.max(0, Math.min(2, a.shotVolume ?? 1));
    if (vol <= 0) return;

    const t = audioCtx.currentTime;
    const impactScale = THREE.MathUtils.clamp(impactSpeed / 3.2, 0.35, 1.15);
    let panVal = 0.28 + (Math.random() - 0.5) * 0.20;
    if (worldPos) {
      world.camera.getWorldPosition(_shellCamPos);
      world.camera.getWorldQuaternion(_shellAudioQuat);
      _shellCamRight.set(1, 0, 0).applyQuaternion(_shellAudioQuat);
      _shellToPos.subVectors(worldPos, _shellCamPos);
      if (_shellToPos.lengthSq() > 1e-6) {
        _shellToPos.normalize();
        panVal = THREE.MathUtils.clamp(_shellToPos.dot(_shellCamRight) * 0.85, -0.85, 0.85);
      }
    }
    const ready = SHELL_DROP_URLS
      .map((u) => decodedAudioCache.get(u))
      .filter(Boolean);

    if (!ready.length) {
      // 采样尚未解码完成时的轻量金属碰地回退
      const oscA = audioCtx.createOscillator();
      const oscB = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      oscA.type = 'sine';
      oscB.type = 'sine';
      oscA.frequency.setValueAtTime(4200 + Math.random() * 500, t);
      oscB.frequency.setValueAtTime(6700 + Math.random() * 700, t);
      g.gain.setValueAtTime(0.08 * vol * impactScale, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.035);
      oscA.connect(g);
      oscB.connect(g);
      if (audioCtx.createStereoPanner) {
        const p = audioCtx.createStereoPanner();
        p.pan.setValueAtTime(panVal, t);
        g.connect(p);
        p.connect(masterGain);
      } else {
        g.connect(masterGain);
      }
      oscA.start(t);
      oscB.start(t);
      oscA.stop(t + 0.04);
      oscB.stop(t + 0.04);
      return;
    }

    // 限制最大并发 6 个弹壳落地声部，超出时平滑截断最早声部
    while (activeShellDropVoices.length >= 6) {
      const oldest = activeShellDropVoices.shift();
      try {
        oldest.gainNode.gain.cancelScheduledValues(t);
        oldest.gainNode.gain.setTargetAtTime(0.0001, t, 0.004);
        oldest.src.stop(t + 0.015);
      } catch (_) { /* ignore already stopped */ }
    }

    const buf = ready[shellDropVariantCursor % ready.length];
    shellDropVariantCursor = (shellDropVariantCursor + 1) % ready.length;

    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    // 轻微提速至 1.08-1.22x，让 7.62 实录更贴近轻量 5.56mm 黄铜弹壳清脆音色
    const rate = 1.08 + Math.random() * 0.14;
    src.playbackRate.setValueAtTime(rate, t);

    const hpf = audioCtx.createBiquadFilter();
    hpf.type = 'highpass';
    hpf.frequency.setValueAtTime(650, t);

    const g = audioCtx.createGain();
    const gainPeak = (0.26 + Math.random() * 0.08) * vol * impactScale;
    g.gain.setValueAtTime(gainPeak, t);

    src.connect(hpf);
    hpf.connect(g);
    if (audioCtx.createStereoPanner) {
      const panner = audioCtx.createStereoPanner();
      panner.pan.setValueAtTime(panVal, t);
      g.connect(panner);
      panner.connect(masterGain);
    } else {
      g.connect(masterGain);
    }

    const voice = { src, gainNode: g };
    activeShellDropVoices.push(voice);
    src.onended = () => {
      const idx = activeShellDropVoices.indexOf(voice);
      if (idx !== -1) activeShellDropVoices.splice(idx, 1);
    };
    src.start(t);
  }

  function playShotTail(t, vol, rate) {
    const a = CONFIG.audio;
    if (!a.tailEnabled) return;
    const layerVol = Math.max(0, Math.min(2, a.tailVolume ?? 1));
    if (layerVol <= 0) return;

    const tailBuf = decodedAudioCache.get(SHOT_TAIL_URL);
    if (!tailBuf) return;

    const startAt = t + Math.max(0, (a.tailDelayMs ?? 0) / 1000);
    // 尾音动态避让（Tail Ducking）：连发压低并收掉前序尾音，单点/停火末发完整释放 1.91s 自然回音
    for (let i = activeTailVoices.length - 1; i >= 0; i--) {
      const prev = activeTailVoices[i];
      if (prev.endAt <= startAt) {
        activeTailVoices.splice(i, 1);
        continue;
      }
      prev.duckCount++;
      try {
        prev.gainNode.gain.cancelScheduledValues(startAt);
        if (prev.duckCount === 1) {
          prev.gainNode.gain.setTargetAtTime(prev.baseGain * 0.12, startAt, 0.018);
        } else {
          prev.gainNode.gain.setTargetAtTime(0.0001, startAt, 0.018);
          prev.src.stop(startAt + 0.08);
          activeTailVoices.splice(i, 1);
        }
      } catch (_) { /* ignore already stopped */ }
    }

    const src = audioCtx.createBufferSource();
    src.buffer = tailBuf;
    src.playbackRate.setValueAtTime(rate, startAt);

    const g = audioCtx.createGain();
    const baseGain = 1.35 * vol * layerVol;
    g.gain.setValueAtTime(baseGain, startAt);

    src.connect(g);
    g.connect(shotBusGain);
    const offset = Math.min(SHOT_START_OFFSET, Math.max(0, tailBuf.duration - 0.05));
    src.start(startAt, offset);

    const voice = {
      src,
      gainNode: g,
      baseGain,
      duckCount: 0,
      endAt: startAt + (tailBuf.duration - offset) / rate
    };
    activeTailVoices.push(voice);
    src.onended = () => {
      const idx = activeTailVoices.indexOf(voice);
      if (idx !== -1) activeTailVoices.splice(idx, 1);
    };
  }

  function playShotSound() {
    if (!audioCtx || !masterGain) return;
    const a = CONFIG.audio;
    if (!a.shotEnabled) return;
    const vol = Math.max(0, Math.min(1, a.shotVolume ?? 1));
    if (vol <= 0) return;

    const t = audioCtx.currentTime;
    const rate = 1 + (Math.random() * 2 - 1) * 0.02;
    const mainLayerVol = Math.max(0, Math.min(2, a.mainShotVolume ?? 1));
    if (a.mainShotEnabled && mainLayerVol > 0) {
      const isSonniss = a.soundPack === 'sonniss_hk416';
      let dryBuf = null;
      if (isSonniss) {
        const ready = HK416_1M_URLS.map((u) => decodedAudioCache.get(u)).filter(Boolean);
        if (ready.length) {
          dryBuf = ready[mainVariantCursor % ready.length];
          mainVariantCursor = (mainVariantCursor + 1) % ready.length;
        }
      } else {
        dryBuf = decodedAudioCache.get(SHOT_DRY_URL);
      }
      if (!dryBuf) {
        playFallbackShot(vol * mainLayerVol);
      } else {
        const startAt = t + Math.max(0, (a.mainShotDelayMs ?? 0) / 1000);
        // 连发时平滑收掉前序干声尾段（45ms），保证 800-1080 RPM 每发颗粒清晰不堆叠浑浊
        for (let i = activeDryVoices.length - 1; i >= 0; i--) {
          const prev = activeDryVoices[i];
          if (prev.endAt <= startAt) {
            activeDryVoices.splice(i, 1);
            continue;
          }
          try {
            prev.gainNode.gain.cancelScheduledValues(startAt);
            prev.gainNode.gain.setTargetAtTime(0.0001, startAt, 0.015);
            prev.src.stop(startAt + 0.055);
          } catch (_) { /* ignore already stopped */ }
          activeDryVoices.splice(i, 1);
        }

        const src = audioCtx.createBufferSource();
        src.buffer = dryBuf;
        src.playbackRate.setValueAtTime(rate, startAt);

        // 低频架式均衡：增强 165Hz 以下枪膛厚重感，设为 0 可 A/B 对比无 EQ 原声
        const lowShelf = audioCtx.createBiquadFilter();
        lowShelf.type = 'lowshelf';
        lowShelf.frequency.setValueAtTime(165, startAt);
        lowShelf.gain.setValueAtTime(Math.max(0, Math.min(12, a.mainShotLowShelfDb ?? 5.5)), startAt);

        const g = audioCtx.createGain();
        const gainJitter = 1 + (Math.random() * 2 - 1) * 0.04;
        const baseDryGain = isSonniss ? 1.15 : 1.35;
        g.gain.setValueAtTime(baseDryGain * vol * mainLayerVol * gainJitter, startAt);

        src.connect(lowShelf);
        lowShelf.connect(g);
        g.connect(shotBusGain);
        const offset = isSonniss ? 0 : Math.min(SHOT_START_OFFSET, Math.max(0, dryBuf.duration - 0.05));
        src.start(startAt, offset);

        const voice = {
          src,
          gainNode: g,
          endAt: startAt + (dryBuf.duration - offset) / rate
        };
        activeDryVoices.push(voice);
        src.onended = () => {
          const idx = activeDryVoices.indexOf(voice);
          if (idx !== -1) activeDryVoices.splice(idx, 1);
        };
      }
    }

    // 独立自然尾音（连发动态避让）+ 低频胸腔冲击 + 42ms 单复音快枪机 Foley
    playShotTail(t, vol, rate);
    playShotSubPunch(t, vol);
    playBoltFoley(t, vol);
  }

  function playTone(freq, dur, level, type = 'sine') {
    if (!audioCtx) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + dur + 0.01);
  }

  const _impactCamPos = new THREE.Vector3();
  const _impactCamQuat = new THREE.Quaternion();
  const _impactCamRight = new THREE.Vector3();
  const _impactToPos = new THREE.Vector3();
  let hitComboCount = 0;
  let lastTargetHitTime = -999;
  const activeSurfaceImpactVoices = [];
  const MAX_SURFACE_IMPACT_VOICES = 8;
  let lastMetalImpactTime = -999;
  let metalBurstCount = 0;
  let activeHitVoiceGains = [];

  function duckShotBus() {
    if (!audioCtx || !shotBusGain || !CONFIG.audio.hitDuckingEnabled) return;
    const depth = THREE.MathUtils.clamp(CONFIG.audio.hitDuckingAmount ?? 0.3, 0, 0.6);
    if (depth <= 0.005) return;
    const t = audioCtx.currentTime;
    const targetGain = Math.max(0.3, 1.0 - depth);
    shotBusGain.gain.cancelScheduledValues(t);
    shotBusGain.gain.setValueAtTime(shotBusGain.gain.value, t);
    shotBusGain.gain.linearRampToValueAtTime(targetGain, t + 0.003);
    shotBusGain.gain.exponentialRampToValueAtTime(1.0, t + 0.052);
  }

  function chokePreviousHitVoice(t) {
    for (let i = activeHitVoiceGains.length - 1; i >= 0; i--) {
      const g = activeHitVoiceGains[i];
      try {
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
        g.gain.linearRampToValueAtTime(0.0001, t + 0.006);
      } catch (_) {}
    }
    activeHitVoiceGains.length = 0;
  }

  const ARMOR_GRADE_PROFILES = {
    1: { rate: 1.16, lpf: 9500, bpf: 2100, thudStart: 280, thudEnd: 115, tickFreq: 1920 },
    2: { rate: 1.00, lpf: 6200, bpf: 1550, thudStart: 230, thudEnd: 90, tickFreq: 1620 },
    3: { rate: 0.82, lpf: 3000, bpf: 1150, thudStart: 185, thudEnd: 72, tickFreq: 1340 }
  };

  function pickDecodedHitBuffer(urls, cursorKey) {
    const ready = urls.map((u) => decodedAudioCache.get(u)).filter(Boolean);
    if (!ready.length) return null;
    let idx = 0;
    if (cursorKey === 'body') {
      idx = hitBodyCursor % ready.length;
      hitBodyCursor = (hitBodyCursor + 1) % ready.length;
    } else if (cursorKey === 'head') {
      idx = hitHeadCursor % ready.length;
      hitHeadCursor = (hitHeadCursor + 1) % ready.length;
    } else if (cursorKey === 'armor') {
      idx = hitArmorCursor % ready.length;
      hitArmorCursor = (hitArmorCursor + 1) % ready.length;
    }
    return ready[idx];
  }

  function playHitBufferLayer(buf, startAt, opts) {
    if (!buf || !audioCtx) return;
    const { rate = 1, gain = 1, hpfFreq = 0, lpfFreq = 0, saturate = false, dest = masterGain } = opts || {};
    if (gain <= 0.0001 || !dest) return;
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.setValueAtTime(rate, startAt);

    let tail = src;
    if (hpfFreq > 0) {
      const hpf = audioCtx.createBiquadFilter();
      hpf.type = 'highpass';
      hpf.frequency.setValueAtTime(hpfFreq, startAt);
      tail.connect(hpf);
      tail = hpf;
    }
    if (lpfFreq > 0) {
      const lpf = audioCtx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(lpfFreq, startAt);
      tail.connect(lpf);
      tail = lpf;
    }
    if (saturate && hitSaturatorCurve) {
      const ws = audioCtx.createWaveShaper();
      ws.curve = hitSaturatorCurve;
      tail.connect(ws);
      tail = ws;
    }
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(gain, startAt);
    tail.connect(g);
    g.connect(dest);
    src.start(startAt);
  }

  function playHitNoiseBurst(startAt, opts) {
    if (!noiseBuffer || !audioCtx) return;
    const { filterType = 'bandpass', freq = 2400, q = 1.6, gain = 0.25, dur = 0.022, saturate = false, dest = masterGain } = opts || {};
    if (gain <= 0.0001 || !dest) return;
    const nSrc = audioCtx.createBufferSource();
    nSrc.buffer = noiseBuffer;
    const flt = audioCtx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(freq, startAt);
    if (filterType === 'bandpass') flt.Q.setValueAtTime(q, startAt);
    let tail = flt;
    if (saturate && hitSaturatorCurve) {
      const ws = audioCtx.createWaveShaper();
      ws.curve = hitSaturatorCurve;
      tail.connect(ws);
      tail = ws;
    }
    const ng = audioCtx.createGain();
    ng.gain.setValueAtTime(gain, startAt);
    ng.gain.exponentialRampToValueAtTime(0.001, startAt + dur);
    nSrc.connect(flt);
    tail.connect(ng);
    ng.connect(dest);
    nSrc.start(startAt);
    nSrc.stop(startAt + dur + 0.008);
  }

  function playHitSweepTone(startAt, opts) {
    if (!audioCtx) return;
    const { type = 'triangle', fStart = 300, fEnd = 100, sweepDur = 0.025, gain = 0.2, dur = 0.03, dest = masterGain } = opts || {};
    if (gain <= 0.0001 || !dest) return;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fStart, startAt);
    if (fEnd > 0 && fEnd !== fStart) {
      osc.frequency.exponentialRampToValueAtTime(fEnd, startAt + sweepDur);
    }
    g.gain.setValueAtTime(gain, startAt);
    g.gain.exponentialRampToValueAtTime(0.0008, startAt + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(startAt);
    osc.stop(startAt + dur + 0.008);
  }

  function playHitSound(opts) {
    if (!audioCtx || !masterGain) return;
    const o = typeof opts === 'boolean' ? { isHead: opts } : (opts || {});
    const isHead = !!o.isHead;
    const isArmor = !!o.isArmor;
    const armorLv = THREE.MathUtils.clamp(o.armorLevel ?? o.armorLv ?? (isArmor ? 2 : 0), 0, 3);
    const isArmorBreak = !!o.isArmorBreak;
    const isKill = !!o.isKill;
    const justStunned = !!o.justStunned && !isKill;

    const a = CONFIG.audio;
    const t = audioCtx.currentTime;

    if (t - lastTargetHitTime <= 0.65) {
      hitComboCount = Math.min(8, hitComboCount + 1);
    } else {
      hitComboCount = 0;
    }
    lastTargetHitTime = t;

    const comboMult = a.hitComboPitch ? (1 + hitComboCount * 0.025) : 1;
    const upperComboRate = 1 + (comboMult - 1) * 0.65;
    const jitter = 1 + (Math.random() * 2 - 1) * 0.025;

    duckShotBus();
    chokePreviousHitVoice(t);

    // 1. 主命中声部（连发快速截断，防高射速混叠）
    const createMainBus = () => {
      const bus = audioCtx.createGain();
      bus.gain.setValueAtTime(1.0, t);
      bus.connect(masterGain);
      activeHitVoiceGains.push(bus);
      return bus;
    };

    if (isHead) {
      if (a.headshotEnabled) {
        const vol = Math.max(0, Math.min(1.5, a.headshotVolume ?? 1));
        if (vol > 0) {
          const bus = createMainBus();
          const headBuf = pickDecodedHitBuffer(HIT_HEAD_URLS, 'head');
          if (headBuf) {
            playHitBufferLayer(headBuf, t, {
              rate: jitter * upperComboRate,
              gain: 0.72 * vol,
              hpfFreq: 260,
              saturate: true,
              dest: bus
            });
          }
          // 脆裂瞬态 + 阻尼高频点状共鸣（随连中升调，低频肉感底托保持原音高）
          playHitNoiseBurst(t, {
            freq: 3450 * comboMult * jitter,
            q: 1.65,
            gain: (headBuf ? 0.22 : 0.36) * vol,
            dur: 0.022,
            saturate: true,
            dest: bus
          });
          playHitSweepTone(t, {
            type: 'sine',
            fStart: 2150 * comboMult * jitter,
            fEnd: 1620 * comboMult,
            sweepDur: 0.045,
            gain: (headBuf ? 0.15 : 0.24) * vol,
            dur: 0.055,
            dest: bus
          });
          playHitSweepTone(t, {
            type: 'triangle',
            fStart: 460 * jitter,
            fEnd: 155,
            sweepDur: 0.024,
            gain: 0.22 * vol,
            dur: 0.028,
            dest: bus
          });

          // 有甲爆头：叠加紧致头盔/护甲脆击瞬态（保留护甲信息）
          if (isArmor && a.armorSoundEnabled) {
            const avol = Math.max(0, Math.min(1.5, a.armorSoundVolume ?? 0.9));
            if (avol > 0) {
              const prof = ARMOR_GRADE_PROFILES[armorLv || 2];
              const armorBuf = pickDecodedHitBuffer(HIT_ARMOR_URLS, 'armor');
              if (armorBuf) {
                playHitBufferLayer(armorBuf, t, {
                  rate: prof.rate * jitter * upperComboRate,
                  gain: 0.44 * avol,
                  hpfFreq: 900,
                  lpfFreq: prof.lpf,
                  dest: bus
                });
              } else {
                playHitNoiseBurst(t, {
                  freq: prof.bpf * jitter,
                  q: 2.3,
                  gain: 0.20 * avol,
                  dur: 0.018,
                  dest: bus
                });
              }
            }
          }
        }
      }
    } else if (isArmor) {
      if (a.armorSoundEnabled) {
        const vol = Math.max(0, Math.min(1.5, a.armorSoundVolume ?? 0.9));
        if (vol > 0) {
          const bus = createMainBus();
          const prof = ARMOR_GRADE_PROFILES[armorLv || 2];
          const armorBuf = pickDecodedHitBuffer(HIT_ARMOR_URLS, 'armor');
          if (armorBuf) {
            playHitBufferLayer(armorBuf, t, {
              rate: prof.rate * jitter,
              gain: 0.74 * vol,
              hpfFreq: 110,
              lpfFreq: prof.lpf,
              saturate: true,
              dest: bus
            });
          } else {
            playHitNoiseBurst(t, {
              freq: prof.bpf * jitter,
              q: 2.2,
              gain: 0.28 * vol,
              dur: 0.020,
              saturate: true,
              dest: bus
            });
          }
          // 分级板体冲击（低频不随连中上漂）+ 上端确认音头（随连中递增）
          playHitSweepTone(t, {
            type: 'triangle',
            fStart: prof.thudStart * jitter,
            fEnd: prof.thudEnd,
            sweepDur: 0.024,
            gain: (armorBuf ? 0.18 : 0.26) * vol,
            dur: 0.028,
            dest: bus
          });
          playHitSweepTone(t, {
            type: 'sine',
            fStart: prof.tickFreq * comboMult * jitter,
            fEnd: prof.tickFreq * comboMult * 0.85,
            sweepDur: 0.018,
            gain: (armorBuf ? 0.12 : 0.19) * vol,
            dur: 0.022,
            dest: bus
          });
        }
      }
    } else if (a.hitEnabled) {
      const vol = Math.max(0, Math.min(1.5, a.hitVolume ?? 0.85));
      if (vol > 0) {
        const bus = createMainBus();
        const bodyBuf = pickDecodedHitBuffer(HIT_BODY_URLS, 'body');
        if (bodyBuf) {
          playHitBufferLayer(bodyBuf, t, {
            rate: jitter,
            gain: 0.78 * vol,
            hpfFreq: 75,
            saturate: true,
            dest: bus
          });
        } else {
          playHitNoiseBurst(t, {
            freq: 2250 * jitter,
            q: 1.6,
            gain: 0.30 * vol,
            dur: 0.018,
            saturate: true,
            dest: bus
          });
        }
        // 紧致肉感底托（固定音高）+ 低存在感中高频确认点（随连中递增）
        playHitSweepTone(t, {
          type: 'triangle',
          fStart: 290 * jitter,
          fEnd: 105,
          sweepDur: 0.022,
          gain: (bodyBuf ? 0.18 : 0.26) * vol,
          dur: 0.026,
          dest: bus
        });
        playHitSweepTone(t, {
          type: 'sine',
          fStart: 1850 * comboMult * jitter,
          fEnd: 1520 * comboMult,
          sweepDur: 0.016,
          gain: (bodyBuf ? 0.11 : 0.16) * vol,
          dur: 0.020,
          dest: bus
        });
      }
    }

    // 2. 破甲独立碎裂音（错峰 15ms，不被连发截断）
    if (isArmorBreak && a.armorSoundEnabled) {
      const avol = Math.max(0, Math.min(1.5, a.armorSoundVolume ?? 0.9));
      if (avol > 0) {
        const bt = t + 0.015;
        const breakBuf = decodedAudioCache.get(HIT_ARMOR_BREAK_URL);
        if (breakBuf) {
          playHitBufferLayer(breakBuf, bt, {
            rate: jitter,
            gain: 0.72 * avol,
            hpfFreq: 420,
            saturate: true,
            dest: masterGain
          });
          playHitSweepTone(bt, {
            type: 'triangle',
            fStart: 420 * jitter,
            fEnd: 140,
            sweepDur: 0.024,
            gain: 0.20 * avol,
            dur: 0.028,
            dest: masterGain
          });
        } else {
          const delays = [0, 0.018, 0.036];
          const freqs = [3200, 4800, 6600];
          for (let i = 0; i < 3; i++) {
            playHitNoiseBurst(bt + delays[i], {
              freq: freqs[i] * jitter,
              q: 1.4,
              gain: 0.28 * avol * (1 - i * 0.18),
              dur: 0.055,
              saturate: true,
              dest: masterGain
            });
          }
        }
      }
    }

    // 3. 击杀确认句号音（错峰 16ms，紧凑低频落槌 + 干脆质感收尾，不被连发截断）
    if (isKill && a.killConfirmEnabled) {
      const kvol = Math.max(0, Math.min(1.5, a.killConfirmVolume ?? 0.95));
      if (kvol > 0) {
        const kt = t + 0.016;
        const killBuf = decodedAudioCache.get(HIT_KILL_URL);
        if (killBuf) {
          playHitBufferLayer(killBuf, kt, {
            rate: 1.04 * jitter,
            gain: 0.56 * kvol,
            hpfFreq: 180,
            saturate: true,
            dest: masterGain
          });
        } else {
          playHitNoiseBurst(kt, {
            freq: 2900 * jitter,
            q: 1.8,
            gain: 0.22 * kvol,
            dur: 0.024,
            saturate: true,
            dest: masterGain
          });
        }
        playHitSweepTone(kt, {
          type: 'sine',
          fStart: 95,
          fEnd: 38,
          sweepDur: 0.082,
          gain: 0.34 * kvol,
          dur: 0.090,
          dest: masterGain
        });
        playHitSweepTone(kt, {
          type: 'sine',
          fStart: 2550 * jitter,
          fEnd: 1580,
          sweepDur: 0.016,
          gain: 0.14 * kvol,
          dur: 0.020,
          dest: masterGain
        });
      }
    }

    // 4. 假人击晕失衡音（错峰 18ms，击杀时被覆盖；低沉暗哑闷击，无高亮收尾）
    if (justStunned && a.stunSoundEnabled) {
      const svol = Math.max(0, Math.min(1.5, a.stunSoundVolume ?? 0.85));
      if (svol > 0) {
        const st = t + 0.018;
        playHitSweepTone(st, {
          type: 'triangle',
          fStart: 215 * jitter,
          fEnd: 72,
          sweepDur: 0.095,
          gain: 0.34 * svol,
          dur: 0.110,
          dest: masterGain
        });
        playHitNoiseBurst(st, {
          filterType: 'lowpass',
          freq: 550,
          gain: 0.26 * svol,
          dur: 0.068,
          dest: masterGain
        });
      }
    }
  }

  function playTargetFallSound(worldPos) {
    if (!audioCtx || !masterGain || !CONFIG.audio.surfaceImpactEnabled) return;
    const vol = Math.max(0, Math.min(2, CONFIG.audio.surfaceImpactVolume ?? 1)) * 0.35;
    if (vol <= 0.01) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.085);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.105);
  }

  function resolveImpactAudioKind(ud, surface) {
    if (ud && ud.isDummy) {
      const lv = ragdoll.getDummyArmorLevel(ud.blockId, ud.dummyEntry);
      if (lv >= 3 && ud.hitZone === 'head') return 'armorHelmet';
      if (lv > 0) return 'armorPlate';
      return 'flesh';
    }
    if (surface === 'target' || surface === 'targetHead') return 'steel';
    return 'concrete';
  }

  function retireSurfaceVoice(voice, now, fadeSec = 0.012) {
    if (!voice || voice.retired) return;
    voice.retired = true;
    if (voice.timerId) {
      clearTimeout(voice.timerId);
      voice.timerId = null;
    }
    const idx = activeSurfaceImpactVoices.indexOf(voice);
    if (idx !== -1) activeSurfaceImpactVoices.splice(idx, 1);

    try {
      const g = voice.voiceGain.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value), now);
      g.exponentialRampToValueAtTime(0.0001, now + fadeSec);
    } catch (_) {}

    const stopAt = now + fadeSec + 0.015;
    for (const n of voice.stopNodes) {
      try { n.stop(stopAt); } catch (_) {}
    }
    setTimeout(() => {
      try { voice.voiceGain.disconnect(); } catch (_) {}
      voice.spatial.dispose();
    }, Math.round((fadeSec + 0.03) * 1000));
  }

  function duckPreviousMetalVoices(now) {
    for (const v of activeSurfaceImpactVoices) {
      if (!v.isMetal || v.retired) continue;
      try {
        const g = v.voiceGain.gain;
        const cur = Math.max(0.0001, g.value);
        g.cancelScheduledValues(now);
        g.setValueAtTime(cur, now);
        g.exponentialRampToValueAtTime(Math.max(0.0001, cur * 0.55), now + 0.035);
      } catch (_) {}
    }
  }

  function pickReadyImpactSample(urlList, isMetal) {
    const readyUrls = urlList.filter((u) => decodedAudioCache.has(u));
    if (!readyUrls.length) return null;
    let chosenUrl;
    if (isMetal) {
      chosenUrl = readyUrls[metalImpactVariantCursor % readyUrls.length];
      metalImpactVariantCursor = (metalImpactVariantCursor + 1) % readyUrls.length;
    } else {
      chosenUrl = readyUrls[concreteImpactVariantCursor % readyUrls.length];
      concreteImpactVariantCursor = (concreteImpactVariantCursor + 1) % readyUrls.length;
    }
    return { url: chosenUrl, idx: urlList.indexOf(chosenUrl), buf: decodedAudioCache.get(chosenUrl) };
  }

  function spawnNoiseBandpass(dest, startAt, freq, q, gainPeak, dur, stopNodes) {
    if (!noiseBuffer || gainPeak <= 0.0001) return;
    const nSrc = audioCtx.createBufferSource();
    nSrc.buffer = noiseBuffer;
    const bp = audioCtx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq, startAt);
    bp.Q.setValueAtTime(q, startAt);
    const ng = audioCtx.createGain();
    ng.gain.setValueAtTime(gainPeak, startAt);
    ng.gain.exponentialRampToValueAtTime(0.0008, startAt + dur);
    nSrc.connect(bp);
    bp.connect(ng);
    ng.connect(dest);
    nSrc.start(startAt);
    nSrc.stop(startAt + dur + 0.01);
    stopNodes.push(nSrc);
  }

  function spawnModalResonators(dest, startAt, freqs, gains, decays, jitter, stopNodes) {
    for (let i = 0; i < freqs.length; i++) {
      if (gains[i] <= 0.0001) continue;
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'sine';
      const modeJitter = 1 + (Math.random() * 2 - 1) * jitter;
      osc.frequency.setValueAtTime(freqs[i] * modeJitter, startAt);
      g.gain.setValueAtTime(gains[i], startAt);
      g.gain.exponentialRampToValueAtTime(0.0004, startAt + decays[i]);
      osc.connect(g);
      g.connect(dest);
      osc.start(startAt);
      osc.stop(startAt + decays[i] + 0.015);
      stopNodes.push(osc);
    }
  }

  function playSurfaceImpactSound(surface, worldPos, distance = 10, opts = {}) {
    if (!audioCtx || !masterGain) return;
    const a = CONFIG.audio;
    if (!a.surfaceImpactEnabled) return;
    const vol = Math.max(0, Math.min(2, a.surfaceImpactVolume ?? 0.85));
    if (vol <= 0) return;

    updateAudioListener();

    const t = audioCtx.currentTime;
    const distDelay = a.impactDistanceDelay ? THREE.MathUtils.clamp(distance / 343, 0, 0.18) : 0;
    const startAt = t + distDelay;
    const kind = (opts && opts.audioKind)
      || ((surface === 'target' || surface === 'targetHead') ? 'steel' : 'concrete');
    const isRicochet = !!(opts && opts.isRicochet);
    const isMetalKind = kind === 'steel' || kind === 'armorHelmet';

    let matVol;
    if (kind === 'steel') {
      matVol = THREE.MathUtils.clamp(a.impactMetalVolume ?? 1.0, 0, 2);
    } else if (kind === 'armorHelmet' || kind === 'armorPlate') {
      matVol = THREE.MathUtils.clamp(a.impactArmorPlateVolume ?? 1.0, 0, 2);
    } else {
      matVol = THREE.MathUtils.clamp(a.impactConcreteVolume ?? 1.0, 0, 2);
    }
    if (matVol <= 0) return;

    while (activeSurfaceImpactVoices.length >= MAX_SURFACE_IMPACT_VOICES) {
      retireSurfaceVoice(activeSurfaceImpactVoices[0], t, 0.012);
    }

    let burstT = 0;
    if (isMetalKind) {
      if (startAt - lastMetalImpactTime <= 0.22) {
        metalBurstCount = Math.min(6, metalBurstCount + 1);
      } else {
        metalBurstCount = 0;
      }
      lastMetalImpactTime = startAt;
      burstT = metalBurstCount / 6;
      if (metalBurstCount > 0) duckPreviousMetalVoices(startAt);
    }

    // 在 3D 命中点创建空间声源节点（不在玩家位置播放）
    const spatial = createWorldPanner(worldPos, distance, startAt);
    const voiceGain = audioCtx.createGain();
    voiceGain.gain.setValueAtTime(1.0, startAt);

    // 钢靶与重甲头盔在 2.6kHz 做温和陷波，错位避让 2D playHitSound 确认频段
    let busInput = voiceGain;
    if (isMetalKind) {
      const notch = audioCtx.createBiquadFilter();
      notch.type = 'peaking';
      notch.frequency.setValueAtTime(2600, startAt);
      notch.Q.setValueAtTime(1.4, startAt);
      notch.gain.setValueAtTime(-3.0, startAt);
      notch.connect(voiceGain);
      busInput = notch;
    }
    voiceGain.connect(spatial.input);

    const stopNodes = [];
    const voice = {
      voiceGain,
      spatial,
      stopNodes,
      isMetal: isMetalKind,
      retired: false,
      timerId: null
    };
    activeSurfaceImpactVoices.push(voice);

    let maxStopAt = startAt + 0.18;
    const jitter = 1 + (Math.random() * 2 - 1) * 0.04;
    const ricochetTrim = isRicochet ? 0.58 : 1.0;

    if (kind === 'steel') {
      const ringAmt = THREE.MathUtils.clamp(a.impactMetalRing ?? 0.65, 0, 2);
      const pick = pickReadyImpactSample(IMPACT_METAL_URLS, true);
      if (pick) {
        const sampleVol = THREE.MathUtils.clamp(a[`impactMetalVol${pick.idx + 1}`] ?? 1.0, 0, 2);
        const offset = IMPACT_START_OFFSETS[pick.url] ?? 0;
        const src = audioCtx.createBufferSource();
        src.buffer = pick.buf;
        const rate = 0.96 + Math.random() * 0.09;
        src.playbackRate.setValueAtTime(rate, startAt);

        const sg = audioCtx.createGain();
        const baseLvl = vol * matVol * sampleVol * 1.45 * ricochetTrim;
        sg.gain.setValueAtTime(baseLvl, startAt);
        if (metalBurstCount >= 2 && baseLvl > 0.001) {
          sg.gain.setValueAtTime(baseLvl, startAt + 0.14);
          sg.gain.exponentialRampToValueAtTime(Math.max(0.0005, baseLvl * 0.08), startAt + 0.34);
        }
        src.connect(sg);
        sg.connect(busInput);
        const playDur = Math.max(0.05, (pick.buf.duration - offset) / rate);
        src.start(startAt, offset);
        stopNodes.push(src);
        maxStopAt = Math.max(maxStopAt, startAt + playDur);
      }

      // 超音速铅弹撞钢高频拍击瞬态
      const slapLevel = (pick ? 0.24 : 0.42) * vol * matVol * (0.45 + 0.55 * ringAmt);
      spawnNoiseBandpass(busInput, startAt, 5200 * jitter, 1.6, slapLevel, 0.017, stopNodes);

      // 紧致非谐波 AR500 钢板共振模态（连发时动态收紧衰减）
      const ringDecay = 0.26 - 0.15 * burstT;
      const effRing = pick ? ringAmt : Math.max(0.7, ringAmt);
      if (effRing > 0) {
        const scale = vol * matVol * effRing * ricochetTrim;
        spawnModalResonators(
          busInput,
          startAt,
          [1180, 1890, 3120],
          [0.13 * scale, 0.10 * scale, 0.055 * scale],
          [ringDecay, ringDecay * 0.78, ringDecay * 0.58],
          0.035,
          stopNodes
        );
        maxStopAt = Math.max(maxStopAt, startAt + ringDecay + 0.02);
      }
    } else if (kind === 'armorHelmet') {
      const pick = pickReadyImpactSample(IMPACT_METAL_URLS, true);
      if (pick) {
        const offset = IMPACT_START_OFFSETS[pick.url] ?? 0;
        const src = audioCtx.createBufferSource();
        src.buffer = pick.buf;
        const rate = 1.28 + Math.random() * 0.10;
        src.playbackRate.setValueAtTime(rate, startAt);

        const hp = audioCtx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(520, startAt);

        const hg = audioCtx.createGain();
        const baseLvl = Math.max(0.0005, vol * matVol * 1.35 * ricochetTrim);
        hg.gain.setValueAtTime(baseLvl, startAt);
        hg.gain.setValueAtTime(baseLvl, startAt + 0.055);
        hg.gain.exponentialRampToValueAtTime(0.0005, startAt + 0.24);

        src.connect(hp);
        hp.connect(hg);
        hg.connect(busInput);
        src.start(startAt, offset);
        src.stop(startAt + 0.26);
        stopNodes.push(src);
        maxStopAt = Math.max(maxStopAt, startAt + 0.26);
      }

      const scale = vol * matVol * ricochetTrim;
      spawnNoiseBandpass(busInput, startAt, 4600 * jitter, 1.9, 0.24 * scale, 0.015, stopNodes);
      spawnModalResonators(
        busInput,
        startAt,
        [1920, 3260],
        [0.14 * scale, 0.095 * scale],
        [0.14, 0.095],
        0.03,
        stopNodes
      );
    } else if (kind === 'armorPlate') {
      const scale = vol * matVol * ricochetTrim;
      // 1. 陶瓷/凯夫拉插板低中频闷击
      const thud = audioCtx.createOscillator();
      const thudG = audioCtx.createGain();
      thud.type = 'triangle';
      thud.frequency.setValueAtTime(210 * jitter, startAt);
      thud.frequency.exponentialRampToValueAtTime(72 * jitter, startAt + 0.052);
      thudG.gain.setValueAtTime(0.42 * scale, startAt);
      thudG.gain.exponentialRampToValueAtTime(0.0008, startAt + 0.06);
      thud.connect(thudG);
      thudG.connect(busInput);
      thud.start(startAt);
      thud.stop(startAt + 0.07);
      stopNodes.push(thud);

      // 2. 硬板吸能拍击 + 极短微裂纹瞬态（无金属铃声）
      spawnNoiseBandpass(busInput, startAt, 1350 * jitter, 1.5, 0.36 * scale, 0.026, stopNodes);
      spawnNoiseBandpass(busInput, startAt, 3200 * jitter, 2.0, 0.18 * scale, 0.014, stopNodes);
      maxStopAt = Math.max(maxStopAt, startAt + 0.085);
    } else {
      const pick = pickReadyImpactSample(IMPACT_CONCRETE_URLS, false);
      if (pick) {
        const sampleVol = THREE.MathUtils.clamp(a[`impactConcreteVol${pick.idx + 1}`] ?? 1.0, 0, 2);
        const offset = IMPACT_START_OFFSETS[pick.url] ?? 0;
        const src = audioCtx.createBufferSource();
        src.buffer = pick.buf;
        const rate = 0.94 + Math.random() * 0.12;
        src.playbackRate.setValueAtTime(rate, startAt);

        const gain = audioCtx.createGain();
        gain.gain.setValueAtTime(vol * matVol * sampleVol * 1.35, startAt);
        src.connect(gain);
        gain.connect(busInput);

        const playDur = Math.max(0.05, (pick.buf.duration - offset) / rate);
        src.start(startAt, offset);
        stopNodes.push(src);
        maxStopAt = startAt + playDur;
      } else {
        spawnNoiseBandpass(busInput, startAt, 1500 * jitter, 1.4, 0.35 * vol, 0.04, stopNodes);
      }
    }

    const releaseMs = Math.max(40, (maxStopAt - audioCtx.currentTime) * 1000 + 60);
    voice.timerId = setTimeout(() => {
      voice.timerId = null;
      if (voice.retired) return;
      voice.retired = true;
      const idx = activeSurfaceImpactVoices.indexOf(voice);
      if (idx !== -1) activeSurfaceImpactVoices.splice(idx, 1);
      try { voiceGain.disconnect(); } catch (_) {}
      spatial.dispose();
    }, releaseMs);
  }

  function playRicochetSound(worldPos, distance = 10, opts = {}) {
    if (!audioCtx || !masterGain) return;
    const a = CONFIG.audio;
    if (!a.surfaceImpactEnabled) return;
    const vol = Math.max(0, Math.min(2, a.surfaceImpactVolume ?? 0.85));
    if (vol <= 0) return;

    const ricVol = THREE.MathUtils.clamp(a.ricochetVolume ?? 1.0, 0, 2);
    if (ricVol <= 0) return;

    updateAudioListener();

    const t = audioCtx.currentTime;
    const distDelay = a.impactDistanceDelay ? THREE.MathUtils.clamp(distance / 343, 0, 0.18) : 0;
    const startAt = t + distDelay;
    const gainScale = vol * ricVol * 1.4;
    const isMetal = !!(opts && opts.isMetal);

    const spatial = createWorldPanner(worldPos, distance, startAt);
    const bus = spatial.input;

    const jitter = 0.9 + Math.random() * 0.22;
    const dur = (isMetal ? 0.24 : 0.26) + Math.random() * 0.1;

    // 1. 擦碰瞬态（金属表面更锐利高频）
    if (noiseBuffer) {
      const nSrc = audioCtx.createBufferSource();
      nSrc.buffer = noiseBuffer;
      const bp = audioCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((isMetal ? 4800 : 3600) * jitter, startAt);
      bp.Q.setValueAtTime(isMetal ? 3.8 : 3.2, startAt);
      const ng = audioCtx.createGain();
      ng.gain.setValueAtTime((isMetal ? 0.31 : 0.24) * gainScale, startAt);
      ng.gain.exponentialRampToValueAtTime(0.001, startAt + (isMetal ? 0.026 : 0.032));
      nSrc.connect(bp);
      bp.connect(ng);
      ng.connect(bus);
      nSrc.start(startAt);
      nSrc.stop(startAt + 0.04);
    }

    // 2. 标志性跳弹啸叫（高频下扫 + 弹头翻滚颤音）
    const startFreq = ((isMetal ? 3400 : 2700) + Math.random() * (isMetal ? 1100 : 900)) * jitter;
    const endFreq = ((isMetal ? 900 : 680) + Math.random() * (isMetal ? 450 : 340)) * jitter;

    const whine = audioCtx.createOscillator();
    const whine2 = audioCtx.createOscillator();
    const lfo = audioCtx.createOscillator();
    const lfoGain = audioCtx.createGain();
    const bp = audioCtx.createBiquadFilter();
    const wg = audioCtx.createGain();

    whine.type = 'sawtooth';
    whine.frequency.setValueAtTime(startFreq, startAt);
    whine.frequency.exponentialRampToValueAtTime(endFreq, startAt + dur);

    whine2.type = 'sine';
    whine2.frequency.setValueAtTime(startFreq * (isMetal ? 1.56 : 1.48), startAt);
    whine2.frequency.exponentialRampToValueAtTime(endFreq * 1.25, startAt + dur * 0.85);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime((isMetal ? 34 : 28) + Math.random() * 14, startAt);
    lfoGain.gain.setValueAtTime(isMetal ? 115 : 95, startAt);
    lfo.connect(lfoGain);
    lfoGain.connect(whine.frequency);

    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(startFreq * 0.95, startAt);
    bp.frequency.exponentialRampToValueAtTime(endFreq * 1.1, startAt + dur);
    bp.Q.setValueAtTime(isMetal ? 5.2 : 4.5, startAt);

    wg.gain.setValueAtTime(0.001, startAt);
    wg.gain.linearRampToValueAtTime((isMetal ? 0.25 : 0.22) * gainScale, startAt + 0.01);
    wg.gain.exponentialRampToValueAtTime(0.0005, startAt + dur);

    whine.connect(bp);
    whine2.connect(bp);
    bp.connect(wg);
    wg.connect(bus);

    whine.start(startAt);
    whine2.start(startAt);
    lfo.start(startAt);
    whine.stop(startAt + dur + 0.02);
    whine2.stop(startAt + dur + 0.02);
    lfo.stop(startAt + dur + 0.02);

    // 3. 高频清脆反弹泛音
    const ping = audioCtx.createOscillator();
    const pg = audioCtx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime((isMetal ? 5600 : 4600) * jitter, startAt);
    ping.frequency.exponentialRampToValueAtTime((isMetal ? 2300 : 1750) * jitter, startAt + 0.13);
    pg.gain.setValueAtTime((isMetal ? 0.16 : 0.11) * gainScale, startAt);
    pg.gain.exponentialRampToValueAtTime(0.0005, startAt + 0.14);
    ping.connect(pg);
    pg.connect(bus);
    ping.start(startAt);
    ping.stop(startAt + 0.15);

    setTimeout(() => {
      spatial.dispose();
    }, Math.max(40, (startAt + dur - audioCtx.currentTime) * 1000 + 60));
  }

  return {
    resolveImpactAudioKind, playSurfaceImpactSound, playRicochetSound, playHitSound,
    initAudio, playShotSound, playTargetFallSound, updateAudioListener,
    playShellDropSound
  };
}
