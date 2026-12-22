'use strict';
/* HUD and screens. Everything is drawn big and high-contrast so the
   lap counter, position, item slot and standings stay readable even
   when a screenshot is shrunk to thumbnail size. */
(function () {
  const { clamp, pts, W, H } = window.WORLD;
  const FONT = '"Trebuchet MS","Segoe UI",sans-serif';

  function panel(g, x, y, w, h, fill) {
    g.fillStyle = fill || 'rgba(5,38,52,.86)';
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3;
    g.beginPath(); g.roundRect(x, y, w, h, 16); g.fill(); g.stroke();
  }
  function text(g, str, x, y, size, color, align, weight) {
    g.font = (weight || 900) + ' ' + size + 'px ' + FONT;
    g.textAlign = align || 'left'; g.textBaseline = 'middle';
    g.fillStyle = color || '#ffffff';
    g.fillText(str, x, y);
  }
  function fmtTime(t) {
    const m = (t / 60) | 0, s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }

  // ---- hand-drawn item icons (no emoji anywhere in the dash) -----------
  // Each icon is painted in a 100x100 box centred on (x, y), scaled by s.
  function drawRocketIcon(g, x, y, s) {
    g.save(); g.translate(x, y); g.scale(s, s); g.rotate(0.7);
    // comet tail streaming behind the rocket
    const tail = g.createLinearGradient(0, 18, 0, 62);
    tail.addColorStop(0, 'rgba(255,214,10,.95)');
    tail.addColorStop(0.55, 'rgba(255,140,0,.75)');
    tail.addColorStop(1, 'rgba(230,57,70,0)');
    g.fillStyle = tail;
    g.beginPath();
    g.moveTo(-11, 20); g.quadraticCurveTo(-4, 44, 0, 64);
    g.quadraticCurveTo(4, 44, 11, 20); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.9)';
    for (const [sx, sy, sr] of [[-20, 40, 3], [19, 48, 2.6], [-13, 58, 2.2]]) {
      g.beginPath(); g.arc(sx, sy, sr, 0, 7); g.fill();
    }
    // fins
    g.fillStyle = '#e63946';
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(side * 10, 2); g.quadraticCurveTo(side * 27, 16, side * 25, 30);
      g.lineTo(side * 9, 24); g.closePath(); g.fill();
    }
    // body + nose cone
    const body = g.createLinearGradient(-14, 0, 14, 0);
    body.addColorStop(0, '#cfd8dc'); body.addColorStop(0.45, '#ffffff');
    body.addColorStop(1, '#90a4ae');
    g.fillStyle = body; g.strokeStyle = 'rgba(7,39,52,.45)'; g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(0, -46); g.quadraticCurveTo(15, -26, 14, 2);
    g.lineTo(12, 24); g.lineTo(-12, 24); g.lineTo(-14, 2);
    g.quadraticCurveTo(-15, -26, 0, -46); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#e63946';
    g.beginPath();
    g.moveTo(0, -46); g.quadraticCurveTo(11, -32, 13.4, -16);
    g.lineTo(-13.4, -16); g.quadraticCurveTo(-11, -32, 0, -46);
    g.closePath(); g.fill();
    // porthole with a coconut passenger silhouette
    g.fillStyle = '#118ab2'; g.strokeStyle = '#ffd60a'; g.lineWidth = 4;
    g.beginPath(); g.arc(0, 2, 10, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#6b4423';
    g.beginPath(); g.arc(0, 4, 6, 0, 7); g.fill();
    g.restore();
  }
  function drawBananaPeel(g, x, y, s, rot) {
    g.save(); g.translate(x, y); g.scale(s, s); g.rotate(rot || 0);
    g.lineCap = 'round';
    // four peel strips curling outward from the stem
    const strips = [
      [-38, 14, -16, -8], [-14, -30, -8, -14], [16, -32, 8, -14], [40, 12, 17, -7],
    ];
    for (const [ex, ey, cx, cy] of strips) {
      g.strokeStyle = '#e8b400'; g.lineWidth = 13;
      g.beginPath(); g.moveTo(0, 10);
      g.quadraticCurveTo(cx, cy, ex, ey); g.stroke();
      g.strokeStyle = '#ffd60a'; g.lineWidth = 8;
      g.beginPath(); g.moveTo(0, 9);
      g.quadraticCurveTo(cx, cy - 2, ex, ey - 2); g.stroke();
    }
    // pale fruit flesh in the middle + brown stem
    g.fillStyle = '#fff3b0'; g.strokeStyle = '#d9a400'; g.lineWidth = 2.5;
    g.beginPath(); g.ellipse(0, 2, 11, 17, 0, 0, 7); g.fill(); g.stroke();
    g.strokeStyle = '#7a5a1e'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(0, -14); g.quadraticCurveTo(3, -24, 9, -28); g.stroke();
    g.restore();
  }
  function drawShieldIcon(g, x, y, s) {
    g.save(); g.translate(x, y); g.scale(s, s);
    // teal shield shell
    const shell = g.createLinearGradient(0, -42, 0, 44);
    shell.addColorStop(0, '#2ee6c8'); shell.addColorStop(1, '#0a8f7a');
    g.fillStyle = shell; g.strokeStyle = '#ffffff'; g.lineWidth = 4;
    g.beginPath();
    g.moveTo(0, -44); g.quadraticCurveTo(26, -34, 36, -34);
    g.quadraticCurveTo(37, 8, 0, 46);
    g.quadraticCurveTo(-37, 8, -36, -34);
    g.quadraticCurveTo(-26, -34, 0, -44); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, -34); g.quadraticCurveTo(20, -26, 27, -26);
    g.quadraticCurveTo(28, 5, 0, 35);
    g.quadraticCurveTo(-28, 5, -27, -26);
    g.quadraticCurveTo(-20, -26, 0, -34); g.closePath(); g.stroke();
    // coconut boss in the centre
    g.fillStyle = '#7a4a21'; g.strokeStyle = '#4a2c10'; g.lineWidth = 2.5;
    g.beginPath(); g.arc(0, -2, 17, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#3a2008';
    for (const [ex, ey] of [[-6, -8], [6, -8], [0, 1]]) {
      g.beginPath(); g.arc(ex, ey, 3.2, 0, 7); g.fill();
    }
    g.strokeStyle = '#1e9e57'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, -18); g.quadraticCurveTo(-12, -30, -20, -28); g.stroke();
    g.beginPath(); g.moveTo(0, -18); g.quadraticCurveTo(10, -32, 19, -29); g.stroke();
    g.restore();
  }
  function drawStormIcon(g, x, y, s) {
    g.save(); g.translate(x, y); g.scale(s, s);
    // storm cloud
    g.fillStyle = '#5b6b7c'; g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 3;
    g.beginPath();
    g.arc(-20, -14, 17, Math.PI * 0.5, Math.PI * 1.5);
    g.arc(-6, -28, 20, Math.PI, Math.PI * 1.95);
    g.arc(16, -24, 18, Math.PI * 1.15, Math.PI * 2.05);
    g.arc(24, -12, 14, Math.PI * 1.5, Math.PI * 0.5);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.28)';
    g.beginPath(); g.ellipse(-8, -30, 17, 8, -0.3, 0, 7); g.fill();
    // lightning bolt with a white core
    const bolt = [[8, -16], [-12, 18], [0, 18], [-8, 46], [20, 6], [7, 6], [18, -16]];
    g.fillStyle = '#ffd60a'; g.strokeStyle = '#b8860b'; g.lineWidth = 2.5;
    g.lineJoin = 'round';
    g.beginPath();
    bolt.forEach(([bx, by], i) => { if (i) g.lineTo(bx, by); else g.moveTo(bx, by); });
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.beginPath();
    g.moveTo(6, -10); g.lineTo(-4, 14); g.lineTo(3, 14); g.lineTo(-1, 34);
    g.lineTo(13, 4); g.lineTo(5, 4); g.lineTo(12, -10); g.closePath(); g.fill();
    g.restore();
  }
  function drawItemIcon(g, item, x, y, s) {
    if (item === 'rocket') drawRocketIcon(g, x, y, s);
    else if (item === 'banana') drawBananaPeel(g, x, y, s, 0.15);
    else if (item === 'shield') drawShieldIcon(g, x, y, s);
    else if (item === 'storm') drawStormIcon(g, x, y, s);
  }
  // Glowing cracked-coconut crate: the track pickup and empty-slot art.
  function drawCrate(g, x, y, s, t, phase) {
    const bob = Math.sin(t * 3.4 + (phase || 0)) * 5;
    g.save(); g.translate(x, y + bob); g.scale(s, s);
    g.fillStyle = 'rgba(0,0,0,.28)';
    g.beginPath(); g.ellipse(0, 42 - bob, 29, 8, 0, 0, 7); g.fill();
    // warm halo + sparkles
    const halo = g.createRadialGradient(0, -2, 6, 0, -2, 50);
    halo.addColorStop(0, 'rgba(255,214,10,.55)');
    halo.addColorStop(1, 'rgba(255,214,10,0)');
    g.fillStyle = halo;
    g.beginPath(); g.arc(0, -2, 50, 0, 7); g.fill();
    g.fillStyle = '#ffe45e';
    for (let i = 0; i < 5; i++) {
      const a = t * 2.2 + i * 1.26 + (phase || 0);
      const sx = Math.cos(a) * 37, sy = -4 + Math.sin(a) * 31;
      g.beginPath();
      g.moveTo(sx, sy - 6); g.lineTo(sx + 2.4, sy); g.lineTo(sx, sy + 6);
      g.lineTo(sx - 2.4, sy); g.closePath(); g.fill();
    }
    // wooden crate with plank lines and corner brackets
    g.fillStyle = '#a9713a'; g.strokeStyle = '#5f3c17'; g.lineWidth = 3;
    g.beginPath(); g.roundRect(-29, -6, 58, 44, 7); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(95,60,23,.65)'; g.lineWidth = 2.5;
    for (const py of [8, 23]) {
      g.beginPath(); g.moveTo(-29, py); g.lineTo(29, py); g.stroke();
    }
    g.strokeStyle = '#ffd60a'; g.lineWidth = 4;
    for (const [cx, cy, dx, dy] of [[-29, -6, 1, 1], [29, -6, -1, 1], [-29, 38, 1, -1], [29, 38, -1, -1]]) {
      g.beginPath();
      g.moveTo(cx + dx * 13, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + dy * 13);
      g.stroke();
    }
    // cracked coconut bursting out of the top, light spilling out
    g.fillStyle = '#7a4a21'; g.strokeStyle = '#4a2c10'; g.lineWidth = 3;
    g.beginPath(); g.arc(0, -13, 22, Math.PI * 0.95, Math.PI * 2.05); g.closePath();
    g.fill(); g.stroke();
    g.fillStyle = '#fff7d6';
    g.beginPath(); g.ellipse(0, -13, 21, 6.5, 0, 0, 7); g.fill();
    g.strokeStyle = '#ffb703'; g.lineWidth = 3; g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(-16, -21); g.lineTo(-7, -14); g.lineTo(-12, -8);
    g.moveTo(4, -26); g.lineTo(8, -17); g.lineTo(3, -11);
    g.moveTo(15, -23); g.lineTo(12, -15);
    g.stroke();
    g.strokeStyle = '#1e9e57'; g.lineWidth = 4.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, -34); g.quadraticCurveTo(-13, -45, -22, -41); g.stroke();
    g.beginPath(); g.moveTo(0, -34); g.quadraticCurveTo(12, -46, 22, -42); g.stroke();
    // ITEM label pill
    g.fillStyle = '#073b4c'; g.strokeStyle = '#ffd60a'; g.lineWidth = 2.5;
    g.beginPath(); g.roundRect(-26, 24, 52, 20, 10); g.fill(); g.stroke();
    text(g, 'ITEM', 0, 34.5, 15, '#ffd60a', 'center');
    g.restore();
  }
  function drawTrophy(g, x, y, s) {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.strokeStyle = '#d9a400'; g.lineWidth = 6; g.lineCap = 'round';
    for (const side of [-1, 1]) {
      g.beginPath();
      g.arc(side * 30, -14, 15, side > 0 ? -1.2 : Math.PI - 1.9, side > 0 ? 1.9 : Math.PI + 1.2, side < 0);
      g.stroke();
    }
    const cup = g.createLinearGradient(-28, 0, 28, 0);
    cup.addColorStop(0, '#d9a400'); cup.addColorStop(0.45, '#ffe45e');
    cup.addColorStop(1, '#d9a400');
    g.fillStyle = cup; g.strokeStyle = '#8a6508'; g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(-28, -34); g.lineTo(28, -34);
    g.quadraticCurveTo(27, 6, 8, 16); g.lineTo(8, 26); g.lineTo(-8, 26);
    g.lineTo(-8, 16); g.quadraticCurveTo(-27, 6, -28, -34);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#8a6508'; g.fillRect(-20, 26, 40, 9);
    g.fillStyle = '#fff7d6';
    g.beginPath();
    const star = [[0, -24], [4, -13], [15, -13], [6, -6], [9, 5], [0, -2], [-9, 5], [-6, -6], [-15, -13], [-4, -13]];
    star.forEach(([sx, sy], i) => { if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy); });
    g.closePath(); g.fill();
    g.restore();
  }

  function drawTopLeft(g, race) {
    const p = race.player;
    const pos = race.order.indexOf(p) + 1;
    panel(g, 18, 16, 316, 104);
    text(g, 'LAP ' + Math.min(p.lap, 3) + '/3', 36, 50, 40, '#ffd60a');
    text(g, 'POS ' + pos + '/8', 208, 50, 32, '#ffffff');
    text(g, 'TIME ' + fmtTime(race.time), 38, 96, 25, '#a8e6ff');
    if (p.surface === 'grass') text(g, 'OFF-TRACK!', 318, 96, 21, '#ff8fa3', 'right');
    else if (p.surface === 'dirt') text(g, 'DIRT CUT', 318, 96, 21, '#ffcf87', 'right');
    else if (p.drifting) text(g, 'DRIFTING', 318, 96, 20, '#8ef6ff', 'right');
  }

  function drawStandings(g, race) {
    panel(g, 1280 - 238, 16, 220, 252);
    text(g, 'STANDINGS', 1280 - 128, 40, 21, '#ffd60a', 'center');
    race.order.forEach((k, i) => {
      const y = 72 + i * 24;
      if (k.isPlayer) {
        g.fillStyle = '#ffd60a';
        g.beginPath(); g.roundRect(1280 - 228, y - 11, 200, 22, 7); g.fill();
      }
      g.fillStyle = k.color;
      g.beginPath(); g.arc(1280 - 206, y, 7.5, 0, 7); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1.5; g.stroke();
      const label = (i + 1) + '. ' + (k.isPlayer ? 'YOU' : k.name) +
        (k.finished ? '  FIN' : '  L' + Math.min(k.lap, 3));
      text(g, label, 1280 - 192, y, 19, k.isPlayer ? '#073b4c' : '#ffffff');
    });
  }

  function drawMinimap(g, race) {
    const x = 18, y = 720 - 178, w = 252, h = 160;
    panel(g, x, y, w, h, 'rgba(5,38,52,.78)');
    const sx = (w - 24) / W, sy = (h - 24) / H;
    g.save();
    g.translate(x + 12, y + 12); g.scale(sx, sy);
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 150; g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 4; i < pts.length; i += 4) g.lineTo(pts[i].x, pts[i].y);
    g.closePath(); g.stroke();
    g.strokeStyle = '#33566b'; g.lineWidth = 92; g.stroke();
    g.restore();
    for (const k of race.karts) {
      const dx = x + 12 + k.x * sx, dy = y + 12 + k.y * sy;
      g.fillStyle = k.color;
      g.beginPath(); g.arc(dx, dy, k.isPlayer ? 8 : 6, 0, 7); g.fill();
      g.strokeStyle = k.isPlayer ? '#ffffff' : 'rgba(0,0,0,.55)';
      g.lineWidth = k.isPlayer ? 3 : 1.5; g.stroke();
    }
    text(g, 'PALM COVE', x + w / 2, y + 16, 15, 'rgba(255,255,255,.9)', 'center');
  }

  function drawSpeedAndItem(g, race) {
    const p = race.player;
    // item slot: the biggest, loudest thing on the dash
    const ix = 1280 - 196, iy = 720 - 196;
    panel(g, ix, iy, 178, 178, p.item ? 'rgba(122,59,0,.92)' : 'rgba(5,38,52,.86)');
    text(g, 'ITEM [SPACE]', ix + 89, iy + 26, 19, '#ffd60a', 'center');
    if (p.item) {
      const bob = Math.sin(race.time * 6) * 4;
      drawItemIcon(g, p.item, ix + 89, iy + 90 + bob, 1.05);
      text(g, window.RACERS.ITEM_LABEL[p.item], ix + 89, iy + 150, 21, '#ffffff', 'center');
    } else {
      g.save(); g.globalAlpha = 0.55;
      drawCrate(g, ix + 89, iy + 78, 0.92, race.time, 0);
      g.restore();
      text(g, 'GRAB A COCO CRATE', ix + 89, iy + 152, 15, 'rgba(255,255,255,.8)', 'center');
    }
    // speedometer dial left of the item slot
    const cx = ix - 104, cy = 720 - 108, r = 82;
    panel(g, cx - r - 8, cy - r - 8, (r + 8) * 2, (r + 8) * 2, 'rgba(5,38,52,.78)');
    const kmh = Math.round(p.speed * 0.36);
    const frac = clamp(kmh / 220, 0, 1);
    g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 13; g.lineCap = 'round';
    g.beginPath(); g.arc(cx, cy, r - 16, Math.PI * 0.78, Math.PI * 2.22); g.stroke();
    g.strokeStyle = kmh > 165 ? '#ff5964' : '#06d6a0';
    g.beginPath(); g.arc(cx, cy, r - 16, Math.PI * 0.78, Math.PI * (0.78 + 1.44 * frac)); g.stroke();
    text(g, String(kmh), cx, cy - 4, 52, '#ffffff', 'center');
    text(g, 'km/h', cx, cy + 36, 21, '#a8e6ff', 'center');
    if (p.shieldT > 0) {
      g.fillStyle = 'rgba(6,90,80,.95)'; g.strokeStyle = '#5eead4'; g.lineWidth = 2;
      g.beginPath(); g.roundRect(cx - 58, cy + 52, 116, 28, 14); g.fill(); g.stroke();
      text(g, 'SHIELD ' + p.shieldT.toFixed(0) + 's', cx, cy + 67, 18, '#a7f3ea', 'center');
    }
  }

  // Broadcast title plate: shown for the opening seconds of a race
  // (and on the staged cover shot), tucked between the corner panels
  // so it never hides the pack.
  function logoVisible(race) {
    return !!race.coverLogo ||
      (race.state === 'race' && race.time >= 1 && race.time < 6);
  }
  function drawLogoPlate(g, race) {
    panel(g, 344, 14, 596, 104, 'rgba(5,44,61,.94)');
    text(g, 'COCONUT COMET', 642, 48, 45, '#ffd60a', 'center');
    text(g, 'G R A N D   P R I X', 642, 92, 29, '#ffffff', 'center');
  }

  // Small announcement pill along the top edge — big enough to read,
  // never a wall across the middle of the action.
  function drawBanner(g, race) {
    const b = race.banner;
    if (!b || race.time > b.until) return;
    const age = race.time - (b.born ?? race.time);
    const scale = age < 0.18 ? 1.18 - age : 1;
    const cy = logoVisible(race) ? 152 : 54;
    g.save();
    g.translate(640, cy); g.scale(scale, scale);
    g.font = '900 34px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
    const wMain = g.measureText(b.text).width;
    g.font = '700 20px ' + FONT;
    const wSub = b.sub ? g.measureText(b.sub).width : 0;
    const w = Math.max(wMain, wSub) + 56;
    const h = b.sub ? 72 : 52;
    g.fillStyle = b.color || 'rgba(230,57,70,.94)';
    g.strokeStyle = '#ffffff'; g.lineWidth = 4;
    g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 16); g.fill(); g.stroke();
    g.fillStyle = '#ffffff';
    g.font = '900 34px ' + FONT;
    g.fillText(b.text, 0, b.sub ? -15 : 1);
    if (b.sub) text(g, b.sub, 0, 19, 20, '#ffe9a8', 'center', 700);
    g.restore();
  }

  // Compact start lights along the top edge, clear of the grid below.
  function drawCountdown(g, race) {
    const n = Math.ceil(race.countdownT);
    const label = race.countdownT > 0 ? String(Math.min(3, n)) : 'GO!';
    panel(g, 640 - 196, 14, 392, 88, 'rgba(5,38,52,.9)');
    for (let i = 0; i < 3; i++) {
      const lit = race.countdownT <= 0 || n <= 3 - i;
      g.fillStyle = race.countdownT <= 0 ? '#06d6a0' : (lit ? '#e63946' : 'rgba(255,255,255,.22)');
      g.beginPath(); g.arc(640 - 132 + i * 64, 58, 25, 0, 7); g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.stroke();
    }
    text(g, label, 640 + 118, 60, 54, race.countdownT <= 0 ? '#06d6a0' : '#ffd60a', 'center');
  }

  function drawTitle(g, race) {
    g.fillStyle = 'rgba(4,32,44,.45)'; g.fillRect(0, 0, 1280, 720);
    panel(g, 240, 58, 800, 470, 'rgba(5,44,61,.94)');
    drawCrate(g, 356, 112, 0.95, race.time, 0.6);
    text(g, 'COCONUT COMET', 680, 128, 64, '#ffd60a', 'center');
    text(g, 'GRAND PRIX', 680, 192, 64, '#ffffff', 'center');
    text(g, '8 karts · 3 laps · Palm Cove Circuit · finish first!', 640, 242, 25, '#a8e6ff', 'center');
    const rows = [
      ['W A S D / arrow keys', 'drive & steer'],
      ['SHIFT or right-click (hold)', 'drift — release for a mini-boost'],
      ['SPACE / click', 'use the item from a coco crate'],
      ['Mouse hold', 'gas — move mouse to steer'],
      ['R restart · P pause · M mute', 'blue pads boost · dirt cut is shorter, looser'],
    ];
    rows.forEach((row, i) => {
      const y = 296 + i * 40;
      text(g, row[0], 618, y, 23, '#ffd60a', 'right');
      text(g, row[1], 646, y, 23, '#ffffff', 'left', 700);
    });
    const itemRow = [
      ['rocket', 'ROCKET'], ['banana', 'BANANA'], ['shield', 'SHIELD'], ['storm', 'STORM'],
    ];
    itemRow.forEach(([item, label], i) => {
      const x = 430 + i * 140;
      drawItemIcon(g, item, x, 492, 0.62);
      text(g, label, x, 532, 17, '#a8e6ff', 'center');
    });
    const pulse = 1 + Math.sin(race.time * 4) * 0.04;
    g.save(); g.translate(640, 566); g.scale(pulse, pulse);
    g.fillStyle = '#e63946'; g.strokeStyle = '#ffffff'; g.lineWidth = 5;
    g.beginPath(); g.roundRect(-270, -40, 540, 80, 22); g.fill(); g.stroke();
    text(g, '▶  CLICK OR PRESS ENTER TO RACE', 0, 2, 32, '#ffffff', 'center');
    g.restore();
  }

  function drawCheckerStrip(g, x, y, w, cell) {
    const cols = Math.floor(w / cell);
    for (let i = 0; i < cols; i++) for (let r = 0; r < 2; r++) {
      g.fillStyle = (i + r) % 2 ? '#14161a' : '#ffffff';
      g.fillRect(x + i * cell, y + r * cell, cell, cell);
    }
  }
  function drawConfetti(g, race) {
    // Deterministic confetti rain in front of the results panel; the
    // fall offset comes from race.time, which freezes with the timer.
    const rand = window.WORLD.rng(20261223);
    const cols = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#9b5de5', '#ffffff'];
    for (let i = 0; i < 170; i++) {
      const x = rand() * 1280;
      const speed = 46 + rand() * 70;
      const y = (rand() * 760 + race.time * speed) % 760 - 20;
      if (x > 328 && x < 952 && y > 42 && y < 594) continue;
      if (x > 428 && x < 852 && y > 588 && y < 674) continue;
      const w = 6 + rand() * 7, h = 4 + rand() * 5;
      g.save(); g.translate(x, y); g.rotate(rand() * 3 + race.time * (1 + rand()));
      g.fillStyle = cols[i % cols.length];
      g.fillRect(-w / 2, -h / 2, w, h);
      g.restore();
    }
  }
  function drawResults(g, race) {
    g.fillStyle = 'rgba(4,32,44,.5)'; g.fillRect(0, 0, 1280, 720);
    const p = race.player, pos = race.order.indexOf(p) + 1;
    panel(g, 340, 54, 600, 528, 'rgba(5,44,61,.97)');
    drawCheckerStrip(g, 356, 70, 568, 16);
    drawCheckerStrip(g, 356, 534, 568, 16);
    if (pos === 1) drawTrophy(g, 452, 140, 0.95);
    const headline = pos === 1 ? 'YOU WIN!' : pos <= 3 ? 'PODIUM FINISH!' : 'FINISHED ' + pos + '/8';
    text(g, headline, pos === 1 ? 680 : 640, 142, 60, pos === 1 ? '#ffd60a' : '#ffffff', 'center');
    // The results clock is the player's frozen finish time, always.
    text(g, 'Palm Cove Circuit · your time ' + fmtTime(p.finishTime || race.time),
         640, 190, 24, '#a8e6ff', 'center');
    const medalCols = ['#ffd60a', '#cfd8dc', '#e09a5a'];
    race.order.forEach((k, i) => {
      const y = 238 + i * 38;
      if (k.isPlayer) {
        g.fillStyle = '#ffd60a';
        g.beginPath(); g.roundRect(388, y - 16, 504, 32, 10); g.fill();
      }
      if (i < 3) {
        g.fillStyle = medalCols[i];
        g.beginPath(); g.arc(420, y, 13, 0, 7); g.fill();
        g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.stroke();
        text(g, String(i + 1), 420, y + 1, 17, '#4a3200', 'center');
      }
      g.fillStyle = k.color;
      g.beginPath(); g.arc(458, y, 11, 0, 7); g.fill();
      g.strokeStyle = k.isPlayer ? '#073b4c' : 'rgba(0,0,0,.4)';
      g.lineWidth = k.isPlayer ? 3.5 : 2; g.stroke();
      text(g, (i + 1) + '. ' + (k.isPlayer ? 'YOU' : k.name),
           486, y, 27, k.isPlayer ? '#073b4c' : '#ffffff');
      text(g, k.finished ? fmtTime(k.finishTime) : 'lap ' + Math.min(k.lap, 3),
           866, y, 24, k.isPlayer ? '#073b4c' : '#a8e6ff', 'right');
    });
    drawConfetti(g, race);
    g.fillStyle = '#e63946'; g.strokeStyle = '#ffffff'; g.lineWidth = 4;
    g.beginPath(); g.roundRect(440, 600, 400, 62, 18); g.fill(); g.stroke();
    text(g, 'RACE AGAIN  [R]', 640, 632, 30, '#ffffff', 'center');
  }

  function drawPaused(g) {
    g.fillStyle = 'rgba(4,32,44,.6)'; g.fillRect(0, 0, 1280, 720);
    panel(g, 440, 280, 400, 160);
    text(g, 'PAUSED', 640, 336, 52, '#ffd60a', 'center');
    text(g, 'P resume · R restart · M mute', 640, 392, 24, '#ffffff', 'center');
  }

  window.HUD = {
    draw(g, race) {
      // The results screen stands alone: no lap panel, standings,
      // minimap, speedo or item slot behind the final table.
      if (race.state === 'results') {
        drawResults(g, race);
      } else if (race.state === 'title') {
        drawTitle(g, race);
      } else {
        drawTopLeft(g, race);
        drawStandings(g, race);
        drawMinimap(g, race);
        drawSpeedAndItem(g, race);
        if (logoVisible(race)) drawLogoPlate(g, race);
        drawBanner(g, race);
        if (race.state === 'countdown' || race.goFlash > 0) drawCountdown(g, race);
        if (race.state === 'paused') drawPaused(g);
      }
      if (race.muted) text(g, 'MUTED [M]', 640, 694, 20, '#ffffff', 'center');
    },
    fmtTime, drawItemIcon, drawBananaPeel, drawCrate,
  };
})();
