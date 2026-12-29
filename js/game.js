(function () {
  const canvas = document.getElementById('game-canvas');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');

  const titleScreen = document.getElementById('title-screen');
  const hud = document.getElementById('hud');
  const controls = document.getElementById('controls');
  const stageClearScreen = document.getElementById('stageclear-screen');
  const gameoverScreen = document.getElementById('gameover-screen');
  const gameoverTitle = document.getElementById('gameover-title');
  const gameoverSub = document.getElementById('gameover-sub');
  const stageBadge = document.getElementById('stage-badge');
  const progressFill = document.getElementById('progress-fill');
  const playerHpFill = document.getElementById('player-hp-fill');
  const windArrow = document.getElementById('wind-arrow');
  const windValue = document.getElementById('wind-value');
  const powerFill = document.getElementById('power-fill');
  const weaponBtn = document.getElementById('weapon-btn');
  const deployBtn = document.getElementById('deploy-btn');
  const nextStageBtn = document.getElementById('next-stage-btn');
  const restartBtn = document.getElementById('restart-btn');
  const noodlePicker = document.getElementById('noodle-picker');
  const diffPicker = document.getElementById('diff-picker');
  const tutorialHint = document.getElementById('tutorial-hint');

  const CHARGE_RATE = 1 / 1.1;
  const MIN_FIRE_CHARGE = 0.28;
  const WEAPON_CYCLE = ['bazooka', 'grenade'];
  const MAX_ENEMIES = 18;

  const game = {
    state: 'TITLE', // TITLE | PLAYING | STAGE_CLEAR | GAME_OVER
    stage: 1,
    noodleKey: 'medium',
    difficulty: 'normal',
    terrain: null,
    levelWidth: 0,
    player: null,
    enemies: [],
    flag: null,
    projectiles: [],
    explosions: [],
    camera: { x: 0 },
    wind: 0,
    weaponKey: 'bazooka',
    charging: false,
    charge: 0,
    grapple: null, // {anchorX, anchorY}
  };

  // ---------- 타이틀 화면: 누들/난이도 선택 ----------
  function buildPickers() {
    NOODLE_ORDER.forEach((key) => {
      const n = NOODLE_TYPES[key];
      const btn = document.createElement('button');
      btn.className = 'pick-btn noodle-pick';
      btn.dataset.key = key;
      btn.innerHTML = `<span class="pick-name">${n.label}</span><span class="pick-sub">${n.labelKo}</span>`;
      btn.addEventListener('click', () => {
        game.noodleKey = key;
        [...noodlePicker.children].forEach((c) => c.classList.remove('selected'));
        btn.classList.add('selected');
      });
      noodlePicker.appendChild(btn);
    });
    noodlePicker.children[1].classList.add('selected'); // medium 기본값

    Object.keys(DIFFICULTIES).forEach((key) => {
      const d = DIFFICULTIES[key];
      const btn = document.createElement('button');
      btn.className = 'pick-btn diff-pick';
      btn.dataset.key = key;
      btn.textContent = d.label;
      btn.addEventListener('click', () => {
        game.difficulty = key;
        [...diffPicker.children].forEach((c) => c.classList.remove('selected'));
        btn.classList.add('selected');
      });
      diffPicker.appendChild(btn);
    });
    diffPicker.children[1].classList.add('selected'); // normal 기본값
  }
  buildPickers();

  // ---------- 스테이지 생성(시드 기반 절차적 생성 → 사실상 무한 맵) ----------
  function buildStage(stageNum) {
    const seed = (stageNum * 7919 + 13) >>> 0;
    const levelWidth = Math.max(LEVEL_BASE_WIDTH, Math.min(LEVEL_MAX_WIDTH, LEVEL_BASE_WIDTH + stageNum * LEVEL_WIDTH_PER_STAGE));
    const terrain = new Terrain(levelWidth, CANVAS_H, seed);
    const placeRand = mulberry32((seed ^ 0x9e3779b9) >>> 0);

    const spawnX = 90;
    const spawnGroundY = terrain.groundHeightAt(spawnX);
    terrain.flattenRange(spawnX - 50, spawnX + 50, spawnGroundY, 40);

    const flagX = levelWidth - 90;
    const flagGroundY = terrain.groundHeightAt(flagX);
    terrain.flattenRange(flagX - 60, flagX + 60, flagGroundY, 50);

    const player = new Worm(spawnX, terrain.groundHeightAt(spawnX) - 0.1, 'player', NOODLE_TYPES[game.noodleKey].label, game.noodleKey);

    const diff = DIFFICULTIES[game.difficulty];
    const enemyCount = Math.max(1, Math.min(MAX_ENEMIES, Math.round(diff.enemyBase + stageNum * diff.enemyPerStage)));
    const enemies = [];
    const usableStart = 320;
    const usableEnd = flagX - 200;
    const span = Math.max(100, usableEnd - usableStart);
    for (let i = 0; i < enemyCount; i++) {
      const t = (i + 0.5) / enemyCount;
      const jitter = (placeRand() - 0.5) * (span / enemyCount) * 0.7;
      const ex = Math.max(usableStart, Math.min(usableEnd, usableStart + t * span + jitter));
      const groundY = terrain.groundHeightAt(ex);
      terrain.flattenRange(ex - 26, ex + 26, groundY, 26);
      const noodleKey = NOODLE_ORDER[Math.floor(placeRand() * NOODLE_ORDER.length)];
      const enemy = new Worm(ex, terrain.groundHeightAt(ex) - 0.1, 'enemy', NOODLE_TYPES[noodleKey].label, noodleKey);
      enemy.maxHp = Math.round(enemy.maxHp * (1 + stageNum * 0.01));
      enemy.hp = enemy.maxHp;
      enemies.push(enemy);
    }

    game.terrain = terrain;
    game.levelWidth = levelWidth;
    game.player = player;
    game.enemies = enemies;
    game.flag = new Flag(flagX, terrain.groundHeightAt(flagX));
    game.projectiles = [];
    game.explosions = [];
    game.camera.x = 0;
    game.wind = (Math.random() - 0.5) * 2 * WIND_MAX;
    game.weaponKey = 'bazooka';
    game.charging = false;
    game.charge = 0;
    game.grapple = null;
    updateWeaponUI();
  }

  function startStage(stageNum) {
    game.stage = stageNum;
    buildStage(stageNum);
    game.state = 'PLAYING';
    stageBadge.textContent = 'STAGE ' + stageNum;
    hud.classList.remove('hidden');
    controls.classList.remove('hidden');
    titleScreen.classList.add('hidden');
    stageClearScreen.classList.add('hidden');
    gameoverScreen.classList.add('hidden');
    Poki.gameplayStart();

    if (stageNum === 1 && !game.tutorialShown) {
      game.tutorialShown = true;
      tutorialHint.classList.remove('hidden');
      clearTimeout(tutorialHint._t);
      tutorialHint._t = setTimeout(() => tutorialHint.classList.add('hidden'), 6000);
    } else {
      tutorialHint.classList.add('hidden');
    }
  }

  // ---------- UI 업데이트 ----------
  function updateHudUI() {
    const p = game.player;
    playerHpFill.style.width = Math.max(0, (p.hp / p.maxHp) * 100) + '%';
    const prog = Math.max(0, Math.min(1, p.x / game.levelWidth));
    progressFill.style.width = prog * 100 + '%';
    windArrow.textContent = game.wind >= 0 ? '→' : '←';
    windValue.textContent = Math.round(Math.abs(game.wind));
  }

  function updateWeaponUI() {
    const w = WEAPONS[game.weaponKey];
    weaponBtn.textContent = (w.key === 'grenade' ? '💥 ' : '💣 ') + w.label;
  }

  function updatePowerUI() {
    powerFill.style.width = (game.charging ? game.charge : 0) * 100 + '%';
  }

  // ---------- 발사/폭발 ----------
  function fireProjectile(shooter, power, weaponKey) {
    const weapon = WEAPONS[weaponKey];
    const speed = weapon.speed * Math.max(MIN_FIRE_CHARGE, power);
    const m = shooter.muzzle;
    const vx = Math.cos(shooter.aimAngle) * speed;
    const vy = Math.sin(shooter.aimAngle) * speed;
    game.projectiles.push(new Projectile(m.x, m.y, vx, vy, weaponKey, shooter));
  }

  function resolveExplosion(pos, weaponKey) {
    const weapon = WEAPONS[weaponKey];
    game.terrain.explodeAt(pos.x, pos.y, weapon.explosionRadius);
    game.explosions.push(new Explosion(pos.x, pos.y, weapon.explosionRadius));
    const diff = DIFFICULTIES[game.difficulty];
    const allWorms = [game.player, ...game.enemies];
    const blastR = weapon.explosionRadius * 1.3;
    allWorms.forEach((w) => {
      if (!w.alive) return;
      const dx = w.x - pos.x;
      const dy = w.y - pos.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > blastR) return;
      const falloff = 1 - d / blastR;
      let dmg = weapon.damage * falloff;
      if (w.team === 'player') dmg *= diff.enemyDamageMul;
      w.takeDamage(dmg);
      const kick = 220 + 260 * falloff;
      const nx = d < 1 ? (Math.random() - 0.5) : dx / d;
      const ny = d < 1 ? -1 : dy / d;
      w.vx += nx * kick;
      w.vy += ny * kick - 80 * falloff;
      w.onGround = false;
    });
  }

  // ---------- 입력 ----------
  const held = { left: false, right: false, aimUp: false, aimDown: false };

  function doJump() { if (game.state === 'PLAYING') game.player.jump(); }
  function doWeaponSwitch() {
    if (game.state !== 'PLAYING') return;
    const idx = WEAPON_CYCLE.indexOf(game.weaponKey);
    game.weaponKey = WEAPON_CYCLE[(idx + 1) % WEAPON_CYCLE.length];
    updateWeaponUI();
  }
  function startCharge() {
    if (game.state !== 'PLAYING' || game.charging) return;
    game.charging = true;
    game.charge = 0;
  }
  function releaseFire() {
    if (game.state !== 'PLAYING' || !game.charging) return;
    fireProjectile(game.player, game.charge, game.weaponKey);
    game.charging = false;
    game.charge = 0;
    tutorialHint.classList.add('hidden');
  }

  // ---------- 갈고리(그래플링 훅): 미사일처럼 조준한 방향으로 실제로 날아가서,
  // 지형이나 적 누들에 꽂히면 그 지점으로 당겨준다. 못 맞히면 그냥 사라진다. ----------
  function fireGrapple() {
    if (game.state !== 'PLAYING' || game.grapple) return;
    const p = game.player;
    const m = p.muzzle;
    game.grapple = {
      state: 'flying',
      x: m.x,
      y: m.y,
      vx: Math.cos(p.aimAngle) * GRAPPLE_SPEED,
      vy: Math.sin(p.aimAngle) * GRAPPLE_SPEED,
      traveled: 0,
      anchorEnemy: null,
      anchorX: 0,
      anchorY: 0,
    };
  }
  function releaseGrapple() { game.grapple = null; }

  function updateGrapple(dt) {
    const gr = game.grapple;
    if (!gr) return;
    const p = game.player;

    if (gr.state === 'flying') {
      // 조준각은 "정면 수평보다 아래"를 표현 못 해서(발사 모델의 한계) 완전 직선으로만 날리면
      // 같은 높이에 서 있는 적 누들은 항상 훌쩍 넘겨버린다. 무기처럼 약하게 중력을 받아 서서히
      // 가라앉게 해서, 평지에 서 있는 상대도 자연스럽게 맞힐 수 있게 한다.
      gr.vy += GRAVITY * 0.85 * dt;
      const stepLen = Math.hypot(gr.vx, gr.vy) * dt;
      const subSteps = Math.max(1, Math.ceil(stepLen / 6)); // 6px 단위로 쪼개 얇은 지형/적을 관통하지 않게
      for (let s = 0; s < subSteps; s++) {
        gr.x += (gr.vx * dt) / subSteps;
        gr.y += (gr.vy * dt) / subSteps;
        gr.traveled += stepLen / subSteps;
        const hitEnemy = game.enemies.find((en) => en.alive && Math.hypot(en.x - gr.x, en.y - en.noodle.thickness - gr.y) < WORM_RADIUS + 7);
        if (hitEnemy) {
          gr.state = 'attached';
          gr.anchorEnemy = hitEnemy;
          p.onGround = false;
          break;
        }
        if (game.terrain.isSolid(gr.x, gr.y)) {
          gr.state = 'attached';
          gr.anchorX = gr.x;
          gr.anchorY = gr.y;
          p.onGround = false;
          break;
        }
        if (gr.traveled >= GRAPPLE_MAX_LENGTH || gr.x < 0 || gr.x > game.levelWidth) {
          game.grapple = null;
          return;
        }
      }
      return;
    }

    // attached: 플레이어를 당긴다. 적에게 걸렸으면 적의 현재 위치를 계속 추적.
    if (gr.anchorEnemy && !gr.anchorEnemy.alive) { game.grapple = null; return; }
    const ax = gr.anchorEnemy ? gr.anchorEnemy.x : gr.anchorX;
    const ay = gr.anchorEnemy ? gr.anchorEnemy.y - gr.anchorEnemy.noodle.thickness : gr.anchorY;
    if (p.onGround) { game.grapple = null; return; }
    const dx = ax - p.x;
    const dy = ay - p.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < WORM_RADIUS + 8) { game.grapple = null; return; }
    p.vx = (dx / dist) * GRAPPLE_PULL_SPEED;
    p.vy = (dy / dist) * GRAPPLE_PULL_SPEED;
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'ArrowLeft') held.left = true;
    if (e.code === 'ArrowRight') held.right = true;
    if (e.code === 'ArrowUp') doJump();
    if (e.code === 'KeyW') held.aimUp = true;
    if (e.code === 'KeyS') held.aimDown = true;
    if (e.code === 'KeyQ') doWeaponSwitch();
    if (e.code === 'KeyE') fireGrapple();
    if (e.code === 'Space') { e.preventDefault(); startCharge(); }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft') held.left = false;
    if (e.code === 'ArrowRight') held.right = false;
    if (e.code === 'KeyW') held.aimUp = false;
    if (e.code === 'KeyS') held.aimDown = false;
    if (e.code === 'KeyE') releaseGrapple();
    if (e.code === 'Space') releaseFire();
  });

  function bindHold(el, onDown, onUp) {
    const down = (ev) => { ev.preventDefault(); onDown(); };
    const up = (ev) => { ev.preventDefault(); onUp && onUp(); };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointerleave', up);
    el.addEventListener('pointercancel', up);
  }
  bindHold(document.getElementById('btn-left'), () => (held.left = true), () => (held.left = false));
  bindHold(document.getElementById('btn-right'), () => (held.right = true), () => (held.right = false));
  bindHold(document.getElementById('btn-jump'), doJump);
  bindHold(document.getElementById('btn-aim-up'), () => (held.aimUp = true), () => (held.aimUp = false));
  bindHold(document.getElementById('btn-aim-down'), () => (held.aimDown = true), () => (held.aimDown = false));
  bindHold(weaponBtn, doWeaponSwitch);
  bindHold(document.getElementById('btn-fire'), startCharge, releaseFire);
  bindHold(document.getElementById('btn-grapple'), fireGrapple, releaseGrapple);

  // 데스크톱: 마우스로 바로 조준 + 클릭(혹은 스페이스)으로 발사 — 훨씬 직관적인 조작
  canvas.addEventListener('pointermove', (ev) => {
    if (ev.pointerType !== 'mouse' || game.state !== 'PLAYING') return;
    const rect = canvas.getBoundingClientRect();
    const localX = (ev.clientX - rect.left) * (CANVAS_W / rect.width);
    const localY = (ev.clientY - rect.top) * (CANVAS_H / rect.height);
    game.player.setAimFromWorld(localX + game.camera.x, localY);
  });
  canvas.addEventListener('pointerdown', (ev) => { if (ev.pointerType === 'mouse') startCharge(); });
  window.addEventListener('pointerup', (ev) => { if (ev.pointerType === 'mouse') releaseFire(); });
  // 오른쪽 클릭 = 갈고리 (데스크톱)
  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
  canvas.addEventListener('pointerdown', (ev) => { if (ev.pointerType === 'mouse' && ev.button === 2) fireGrapple(); });
  window.addEventListener('pointerup', (ev) => { if (ev.pointerType === 'mouse' && ev.button === 2) releaseGrapple(); });

  const AIM_SPEED = 1.7;
  function inputTick(dt) {
    if (game.state !== 'PLAYING') return;
    const p = game.player;
    if (held.left && !held.right) p.tryMove(-1, dt, game.terrain);
    else if (held.right && !held.left) p.tryMove(1, dt, game.terrain);
    else p.stopWalking();
    if (held.aimUp) { p.elevation = Math.min(Math.PI * 0.95, p.elevation + AIM_SPEED * dt); p.updateAimAngle(); }
    if (held.aimDown) { p.elevation = Math.max(Math.PI * 0.07, p.elevation - AIM_SPEED * dt); p.updateAimAngle(); }
    if (game.charging) game.charge = Math.min(1, game.charge + CHARGE_RATE * dt);
  }

  // ---------- 메인 업데이트 ----------
  function update(dt) {
    if (game.state !== 'PLAYING') return;
    inputTick(dt);
    updateGrapple(dt);
    game.player._grappled = !!(game.grapple && game.grapple.state === 'attached');

    game.player.update(dt, game.terrain);
    game.enemies.forEach((en) => en.update(dt, game.terrain));
    game.flag.update(dt);

    game.enemies.forEach((en) => {
      AI.update(en, game.player, dt, (shooter, power, weaponKey) => fireProjectile(shooter, power, weaponKey));
    });

    for (let i = game.projectiles.length - 1; i >= 0; i--) {
      const proj = game.projectiles[i];
      const hit = proj.update(dt, game.terrain, game.wind);
      if (hit) {
        resolveExplosion(hit, proj.weapon.key);
        game.projectiles.splice(i, 1);
      } else if (!proj.alive) {
        game.projectiles.splice(i, 1);
      }
    }
    game.explosions.forEach((ex) => ex.update(dt));
    game.explosions = game.explosions.filter((ex) => ex.alive);

    game.camera.x = Math.max(0, Math.min(game.levelWidth - CANVAS_W, game.player.x - CANVAS_W * 0.42));

    updateHudUI();
    updatePowerUI();

    if (!game.player.alive) {
      gameOver();
      return;
    }
    if (game.player.x >= game.flag.x - 22) {
      stageClear();
    }
  }

  function stageClear() {
    game.state = 'STAGE_CLEAR';
    Poki.gameplayStop();
    document.getElementById('stageclear-sub').textContent =
      game.stage >= MAX_STAGE ? `All ${MAX_STAGE} stages complete! Keep going for endless noodle wars.` : 'Flag reached! On to the next kitchen.';
    stageClearScreen.classList.remove('hidden');
  }

  function gameOver() {
    game.state = 'GAME_OVER';
    Poki.gameplayStop();
    gameoverTitle.textContent = 'NOODLE DOWN!';
    gameoverSub.textContent = `You made it to stage ${game.stage}. Try again!`;
    gameoverScreen.classList.remove('hidden');
  }

  // ---------- 렌더링 ----------
  function drawBackground() {
    // 식탁보 위의 그릇 안을 내려다보는 느낌의 따뜻한 배경
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    grad.addColorStop(0, '#3a2a3f');
    grad.addColorStop(0.55, '#4a3047');
    grad.addColorStop(1, '#5c3a3a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // 은은한 체크무늬 식탁보 패턴
    ctx.save();
    ctx.globalAlpha = 0.05;
    ctx.fillStyle = '#ffffff';
    const checkSize = 40;
    const offX = -((game.camera.x * 0.15) % (checkSize * 2));
    for (let x = offX - checkSize * 2; x < CANVAS_W + checkSize * 2; x += checkSize * 2) {
      for (let y = 0; y < CANVAS_H; y += checkSize * 2) {
        ctx.fillRect(x, y, checkSize, checkSize);
        ctx.fillRect(x + checkSize, y + checkSize, checkSize, checkSize);
      }
    }
    ctx.restore();

    // 모락모락 올라오는 김(스팀)
    const t = performance.now() / 1000;
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    for (let i = 0; i < 7; i++) {
      const x = ((i * 230 - game.camera.x * 0.3 + t * 10) % (CANVAS_W + 300)) - 150;
      const y = ((70 + (i % 3) * 55 - t * 14 * ((i % 2) + 1)) % 220 + 220) % 220;
      ctx.beginPath();
      ctx.ellipse(x, y, 46, 16, Math.sin(t + i) * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function draw() {
    drawBackground();
    if (!game.terrain) return;

    ctx.save();
    ctx.translate(-game.camera.x, 0);
    game.terrain.draw(ctx, game.camera.x, CANVAS_W);
    game.flag.draw(ctx);
    game.enemies.forEach((en) => en.draw(ctx, false));
    if (game.grapple) {
      const gr = game.grapple;
      const p = game.player;
      const hookX = gr.state === 'flying' ? gr.x : (gr.anchorEnemy ? gr.anchorEnemy.x : gr.anchorX);
      const hookY = gr.state === 'flying' ? gr.y : (gr.anchorEnemy ? gr.anchorEnemy.y - gr.anchorEnemy.noodle.thickness : gr.anchorY);
      ctx.save();
      ctx.strokeStyle = '#d8b878';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - p.noodle.thickness - 4);
      ctx.lineTo(hookX, hookY);
      ctx.stroke();
      ctx.save();
      ctx.translate(hookX, hookY);
      ctx.rotate(Math.atan2(gr.vy || 1, gr.vx || 1));
      ctx.fillStyle = '#9a9a9a';
      ctx.beginPath();
      ctx.moveTo(-5, -4);
      ctx.lineTo(5, 0);
      ctx.lineTo(-5, 4);
      ctx.lineTo(-2, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.restore();
    }
    game.player.draw(ctx, true);
    game.projectiles.forEach((p) => p.draw(ctx));
    game.explosions.forEach((ex) => ex.draw(ctx));
    ctx.restore();
  }

  function loop(t) {
    if (!loop.last) loop.last = t;
    const dt = Math.min(0.05, (t - loop.last) / 1000);
    loop.last = t;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  deployBtn.addEventListener('click', () => startStage(1));
  nextStageBtn.addEventListener('click', () => {
    Poki.commercialBreak(() => startStage(game.stage + 1));
  });
  restartBtn.addEventListener('click', () => {
    Poki.commercialBreak(() => startStage(game.stage));
  });

  requestAnimationFrame(loop);
  Poki.loadingFinished();
})();
