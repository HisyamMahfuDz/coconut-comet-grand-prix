'use strict';
/* Racers: kart physics, rival AI, items and kart painting.
   Physics is a velocity vector with grip: the tyres constantly pull
   velocity toward the heading, and drifting loosens that grip so the
   kart slides sideways before the mini-boost kicks it straight. */
(function () {
  const { clamp, angDiff, lanePoint, surfaceAt, LEN, CHECKS } = window.WORLD;

  const DRIVERS = [
    { name: 'MANGO', color: '#ff9f1c', accent: '#7a3b00' },
    { name: 'CORAL', color: '#ef476f', accent: '#6e0f30' },
    { name: 'YOU', color: '#ffd60a', accent: '#073b4c' },
    { name: 'TURTLE', color: '#06d6a0', accent: '#04503c' },
    { name: 'LAGOON', color: '#118ab2', accent: '#073b4c' },
    { name: 'PAPAYA', color: '#f78c6b', accent: '#7a2d12' },
    { name: 'ORCHID', color: '#9b5de5', accent: '#3d1470' },
    { name: 'PEARL', color: '#f1fa8c', accent: '#6b6b1e' },
  ];
  // Grid slots front to back; the player (index 2) starts 5th, mid-pack.
  const GRID_ORDER = [0, 1, 3, 4, 2, 5, 6, 7];
  const ITEMS = ['rocket', 'banana', 'shield', 'storm'];
  const ITEM_LABEL = { rocket: 'ROCKET BOOST', banana: 'BANANA PEEL', shield: 'COCO SHIELD', storm: 'STORM ZAP' };

  function makeKart(driverIdx, slot) {
    const row = (slot / 2) | 0, col = slot % 2;
    // staggered slots on the southern straight (painted in world.js)
    const s = -115 - row * 98 - col * 26, lane = col === 0 ? -50 : 50;
    const p = lanePoint(s, lane);
    const d = DRIVERS[driverIdx];
    return {
      idx: driverIdx, name: d.name, color: d.color, accent: d.accent,
      isPlayer: driverIdx === 2, slot,
      x: p.x, y: p.y, ang: p.ang, vx: 0, vy: 0, speed: 0,
      progress: s, prevS: ((s % LEN) + LEN) % LEN, hint: null,
      lap: 1, nextCheck: 0, finished: false, finishTime: 0, place: 0,
      item: null, itemTimer: 0, boostT: 0, padT: 0, shieldT: 0,
      spinT: 0, spinAng: 0, driftT: 0, drifting: false, slip: 0,
      surface: 'road', skill: 0.93 + ((driverIdx * 37) % 10) * 0.008,
      laneSeed: driverIdx * 1.7, aiItemAt: 0, bumpCd: 0, wrongT: 0,
    };
  }
  function makeField() {
    const karts = GRID_ORDER.map((driverIdx, slot) => makeKart(driverIdx, slot));
    return karts.sort((a, b) => a.idx - b.idx);
  }

  function topSpeed(k, race) {
    let top = k.isPlayer ? 445 : 398 * k.skill;
    if (!k.isPlayer && race) {                       // gentle rubber-band
      const gap = race.player.progress - k.progress; // + = rival behind
      top *= 1 + clamp(gap / 2600, -0.055, 0.06);
    }
    if (k.boostT > 0) top = Math.max(top, 600);
    else if (k.padT > 0) top = Math.max(top, 560);
    if (k.surface === 'grass') top = Math.min(top, 168);
    else if (k.surface === 'dirt') top = Math.min(top, 352);
    return top;
  }

  function stepKart(k, input, dt, race) {
    const surf = surfaceAt(k.x, k.y, k.hint);
    k.surface = surf.kind; k.hint = surf.near.idx;

    // progress along the centreline, unwrapped across the start line
    let delta = surf.near.s - k.prevS;
    if (delta > LEN / 2) delta -= LEN;
    if (delta < -LEN / 2) delta += LEN;
    if (Math.abs(delta) < 520) k.progress += delta;
    k.prevS = surf.near.s;
    advanceCheckpoints(k, race);

    k.boostT = Math.max(0, k.boostT - dt);
    k.padT = Math.max(0, k.padT - dt);
    k.shieldT = Math.max(0, k.shieldT - dt);
    k.bumpCd = Math.max(0, k.bumpCd - dt);

    if (k.spinT > 0) {
      k.spinT -= dt;
      k.spinAng += dt * 11;
      k.vx *= Math.pow(0.12, dt); k.vy *= Math.pow(0.12, dt);
      k.x += k.vx * dt; k.y += k.vy * dt;
      k.speed = Math.hypot(k.vx, k.vy);
      k.drifting = false; k.driftT = 0;
      return;
    }
    k.spinAng = 0;

    const speed = Math.hypot(k.vx, k.vy);
    const fwd = Math.cos(k.ang) * k.vx + Math.sin(k.ang) * k.vy;
    const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && speed > 210 && fwd > 0;
    if (wantDrift && !k.drifting) { k.drifting = true; k.driftT = 0; }
    if (k.drifting && !wantDrift) {
      if (k.driftT >= 0.55) {                        // release: mini-boost
        k.boostT = Math.max(k.boostT, 0.85);
        race.events.push({ type: 'driftboost', kart: k });
      }
      k.drifting = false; k.driftT = 0;
    }
    if (k.drifting) k.driftT += dt;

    // steering: authority grows with speed, drifting turns harder
    const authority = clamp(speed / 190, 0, 1) * (fwd < -8 ? -1 : 1);
    const turnRate = (k.drifting ? 2.85 : 2.05) * authority;
    k.ang += input.steer * turnRate * dt;

    const top = topSpeed(k, race);
    const accel = k.boostT > 0 || k.padT > 0 ? 520 : 330;
    if (input.gas && fwd < top) {
      k.vx += Math.cos(k.ang) * accel * dt;
      k.vy += Math.sin(k.ang) * accel * dt;
    }
    if (input.brake) {
      if (fwd > 24) { k.vx -= Math.cos(k.ang) * 460 * dt; k.vy -= Math.sin(k.ang) * 460 * dt; }
      else if (fwd > -130) { k.vx -= Math.cos(k.ang) * 210 * dt; k.vy -= Math.sin(k.ang) * 210 * dt; }
    }

    // grip: kill sideways velocity; drifting keeps some slide
    const fx = Math.cos(k.ang), fy = Math.sin(k.ang);
    const along = fx * k.vx + fy * k.vy;
    let sideX = k.vx - fx * along, sideY = k.vy - fy * along;
    const grip = k.drifting ? 1.5 : (k.surface === 'grass' ? 3.2 : 7.5);
    const keep = Math.exp(-grip * dt);
    sideX *= keep; sideY *= keep;
    k.slip = Math.hypot(sideX, sideY);
    k.vx = fx * along + sideX; k.vy = fy * along + sideY;

    // drag toward the surface/boost top speed, plus rolling resistance
    const drag = k.surface === 'grass' ? 1.5 : k.surface === 'dirt' ? 0.55 : 0.22;
    const damp = Math.exp(-drag * dt);
    k.vx *= damp; k.vy *= damp;
    const sp = Math.hypot(k.vx, k.vy);
    if (sp > top && along > 0) {
      const pull = Math.max(top, sp - 340 * dt) / sp;
      k.vx *= pull; k.vy *= pull;
    }
    k.x += k.vx * dt; k.y += k.vy * dt;
    k.x = clamp(k.x, 60, window.WORLD.W - 60);
    k.y = clamp(k.y, 60, window.WORLD.H - 60);
    k.speed = Math.hypot(k.vx, k.vy);
  }

  function advanceCheckpoints(k, race) {
    if (k.finished) return;
    let guard = 0;
    while (guard++ < 10) {
      if (k.nextCheck < CHECKS.length) {
        // 330px tolerance lets the dirt shortcut (which rejoins past a
        // checkpoint) count, while a genuine cut still cannot skip a lap.
        const need = (k.lap - 1) * LEN + [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875][k.nextCheck] * LEN;
        if (k.progress >= need - 330) { k.nextCheck++; continue; }
        break;
      }
      if (k.progress >= k.lap * LEN - 6) {
        if (k.lap >= 3) {
          k.finished = true; k.finishTime = race.time;
          race.events.push({ type: 'finish', kart: k });
        } else {
          k.lap++; k.nextCheck = 0;
          race.events.push({ type: 'lap', kart: k, lap: k.lap });
        }
      }
      break;
    }
  }

  function aiInput(k, dt, race) {
    const look = 150 + k.speed * 0.55;
    const lane = Math.sin(race.time * 0.35 + k.laneSeed) * 46;
    const target = lanePoint(k.progress + look, lane);
    const want = Math.atan2(target.y - k.y, target.x - k.x);
    const diff = angDiff(want, k.ang);
    const ahead = lanePoint(k.progress + 330, 0);
    const sharp = ahead.curve > 0.34;
    const input = {
      gas: true,
      brake: sharp && k.speed > 330 && Math.abs(diff) > 0.5,
      steer: clamp(diff * 2.4, -1, 1),
      drift: sharp && k.speed > 280 && Math.abs(diff) > 0.34,
    };
    if (k.item && race.time >= k.aiItemAt) useItem(k, race);
    return input;
  }

  function spinOut(k, race, cause) {
    if (k.spinT > 0 || k.finished) return false;
    if (k.shieldT > 0) {
      race.events.push({ type: 'blocked', kart: k, cause });
      return false;
    }
    k.spinT = 1.15; k.boostT = 0; k.padT = 0;
    race.events.push({ type: 'spin', kart: k, cause });
    return true;
  }

  function useItem(k, race) {
    if (!k.item || k.spinT > 0) return false;
    const item = k.item; k.item = null;
    if (item === 'rocket') {
      k.boostT = Math.max(k.boostT, 2.1);
    } else if (item === 'shield') {
      k.shieldT = 6;
    } else if (item === 'banana') {
      race.bananas.push({
        x: k.x - Math.cos(k.ang) * 46, y: k.y - Math.sin(k.ang) * 46,
        owner: k, age: 0,
      });
    } else if (item === 'storm') {
      let victim = null, best = Infinity;
      for (const other of race.karts) {
        if (other === k || other.finished) continue;
        const gap = other.progress - k.progress;
        if (gap > -60 && gap < best) { best = gap; victim = other; }
      }
      if (victim) {
        race.lightning.push({ x: victim.x, y: victim.y, t: 0.55, from: k });
        spinOut(victim, race, 'storm');
      }
    }
    race.events.push({ type: 'item', kart: k, item });
    return true;
  }

  function giveItem(k, race, forced) {
    const pos = race.order.indexOf(k);               // trailing karts get help
    let pool = ITEMS;
    if (!forced) {
      if (pos <= 1) pool = ['banana', 'shield', 'banana', 'rocket'];
      else if (pos >= 5) pool = ['rocket', 'storm', 'rocket', 'shield'];
    }
    k.item = forced || pool[(Math.random() * pool.length) | 0];
    k.aiItemAt = race.time + 1.2 + Math.random() * 3.2;
    return k.item;
  }

  function collide(karts, race) {
    for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 52 * 52 || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (52 - d) / 2, ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (rel < 0) {
        const impulse = -rel * 0.42;
        a.vx -= ux * impulse; a.vy -= uy * impulse;
        b.vx += ux * impulse; b.vy += uy * impulse;
        if ((a.isPlayer || b.isPlayer) && a.bumpCd <= 0) {
          a.bumpCd = b.bumpCd = 0.4;
          race.events.push({ type: 'bump', kart: a.isPlayer ? a : b });
        }
      }
    }
  }

  // ---- painting ---------------------------------------------------------
  function drawKart(g, k, time) {
    g.save();
    g.translate(k.x, k.y);
    g.fillStyle = 'rgba(0,0,0,.28)';
    g.beginPath(); g.ellipse(5, 9, 34, 20, 0, 0, 7); g.fill();
    g.rotate(k.ang + (k.spinT > 0 ? k.spinAng : 0) + clamp(k.slip / 900, 0, 0.3) * Math.sign(k.vx * Math.sin(k.ang) - k.vy * Math.cos(k.ang) || 1));

    if (k.boostT > 0 || k.padT > 0) {               // exhaust flames
      const flick = 46 + Math.sin(time * 42 + k.idx * 3) * 12;
      for (const off of [-11, 11]) {
        const grad = g.createLinearGradient(-30, off, -30 - flick - 34, off);
        grad.addColorStop(0, '#fff3b0'); grad.addColorStop(0.45, '#ff9f1c');
        grad.addColorStop(1, 'rgba(230,57,70,0)');
        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(-28, off - 8); g.lineTo(-30 - flick - 34, off); g.lineTo(-28, off + 8);
        g.closePath(); g.fill();
      }
    }
    // wheels
    g.fillStyle = '#17191d';
    for (const [wx, wy, wr] of [[20, -24, 11], [20, 24, 11], [-20, -25, 13], [-20, 25, 13]]) {
      g.beginPath(); g.roundRect(wx - wr, wy - 7, wr * 2, 14, 6); g.fill();
      g.fillStyle = '#cfd8dc'; g.beginPath(); g.arc(wx, wy, 4.5, 0, 7); g.fill();
      g.fillStyle = '#17191d';
    }
    // body shell with nose cone and side pods
    g.fillStyle = k.color; g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(38, 0); g.quadraticCurveTo(34, -17, 14, -19);
    g.lineTo(-16, -21); g.quadraticCurveTo(-32, -20, -32, -8);
    g.lineTo(-32, 8); g.quadraticCurveTo(-32, 20, -16, 21);
    g.lineTo(14, 19); g.quadraticCurveTo(34, 17, 38, 0);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = k.accent;                          // centre stripe
    g.beginPath(); g.roundRect(-30, -6, 64, 12, 6); g.fill();
    g.fillStyle = 'rgba(255,255,255,.9)';           // racing number roundel
    g.beginPath(); g.arc(16, 0, 10.5, 0, 7); g.fill();
    g.fillStyle = '#17202a'; g.font = '900 14px "Trebuchet MS",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(k.idx + 1), 16, 1);
    // rear wing
    g.fillStyle = k.accent;
    g.beginPath(); g.roundRect(-42, -24, 11, 48, 4); g.fill();
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.beginPath(); g.roundRect(-42, -24, 11, 9, 4); g.fill();
    g.beginPath(); g.roundRect(-42, 15, 11, 9, 4); g.fill();
    // seat + driver helmet with visor
    g.fillStyle = '#263238';
    g.beginPath(); g.roundRect(-20, -14, 24, 28, 8); g.fill();
    g.fillStyle = k.color;
    g.beginPath(); g.arc(-6, 0, 13.5, 0, 7); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.3)'; g.stroke();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(-6, 0, 13.5, -0.7, 0.7); g.lineTo(-6, 0); g.fill();
    g.fillStyle = '#10222e';
    g.beginPath(); g.roundRect(1, -9, 9, 18, 4); g.fill();
    g.fillStyle = k.accent;                          // little coconut crest
    g.beginPath(); g.arc(-8, 0, 4.5, 0, 7); g.fill();
    g.restore();

    if (k.shieldT > 0) {                             // coco-shield bubble
      g.save(); g.translate(k.x, k.y);
      const pulse = 0.65 + Math.sin(time * 7) * 0.25;
      const bubble = g.createRadialGradient(-14, -16, 6, 0, 0, 52);
      bubble.addColorStop(0, 'rgba(190,255,240,.34)');
      bubble.addColorStop(0.75, 'rgba(94,234,212,.14)');
      bubble.addColorStop(1, 'rgba(94,234,212,.30)');
      g.fillStyle = bubble;
      g.beginPath(); g.arc(0, 0, 51, 0, 7); g.fill();
      g.strokeStyle = 'rgba(94,234,212,' + pulse + ')'; g.lineWidth = 4.5;
      g.beginPath(); g.arc(0, 0, 51, 0, 7); g.stroke();
      // rotating dashed energy ring + glass highlight
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 3;
      g.setLineDash([16, 13]); g.lineDashOffset = -time * 46;
      g.beginPath(); g.arc(0, 0, 44, 0, 7); g.stroke();
      g.setLineDash([]);
      g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 5; g.lineCap = 'round';
      g.beginPath(); g.arc(0, 0, 40, Math.PI * 1.08, Math.PI * 1.42); g.stroke();
      g.restore();
    }
    if (k.spinT > 0) {                               // dizzy stars
      g.save(); g.translate(k.x, k.y - 40);
      for (let i = 0; i < 4; i++) {
        const a = time * 9 + i * 1.57;
        const sx = Math.cos(a) * 27, sy = Math.sin(a) * 9;
        g.save(); g.translate(sx, sy); g.rotate(a);
        g.fillStyle = '#ffd60a'; g.strokeStyle = '#b8860b'; g.lineWidth = 1.6;
        g.beginPath();
        for (let p = 0; p < 10; p++) {
          const r = p % 2 ? 5 : 11, pa = p * Math.PI / 5 - Math.PI / 2;
          if (p) g.lineTo(Math.cos(pa) * r, Math.sin(pa) * r);
          else g.moveTo(Math.cos(pa) * r, Math.sin(pa) * r);
        }
        g.closePath(); g.fill(); g.stroke();
        g.restore();
      }
      g.restore();
    }
    // name plate, always upright
    g.save(); g.translate(k.x, k.y - 46);
    g.font = '900 15px "Trebuchet MS",sans-serif';
    const w = g.measureText(k.name).width + 16;
    g.fillStyle = k.isPlayer ? '#ffd60a' : 'rgba(7,39,52,.82)';
    g.beginPath(); g.roundRect(-w / 2, -12, w, 23, 8); g.fill();
    g.fillStyle = k.isPlayer ? '#073b4c' : '#ffffff';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(k.isPlayer ? '▼ YOU' : k.name, 0, 0);
    g.restore();
  }

  window.RACERS = {
    DRIVERS, ITEMS, ITEM_LABEL, makeField, stepKart, aiInput,
    useItem, giveItem, spinOut, collide, drawKart, topSpeed,
  };
})();
