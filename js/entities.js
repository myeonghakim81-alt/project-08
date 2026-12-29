// 지렁이 캐릭터
class Worm {
  constructor(x, y, team, name, noodleKey) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.team = team; // 'player' | 'enemy'
    this.name = name;
    this.noodleKey = noodleKey || 'medium';
    this.noodle = NOODLE_TYPES[this.noodleKey];
    this.maxHp = Math.round(WORM_MAX_HP * this.noodle.hpMul);
    this.hp = this.maxHp;
    this.alive = true;
    this.facing = team === 'player' ? 1 : -1;
    this.onGround = false;
    // elevation: 0(정면 수평) ~ PI/2(수직 위) ~ PI(후방 수평) 범위의 사격 고도각
    this.elevation = Math.PI * 0.42;
    this.aimAngle = 0; // 캔버스 좌표계 실제 발사각(라디안), updateAimAngle()로 계산
    this.updateAimAngle();
    this.falling = false;
    this.wobble = Math.random() * Math.PI * 2;
  }

  updateAimAngle() {
    this.aimAngle = this.facing === 1 ? -this.elevation : -(Math.PI - this.elevation);
  }

  get muzzle() {
    return { x: this.x + Math.cos(this.aimAngle) * 16, y: this.y - 6 + Math.sin(this.aimAngle) * 16 };
  }

  takeDamage(dmg) {
    this.hp = Math.max(0, this.hp - dmg * this.noodle.damageTakenMul);
    if (this.hp <= 0) this.alive = false;
  }

  update(dt, terrain) {
    if (!this.alive) return;
    // 중력 + 지형 충돌
    this.vy += GRAVITY * dt;
    let nx = this.x + this.vx * dt;
    let ny = this.y + this.vy * dt;

    // 수평 이동: 벽에 막히면 멈춤(튕겨나온 속도도 제거)
    if (!terrain.isSolid(nx, this.y) && !terrain.isSolid(nx, this.y - 8)) {
      this.x = Math.max(WORM_RADIUS, Math.min(terrain.w - WORM_RADIUS, nx));
    } else {
      this.vx = 0;
    }
    // 수직 이동
    if (terrain.isSolid(this.x, ny + WORM_RADIUS)) {
      // 바닥에 착지
      let gy = ny;
      while (gy < terrain.h && !terrain.isSolid(this.x, gy + WORM_RADIUS)) gy++;
      this.y = gy;
      this.vy = 0;
      this.onGround = true;
      this.falling = false;
      // 착지 마찰: 폭발 넉백으로 생긴 수평 속도를 빠르게 감쇠시켜 영원히 미끄러지지 않게 함
      this.vx *= Math.max(0, 1 - 10 * dt);
      if (Math.abs(this.vx) < 2) this.vx = 0;
    } else {
      this.y = Math.min(terrain.h + 100, ny);
      this.onGround = false;
      if (this.vy > 40) this.falling = true;
      if (this.y > terrain.h + 60) {
        // 맵 밖으로 추락 -> 즉사 (누들 타입과 무관하게 확정 사망)
        this.hp = 0;
        this.alive = false;
      }
    }
  }

  tryMove(dir, dt, terrain) {
    if (!this.onGround) return;
    if (this.facing !== dir) {
      this.facing = dir;
      this.updateAimAngle();
    }
    const step = dir * WORM_MOVE_SPEED * this.noodle.speedMul * dt;
    const nx = Math.max(WORM_RADIUS, Math.min(terrain.w - WORM_RADIUS, this.x + step));
    const groundNow = terrain.groundHeightAt(nx);
    const curGround = terrain.groundHeightAt(this.x);
    // 한 칸 정도 턱/경사는 타고 오르내리게: 지면 높이 차가 크지 않고,
    // 새 위치의 머리 높이에 막힌 게 없으면 이동+스냅
    const climbable = Math.abs(groundNow - curGround) <= 18;
    const headClear = !terrain.isSolid(nx, groundNow - 6) && !terrain.isSolid(nx, groundNow - WORM_RADIUS * 2);
    if (climbable && headClear) {
      this.x = nx;
      this.y = groundNow - 0.1;
    }
  }

  jump() {
    if (this.onGround) {
      this.vy = WORM_JUMP_VY * this.noodle.jumpMul;
      this.onGround = false;
    }
  }

  draw(ctx, isActive, t) {
    if (!this.alive) return;
    const colors = TEAM_COLORS[this.team];
    const n = this.noodle;
    const bodyH = WORM_RADIUS * 2 + n.thickness; // 세로 길이(눕지 않고 서 있는 길이감)
    const bodyW = n.flatShape ? n.thickness + 10 : n.thickness + 4;

    ctx.save();
    ctx.translate(this.x, this.y - bodyH / 2 + 1);

    if (isActive) {
      ctx.save();
      ctx.translate(0, -bodyH / 2 - 14);
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(6, 0);
      ctx.lineTo(0, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 몸통: 누들 타입에 따라 살짝 다른 실루엣(곱슬은 구불구불, 넙적은 넓게)
    ctx.fillStyle = colors.body;
    ctx.strokeStyle = colors.dark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (n.wavy) {
      const wob = Math.sin((t || 0) * 2 + this.wobble) * 2;
      ctx.ellipse(0, 0, bodyW / 2 + 1, bodyH / 2, wob * 0.05, 0, Math.PI * 2);
    } else {
      ctx.ellipse(0, 0, bodyW / 2, bodyH / 2, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();

    // 곱슬 누들: 몸통 위에 꼬불꼬불한 선 장식
    if (n.wavy) {
      ctx.strokeStyle = colors.dark;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = -2; i <= 2; i++) {
        const yy = (i / 2) * (bodyH / 2 - 2);
        ctx.moveTo(-bodyW / 2 + 1, yy);
        ctx.quadraticCurveTo(0, yy - 3, bodyW / 2 - 1, yy);
      }
      ctx.stroke();
    }

    // 눈 (귀여움 포인트)
    const eyeDir = this.facing;
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath();
    ctx.arc(eyeDir * bodyW * 0.22, -bodyH * 0.12, 1.6, 0, Math.PI * 2);
    ctx.arc(eyeDir * bodyW * 0.22, bodyH * 0.1, 1.6, 0, Math.PI * 2);
    ctx.fill();

    // 조준 중인 무기(막대)
    if (isActive) {
      ctx.strokeStyle = colors.dark;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -2);
      ctx.lineTo(Math.cos(this.aimAngle) * 18, -2 + Math.sin(this.aimAngle) * 18);
      ctx.stroke();
    }
    ctx.restore();

    // 이름/체력바
    const barW = 34;
    const bx = this.x - barW / 2;
    const by = this.y - bodyH - 20;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(bx - 1, by - 13, barW + 2, 15);
    ctx.fillStyle = '#fff';
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(this.name, this.x, by - 2);
    ctx.fillStyle = '#3a3f4d';
    ctx.fillRect(bx, by, barW, 5);
    const ratio = this.hp / this.maxHp;
    ctx.fillStyle = ratio > 0.4 ? '#6adf7a' : '#ff5d5d';
    ctx.fillRect(bx, by, barW * ratio, 5);
  }
}

// 투사체 (바주카 / 수류탄 공용)
class Projectile {
  constructor(x, y, vx, vy, weaponKey, owner) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.weapon = WEAPONS[weaponKey];
    this.owner = owner;
    this.alive = true;
    this.fuseLeft = this.weapon.fuse;
    this.trail = [];
  }

  update(dt, terrain, wind) {
    if (!this.alive) return null;
    this.vy += GRAVITY * this.weapon.gravityScale * dt;
    this.vx += wind * this.weapon.windScale * dt;
    let nx = this.x + this.vx * dt;
    let ny = this.y + this.vy * dt;

    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 14) this.trail.shift();

    if (this.fuseLeft != null) {
      this.fuseLeft -= dt;
      if (this.fuseLeft <= 0) {
        this.alive = false;
        return { x: this.x, y: this.y };
      }
    }

    if (nx < 0 || nx > terrain.w || ny > terrain.h + 200) {
      this.alive = false;
      return this.weapon.fuse ? null : { x: Math.max(0, Math.min(terrain.w, nx)), y: Math.min(terrain.h, ny) };
    }

    if (terrain.isSolid(nx, ny)) {
      if (this.weapon.bounce) {
        // 표면 노멀을 간단히 추정: 수직 반사만 처리(충분히 Worms스러움)
        const hitTop = terrain.isSolid(this.x, ny) && !terrain.isSolid(this.x, this.y);
        if (hitTop) this.vy = -this.vy * this.weapon.bounce;
        else this.vx = -this.vx * this.weapon.bounce;
        this.x = this.x;
        this.y = this.y;
        return null;
      }
      this.alive = false;
      return { x: nx, y: ny };
    }

    this.x = nx;
    this.y = ny;
    return null;
  }

  draw(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,210,80,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    this.trail.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    ctx.fillStyle = this.weapon.key === 'grenade' ? '#7a9c4a' : '#ffd23f';
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.weapon.projectileRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

class Explosion {
  constructor(x, y, radius) {
    this.x = x;
    this.y = y;
    this.radius = radius;
    this.age = 0;
    this.duration = 0.35;
    this.alive = true;
  }
  update(dt) {
    this.age += dt;
    if (this.age >= this.duration) this.alive = false;
  }
  draw(ctx) {
    const t = this.age / this.duration;
    const r = this.radius * (0.3 + t * 1.1);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    const grad = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, r);
    grad.addColorStop(0, 'rgba(255,240,180,0.95)');
    grad.addColorStop(0.4, 'rgba(255,150,40,0.8)');
    grad.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(this.x, this.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
