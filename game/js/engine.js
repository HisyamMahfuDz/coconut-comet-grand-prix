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
    finishDelay: -1, confettiT: 0, coverLogo: false, camShot: null,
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
    race.coverLogo = false; race.camShot = null;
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
          life: 0.4, size: 2.6, grow: 0, streak: 26, ang: k.ang,
          color: k.driftT > 0.55 ? 'rgba(94,234,255,.95)' : 'rgba(255,255,255,.8)',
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
        banner('DRIFT BOOST!', '', 'rgba(17,138,178,.95)', 1.4);
        window.SFX.boost();
      } else if (ev.type === 'lap' && ev.kart === p) {
        if (ev.lap === 3) { banner('FINAL LAP!', 'bring it home!', 'rgba(230,57,70,.95)'); window.SFX.lap(true); }
        else { banner('LAP ' + ev.lap + ' / 3', '', 'rgba(17,138,178,.95)', 1.5); window.SFX.lap(false); }
      } else if (ev.type === 'spin') {
        if (ev.kart === p) { banner('SPUN OUT!', '', 'rgba(230,57,70,.95)', 1.5); window.SFX.spin(); }
        else if (ev.cause === 'storm') window.SFX.zap();
      } else if (ev.type === 'blocked' && ev.kart === p) {
        banner('SHIELD BLOCKED IT!', '', 'rgba(6,150,110,.95)', 1.5);
      } else if (ev.type === 'item' && ev.kart === p) {
        if (ev.item === 'rocket') { banner('ROCKET BOOST!', '', 'rgba(230,110,20,.95)', 1.3); window.SFX.boost(); }
        else if (ev.item === 'storm') { banner('STORM ZAP!', 'rival spun out', 'rgba(120,60,200,.95)', 1.5); window.SFX.zap(); }
        else if (ev.item === 'shield') { banner('COCO SHIELD!', '', 'rgba(6,150,110,.95)', 1.3); window.SFX.shield(); }
        else if (ev.item === 'banana') { banner('BANANA DROPPED!', '', 'rgba(190,150,10,.95)', 1.2); window.SFX.banana(); }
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
            banner('COCO CRATE: ' + R.ITEM_LABEL[got] + '!', 'press SPACE to use', 'rgba(122,59,0,.95)', 1.4);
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
          if (k.isPlayer) { banner('BOOST PAD!', '', 'rgba(11,61,145,.95)', 1.1); window.SFX.boost(); }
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
      g.beginPath(); g.moveTo(x + 3, 52); g.lineTo(x + 20, 52); g.lineTo(x + 11, 66);
      g.closePath(); g.fill();
    }
    g.restore();
  }
  function drawBalloons(t) {
    // moored over the infield/lake, never over the grid or shortcut
    const spots = [[620, 620, '#ef476f'], [1760, 830, '#118ab2'], [1500, 1180, '#ff9f1c']];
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
    // glowing cracked-coconut crates (art shared with the dash)
    for (const box of race.boxes) {
      if (!box.active) continue;
      window.HUD.drawCrate(g, box.x, box.y, 0.8, t, box.phase);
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
      g.fillStyle = 'rgba(0,0,0,.28)';
      g.beginPath(); g.ellipse(b.x + 3, b.y + 16, 30, 9, 0, 0, 7); g.fill();
      window.HUD.drawBananaPeel(g, b.x, b.y, 0.95, (b.x * 0.01) % 1.2 - 0.6);
    }
  }
  function drawLightning() {
    for (const bolt of race.lightning) {
      const rand = window.WORLD.rng((bolt.x * 10 + bolt.y) | 0);
      // jagged main channel from a storm cloud down to the victim
      const pts = [];
      let x = bolt.x + 34, y = bolt.y - 248;
      pts.push([x, y]);
      while (y < bolt.y - 30) {
        y += 30 + rand() * 16;
        x += (rand() - 0.58) * 64;
        pts.push([x, y]);
      }
      pts.push([bolt.x, bolt.y - 6]);
      g.save();
      g.lineJoin = 'round'; g.lineCap = 'round';
      // storm cloud the bolt falls from
      g.fillStyle = 'rgba(70,84,102,.92)';
      for (const [cx, cy, r] of [[-34, -254, 30], [2, -270, 38], [40, -252, 28]]) {
        g.beginPath(); g.arc(bolt.x + cx, bolt.y + cy, r, 0, 7); g.fill();
      }
      g.fillRect(bolt.x - 62, bolt.y - 260, 128, 26);
      // outer glow, bright channel, white core
      for (const [width, style, blur] of [
        [17, 'rgba(250,204,21,.4)', 30],
        [9, '#fde047', 22],
        [4, '#ffffff', 10],
      ]) {
        g.strokeStyle = style; g.lineWidth = width;
        g.shadowColor = '#facc15'; g.shadowBlur = blur;
        g.beginPath();
        pts.forEach(([px, py], i) => { if (i) g.lineTo(px, py); else g.moveTo(px, py); });
        g.stroke();
      }
      // forked branches splitting off the main channel
      g.shadowBlur = 16;
      for (const atIdx of [2, 4, 6]) {
        if (!pts[atIdx]) continue;
        const [bx, by] = pts[atIdx];
        const dir = atIdx % 4 === 2 ? 1 : -1;
        for (const [width, style] of [[6, 'rgba(253,224,71,.85)'], [2.5, '#ffffff']]) {
          g.strokeStyle = style; g.lineWidth = width;
          g.beginPath(); g.moveTo(bx, by);
          g.lineTo(bx + dir * (34 + rand() * 22), by + 34);
          g.lineTo(bx + dir * (52 + rand() * 26), by + 74);
          g.stroke();
        }
      }
      // impact burst: shock ring + radiating sparks at the victim
      g.shadowBlur = 18;
      g.strokeStyle = 'rgba(253,224,71,.9)'; g.lineWidth = 5;
      g.beginPath(); g.arc(bolt.x, bolt.y, 58, 0, 7); g.stroke();
      g.strokeStyle = '#ffffff'; g.lineWidth = 4;
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4 + 0.4;
        g.beginPath();
        g.moveTo(bolt.x + Math.cos(a) * 34, bolt.y + Math.sin(a) * 34);
        g.lineTo(bolt.x + Math.cos(a) * 66, bolt.y + Math.sin(a) * 66);
        g.stroke();
      }
      g.restore();
    }
  }

  function render() {
    const t = race.time + performance.now() / 1000 * (race.staged ? 0.12 : 0);
    // camera: wide on title/grid, glued to the player in the race
    let tx, ty, tz;
    if (race.camShot) {
      tx = race.camShot.x; ty = race.camShot.y; tz = race.camShot.zoom;
    } else if (race.state === 'title' || race.state === 'countdown') {
      // frame the whole painted grid plus the FINISH gantry ahead of it
      tx = 1046; ty = 1436; tz = 0.92;
    } else {
      const p = race.player;
      tx = p.x + p.vx * 0.34; ty = p.y + p.vy * 0.34; tz = 0.98;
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
    drawBalloons(t);   // behind karts/crates so they never hide the action
    drawPads(t);
    drawBoxes(t);
    drawBananas();
    for (const pt of race.particles) {
      g.globalAlpha = clamp(1 - pt.age / pt.life, 0, 1);
      if (pt.streak) {
        g.strokeStyle = pt.color; g.lineWidth = pt.size; g.lineCap = 'round';
        g.beginPath(); g.moveTo(pt.x, pt.y);
        g.lineTo(pt.x - Math.cos(pt.ang || 0) * pt.streak,
                 pt.y - Math.sin(pt.ang || 0) * pt.streak);
        g.stroke();
      } else {
        g.fillStyle = pt.color;
        g.beginPath(); g.arc(pt.x, pt.y, pt.size, 0, 7); g.fill();
      }
    }
    g.globalAlpha = 1;
    const sorted = race.karts.slice().sort((a, b) => a.y - b.y);
    for (const k of sorted) R.drawKart(g, k, t);
    drawLightning();
    drawArch();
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
      // Real grid on the southern straight: painted staggered slots,
      // all eight karts facing east, FINISH gantry ahead, start lights
      // up in the top strip where they hide nobody.
      race.state = 'countdown'; race.countdownT = 1.4; race.time = 0;
    } else if (name === 'cover') {
      // Tight pack on the south-east curve, camera pulled in close,
      // broadcast logo plate up top and a small drift banner under it.
      race.state = 'race'; race.time = 47.3; race.coverLogo = true;
      const base = LEN + LEN * 0.192;
      place(p, base, -16, 478);
      p.boostT = 1.2; p.drifting = true; p.driftT = 0.8; p.slip = 130;
      p.item = 'rocket'; p.lap = 2; p.nextCheck = 1;
      const spots = [[132, 44], [84, -54], [38, 56], [-58, 52],
                     [-110, -44], [-160, 38], [-210, -30]];
      rivals.forEach((k, i) => {
        place(k, base + spots[i][0], spots[i][1], 412);
        k.lap = 2; k.nextCheck = 1;
        if (i === 1) k.item = 'banana';
        if (i === 4) k.shieldT = 4;
      });
      const peel = lanePoint(base + 170, -36);
      race.bananas.push({ x: peel.x, y: peel.y, owner: rivals[0], age: 4 });
      // drift smoke + cyan sparks streaming off the player's rear tyres
      for (let i = 0; i < 52; i++) {
        const back = 26 + Math.random() * 190;
        const side = 14 + Math.random() * 40;   // trail on the open side
        emit(p.x - Math.cos(p.ang) * back + Math.sin(p.ang) * side +
               (Math.random() - 0.5) * 30,
             p.y - Math.sin(p.ang) * back - Math.cos(p.ang) * side +
               (Math.random() - 0.5) * 30, {
          life: 1, age: Math.random() * 0.35, size: 2.4 + Math.random() * 1.8,
          streak: 24 + Math.random() * 30, ang: p.ang, grow: 0,
          color: i % 2 ? 'rgba(255,255,255,.85)' : 'rgba(94,234,255,.95)',
        });
      }
      race.camShot = { x: p.x + 38, y: p.y - 36, zoom: 1.32 };
      banner('DRIFT BOOST!', '', 'rgba(17,138,178,.95)', 999);
    } else if (name === 'items') {
      // Final lap at the dirt-shortcut mouth: sign and dirt track in
      // frame, shield bubbles up, a banana peel on the racing line and
      // the storm bolt branching down onto the spinning leader.
      race.state = 'race'; race.time = 96.8;
      const base = LEN * 2 + LEN * 0.284;
      place(p, base - 34, -8, 432);
      p.lap = 3; p.nextCheck = 2; p.item = 'storm'; p.shieldT = 5;
      const spots = [[152, 22], [86, -52], [-62, -54], [-122, 50],
                     [-182, -38], [-228, 42], [-272, -30]];
      rivals.forEach((k, i) => {
        place(k, base + spots[i][0], spots[i][1], 398);
        k.lap = 3; k.nextCheck = 2;
      });
      rivals[3].shieldT = 4;
      const victim = rivals[0];
      victim.spinT = 0.95; victim.spinAng = 2.4; victim.speed = 55;
      victim.vx *= 0.14; victim.vy *= 0.14;
      race.lightning.push({ x: victim.x, y: victim.y, t: 0.55, from: p });
      const peelA = lanePoint(base + 58, 42);
      const peelB = lanePoint(base - 96, -44);
      race.bananas.push({ x: peelA.x, y: peelA.y, owner: rivals[1], age: 3 });
      race.bananas.push({ x: peelB.x, y: peelB.y, owner: p, age: 5 });
      race.camShot = { x: 2337, y: 775, zoom: 1.08 };
      banner('STORM ZAP!', 'FINAL LAP - rival spun out!', 'rgba(120,60,200,.95)', 999);
    } else if (name === 'finish') {
      // Results table alone on screen (race HUD hidden by hud.js),
      // clock frozen at the player's finish time, confetti in front.
      race.state = 'results'; race.time = 126.6;
      const base = LEN * 3 + 150;
      place(p, base, -6, 300);
      p.finished = true; p.finishTime = 118.6; p.lap = 3; p.place = 1;
      rivals.forEach((k, i) => {
        place(k, base - 185 - i * 128, i % 2 ? 48 : -48, 350);
        k.lap = 3;
        if (i < 3) { k.finished = true; k.finishTime = 121.2 + i * 2.7; }
      });
      race.camShot = { x: 1010, y: 1430, zoom: 0.9 };
      race.confettiT = 2;
      for (let i = 0; i < 90; i++) {
        const cols = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#9b5de5'];
        emit(p.x + (Math.random() - 0.5) * 900, p.y - 320 + Math.random() * 420, {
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
