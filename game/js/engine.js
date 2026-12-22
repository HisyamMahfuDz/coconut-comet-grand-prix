'use strict';
/* Coconut Comet Grand Prix — race director.
   Owns the game state machine (title → countdown → race → results),
   input, camera, pickups, particles and the staging scenes used for
   screenshots. Kart physics/AI live in racers.js, painting of the
   island in world.js, the dash in hud.js. */
(function () {
  const cv = document.getElementById('cv');
  const g = cv.getContext('2d');
  const { clamp, lerp, LEN, PADS, BOXROWS, lanePoint, at } = window.WORLD;
  const R = window.RACERS;
  const params = new URLSearchParams(location.search);
  const island = window.WORLD.paintIsland();

  const race = {
    state: 'title', time: 0, countdownT: 0, goFlash: 0,
    karts: [], player: null, order: [], boxes: [], bananas: [],
    particles: [], lightning: [], events: [], banner: null,
    auto: params.get('auto') === '1', staged: false, muted: false,
    finishDelay: -1, confettiT: 0,
  };
  const cam = { x: 900, y: 1250, zoom: 0.66 };
  const keys = {};
  const mouse = { down: false, right: false, x: 640, y: 360 };
  let timeScale = 1;

  function resetRace() {
    race.karts = R.makeField();
    race.player = race.karts.find(k => k.isPlayer);
    race.order = race.karts.slice().sort((a, b) => b.progress - a.progress);
    race.boxes = [];
    for (const f of BOXROWS) for (const lane of [-58, 0, 58]) {
      const p = lanePoint(LEN * f, lane);
      race.boxes.push({ x: p.x, y: p.y, active: true, respawn: 0, phase: f * 40 + lane });
    }
    race.bananas = []; race.particles = []; race.lightning = [];
    race.events = []; race.banner = null;
    race.time = 0; race.finishDelay = -1; race.confettiT = 0;
  }
  resetRace();

  function banner(text, sub, color, dur) {
    race.banner = { text, sub: sub || '', color, born: race.time, until: race.time + (dur || 1.9) };
  }
  function startCountdown() {
    resetRace();
    race.state = 'countdown';
    race.countdownT = 3.2; race.goFlash = 0;
    race.lastCount = 4;
    window.SFX.ensure();
  }

  // ---- input ------------------------------------------------------------
  function playerInput() {
    if (race.auto) return R.aiInput(race.player, 0, race);
    const steerKey = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
    let steer = steerKey;
    if (mouse.down && steer === 0) steer = clamp((mouse.x - 640) / 360, -1, 1);
    return {
      gas: !!(keys.ArrowUp || keys.KeyW || mouse.down),
      brake: !!(keys.ArrowDown || keys.KeyS),
      steer,
      drift: !!(keys.ShiftLeft || keys.ShiftRight || mouse.right),
    };
  }
  window.addEventListener('keydown', e => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    keys[e.code] = true;
    window.SFX.ensure();
    if (e.code === 'Enter' && race.state === 'title') startCountdown();
    else if (e.code === 'Space' && race.state === 'race') R.useItem(race.player, race);
    else if (e.code === 'KeyR' && race.state !== 'title') startCountdown();
    else if (e.code === 'KeyP') {
      if (race.state === 'race') race.state = 'paused';
      else if (race.state === 'paused') race.state = 'race';
    } else if (e.code === 'KeyM') {
      race.muted = window.SFX.toggleMute();
    }
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('mousemove', e => {
    const r = cv.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) / r.width * 1280;
    mouse.y = (e.clientY - r.top) / r.height * 720;
  });
  cv.addEventListener('mousedown', e => {
    window.SFX.ensure();
    if (e.button === 2) { mouse.right = true; return; }
    mouse.down = true;
    if (race.state === 'title') startCountdown();
    else if (race.state === 'results') startCountdown();
    else if (race.state === 'race') R.useItem(race.player, race);
  });
  window.addEventListener('mouseup', e => {
    if (e.button === 2) mouse.right = false; else mouse.down = false;
  });

  // ---- simulation ---------------------------------------------------------
  function emit(x, y, opts) {
    race.particles.push(Object.assign({
      x, y, vx: 0, vy: 0, life: 0.6, age: 0, size: 8,
      color: 'rgba(255,255,255,.7)', grow: 14, grav: 0,
    }, opts || {}));
    if (race.particles.length > 700) race.particles.splice(0, race.particles.length - 700);
  }
  function kartFx(k, dt) {
    if (k.drifting && k.speed > 200) {
      for (const side of [-1, 1]) {
        emit(k.x - Math.cos(k.ang) * 24 - Math.sin(k.ang) * 20 * side,
             k.y - Math.sin(k.ang) * 24 + Math.cos(k.ang) * 20 * side, {
          vx: -k.vx * 0.12 + (Math.random() - 0.5) * 60,
          vy: -k.vy * 0.12 + (Math.random() - 0.5) * 60,
          life: 0.55, size: 9, color: k.driftT > 0.55 ? 'rgba(94,234,255,.85)' : 'rgba(255,255,255,.75)',
        });
      }
    }
    if (k.surface === 'grass' && k.speed > 90 && Math.random() < 0.7) {
      emit(k.x, k.y + 14, { vx: -k.vx * 0.2, vy: 30, life: 0.5, size: 7, color: 'rgba(90,160,70,.8)' });
    }
    if ((k.boostT > 0 || k.padT > 0) && Math.random() < 0.85) {
      emit(k.x - Math.cos(k.ang) * 40, k.y - Math.sin(k.ang) * 40, {
        vx: -Math.cos(k.ang) * 190, vy: -Math.sin(k.ang) * 190,
        life: 0.32, size: 11, color: 'rgba(255,159,28,.75)', grow: -8,
      });
    }
    void dt;
  }

  function handleEvents() {
    for (const ev of race.events) {
      const p = race.player;
      if (ev.type === 'driftboost' && ev.kart === p) {
        banner('💨 DRIFT BOOST!', '', 'rgba(17,138,178,.95)', 1.4);
        window.SFX.boost();
      } else if (ev.type === 'lap' && ev.kart === p) {
        if (ev.lap === 3) { banner('🏁 FINAL LAP!', 'bring it home!', 'rgba(230,57,70,.95)'); window.SFX.lap(true); }
        else { banner('LAP ' + ev.lap + ' / 3', '', 'rgba(17,138,178,.95)', 1.5); window.SFX.lap(false); }
      } else if (ev.type === 'spin') {
        if (ev.kart === p) { banner('🍌 SPUN OUT!', '', 'rgba(230,57,70,.95)', 1.5); window.SFX.spin(); }
        else if (ev.cause === 'storm') window.SFX.zap();
      } else if (ev.type === 'blocked' && ev.kart === p) {
        banner('🛡️ SHIELD BLOCKED IT!', '', 'rgba(6,150,110,.95)', 1.5);
      } else if (ev.type === 'item' && ev.kart === p) {
        if (ev.item === 'rocket') { banner('🚀 ROCKET BOOST!', '', 'rgba(230,110,20,.95)', 1.3); window.SFX.boost(); }
        else if (ev.item === 'storm') { banner('⚡ STORM ZAP!', 'rival spun out', 'rgba(120,60,200,.95)', 1.5); window.SFX.zap(); }
        else if (ev.item === 'shield') { banner('🛡️ COCO SHIELD!', '', 'rgba(6,150,110,.95)', 1.3); window.SFX.shield(); }
        else if (ev.item === 'banana') { banner('🍌 BANANA DROPPED!', '', 'rgba(190,150,10,.95)', 1.2); window.SFX.banana(); }
      } else if (ev.type === 'bump') {
        window.SFX.bump();
      } else if (ev.type === 'finish' && ev.kart === p) {
        race.finishDelay = 1.4;
        window.SFX.fanfare();
      }
    }
    race.events = [];
  }

  function updateOrder() {
    race.order = race.karts.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    race.order.forEach((k, i) => { if (k.finished && !k.place) k.place = i + 1; });
  }

  function update(dt) {
    if (race.state === 'countdown') {
      race.countdownT -= dt;
      const n = Math.ceil(race.countdownT);
      if (n !== race.lastCount && n >= 1 && n <= 3) { race.lastCount = n; window.SFX.count(false); }
      if (race.countdownT <= 0) {
        race.state = 'race'; race.goFlash = 0.85;
        banner('GO! GO! GO!', '', 'rgba(6,170,110,.95)', 1.1);
        window.SFX.count(true);
      }
      return;
    }
    if (race.state !== 'race' && race.state !== 'results') return;
    race.time += dt;
    race.goFlash = Math.max(0, race.goFlash - dt);

    for (const k of race.karts) {
      const input = k.isPlayer ? playerInput() : R.aiInput(k, dt, race);
      R.stepKart(k, input, dt, race);
      kartFx(k, dt);
    }
    R.collide(race.karts, race);

    for (const box of race.boxes) {
      if (!box.active) {
        box.respawn -= dt;
        if (box.respawn <= 0) box.active = true;
        continue;
      }
      for (const k of race.karts) {
        if (k.item || k.spinT > 0) continue;
        if (Math.hypot(k.x - box.x, k.y - box.y) < 46) {
          box.active = false; box.respawn = 6;
          const got = R.giveItem(k, race);
          for (let i = 0; i < 14; i++) {
            const a = Math.random() * Math.PI * 2;
            emit(box.x, box.y, { vx: Math.cos(a) * 150, vy: Math.sin(a) * 150,
              life: 0.45, size: 6, color: 'rgba(255,214,10,.9)', grow: -4 });
          }
          if (k.isPlayer) {
            banner('? ' + R.ITEM_LABEL[got] + '!', 'press SPACE to use', 'rgba(122,59,0,.95)', 1.4);
            window.SFX.pickup();
          }
          break;
        }
      }
    }
    for (const pad of PADS) {
      for (const k of race.karts) {
        if (Math.hypot(k.x - pad.x, k.y - pad.y) < 62 && k.padT <= 0 && k.spinT <= 0) {
          k.padT = 1.15;
          if (k.isPlayer) { banner('🔵 BOOST PAD!', '', 'rgba(11,61,145,.95)', 1.1); window.SFX.boost(); }
        }
      }
    }
    for (const b of race.bananas) b.age += dt;
    race.bananas = race.bananas.filter(b => {
      for (const k of race.karts) {
        if (k.spinT > 0) continue;
        if (k === b.owner && b.age < 1.1) continue;
        if (Math.hypot(k.x - b.x, k.y - b.y) < 38) {
          R.spinOut(k, race, 'banana');
          return false;
        }
      }
      return b.age < 45;
    });
    for (const bolt of race.lightning) bolt.t -= dt;
    race.lightning = race.lightning.filter(b => b.t > 0);
    for (const pt of race.particles) {
      pt.age += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vy += pt.grav * dt; pt.size = Math.max(1, pt.size + pt.grow * dt);
    }
    race.particles = race.particles.filter(pt => pt.age < pt.life);

    updateOrder();
    handleEvents();
    window.SFX.engine(clamp(race.player.speed / 600, 0, 1), race.state === 'race');

    if (race.finishDelay > 0) {
      race.finishDelay -= dt;
      race.confettiT = 2.2;
      if (race.finishDelay <= 0 && race.state === 'race') race.state = 'results';
    }
    if (race.confettiT > 0) {
      race.confettiT -= dt;
      const cols = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#9b5de5'];
      for (let i = 0; i < 5; i++) {
        emit(race.player.x + (Math.random() - 0.5) * 420, race.player.y - 240, {
          vx: (Math.random() - 0.5) * 90, vy: 130 + Math.random() * 130,
          life: 1.6, size: 6 + Math.random() * 5, grav: 60,
          color: cols[(Math.random() * cols.length) | 0], grow: 0,
        });
      }
    }
  }

  // ---- painting -----------------------------------------------------------
  function drawArch() {
    const s0 = at(0), nx = -Math.sin(s0.ang), ny = Math.cos(s0.ang);
    for (const side of [-1, 1]) {
      const px = s0.x + nx * 138 * side, py = s0.y + ny * 138 * side;
      g.fillStyle = '#073b4c';
      g.beginPath(); g.roundRect(px - 17, py - 17, 34, 34, 8); g.fill();
      g.fillStyle = '#ffd60a';
      g.beginPath(); g.arc(px, py, 11, 0, 7); g.fill();
    }
    g.save();
    g.translate(s0.x, s0.y); g.rotate(s0.ang + Math.PI / 2);
    // chequered ribbon across the road
    for (let i = 0; i < 12; i++) for (let r = 0; r < 2; r++) {
      g.fillStyle = (i + r) % 2 ? '#14161a' : '#ffffff';
      g.fillRect(-138 + i * 23, -46 + r * 23, 23, 23);
    }
    g.fillStyle = '#e63946'; g.strokeStyle = '#ffffff'; g.lineWidth = 4;
    g.beginPath(); g.roundRect(-150, -2, 300, 52, 12); g.fill(); g.stroke();
    g.fillStyle = '#ffffff';
    g.font = '900 31px "Trebuchet MS",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('★ FINISH ★', 0, 25);
    // bunting flags along the ribbon
    const cols = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#9b5de5'];
    for (let i = 0; i < 12; i++) {
      g.fillStyle = cols[i % cols.length];
      const x = -138 + i * 23;
      g.beginPath(); g.moveTo(x, 52); g.lineTo(x + 23, 52); g.lineTo(x + 11, 78);
      g.closePath(); g.fill();
    }
    g.restore();
  }
  function drawBalloons(t) {
    const spots = [[620, 620, '#ef476f'], [2250, 760, '#118ab2'], [1500, 1180, '#ff9f1c']];
    for (const [bx, by, col] of spots) {
      const x = bx + Math.sin(t * 0.11 + bx) * 46, y = by + Math.cos(t * 0.09 + by) * 26;
      g.fillStyle = 'rgba(0,0,0,.16)';
      g.beginPath(); g.ellipse(x + 36, y + 92, 44, 15, 0, 0, 7); g.fill();
      g.save();
      g.beginPath(); g.ellipse(x, y, 52, 62, 0, 0, 7); g.clip();
      for (let i = 0; i < 6; i++) {
        g.fillStyle = i % 2 ? '#ffffff' : col;
        g.fillRect(x - 52 + i * 18, y - 62, 18, 124);
      }
      g.fillStyle = 'rgba(255,255,255,.35)';
      g.beginPath(); g.ellipse(x - 18, y - 26, 14, 26, 0.4, 0, 7); g.fill();
      g.restore();
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2.5;
      g.beginPath(); g.ellipse(x, y, 52, 62, 0, 0, 7); g.stroke();
      g.strokeStyle = 'rgba(60,40,20,.8)'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(x - 16, y + 56); g.lineTo(x - 11, y + 82);
      g.moveTo(x + 16, y + 56); g.lineTo(x + 11, y + 82); g.stroke();
      g.fillStyle = '#8a5a33'; g.fillRect(x - 14, y + 82, 28, 20);
    }
  }
  function drawBoxes(t) {
    for (const box of race.boxes) {
      if (!box.active) continue;
      const bob = Math.sin(t * 3.4 + box.phase) * 6;
      g.save(); g.translate(box.x, box.y + bob);
      g.fillStyle = 'rgba(0,0,0,.25)';
      g.beginPath(); g.ellipse(0, 26 - bob, 24, 8, 0, 0, 7); g.fill();
      const grad = g.createLinearGradient(-24, -24, 24, 24);
      grad.addColorStop(0, '#ffe45e'); grad.addColorStop(0.55, '#ffb703'); grad.addColorStop(1, '#fb8500');
      g.fillStyle = grad; g.strokeStyle = '#ffffff'; g.lineWidth = 4;
      g.beginPath(); g.roundRect(-25, -25, 50, 50, 11); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = 3;
      g.beginPath(); g.roundRect(-16, -16, 32, 32, 8); g.stroke();
      g.fillStyle = '#7a3b00';
      g.font = '900 38px "Trebuchet MS",sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('?', 0, 2);
      g.restore();
    }
  }
  function drawPads(t) {
    for (const pad of PADS) {
      g.save(); g.translate(pad.x, pad.y); g.rotate(pad.ang);
      const pulse = 0.72 + Math.sin(t * 7) * 0.28;
      g.fillStyle = 'rgba(56,189,248,' + pulse + ')';
      for (let i = 0; i < 3; i++) {
        const x = -30 + i * 28;
        g.beginPath();
        g.moveTo(x, -24); g.lineTo(x + 22, 0); g.lineTo(x, 24);
        g.lineTo(x + 9, 0); g.closePath(); g.fill();
      }
      g.restore();
    }
  }
  function drawBananas() {
    for (const b of race.bananas) {
      g.save(); g.translate(b.x, b.y);
      g.fillStyle = 'rgba(0,0,0,.25)';
      g.beginPath(); g.ellipse(2, 8, 20, 7, 0, 0, 7); g.fill();
      g.font = '40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('🍌', 0, 0);
      g.restore();
    }
  }
  function drawLightning() {
    for (const bolt of race.lightning) {
      g.save();
      g.strokeStyle = '#fef08a'; g.lineWidth = 7; g.lineJoin = 'round';
      g.shadowColor = '#facc15'; g.shadowBlur = 22;
      g.beginPath();
      let x = bolt.x + 26, y = bolt.y - 230;
      g.moveTo(x, y);
      const rand = window.WORLD.rng((bolt.x * 10) | 0);
      while (y < bolt.y - 26) { y += 34; x += (rand() - 0.62) * 52; g.lineTo(x, y); }
      g.lineTo(bolt.x, bolt.y);
      g.stroke();
      g.restore();
    }
  }

  function render() {
    const t = race.time + performance.now() / 1000 * (race.staged ? 0.12 : 0);
    // camera: wide on title/grid, glued to the player in the race
    let tx, ty, tz;
    if (race.state === 'title' || race.state === 'countdown') {
      const s0 = at(-160); tx = s0.x + 210; ty = s0.y - 130; tz = 0.74;
    } else {
      const p = race.player;
      tx = p.x + p.vx * 0.34; ty = p.y + p.vy * 0.34; tz = 0.94;
    }
    if (race.staged) { cam.x = tx; cam.y = ty; cam.zoom = tz; }
    else {
      cam.x = lerp(cam.x, tx, 0.09); cam.y = lerp(cam.y, ty, 0.09);
      cam.zoom = lerp(cam.zoom, tz, 0.05);
    }
    const vw = 1280 / cam.zoom, vh = 720 / cam.zoom;
    cam.x = clamp(cam.x, vw / 2 - 130, window.WORLD.W - vw / 2 + 130);
    cam.y = clamp(cam.y, vh / 2 - 130, window.WORLD.H - vh / 2 + 130);

    g.fillStyle = '#12a5c4'; g.fillRect(0, 0, 1280, 720);
    g.save();
    g.translate(640, 360); g.scale(cam.zoom, cam.zoom); g.translate(-cam.x, -cam.y);
    g.drawImage(island, 0, 0);
    drawPads(t);
    drawBoxes(t);
    drawBananas();
    for (const pt of race.particles) {
      g.globalAlpha = clamp(1 - pt.age / pt.life, 0, 1);
      g.fillStyle = pt.color;
      g.beginPath(); g.arc(pt.x, pt.y, pt.size, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    const sorted = race.karts.slice().sort((a, b) => a.y - b.y);
    for (const k of sorted) R.drawKart(g, k, t);
    drawLightning();
    drawArch();
    drawBalloons(t);
    g.restore();
    window.HUD.draw(g, race);
  }

  // ---- screenshot staging (real state, arranged for the camera) ----------
  function place(k, progress, lane, speed) {
    const p = lanePoint(progress, lane);
    k.x = p.x; k.y = p.y; k.ang = p.ang;
    k.vx = Math.cos(p.ang) * (speed || 0);
    k.vy = Math.sin(p.ang) * (speed || 0);
    k.speed = speed || 0;
    k.progress = progress;
    k.prevS = ((progress % LEN) + LEN) % LEN;
    k.hint = null;
    k.lap = clamp(((progress / LEN) | 0) + 1, 1, 3);
    const frac = ((progress % LEN) + LEN) % LEN / LEN;
    k.nextCheck = [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875].filter(f => frac >= f).length;
  }
  function stage(name) {
    resetRace();
    race.staged = true;
    const p = race.player;
    const rivals = race.karts.filter(k => !k.isPlayer);
    if (name === 'grid') {
      race.state = 'countdown'; race.countdownT = 1.4; race.time = 0;
    } else if (name === 'cover') {
      race.state = 'race'; race.time = 47.3;
      const base = LEN * 0.315;
      place(p, base, -18, 470);
      p.boostT = 1.2; p.drifting = true; p.driftT = 0.8; p.slip = 130;
      p.item = 'rocket'; p.lap = 2; p.nextCheck = 3;
      const spots = [[130, 44], [86, -58], [40, 58], [-52, 46], [-96, -52], [-150, 30], [-205, -34]];
      rivals.forEach((k, i) => {
        place(k, base + spots[i][0], spots[i][1], 405);
        k.lap = 2; k.nextCheck = 3;
        if (i === 1) k.item = 'banana';
        if (i === 4) k.shieldT = 4;
      });
      race.bananas.push({ x: p.x + 190, y: p.y + 66, owner: rivals[0], age: 4 });
      for (let i = 0; i < 46; i++) {
        emit(p.x - 30 - Math.random() * 150, p.y + (Math.random() - 0.5) * 74, {
          life: 1, age: Math.random() * 0.5, size: 8 + Math.random() * 12,
          color: i % 3 ? 'rgba(255,255,255,.8)' : 'rgba(94,234,255,.9)', grow: 10,
        });
      }
      banner('💨 DRIFT BOOST!', '', 'rgba(17,138,178,.95)', 999);
    } else if (name === 'items') {
      race.state = 'race'; race.time = 96.8;
      const base = LEN * 2 + LEN * 0.735;
      place(p, base, 6, 430);
      p.lap = 3; p.nextCheck = 5; p.item = 'banana'; p.boostT = 0.6;
      const spots = [[150, -40], [96, 52], [-70, -54], [-128, 44], [-196, -30], [-262, 38], [-330, -44]];
      rivals.forEach((k, i) => {
        place(k, base + spots[i][0], spots[i][1], 398);
        k.lap = 3; k.nextCheck = 5;
      });
      const victim = rivals[0];
      victim.spinT = 0.9; victim.spinAng = 2.2; victim.speed = 60;
      victim.vx *= 0.15; victim.vy *= 0.15;
      race.lightning.push({ x: victim.x, y: victim.y, t: 0.55, from: p });
      race.bananas.push({ x: p.x - 90, y: p.y + 60, owner: p, age: 3 });
      banner('⚡ STORM ZAP!', 'FINAL LAP — rival spun out!', 'rgba(120,60,200,.95)', 999);
    } else if (name === 'finish') {
      race.state = 'results'; race.time = 121.4;
      const base = LEN * 3 + 130;
      place(p, base, 0, 300);
      p.finished = true; p.finishTime = 118.6; p.lap = 3; p.place = 1;
      rivals.forEach((k, i) => {
        place(k, base - 150 - i * 105, i % 2 ? 48 : -48, 350);
        k.lap = 3;
        if (i < 3) { k.finished = true; k.finishTime = 121.2 + i * 2.7; }
      });
      race.confettiT = 2;
      for (let i = 0; i < 130; i++) {
        const cols = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#9b5de5'];
        emit(p.x + (Math.random() - 0.5) * 760, p.y - 300 + Math.random() * 380, {
          life: 2, age: Math.random(), size: 5 + Math.random() * 6,
          color: cols[i % cols.length], grow: 0, vy: 90,
        });
      }
    }
    updateOrder();
    if (name === 'finish') {
      race.order = [p].concat(rivals.slice().sort((a, b) => b.progress - a.progress));
    }
    render();
  }

  // ---- test hook ------------------------------------------------------------
  window.__game = {
    race, start: startCountdown,
    setAuto(v) { race.auto = !!v; },
    setTimeScale(v) { timeScale = v; },
    give(item) { return R.giveItem(race.player, race, item); },
    use() { return R.useItem(race.player, race); },
    place(progress, lane) { place(race.player, progress, lane || 0, race.player.speed); },
    step(seconds) {
      const n = Math.round(seconds * 60);
      for (let i = 0; i < n; i++) update(1 / 60);
      render();
      return window.__game.state();
    },
    state() {
      const p = race.player;
      return {
        state: race.state, time: +race.time.toFixed(2),
        lap: p.lap, pos: race.order.indexOf(p) + 1,
        progress: Math.round(p.progress), speed: Math.round(p.speed),
        surface: p.surface, item: p.item, drifting: p.drifting,
        boost: +Math.max(p.boostT, p.padT).toFixed(2), spin: +p.spinT.toFixed(2),
        shield: +p.shieldT.toFixed(2), finished: p.finished,
        order: race.order.map(k => k.name),
        bananas: race.bananas.length,
        trackLen: Math.round(LEN),
      };
    },
  };

  const shot = params.get('shot');
  if (shot) stage(shot);
  else if (race.auto) startCountdown();

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min(0.05, (now - last) / 1000) * timeScale;
    last = now;
    if (!race.staged) {
      const steps = Math.max(1, Math.round(dt / (1 / 120)));
      for (let i = 0; i < steps; i++) update(dt / steps);
    }
    render();
  }
  requestAnimationFrame(frame);
})();
