export function createSquadMap(canvas, brain) {
  const ctx = canvas.getContext('2d');
  const mapW = 260;
  const scale = mapW / brain.W;
  const mapH = Math.round(brain.H * scale);
  canvas.width = mapW;
  canvas.height = mapH;

  // Low-cover stipple pattern
  const patCanvas = document.createElement('canvas');
  patCanvas.width = 6;
  patCanvas.height = 6;
  const pctx = patCanvas.getContext('2d');
  pctx.fillStyle = '#334d66';
  pctx.fillRect(0, 0, 6, 6);
  pctx.fillStyle = 'rgba(148, 210, 255, 0.55)';
  pctx.beginPath();
  pctx.arc(1.5, 1.5, 0.9, 0, Math.PI * 2);
  pctx.arc(4.5, 4.5, 0.9, 0, Math.PI * 2);
  pctx.fill();
  const lowCoverPattern = ctx.createPattern(patCanvas, 'repeat');

  function draw(aiMs = 0) {
    ctx.fillStyle = '#0a141e';
    ctx.fillRect(0, 0, mapW, mapH);

    // Obstacles (walls, high covers, low dotted covers)
    for (const o of brain.obstacles) {
      const rx = o.x * scale;
      const ry = o.y * scale;
      const rw = Math.max(1, o.w * scale);
      const rh = Math.max(1, o.h * scale);
      if (o.kind === 'wall') {
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(rx, ry, rw, rh);
      } else if (o.isHigh === false || (o.height != null && o.height < 2)) {
        ctx.fillStyle = lowCoverPattern || '#4b6178';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
        ctx.lineWidth = 0.8;
        ctx.setLineDash([2, 2]);
        ctx.strokeRect(rx + 0.4, ry + 0.4, Math.max(0.5, rw - 0.8), Math.max(0.5, rh - 0.8));
        ctx.restore();
      } else {
        ctx.fillStyle = '#243244';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
        ctx.lineWidth = 0.9;
        ctx.strokeRect(rx + 0.4, ry + 0.4, Math.max(0.5, rw - 0.8), Math.max(0.5, rh - 0.8));
      }
    }

    // Frontiers
    const wm = brain.worldModel;
    if (wm && wm.frontiers) {
      ctx.fillStyle = '#f97316';
      for (const f of wm.frontiers) {
        const fx = (f.aimX ?? f.x) * scale;
        const fy = (f.aimY ?? f.y) * scale;
        ctx.beginPath();
        ctx.arc(fx, fy, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // World belief crosshair
    if (wm && wm.belief) {
      const bx = wm.belief.x * scale;
      const by = wm.belief.y * scale;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(bx - 5, by); ctx.lineTo(bx + 5, by);
      ctx.moveTo(bx, by - 5); ctx.lineTo(bx, by + 5);
      ctx.stroke();
    }

    // Player
    const p = brain.player;
    if (p) {
      const px = p.x * scale;
      const py = p.y * scale;
      const pCrouch = p.stance === 'crouch' || (p.crouch ?? 0) > 0.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(p.aimAngle) * (pCrouch ? 9 : 12), py + Math.sin(p.aimAngle) * (pCrouch ? 9 : 12));
      ctx.stroke();
      if (pCrouch) {
        ctx.save();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.arc(px, py, 4.8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, pCrouch ? 2.8 : 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Squad soldiers
    ctx.font = 'bold 9px ui-monospace, monospace';
    ctx.textAlign = 'center';
    for (const e of brain.squad) {
      const ex = e.x * scale;
      const ey = e.y * scale;
      if (!e.alive) {
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(ex - 3.5, ey - 3.5); ctx.lineTo(ex + 3.5, ey + 3.5);
        ctx.moveTo(ex + 3.5, ey - 3.5); ctx.lineTo(ex - 3.5, ey + 3.5);
        ctx.stroke();
        continue;
      }
      const isCrouch = e.stance === 'crouch' || (e.crouch ?? 0) > 0.65;
      const isKneel = e.stance === 'kneel';
      const col = brain.stateColor(e.jamTimer > 0 ? 'JAMMED' : e.task.type);
      // Draw per-unit peripheral & focus vision cones (reflects helmet/visor FOV narrowing)
      const pHalf = e.periphHalfRad ?? brain.PERIPH_HALF_RAD;
      const fHalf = e.focusHalfRad ?? brain.FOCUS_HALF_RAD;
      const headAng = e.headAngle ?? e.aimAngle;
      ctx.save();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.arc(ex, ey, 34, headAng - pHalf, headAng + pHalf);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.arc(ex, ey, 44, headAng - fHalf, headAng + fHalf);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex + Math.cos(e.aimAngle) * (isCrouch ? 12 : isKneel ? 14 : 16), ey + Math.sin(e.aimAngle) * (isCrouch ? 12 : isKneel ? 14 : 16));
      ctx.stroke();
      if (isCrouch || isKneel) {
        ctx.save();
        ctx.strokeStyle = isKneel ? '#fbbf24' : '#38bdf8';
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.arc(ex, ey, 5.4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(ex, ey, isCrouch ? 3.2 : isKneel ? 3.7 : 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      const stTag = isCrouch ? '·蹲' : isKneel ? '·跪' : '';
      ctx.fillText(`${e.id}${stTag}`, ex, ey - 6);
    }

    // AI timing
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 10px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`AI ${aiMs.toFixed(2)} ms`, 6, 13);
  }

  return {
    get visible() { return !canvas.hidden; },
    toggle() { canvas.hidden = !canvas.hidden; },
    draw
  };
}
