// Canvas rendering: Palm Cove Circuit, karts, items, HUD and screens.
// Everything is drawn with vector shapes — no image files, no network.
import { CENTERLINE, SAMPLES, TRACK_HALF, TOTAL_LAPS, SHORTCUT, frameAt, pointAt } from './track.js';
import { ITEMS, standings, formatTime } from './karts.js';

const FONT = '"Arial Black","Segoe UI",Arial,sans-serif';
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(ctx, x, y, w, h, fill = 'rgba(10,18,38,0.82)') {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
  rr(ctx, x, y, w, h, 14); ctx.fillStyle = fill; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.stroke();
  ctx.restore();
}
function text(ctx, str, x, y, size, color = '#fff', align = 'left', weight = '') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 7); ctx.strokeStyle = 'rgba(8,14,30,0.75)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}

function drawGround(ctx, cam, W, H) {
  ctx.fillStyle = '#58b84c'; ctx.fillRect(0, 0, W, H);
  // Mown grass stripes in world space.
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.scale(cam.zoom, cam.zoom); ctx.translate(-cam.x, -cam.y);
  ctx.fillStyle = '#51ad45';
  for (let x = -200; x < 2600; x += 240) ctx.fillRect(x, -200, 120, 2100);
  // Lake in the infield, with a sandy rim and sparkle.
  ctx.fillStyle = '#e8d28a';
  ctx.beginPath(); ctx.ellipse(1180, 835, 300, 195, 0.15, 0, Math.PI * 2); ctx.fill();
  const lake = ctx.createRadialGradient(1100, 770, 40, 1180, 835, 320);
  lake.addColorStop(0, '#7fe3ff'); lake.addColorStop(1, '#1d8fd1');
  ctx.fillStyle = lake;
  ctx.beginPath(); ctx.ellipse(1180, 835, 278, 174, 0.15, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 5;
  for (const [lx, ly, lw] of [[1030, 780, 90], [1210, 880, 120], [1120, 730, 60], [1300, 790, 70]]) {
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.quadraticCurveTo(lx + lw / 2, ly - 14, lx + lw, ly); ctx.stroke();
  }
  ctx.restore();
}

function strokeCenterline(ctx, width, style, dash = null, offset = 0) {
  ctx.beginPath();
  for (let i = 0; i <= SAMPLES; i += 3) {
    const p = CENTERLINE[(i + offset) % SAMPLES];
    if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
  }
  ctx.closePath();
  ctx.lineWidth = width; ctx.strokeStyle = style;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.setLineDash(dash || []);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawTrack(ctx) {
  // Dirt shortcut first (under the asphalt at both mouths).
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(SHORTCUT.ax, SHORTCUT.ay); ctx.lineTo(SHORTCUT.bx, SHORTCUT.by);
  ctx.lineWidth = SHORTCUT.half * 2 + 16; ctx.strokeStyle = '#a9743f'; ctx.stroke();
  ctx.lineWidth = SHORTCUT.half * 2; ctx.strokeStyle = '#c98d54'; ctx.stroke();
  ctx.setLineDash([26, 30]); ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(90,55,25,0.65)'; ctx.stroke(); ctx.setLineDash([]);
  const sign = pointAt(255, -150);
  ctx.save(); ctx.translate(sign.x, sign.y); ctx.rotate(-0.12);
  rr(ctx, -86, -26, 172, 52, 10); ctx.fillStyle = '#7a4a21'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#fff3d6'; ctx.stroke();
  text(ctx, 'SHORTCUT →', 0, 2, 27, '#ffe9b8', 'center');
  ctx.restore();
  // Kerbs: alternating red / white blocks peeking out from under the asphalt.
  strokeCenterline(ctx, TRACK_HALF * 2 + 30, '#f4f4f4');
  strokeCenterline(ctx, TRACK_HALF * 2 + 30, '#d7263d', [46, 46]);
  // Asphalt with a subtle worn racing line.
  strokeCenterline(ctx, TRACK_HALF * 2, '#3c414d');
  strokeCenterline(ctx, TRACK_HALF * 2 - 34, '#454b59');
  strokeCenterline(ctx, 7, 'rgba(255,255,255,0.9)', [34, 40]);
  // Start / finish checker band.
  const fr = frameAt(0);
  ctx.save(); ctx.translate(fr.x, fr.y); ctx.rotate(fr.angle);
  const rows = 3, cols = 12, cw = (TRACK_HALF * 2) / cols, ch = 15;
  for (let rI = 0; rI < rows; rI++) for (let cI = 0; cI < cols; cI++) {
    ctx.fillStyle = (rI + cI) % 2 ? '#14161c' : '#ffffff';
    ctx.fillRect(-ch * rows / 2 + rI * ch, -TRACK_HALF + cI * cw, ch, cw);
  }
  ctx.restore();
}

function drawArch(ctx) {
  const fr = frameAt(0);
  ctx.save(); ctx.translate(fr.x, fr.y); ctx.rotate(fr.angle);
  for (const side of [-1, 1]) {
    const y = side * (TRACK_HALF + 26);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; rr(ctx, -16, y - 16 + 8, 40, 40, 8); ctx.fill();
    rr(ctx, -18, y - 18, 40, 40, 8); ctx.fillStyle = side < 0 ? '#d7263d' : '#1d6fd1'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.stroke();
  }
  // Banner beam across the track.
  const grad = ctx.createLinearGradient(0, -TRACK_HALF - 30, 0, TRACK_HALF + 30);
  grad.addColorStop(0, '#d7263d'); grad.addColorStop(0.5, '#ff8a3d'); grad.addColorStop(1, '#d7263d');
  rr(ctx, -30, -TRACK_HALF - 34, 60, (TRACK_HALF + 34) * 2, 14);
  ctx.fillStyle = grad; ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = '#ffffff'; ctx.stroke();
  ctx.save(); ctx.rotate(Math.PI / 2);
  text(ctx, '★ TURBO TUMBLE GP ★', 0, 2, 34, '#ffffff', 'center');
  ctx.restore();
  // Chequered flags on the pillars.
  for (const side of [-1, 1]) {
    const y = side * (TRACK_HALF + 26);
    ctx.strokeStyle = '#222'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(0, y - side * 52); ctx.stroke();
    for (let rI = 0; rI < 3; rI++) for (let cI = 0; cI < 4; cI++) {
      ctx.fillStyle = (rI + cI) % 2 ? '#14161c' : '#fff';
      ctx.fillRect(cI * 11, y - side * 52 + (side < 0 ? rI * 11 : -33 + rI * 11), 11, 11);
    }
  }
  ctx.restore();
}

function drawGrandstandAndTents(ctx, time) {
  // Grandstand south of the start straight, crowd bouncing.
  ctx.save(); ctx.translate(760, 1585); ctx.rotate(0.06);
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; rr(ctx, -330, -58, 680, 128, 16); ctx.fill();
  rr(ctx, -340, -70, 680, 128, 16); ctx.fillStyle = '#274b8f'; ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = '#fff'; ctx.stroke();
  const crowd = ['#ff5d8f', '#ffcf3f', '#3fa7ff', '#2fd67c', '#ffffff', '#ff8a3d', '#9b5cff'];
  for (let row = 0; row < 4; row++) for (let i = 0; i < 34; i++) {
    const bounce = Math.sin(time * 6 + i * 1.7 + row) * 3;
    ctx.fillStyle = crowd[(i * 3 + row * 5) % crowd.length];
    ctx.beginPath(); ctx.arc(-312 + i * 19, -44 + row * 27 + bounce, 7.5, 0, Math.PI * 2); ctx.fill();
  }
  rr(ctx, -340, -108, 680, 42, 12); ctx.fillStyle = '#d7263d'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.stroke();
  text(ctx, 'PALM COVE GRAND PRIX', 0, -86, 30, '#fff', 'center');
  ctx.restore();
  // Pit tents + flags near the line.
  for (const [tx, ty, c] of [[1080, 1560, '#ff5d8f'], [1230, 1545, '#3fa7ff'], [420, 1530, '#2fd67c']]) {
    ctx.save(); ctx.translate(tx, ty);
    ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(6, 34, 66, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; rr(ctx, -58, -6, 116, 42, 6); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-68, -4); ctx.lineTo(0, -58); ctx.lineTo(68, -4); ctx.closePath();
    ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.strokeStyle = '#333'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, -58); ctx.lineTo(0, -86); ctx.stroke();
    ctx.fillStyle = '#ffcf3f';
    ctx.beginPath(); ctx.moveTo(0, -86); ctx.lineTo(30, -78 + Math.sin(time * 7 + tx) * 3); ctx.lineTo(0, -70); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

const BILLBOARDS = [
  { index: 96, lat: -185, label: 'TURBO COLA', bg: '#d7263d' },
  { index: 300, lat: 190, label: 'ZOOM TYRES', bg: '#1d6fd1' },
  { index: 452, lat: -190, label: 'NOODLE CUP', bg: '#ff8a3d' },
  { index: 585, lat: 195, label: 'PALM HOTEL', bg: '#0c8a5f' },
];
function drawBillboards(ctx) {
  for (const b of BILLBOARDS) {
    const p = pointAt(b.index, b.lat);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle + Math.PI / 2);
    ctx.fillStyle = 'rgba(0,0,0,0.2)'; rr(ctx, -104, -30, 220, 74, 10); ctx.fill();
    rr(ctx, -110, -38, 220, 74, 10); ctx.fillStyle = b.bg; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = '#fff'; ctx.stroke();
    text(ctx, b.label, 0, 1, 34, '#fff', 'center');
    ctx.restore();
  }
}

function drawDecor(ctx, decor, cam, W, H) {
  const view = { x0: cam.x - W / cam.zoom / 2 - 90, x1: cam.x + W / cam.zoom / 2 + 90, y0: cam.y - H / cam.zoom / 2 - 90, y1: cam.y + H / cam.zoom / 2 + 90 };
  for (const d of decor) {
    if (d.x < view.x0 || d.x > view.x1 || d.y < view.y0 || d.y > view.y1) continue;
    ctx.save(); ctx.translate(d.x, d.y); ctx.scale(d.s, d.s);
    if (d.kind === 'tree') {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(9, 12, 34, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7a4a21'; ctx.fillRect(-5, -4, 10, 22);
      for (const [ox, oy, r, c] of [[0, -34, 34, '#1e7d3a'], [-24, -16, 24, '#27a34c'], [24, -16, 24, '#2fbf5a'], [0, -52, 22, '#35d166']]) {
        ctx.fillStyle = c; ctx.beginPath(); ctx.arc(ox, oy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#ff5d8f';
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-20 + i * 11, -30 + (i % 3) * 13, 4, 0, Math.PI * 2); ctx.fill(); }
    } else if (d.kind === 'pine') {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(8, 14, 26, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6b3d1a'; ctx.fillRect(-4, 0, 8, 18);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = ['#14663a', '#1a7d46', '#219653'][i];
        ctx.beginPath(); ctx.moveTo(-30 + i * 7, 4 - i * 24); ctx.lineTo(0, -34 - i * 24); ctx.lineTo(30 - i * 7, 4 - i * 24); ctx.closePath(); ctx.fill();
      }
    } else if (d.kind === 'flower') {
      const cols = ['#ff5d8f', '#ffe14d', '#ffffff', '#c792ff'];
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = cols[(i + Math.floor(d.hue * 4)) % 4];
        ctx.beginPath(); ctx.arc((i % 3 - 1) * 15, Math.floor(i / 3) * 14 - 8, 5.5, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(5, 8, 24, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9aa3ad';
      ctx.beginPath(); ctx.moveTo(-22, 8); ctx.lineTo(-10, -14); ctx.lineTo(12, -18); ctx.lineTo(24, 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c3ccd4';
      ctx.beginPath(); ctx.moveTo(-10, -14); ctx.lineTo(12, -18); ctx.lineTo(6, -2); ctx.lineTo(-12, 0); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function drawBalloons(ctx, time) {
  for (const [bx, by, c1, c2, ph] of [[620, 210, '#ff5d8f', '#ffffff', 0], [1980, 210, '#3fa7ff', '#ffcf3f', 2], [1300, 1080, '#9b5cff', '#ffffff', 4]]) {
    const x = bx + Math.sin(time * 0.14 + ph) * 55, y = by + Math.cos(time * 0.2 + ph) * 22;
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath(); ctx.ellipse(x + 70, y + 190, 52, 17, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(x, y);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? c1 : c2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 58 * Math.abs(Math.cos(i * Math.PI / 6)) + 8, 66, 0, 0, Math.PI * 2);
      ctx.globalAlpha = 0.92; ctx.fill(); ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-22, 52); ctx.lineTo(-13, 84); ctx.moveTo(22, 52); ctx.lineTo(13, 84); ctx.stroke();
    rr(ctx, -17, 84, 34, 26, 5); ctx.fillStyle = '#a9743f'; ctx.fill();
    ctx.restore();
  }
}

function drawItemBoxesAndPads(ctx, state, time) {
  for (const pad of state.boostPads) {
    ctx.save(); ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
    const pulse = 0.75 + Math.sin(time * 7) * 0.25;
    rr(ctx, -44, -40, 88, 80, 12);
    ctx.fillStyle = `rgba(20,90,200,${0.75 * pulse})`; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#9fdcff'; ctx.stroke();
    ctx.fillStyle = '#ffe14d';
    for (const ox of [-24, 2, 28]) {
      ctx.beginPath();
      ctx.moveTo(ox - 12, -26); ctx.lineTo(ox + 14, 0); ctx.lineTo(ox - 12, 26); ctx.lineTo(ox - 2, 0);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  for (const box of state.itemBoxes) {
    if (!box.active) continue;
    const bob = Math.sin(time * 4 + box.spin) * 5;
    ctx.save(); ctx.translate(box.x, box.y + bob);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(0, 30 - bob, 27, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(Math.sin(box.spin) * 0.22);
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 52);
    glow.addColorStop(0, 'rgba(255,225,77,0.75)'); glow.addColorStop(1, 'rgba(255,225,77,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.fill();
    const grad = ctx.createLinearGradient(-26, -26, 26, 26);
    grad.addColorStop(0, '#ffe14d'); grad.addColorStop(0.55, '#ff9f2e'); grad.addColorStop(1, '#ff5d8f');
    rr(ctx, -27, -27, 54, 54, 11); ctx.fillStyle = grad; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    text(ctx, '?', 0, 3, 42, '#ffffff', 'center');
    ctx.restore();
  }
  for (const hz of state.hazards) {
    ctx.save(); ctx.translate(hz.x, hz.y); ctx.rotate(hz.age * 0.4);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(2, 9, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.font = '38px "Segoe UI Emoji","Apple Color Emoji",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🍌', 0, 0);
    ctx.restore();
  }
}

function drawKart(ctx, kart, time) {
  ctx.save(); ctx.translate(kart.x, kart.y);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(5, 12, 34, 17, kart.angle, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(kart.angle);
  // Wheels
  ctx.fillStyle = '#191c22';
  for (const [wx, wy] of [[17, -19], [17, 19], [-18, -20], [-18, 20]]) {
    rr(ctx, wx - 10, wy - 6, 20, 12, 5); ctx.fill();
    ctx.fillStyle = '#dfe6ee'; ctx.beginPath(); ctx.arc(wx, wy, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#191c22';
  }
  // Body + nose + spoiler
  const grad = ctx.createLinearGradient(0, -20, 0, 20);
  grad.addColorStop(0, kart.color); grad.addColorStop(1, kart.accent);
  rr(ctx, -27, -18, 54, 36, 13); ctx.fillStyle = grad; ctx.fill();
  ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(10,14,24,0.85)'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(16, -13); ctx.lineTo(38, 0); ctx.lineTo(16, 13); ctx.closePath();
  ctx.fillStyle = kart.color; ctx.fill(); ctx.stroke();
  rr(ctx, -36, -24, 12, 48, 5); ctx.fillStyle = kart.accent; ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff'; rr(ctx, -8, -7, 30, 14, 6); ctx.fill();
  text(ctx, String(kart.slot + 1), 7, 1, 17, '#14161c', 'center');
  // Seat + driver helmet
  ctx.fillStyle = '#22262f'; rr(ctx, -22, -12, 20, 24, 8); ctx.fill();
  ctx.fillStyle = kart.helmet; ctx.beginPath(); ctx.arc(-9, 0, 12.5, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,14,24,0.8)'; ctx.stroke();
  ctx.fillStyle = kart.accent; ctx.beginPath(); ctx.arc(-9, 0, 12.5, -0.9, 0.9); ctx.lineTo(-9, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1b2a3d'; rr(ctx, -4, -8, 9, 16, 4); ctx.fill(); // visor
  ctx.restore();
  // Shield bubble + spin stars + name plate (screen-aligned)
  if (kart.shieldT > 0) {
    ctx.save(); ctx.translate(kart.x, kart.y);
    const r = 46 + Math.sin(time * 6) * 3;
    const g = ctx.createRadialGradient(-12, -14, 6, 0, 0, r);
    g.addColorStop(0, 'rgba(190,240,255,0.15)'); g.addColorStop(0.8, 'rgba(111,211,255,0.28)'); g.addColorStop(1, 'rgba(111,211,255,0.65)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(220,248,255,0.9)'; ctx.stroke();
    ctx.restore();
  }
  if (kart.spinT > 0) {
    ctx.save(); ctx.translate(kart.x, kart.y - 34);
    ctx.font = '24px "Segoe UI Emoji","Apple Color Emoji",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < 3; i++) {
      const a = time * 9 + i * (Math.PI * 2 / 3);
      ctx.fillText('⭐', Math.cos(a) * 24, Math.sin(a) * 8);
    }
    ctx.restore();
  }
  const label = kart.isPlayer ? '▼ YOU' : kart.name;
  ctx.font = `900 17px ${FONT}`;
  const w = ctx.measureText(label).width + 18;
  rr(ctx, kart.x - w / 2, kart.y - 62, w, 24, 12);
  ctx.fillStyle = kart.isPlayer ? '#ffcf3f' : 'rgba(10,18,38,0.78)'; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke();
  text(ctx, label, kart.x, kart.y - 49, 17, kart.isPlayer ? '#14161c' : '#fff', 'center');
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.save(); ctx.globalAlpha = a; ctx.translate(p.x, p.y);
    if (p.kind === 'confetti') {
      ctx.rotate(p.x * 0.05 + p.life * 7);
      ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    } else if (p.kind === 'star' || p.kind === 'spark') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = i * Math.PI / 4, rad = i % 2 ? p.size * 0.45 : p.size;
        ctx[i ? 'lineTo' : 'moveTo'](Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(0, 0, p.size * (p.kind === 'smoke' ? 1.7 - a * 0.7 : a), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function drawMinimap(ctx, state, x, y, w, h) {
  panel(ctx, x, y, w, h, 'rgba(10,30,22,0.82)');
  const sx = (v) => x + 12 + (v / 2400) * (w - 24);
  const sy = (v) => y + 10 + (v / 1700) * (h - 20);
  ctx.beginPath();
  for (let i = 0; i <= SAMPLES; i += 6) {
    const p = CENTERLINE[i % SAMPLES];
    if (i === 0) ctx.moveTo(sx(p[0]), sy(p[1])); else ctx.lineTo(sx(p[0]), sy(p[1]));
  }
  ctx.closePath();
  ctx.lineWidth = 9; ctx.strokeStyle = '#e8eef5'; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = '#3c414d'; ctx.stroke();
  const start = CENTERLINE[0];
  ctx.fillStyle = '#fff'; ctx.fillRect(sx(start[0]) - 5, sy(start[1]) - 5, 10, 10);
  ctx.fillStyle = '#14161c'; ctx.fillRect(sx(start[0]) - 5, sy(start[1]) - 5, 5, 5); ctx.fillRect(sx(start[0]), sy(start[1]), 5, 5);
  for (const k of state.karts) {
    ctx.beginPath(); ctx.arc(sx(k.x), sy(k.y), k.isPlayer ? 8 : 6, 0, Math.PI * 2);
    ctx.fillStyle = k.color; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = k.isPlayer ? '#fff' : '#14161c'; ctx.stroke();
  }
  text(ctx, 'PALM COVE', x + w / 2, y + h - 13, 14, 'rgba(255,255,255,0.85)', 'center');
}

function drawHud(ctx, state, W, H, s) {
  const p = state.player;
  // Top-left: lap / position / time
  panel(ctx, 16 * s, 14 * s, 300 * s, 118 * s);
  text(ctx, `LAP ${p.lap}/${TOTAL_LAPS}`, 34 * s, 48 * s, 44 * s, '#ffcf3f');
  text(ctx, `POS ${p.place}/8`, 34 * s, 98 * s, 34 * s, '#ffffff');
  text(ctx, formatTime(state.time), 196 * s, 98 * s, 30 * s, '#9fdcff');
  if (p.lap === TOTAL_LAPS && state.phase === 'racing') {
    text(ctx, 'FINAL LAP!', 190 * s, 48 * s, 21 * s, '#ff5d8f');
  }
  if (state.phase === 'finished') return;
  // Top-right: live standings
  const order = standings(state);
  panel(ctx, W - 236 * s, 14 * s, 220 * s, 268 * s);
  text(ctx, 'STANDINGS', W - 126 * s, 40 * s, 21 * s, '#ffcf3f', 'center');
  order.forEach((k, i) => {
    const y = 74 * s + i * 25.5 * s;
    if (k.isPlayer) { rr(ctx, W - 228 * s, y - 12 * s, 204 * s, 24 * s, 8 * s); ctx.fillStyle = 'rgba(255,207,63,0.9)'; ctx.fill(); }
    ctx.beginPath(); ctx.arc(W - 204 * s, y, 8 * s, 0, Math.PI * 2);
    ctx.fillStyle = k.color; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
    text(ctx, `${i + 1}. ${k.name}${k.finished ? ' 🏁' : ''}`, W - 188 * s, y + 1, 19 * s, k.isPlayer ? '#14161c' : '#fff');
  });
  // Bottom-left: item slot
  panel(ctx, 16 * s, H - 148 * s, 250 * s, 132 * s);
  text(ctx, 'ITEM  [SPACE]', 141 * s, H - 126 * s, 19 * s, '#9fdcff', 'center');
  if (p.item) {
    const item = ITEMS[p.item];
    rr(ctx, 66 * s, H - 112 * s, 150 * s, 74 * s, 14 * s);
    ctx.fillStyle = item.color; ctx.fill();
    ctx.lineWidth = 4 * s; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.font = `${46 * s}px "Segoe UI Emoji","Apple Color Emoji",sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(item.icon, 141 * s, H - 73 * s);
    text(ctx, item.label, 141 * s, H - 26 * s, 17 * s, '#fff', 'center');
  } else {
    rr(ctx, 66 * s, H - 112 * s, 150 * s, 74 * s, 14 * s);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill();
    ctx.setLineDash([8 * s, 7 * s]); ctx.lineWidth = 3 * s; ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.stroke(); ctx.setLineDash([]);
    text(ctx, 'grab a ? box', 141 * s, H - 74 * s, 19 * s, 'rgba(255,255,255,0.75)', 'center');
  }
  // Bottom-center: minimap
  drawMinimap(ctx, state, W / 2 - 150 * s, H - 168 * s, 300 * s, 152 * s);
  // Bottom-right: speedometer
  const cx = W - 128 * s, cy = H - 118 * s, rad = 92 * s;
  panel(ctx, W - 252 * s, H - 232 * s, 236 * s, 216 * s);
  const kmh = Math.round(Math.abs(p.speedF) * 0.42);
  const frac = Math.min(1, Math.abs(p.speedF) / 600);
  ctx.beginPath(); ctx.arc(cx, cy, rad, Math.PI * 0.78, Math.PI * 2.22);
  ctx.lineWidth = 17 * s; ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, rad, Math.PI * 0.78, Math.PI * (0.78 + 1.44 * frac));
  ctx.strokeStyle = p.boostT > 0 ? '#ff7847' : '#2fd67c'; ctx.stroke();
  const na = Math.PI * (0.78 + 1.44 * frac);
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(na) * (rad - 16 * s), cy + Math.sin(na) * (rad - 16 * s));
  ctx.lineWidth = 6 * s; ctx.strokeStyle = '#fff'; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 10 * s, 0, Math.PI * 2); ctx.fillStyle = '#ffcf3f'; ctx.fill();
  text(ctx, String(kmh), cx, cy + 42 * s, 46 * s, '#fff', 'center');
  text(ctx, p.boostT > 0 ? 'BOOST! km/h' : 'km/h', cx, cy + 76 * s, 19 * s, p.boostT > 0 ? '#ffb347' : '#9fdcff', 'center');
  if (p.drifting) {
    text(ctx, p.driftCharge > 0.45 ? 'DRIFT CHARGED — RELEASE!' : 'DRIFTING…', W / 2, H - 196 * s, 26 * s, p.driftCharge > 0.45 ? '#ffb347' : '#fff', 'center');
  } else if (p.offTrack && state.phase === 'racing') {
    text(ctx, 'OFF TRACK — SLOW!', W / 2, H - 196 * s, 26 * s, '#ff8a8a', 'center');
  } else if (p.onShortcut && state.phase === 'racing') {
    text(ctx, 'SHORTCUT!', W / 2, H - 196 * s, 26 * s, '#ffe9b8', 'center');
  }
  // Banner
  if (state.banner && state.time < state.banner.until && state.phase !== 'title') {
    const remain = state.banner.until - state.time;
    ctx.save(); ctx.globalAlpha = Math.min(1, remain / 0.35);
    panel(ctx, W / 2 - 330 * s, 118 * s, 660 * s, state.banner.sub ? 104 * s : 78 * s, 'rgba(140,16,44,0.88)');
    text(ctx, state.banner.text, W / 2, state.banner.sub ? 156 * s : 157 * s, 42 * s, '#fff', 'center');
    if (state.banner.sub) text(ctx, state.banner.sub, W / 2, 198 * s, 22 * s, '#ffe9b8', 'center');
    ctx.restore();
  }
}

function drawTitle(ctx, state, W, H, s, time) {
  ctx.fillStyle = 'rgba(6,16,34,0.34)'; ctx.fillRect(0, 0, W, H);
  const pw = 600 * s, ph = 560 * s, px = 34 * s, py = (H - ph) / 2;
  panel(ctx, px, py, pw, ph, 'rgba(10,20,46,0.92)');
  text(ctx, 'TURBO', px + pw / 2, py + 62 * s, 76 * s, '#ffcf3f', 'center');
  text(ctx, 'TUMBLE GP', px + pw / 2, py + 136 * s, 76 * s, '#ff5d8f', 'center');
  text(ctx, '🏝️ Palm Cove Circuit · 8 racers · 3 laps 🏁', px + pw / 2, py + 192 * s, 23 * s, '#9fdcff', 'center');
  const lines = [
    ['W A S D / ←↑↓→', 'drive & steer'],
    ['SHIFT / hold RIGHT MOUSE', 'drift — release for mini-boost'],
    ['SPACE / CLICK', 'use item  🚀 🍌 🫧 ⚡'],
    ['MOUSE', 'hold to accelerate, move to steer'],
    ['R restart · P pause · M mute', ''],
  ];
  lines.forEach(([key, what], i) => {
    const y = py + (238 + i * 44) * s;
    text(ctx, key, px + 36 * s, y, 23 * s, '#ffcf3f');
    if (what) text(ctx, what, px + 36 * s, y + 24 * s, 19 * s, '#e8f4ff');
  });
  const pulse = 1 + Math.sin(time * 5) * 0.03;
  ctx.save(); ctx.translate(px + pw / 2, py + ph - 58 * s); ctx.scale(pulse, pulse);
  rr(ctx, -230 * s, -34 * s, 460 * s, 68 * s, 18 * s);
  ctx.fillStyle = '#2fd67c'; ctx.fill(); ctx.lineWidth = 4 * s; ctx.strokeStyle = '#fff'; ctx.stroke();
  text(ctx, '▶ CLICK OR PRESS ENTER TO RACE', 0, 2 * s, 23 * s, '#0b2e1a', 'center');
  ctx.restore();
  text(ctx, 'grab ? boxes · hit boost pads · cut the dirt shortcut', W / 2 + 300 * s, H - 34 * s, 21 * s, '#fff', 'center');
}

function drawCountdown(ctx, state, W, H, s) {
  const n = Math.ceil(state.countdown - 0.6);
  const label = n >= 1 ? String(n) : 'GO!';
  const frac = 1 - ((state.countdown - 0.6) % 1);
  ctx.save();
  ctx.translate(W / 2, H * 0.27);
  const scale = 1 + Math.max(0, 0.35 - frac) * 1.4;
  ctx.scale(scale, scale);
  ctx.beginPath(); ctx.arc(0, 0, 70 * s, 0, Math.PI * 2);
  ctx.fillStyle = n >= 1 ? 'rgba(215,38,61,0.92)' : 'rgba(20,160,80,0.94)'; ctx.fill();
  ctx.lineWidth = 8 * s; ctx.strokeStyle = '#fff'; ctx.stroke();
  text(ctx, label, 0, 6 * s, (n >= 1 ? 92 : 64) * s, '#fff', 'center');
  ctx.restore();
  // Start lights
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.arc(W / 2 + (i - 1) * 76 * s, H * 0.27 - 108 * s, 25 * s, 0, Math.PI * 2);
    ctx.fillStyle = n >= 1 && i >= 3 - n ? '#ff3b30' : n < 1 ? '#2fd67c' : 'rgba(255,255,255,0.25)';
    ctx.fill(); ctx.lineWidth = 4 * s; ctx.strokeStyle = '#14161c'; ctx.stroke();
  }
}

function drawResults(ctx, state, W, H, s) {
  const p = state.player;
  ctx.fillStyle = 'rgba(6,16,34,0.45)'; ctx.fillRect(0, 0, W, H);
  const pw = 640 * s, ph = 590 * s, px = W / 2 - pw / 2, py = (H - ph) / 2;
  panel(ctx, px, py, pw, ph, 'rgba(10,20,46,0.94)');
  const medal = p.place === 1 ? '🏆 YOU WIN!' : p.place === 2 ? '🥈 2ND PLACE!' : p.place === 3 ? '🥉 3RD PLACE!' : `🏁 ${p.place}TH PLACE`;
  text(ctx, medal, W / 2, py + 58 * s, 58 * s, p.place === 1 ? '#ffcf3f' : '#fff', 'center');
  text(ctx, `Palm Cove Circuit · ${TOTAL_LAPS} laps · your time ${formatTime(p.finishTime || state.time)}`, W / 2, py + 108 * s, 22 * s, '#9fdcff', 'center');
  (state.results || standings(state)).forEach((r, i) => {
    const y = py + (152 + i * 44) * s;
    if (r.isPlayer) { rr(ctx, px + 30 * s, y - 20 * s, pw - 60 * s, 40 * s, 12 * s); ctx.fillStyle = '#ffcf3f'; ctx.fill(); }
    ctx.beginPath(); ctx.arc(px + 66 * s, y, 13 * s, 0, Math.PI * 2);
    ctx.fillStyle = r.color; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke();
    text(ctx, `${i + 1}.  ${r.name}`, px + 96 * s, y + 1, 28 * s, r.isPlayer ? '#14161c' : '#fff');
    text(ctx, r.time ? formatTime(r.time) : 'still racing…', px + pw - 44 * s, y + 1, 24 * s, r.isPlayer ? '#14161c' : '#9fdcff', 'right');
  });
  rr(ctx, W / 2 - 240 * s, py + ph - 76 * s, 480 * s, 56 * s, 16 * s);
  ctx.fillStyle = '#2fd67c'; ctx.fill(); ctx.lineWidth = 4 * s; ctx.strokeStyle = '#fff'; ctx.stroke();
  text(ctx, '↻  PRESS R OR CLICK TO RACE AGAIN', W / 2, py + ph - 47 * s, 25 * s, '#0b2e1a', 'center');
}

export function drawScene(ctx, state, cam, W, H, decor, time) {
  const s = Math.min(W / 1280, H / 720);
  drawGround(ctx, cam, W, H);
  ctx.save();
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 26 : 0;
  const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 26 : 0;
  ctx.translate(W / 2 + shakeX, H / 2 + shakeY);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  drawTrack(ctx);
  // Skid marks
  ctx.strokeStyle = 'rgba(20,20,26,0.5)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  for (const sk of state.skids) {
    ctx.save(); ctx.globalAlpha = Math.min(0.55, sk.life / 6); ctx.translate(sk.x, sk.y); ctx.rotate(sk.angle);
    ctx.beginPath(); ctx.moveTo(-16, -13); ctx.lineTo(6, -13); ctx.moveTo(-16, 13); ctx.lineTo(6, 13); ctx.stroke();
    ctx.restore();
  }
  drawGrandstandAndTents(ctx, time);
  drawBillboards(ctx);
  drawDecor(ctx, decor, cam, W, H);
  drawItemBoxesAndPads(ctx, state, time);
  drawArch(ctx);
  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const k of sorted) drawKart(ctx, k, time);
  drawParticles(ctx, state);
  drawBalloons(ctx, time);
  ctx.restore();
  if (state.zapFlash > 0) {
    ctx.fillStyle = `rgba(199,146,255,${state.zapFlash * 0.55})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (state.phase !== 'title') drawHud(ctx, state, W, H, s);
  if (state.phase === 'title') drawTitle(ctx, state, W, H, s, time);
  if (state.phase === 'countdown') drawCountdown(ctx, state, W, H, s);
  if (state.phase === 'finished') drawResults(ctx, state, W, H, s);
  if (state.paused) {
    ctx.fillStyle = 'rgba(6,16,34,0.55)'; ctx.fillRect(0, 0, W, H);
    text(ctx, '⏸ PAUSED', W / 2, H / 2 - 30 * s, 64 * s, '#fff', 'center');
    text(ctx, 'press P to keep racing', W / 2, H / 2 + 34 * s, 26 * s, '#9fdcff', 'center');
  }
}
export { pointAt };
