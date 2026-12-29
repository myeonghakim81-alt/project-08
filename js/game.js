(function () {
  const canvas = document.getElementById('game-canvas');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');

  const titleScreen = document.getElementById('title-screen');
  const deployBtn = document.getElementById('deploy-btn');
  const hud = document.getElementById('hud');
  const controlsEl = document.getElementById('controls');
  const gameoverScreen = document.getElementById('gameover-screen');
  const gameoverTitle = document.getElementById('gameover-title');
  const gameoverSub = document.getElementById('gameover-sub');
  const restartBtn = document.getElementById('restart-btn');
  const playerHpFill = document.getElementById('player-hp-fill');
  const enemyHpFill = document.getElementById('enemy-hp-fill');
  const turnBanner = document.getElementById('turn-banner');
  const windArrow = document.getElementById('wind-arrow');
  const windValue = document.getElementById('wind-value');
  const timerBox = document.getElementById('timer-box');
  const weaponBtn = document.getElementById('weapon-btn');
  const powerFill = document.getElementById('power-fill');

  const AIM_SPEED = 1.7; // rad/s
  const ELEV_MIN = Math.PI * 0.07;
  const ELEV_MAX = Math.PI * 0.95;
  const CHARGE_RATE = 1 / 1.1; // 0->1 in ~1.1s
  const MIN_FIRE_CHARGE = 0.22;
  const WEAPON_KEYS = ['bazooka', 'grenade'];

  let game = null;
  let animTime = 0;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function makeTeam(team, seed) {
    const rand = mulberry32(seed);
    const list = [];
    for (let i = 0; i < WORMS_PER_TEAM; i++) {
      const noodleKey = NOODLE_ORDER[i % NOODLE_ORDER.length];
      list.push({ noodleKey, offset: rand() });
    }
    return list;
  }

  function spawnTeam(terrain, team, seed) {
    const defs = makeTeam(team, seed);
    const list = [];
    const zoneStart = team === 'player' ? 40 : terrain.w - 40 - 260;
    const zoneW = 260;
    defs.forEach((def, i) => {
      const x = zoneStart + (i + 0.5) * (zoneW / defs.length) + (def.offset - 0.5) * 14;
      const clampedX = clamp(x, WORM_RADIUS + 2, terrain.w - WORM_RADIUS - 2);
      const y = terrain.groundHeightAt(clampedX) - 0.5;
      const label = NOODLE_TYPES[def.noodleKey].label;
      list.push(new Worm(clampedX, y, team, label, def.noodleKey));
    });
    return list;
  }

  function newGame() {
    const seed = (Date.now() % 1e9) | 0;
    const terrain = new Terrain(CANVAS_W, CANVAS_H, seed);
    const teams = {
      player: spawnTeam(terrain, 'player', seed + 1),
      enemy: spawnTeam(terrain, 'enemy', seed + 2),
    };
    return {
      state: 'PLAYING',
      terrain,
      teams,
      nextIndex: { player: 0, enemy: 0 },
      turnTeam: 'player',
      activeWorm: null,
      phase: 'aim',
      turnTimeLeft: TURN_TIME,
      wind: 0,
      weaponKey: 'bazooka',
      charging: false,
      charge: 0,
      projectiles: [],
      explosions: [],
      settleTimer: 0,
      aiThinkTimer: 0,
      pendingWin: null,
    };
  }

  function teamHpRatio(team) {
    const list = game.teams[team];
    const total = list.reduce((s, w) => s + w.maxHp, 0);
    const cur = list.reduce((s, w) => s + w.hp, 0);
    return total > 0 ? cur / total : 0;
  }

  function updateHpBarsUI() {
    playerHpFill.style.width = Math.round(teamHpRatio('player') * 100) + '%';
    enemyHpFill.style.width = Math.round(teamHpRatio('enemy') * 100) + '%';
  }

  function updateTurnBannerUI() {
    turnBanner.textContent = game.turnTeam === 'player' ? 'YOUR TURN' : "ENEMY'S TURN";
    turnBanner.style.color = game.turnTeam === 'player' ? '#3ddc84' : '#ff8080';
  }

  function updateWindUI() {
    windArrow.textContent = game.wind >= 0 ? '→' : '←';
    windValue.textContent = Math.round(Math.abs(game.wind) / WIND_MAX * 100);
  }

  function updateTimerUI() {
    timerBox.textContent = Math.max(0, Math.ceil(game.turnTimeLeft));
  }

  function updateWeaponBtnUI() {
    const w = WEAPONS[game.weaponKey];
    weaponBtn.textContent = (game.weaponKey === 'grenade' ? '💥 ' : '💣 ') + w.label;
  }

  function updatePowerBarUI() {
    powerFill.style.width = Math.round(game.charge * 100) + '%';
  }

  function startTurn(team) {
    const list = game.teams[team];
    let idx = game.nextIndex[team];
    let found = -1;
    for (let i = 0; i < list.length; i++) {
      const cand = (idx + i) % list.length;
      if (list[cand].alive) { found = cand; break; }
    }
    if (found === -1) return; // 전멸(이 경우는 이미 승패 체크에서 걸러짐)
    game.nextIndex[team] = (found + 1) % list.length;
    game.turnTeam = team;
    game.activeWorm = list[found];
    game.turnTimeLeft = TURN_TIME;
    game.wind = (Math.random() * 2 - 1) * WIND_MAX;
    game.weaponKey = 'bazooka';
    game.phase = 'aim';
    game.charging = false;
    game.charge = 0;
    game.aiThinkTimer = 0.6 + Math.random() * 0.7;
    updateTurnBannerUI();
    updateWindUI();
    updateWeaponBtnUI();
    updatePowerBarUI();
  }

  function fireProjectile() {
    const w = game.activeWorm;
    const weapon = WEAPONS[game.weaponKey];
    const chargeUsed = Math.max(MIN_FIRE_CHARGE, game.charge);
    const speed = weapon.speed * chargeUsed;
    const m = w.muzzle;
    const vx = Math.cos(w.aimAngle) * speed;
    const vy = Math.sin(w.aimAngle) * speed;
    game.projectiles.push(new Projectile(m.x, m.y, vx, vy, game.weaponKey, w));
    game.phase = 'flight';
    game.charging = false;
    game.charge = 0;
    updatePowerBarUI();
  }

  function resolveExplosion(pos, weaponKey) {
    const weapon = WEAPONS[weaponKey];
    game.terrain.explodeAt(pos.x, pos.y, weapon.explosionRadius);
    game.explosions.push(new Explosion(pos.x, pos.y, weapon.explosionRadius));
    ['player', 'enemy'].forEach((team) => {
      game.teams[team].forEach((worm) => {
        if (!worm.alive) return;
        const dx = worm.x - pos.x;
        const dy = worm.y - pos.y;
        const dist = Math.hypot(dx, dy) || 1;
        const falloff = Math.max(0, 1 - dist / (weapon.explosionRadius * 1.3));
        if (falloff > 0) {
          worm.takeDamage(weapon.damage * falloff);
          const kb = 230 * falloff;
          worm.vx += (dx / dist) * kb;
          worm.vy += (dy / dist) * kb - 70 * falloff;
          worm.onGround = false;
        }
      });
    });
  }

  function allSettled() {
    for (const team of ['player', 'enemy']) {
      for (const w of game.teams[team]) {
        if (w.alive && !w.onGround) return false;
      }
    }
    return true;
  }

  function checkWinAndAdvance() {
    const playerAlive = game.teams.player.some((w) => w.alive);
    const enemyAlive = game.teams.enemy.some((w) => w.alive);
    if (!playerAlive || !enemyAlive) {
      gameOver(playerAlive ? 'player' : 'enemy');
      return;
    }
    startTurn(game.turnTeam === 'player' ? 'enemy' : 'player');
  }

  function gameOver(winner) {
    game.state = 'GAMEOVER';
    Poki.gameplayStop();
    gameoverTitle.textContent = winner === 'player' ? 'VICTORY!' : 'DEFEAT...';
    gameoverTitle.style.color = winner === 'player' ? '#3ddc84' : '#ff5d5d';
    gameoverSub.textContent = winner === 'player'
      ? 'All enemy noodles defeated.'
      : 'Your noodle squad was wiped out.';
    hud.classList.add('hidden');
    controlsEl.classList.add('hidden');
    gameoverScreen.classList.remove('hidden');
  }

  // ---- 입력 ----
  const held = { left: false, right: false, aimUp: false, aimDown: false };

  function canPlayerAct() {
    return game && game.state === 'PLAYING' && game.turnTeam === 'player' &&
      (game.phase === 'aim' || game.phase === 'charging');
  }

  function doJump() {
    if (canPlayerAct()) game.activeWorm.jump();
  }
  function doWeaponSwitch() {
    if (!canPlayerAct()) return;
    const i = WEAPON_KEYS.indexOf(game.weaponKey);
    game.weaponKey = WEAPON_KEYS[(i + 1) % WEAPON_KEYS.length];
    updateWeaponBtnUI();
  }
  function startCharge() {
    if (!canPlayerAct() || game.charging) return;
    game.phase = 'charging';
    game.charging = true;
    game.charge = 0;
  }
  function releaseFire() {
    if (game.turnTeam === 'player' && game.phase === 'charging') {
      fireProjectile();
    }
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowLeft') held.left = true;
    if (e.code === 'ArrowRight') held.right = true;
    if (e.code === 'KeyW') held.aimUp = true;
    if (e.code === 'KeyS') held.aimDown = true;
    if (e.code === 'ArrowUp') doJump();
    if (e.code === 'KeyQ') doWeaponSwitch();
    if (e.code === 'Space') { e.preventDefault(); startCharge(); }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft') held.left = false;
    if (e.code === 'ArrowRight') held.right = false;
    if (e.code === 'KeyW') held.aimUp = false;
    if (e.code === 'KeyS') held.aimDown = false;
    if (e.code === 'Space') releaseFire();
  });

  function bindHold(id, onDown, onUp) {
    const el = document.getElementById(id);
    const down = (ev) => { ev.preventDefault(); onDown(); };
    const up = (ev) => { ev.preventDefault(); onUp && onUp(); };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointerleave', up);
    el.addEventListener('pointercancel', up);
  }
  bindHold('btn-left', () => (held.left = true), () => (held.left = false));
  bindHold('btn-right', () => (held.right = true), () => (held.right = false));
  bindHold('btn-aim-up', () => (held.aimUp = true), () => (held.aimUp = false));
  bindHold('btn-aim-down', () => (held.aimDown = true), () => (held.aimDown = false));
  bindHold('btn-jump', doJump, null);
  bindHold('btn-fire', startCharge, releaseFire);
  weaponBtn.addEventListener('click', doWeaponSwitch);

  function inputTick(dt) {
    if (!canPlayerAct()) return;
    const w = game.activeWorm;
    if (held.left) w.tryMove(-1, dt, game.terrain);
    if (held.right) w.tryMove(1, dt, game.terrain);
    if (held.aimUp) { w.elevation = clamp(w.elevation + AIM_SPEED * dt, ELEV_MIN, ELEV_MAX); w.updateAimAngle(); }
    if (held.aimDown) { w.elevation = clamp(w.elevation - AIM_SPEED * dt, ELEV_MIN, ELEV_MAX); w.updateAimAngle(); }
  }

  // ---- 메인 루프 ----
  function update(dt) {
    animTime += dt;
    // 물리: 모든 지렁이
    ['player', 'enemy'].forEach((team) => game.teams[team].forEach((w) => w.update(dt, game.terrain)));

    // 투사체
    for (let i = game.projectiles.length - 1; i >= 0; i--) {
      const p = game.projectiles[i];
      const hit = p.update(dt, game.terrain, game.wind);
      if (hit) {
        resolveExplosion(hit, p.weapon.key);
        game.projectiles.splice(i, 1);
      } else if (!p.alive) {
        game.projectiles.splice(i, 1);
      }
    }
    // 폭발 이펙트
    for (let i = game.explosions.length - 1; i >= 0; i--) {
      game.explosions[i].update(dt);
      if (!game.explosions[i].alive) game.explosions.splice(i, 1);
    }

    if (game.state !== 'PLAYING') return;

    if (game.phase === 'aim') {
      if (game.turnTeam === 'player') {
        inputTick(dt);
        game.turnTimeLeft -= dt;
        if (game.turnTimeLeft <= 0) { game.phase = 'settle'; game.settleTimer = 0.4; }
      } else {
        game.aiThinkTimer -= dt;
        if (game.aiThinkTimer <= 0) {
          const decision = AI.decide(game.activeWorm, game.teams.player, game.weaponKey);
          if (decision) {
            game.activeWorm.facing = decision.facing;
            game.activeWorm.elevation = decision.elevation;
            game.activeWorm.updateAimAngle();
            game.weaponKey = decision.weaponKey;
            game.charge = decision.power;
            fireProjectile();
          } else {
            game.phase = 'settle'; game.settleTimer = 0.4;
          }
        }
      }
    } else if (game.phase === 'charging') {
      game.charge = clamp(game.charge + dt * CHARGE_RATE, 0, 1);
      updatePowerBarUI();
      game.turnTimeLeft -= dt;
      if (game.turnTimeLeft <= 0) fireProjectile();
    } else if (game.phase === 'flight') {
      if (game.projectiles.length === 0 && game.explosions.length === 0) {
        game.phase = 'settle';
        game.settleTimer = 0.5;
      }
    } else if (game.phase === 'settle') {
      game.settleTimer -= dt;
      if (game.settleTimer <= 0 && allSettled() && game.projectiles.length === 0) {
        checkWinAndAdvance();
      }
    }

    updateHpBarsUI();
    if (game.turnTeam === 'player') updateTimerUI();
  }

  function drawBackground() {
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    grad.addColorStop(0, '#1b2440');
    grad.addColorStop(1, '#0a0e18');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    // 먼 구름 몇 개
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 5; i++) {
      const cx = ((i * 220) + (animTime * 6)) % (CANVAS_W + 160) - 80;
      ctx.beginPath();
      ctx.ellipse(cx, 60 + (i % 3) * 30, 50, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function draw() {
    drawBackground();
    game.terrain.draw(ctx);
    ['player', 'enemy'].forEach((team) => {
      game.teams[team].forEach((w) => w.draw(ctx, w === game.activeWorm && game.state === 'PLAYING', animTime));
    });
    game.projectiles.forEach((p) => p.draw(ctx));
    game.explosions.forEach((e) => e.draw(ctx));
  }

  let lastT = performance.now();
  function loop(t) {
    const dt = Math.min(0.05, (t - lastT) / 1000);
    lastT = t;
    if (game) {
      update(dt);
      draw();
    }
    requestAnimationFrame(loop);
  }

  function startMatch() {
    game = newGame();
    titleScreen.classList.add('hidden');
    gameoverScreen.classList.add('hidden');
    hud.classList.remove('hidden');
    controlsEl.classList.remove('hidden');
    startTurn('player');
    Poki.gameplayStart();
  }

  deployBtn.addEventListener('click', startMatch);
  restartBtn.addEventListener('click', () => {
    Poki.commercialBreak(() => startMatch());
  });

  requestAnimationFrame(loop);
  Poki.loadingFinished();
})();
