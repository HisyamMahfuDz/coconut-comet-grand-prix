'use strict';
/* HUD and screens. Everything is drawn big and high-contrast so the
   lap counter, position, item slot and standings stay readable even
   when a screenshot is shrunk to thumbnail size. */
(function () {
  const { clamp, pts, W, H } = window.WORLD;
  const ITEM_ICON = { rocket: '🚀', banana: '🍌', shield: '🛡️', storm: '⚡' };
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

  function drawTopLeft(g, race) {
    const p = race.player;
    const pos = race.order.indexOf(p) + 1;
    panel(g, 18, 16, 316, 104);
    text(g, 'LAP ' + Math.min(p.lap, 3) + '/3', 36, 50, 40, '#ffd60a');
    text(g, 'POS ' + pos + '/8', 208, 50, 32, '#ffffff');
    text(g, '⏱ ' + fmtTime(race.time), 38, 96, 27, '#a8e6ff');
    if (p.surface === 'grass') text(g, 'OFF-TRACK!', 196, 96, 23, '#ff8fa3');
    else if (p.surface === 'dirt') text(g, 'DIRT CUT', 196, 96, 23, '#ffcf87');
    else if (p.drifting) text(g, 'DRIFTING…', 188, 96, 21, '#8ef6ff');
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
        (k.finished ? ' 🏁' : '  L' + Math.min(k.lap, 3));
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
      text(g, ITEM_ICON[p.item], ix + 89, iy + 88 + bob, 72, '#ffffff', 'center');
      text(g, window.RACERS.ITEM_LABEL[p.item], ix + 89, iy + 148, 21, '#ffffff', 'center');
    } else {
      text(g, '?', ix + 89, iy + 92, 76, 'rgba(255,255,255,.35)', 'center');
      text(g, 'GRAB A ? BOX', ix + 89, iy + 148, 19, 'rgba(255,255,255,.75)', 'center');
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
    if (p.shieldT > 0) text(g, '🛡️ ' + p.shieldT.toFixed(0) + 's', cx, cy - 58, 20, '#8ef6ff', 'center');
  }

  function drawBanner(g, race) {
    const b = race.banner;
    if (!b || race.time > b.until) return;
    const age = race.time - (b.born ?? race.time);
    const scale = age < 0.18 ? 1.35 - age * 1.9 : 1;
    g.save();
    g.translate(640, 168); g.scale(scale, scale);
    g.font = '900 62px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(b.text).width + 72;
    g.fillStyle = b.color || 'rgba(230,57,70,.94)';
    g.strokeStyle = '#ffffff'; g.lineWidth = 5;
    g.beginPath(); g.roundRect(-w / 2, -46, w, 92, 20); g.fill(); g.stroke();
    g.fillStyle = '#ffffff';
    g.fillText(b.text, 0, b.sub ? -14 : 2);
    if (b.sub) text(g, b.sub, 0, 28, 25, '#ffe9a8', 'center');
    g.restore();
  }

  function drawCountdown(g, race) {
    const n = Math.ceil(race.countdownT);
    const label = race.countdownT > 0 ? String(Math.min(3, n)) : 'GO!';
    panel(g, 640 - 150, 132, 300, 128, 'rgba(5,38,52,.88)');
    for (let i = 0; i < 3; i++) {
      const lit = race.countdownT <= 0 || n <= 3 - i;
      g.fillStyle = race.countdownT <= 0 ? '#06d6a0' : (lit ? '#e63946' : 'rgba(255,255,255,.22)');
      g.beginPath(); g.arc(640 - 62 + i * 62, 168, 24, 0, 7); g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.stroke();
    }
    text(g, label, 640, 226, 52, race.countdownT <= 0 ? '#06d6a0' : '#ffd60a', 'center');
  }

  function drawTitle(g, race) {
    g.fillStyle = 'rgba(4,32,44,.45)'; g.fillRect(0, 0, 1280, 720);
    panel(g, 240, 58, 800, 470, 'rgba(5,44,61,.94)');
    text(g, '🥥 COCONUT COMET', 640, 128, 66, '#ffd60a', 'center');
    text(g, 'GRAND PRIX', 640, 192, 66, '#ffffff', 'center');
    text(g, '8 karts · 3 laps · Palm Cove Circuit · finish first!', 640, 242, 25, '#a8e6ff', 'center');
    const rows = [
      ['W A S D / ←↑↓→', 'drive & steer'],
      ['SHIFT or right-click (hold)', 'drift — release for a mini-boost'],
      ['SPACE / click', 'use item  🚀 rocket  🍌 banana  🛡️ shield  ⚡ storm'],
      ['Mouse hold', 'gas — move mouse to steer'],
      ['R restart · P pause · M mute', 'blue pads boost · dirt cut is shorter, looser'],
    ];
    rows.forEach((row, i) => {
      const y = 296 + i * 40;
      text(g, row[0], 618, y, 23, '#ffd60a', 'right');
      text(g, row[1], 646, y, 23, '#ffffff', 'left', 700);
    });
    const pulse = 1 + Math.sin(race.time * 4) * 0.04;
    g.save(); g.translate(640, 566); g.scale(pulse, pulse);
    g.fillStyle = '#e63946'; g.strokeStyle = '#ffffff'; g.lineWidth = 5;
    g.beginPath(); g.roundRect(-270, -40, 540, 80, 22); g.fill(); g.stroke();
    text(g, '▶  CLICK OR PRESS ENTER TO RACE', 0, 2, 32, '#ffffff', 'center');
    g.restore();
  }

  function drawResults(g, race) {
    g.fillStyle = 'rgba(4,32,44,.55)'; g.fillRect(0, 0, 1280, 720);
    const p = race.player, pos = race.order.indexOf(p) + 1;
    panel(g, 330, 62, 620, 520, 'rgba(5,44,61,.96)');
    const headline = pos === 1 ? '🏆 YOU WIN!' : pos <= 3 ? '🥈 PODIUM FINISH!' : '🏁 FINISHED ' + pos + '/8';
    text(g, headline, 640, 124, 58, pos === 1 ? '#ffd60a' : '#ffffff', 'center');
    text(g, 'Palm Cove Circuit · your time ' + fmtTime(p.finishTime || race.time), 640, 172, 24, '#a8e6ff', 'center');
    race.order.forEach((k, i) => {
      const y = 222 + i * 40;
      if (k.isPlayer) {
        g.fillStyle = '#ffd60a';
        g.beginPath(); g.roundRect(386, y - 17, 508, 34, 10); g.fill();
      }
      g.fillStyle = k.color;
      g.beginPath(); g.arc(424, y, 11, 0, 7); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 2; g.stroke();
      const medal = ['🥇', '🥈', '🥉'][i] || '  ';
      text(g, medal + ' ' + (i + 1) + '. ' + (k.isPlayer ? 'YOU' : k.name),
           468, y, 27, k.isPlayer ? '#073b4c' : '#ffffff');
      text(g, k.finished ? fmtTime(k.finishTime) : 'lap ' + Math.min(k.lap, 3),
           862, y, 24, k.isPlayer ? '#073b4c' : '#a8e6ff', 'right');
    });
    g.fillStyle = '#e63946'; g.strokeStyle = '#ffffff'; g.lineWidth = 4;
    g.beginPath(); g.roundRect(440, 600, 400, 62, 18); g.fill(); g.stroke();
    text(g, '↻ RACE AGAIN  [R]', 640, 632, 30, '#ffffff', 'center');
  }

  function drawPaused(g) {
    g.fillStyle = 'rgba(4,32,44,.6)'; g.fillRect(0, 0, 1280, 720);
    panel(g, 440, 280, 400, 160);
    text(g, '⏸ PAUSED', 640, 336, 52, '#ffd60a', 'center');
    text(g, 'P resume · R restart · M mute', 640, 392, 24, '#ffffff', 'center');
  }

  window.HUD = {
    draw(g, race) {
      if (race.state !== 'title') {
        drawTopLeft(g, race);
        drawStandings(g, race);
        drawMinimap(g, race);
        drawSpeedAndItem(g, race);
      }
      drawBanner(g, race);
      if (race.state === 'countdown' || race.goFlash > 0) drawCountdown(g, race);
      if (race.state === 'title') drawTitle(g, race);
      if (race.state === 'results') drawResults(g, race);
      if (race.state === 'paused') drawPaused(g);
      if (race.muted) text(g, '🔇 MUTED [M]', 640, 694, 20, '#ffffff', 'center');
    },
    fmtTime,
  };
})();
