// 지렁이(누들) 캐릭터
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
    this.wobble = Math.random() * Math.PI * 2;
    this.animPhase = 0;
    // 적 전용 AI 상태
    this.aiCooldown = 0.6 + Math.random() * 0.6;
    this.aiActivated = false;
  }

  updateAimAngle() {
    this.aimAngle = this.facing === 1 ? -this.elevation : -(Math.PI - this.elevation);
  }

  // 마우스/포인터 위치(월드 좌표)를 보고 직접 조준: 더 직관적인 데스크톱 조작용
  setAimFromWorld(wx, wy) {
    const headY = this.y - this.noodle.thickness - 4;
    const dx = wx - this.x;
    const dy = wy - headY;
    if (Math.abs(dx) > 4) this.facing = dx >= 0 ? 1 : -1;
    const rawAngle = Math.atan2(dy, dx);
    // elevation 모델은 0~PI(정면 수평~후방 수평)만 지원한다. 마우스가 정면 기준 수평보다
    // 아래(지원 범위 밖)를 가리키면 음수가 나오는데, 이전엔 여기서 2π로 wrap해버려
    // 거의 정반대 방향(후방 근처)으로 clamp되는 버그가 있었다. wrap 없이 바로 clamp.
    const elevation = this.facing === 1 ? -rawAngle : Math.PI + rawAngle;
    this.elevation = Math.max(Math.PI * 0.05, Math.min(Math.PI * 0.95, elevation));
    this.updateAimAngle();
  }

  get muzzle() {
    return { x: this.x + Math.cos(this.aimAngle) * (this.noodle.length + 4), y: this.y - this.noodle.thickness - 4 + Math.sin(this.aimAngle) * (this.noodle.length + 4) };
  }

  takeDamage(dmg) {
    this.hp = Math.max(0, this.hp - dmg * this.noodle.damageTakenMul);
    if (this.hp <= 0) this.alive = false;
  }

  update(dt, terrain) {
    if (!this.alive) return;
    // 갈고리에 매달려 당겨지는 중에는 속도(vx/vy)를 전적으로 갈고리 쪽에서 매 프레임
    // 정해준다. 여기서 평소처럼 중력을 더하고 착지 판정을 하면, 아직 땅 위에 있던
    // 발밑이 그대로 "착지"로 재판정되어 onGround가 곧바로 true로 되돌아가고, 그래서
    // 당기는 로직이 "이미 땅이네" 하고 즉시 멈춰버리는 버그가 있었다. 매달린 동안은
    // 위치만 그대로 옮기고 중력/착지 로직 전체를 건너뛴다.
    if (this._grappled) {
      this.x = Math.max(WORM_RADIUS, Math.min(terrain.w - WORM_RADIUS, this.x + this.vx * dt));
      this.y += this.vy * dt;
      this.animPhase += dt * 4;
      if (this.y > terrain.h + 60) {
        this.hp = 0;
        this.alive = false;
      }
      return;
    }
    const moving = Math.abs(this.vx) > 5 || !this.onGround;
    if (this.onGround && (this._walking)) this.animPhase += dt * 9;
    else if (!this.onGround) this.animPhase += dt * 4;

    this.vy += GRAVITY * dt;
    let nx = this.x + this.vx * dt;
    let ny = this.y + this.vy * dt;

    if (!terrain.isSolid(nx, this.y) && !terrain.isSolid(nx, this.y - 8)) {
      this.x = Math.max(WORM_RADIUS, Math.min(terrain.w - WORM_RADIUS, nx));
    } else {
      this.vx = 0;
    }
    // 폭발로 지형이 들쭉날쭉해지면 폭 1~2px짜리 뾰족한 파편이 "단단한 바닥"으로 오판되어,
    // 실제로는 허공인데 그 자리에서 멈춰(붕 뜬 것처럼 보이며) 더 이상 가라앉지 않는 버그가 있었다.
    // solidFootprint()로 좌우 폭이 있는 진짜 발판인지 먼저 확인하고, localSurfaceNear()가 근처에서
    // 확실한 표면을 못 찾으면(null) "착지"로 단정 짓지 말고 계속 낙하시킨다.
    if (terrain.solidFootprint(this.x, ny + WORM_RADIUS)) {
      const range = Math.max(60, Math.ceil(ny - this.y) + 40);
      const surf = terrain.localSurfaceNear(this.x, this.y, range);
      if (surf != null) {
        // 살짝 "+" 쪽으로(지형 쪽으로) 파고들게 한다: isSolid()가 정수 좌표를 내림(truncate)
        // 해서 보기 때문에, 반대로 "-"를 주면 픽셀 경계에서 한 칸 모자라 허공으로 판정되어
        // 매 프레임 재검증(solidFootprint)에 걸려 다시 onGround=false가 되는 버그가 있었다.
        this.y = surf + 0.1;
        this.vy = 0;
        this.onGround = true;
        this.vx *= Math.max(0, 1 - 10 * dt);
        if (Math.abs(this.vx) < 2) this.vx = 0;
      } else {
        this.y = Math.min(terrain.h + 100, ny);
        this.onGround = false;
      }
    } else {
      this.y = Math.min(terrain.h + 100, ny);
      this.onGround = false;
    }
    if (this.y > terrain.h + 60) {
      this.hp = 0;
      this.alive = false;
    }
    // 안전장치: 위 로직의 어떤 경로로든 onGround=true인데 실제 발밑이 완전히 허공인 상태가
    // 남아있으면(붕 뜬 것처럼 보임) 낙하로 전환한다. 방금 착지시킨 지점은 픽셀 경계상에서
    // 발밑 정확히 1px 안쪽일 수 있으므로, 착지 로직과 충돌해 매 프레임 떨리지 않도록
    // ±1px 여유를 둔다(완전히 비어있을 때만, 즉 진짜 허공일 때만 걸러낸다).
    if (this.onGround && !terrain.solidFootprint(this.x, this.y + WORM_RADIUS - 1) && !terrain.solidFootprint(this.x, this.y + WORM_RADIUS + 1)) {
      this.onGround = false;
    }
  }

  tryMove(dir, dt, terrain) {
    this._walking = true;
    if (!this.onGround) return;
    if (this.facing !== dir) {
      this.facing = dir;
      this.updateAimAngle();
    }
    const step = dir * WORM_MOVE_SPEED * this.noodle.speedMul * dt;
    const nx = Math.max(WORM_RADIUS, Math.min(terrain.w - WORM_RADIUS, this.x + step));
    // groundHeightAt()은 크레이터/오버행 위에서 틀린 지점을 찾을 수 있어 현재 y 근처만 훑는다
    const groundNow = terrain.localSurfaceNear(nx, this.y, 40);
    if (groundNow == null) return; // 바로 앞이 낭떠러지면 걷지 않고 멈춤(걸어서 떨어지지 않게)
    const climbable = Math.abs(groundNow - this.y) <= 18;
    const headClear = !terrain.isSolid(nx, groundNow - 6) && !terrain.isSolid(nx, groundNow - WORM_RADIUS * 2);
    if (climbable && headClear) {
      this.x = nx;
      this.y = groundNow + 0.1;
    }
  }

  stopWalking() { this._walking = false; }

  jump() {
    if (this.onGround) {
      this.vy = WORM_JUMP_VY * this.noodle.jumpMul;
      this.onGround = false;
    }
  }

  // 머리(얼굴) 기준 좌표 - 몸통 길이만큼 전방에 위치
  get headLocal() {
    const n = this.noodle;
    return { x: n.length * 0.55, y: -n.thickness * 0.3 };
  }

  draw(ctx, isActive, t) {
    if (!this.alive) return;
    const colors = TEAM_COLORS[this.team];
    const n = this.noodle;
    const groundY = this.y;

    // 바닥 그림자
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.ellipse(this.x, groundY + 2, n.length * 0.55, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    // 바닥에 붙어 있도록 원점을 지표면에 그대로 둔다(예전엔 위로 들뜨는 오프셋+아이들 bob 때문에 붕 떠보였음)
    ctx.translate(this.x, groundY);

    if (isActive) {
      ctx.save();
      ctx.translate(0, -n.thickness - 22);
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(6, 0);
      ctx.lineTo(0, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 몸통(국수 가닥): 꼬리는 가늘고 머리 쪽은 굵게 점점 두꺼워지는 "면발 한 가닥" 형태.
    // 바닥에 닿는 중심선을 기준으로 위로만 구불거려서(항상 음수) 떠 보이지 않게 한다.
    const dir = this.facing;
    const segs = 9;
    const waveSpeed = this.onGround && this._walking ? 1 : 0.4;
    const waveMix = n.wavy ? 1.7 : 0.75;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs; // 0=꼬리 1=머리
      const lx = dir * (-n.length + u * n.length * 1.15);
      const r = n.thickness * (0.42 + 0.58 * u);
      const waveUp = (0.5 + 0.5 * Math.sin(u * Math.PI * 2.1 + this.animPhase * waveSpeed + this.wobble)) * n.waveAmp * waveMix * (1 - u * 0.35);
      const ly = -r * 0.9 - waveUp;
      pts.push({ x: lx, y: ly, r });
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const strokeSegments = (color, widthScale, yOffset) => {
      ctx.strokeStyle = color;
      for (let i = 0; i < pts.length - 1; i++) {
        ctx.lineWidth = Math.max(0.6, (pts[i].r + pts[i + 1].r) * widthScale);
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y + (yOffset || 0));
        ctx.lineTo(pts[i + 1].x, pts[i + 1].y + (yOffset || 0));
        ctx.stroke();
      }
    };
    strokeSegments(NOODLE_BASE.fill, 1);
    strokeSegments(NOODLE_BASE.dark, 0.18); // 테두리
    strokeSegments(NOODLE_BASE.glossy, 0.26, -n.thickness * 0.3); // 윤기 하이라이트

    // 넙적한 누들: 몸통 위에 리본 하이라이트
    if (n.flatShape) {
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      for (let i = 0; i < pts.length - 1; i++) {
        ctx.lineWidth = Math.max(1, (pts[i].r + pts[i + 1].r) * 0.3);
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y - n.thickness * 0.15);
        ctx.lineTo(pts[i + 1].x, pts[i + 1].y - n.thickness * 0.15);
        ctx.stroke();
      }
    }

    // 머리(얼굴) - 작은 화면에서도 또렷하게 보이도록 넉넉한 "치비" 비율로
    const head = pts[pts.length - 1];
    const headR = n.thickness * 0.78 + 3.6;
    ctx.fillStyle = NOODLE_BASE.fill;
    ctx.strokeStyle = NOODLE_BASE.dark;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(head.x, head.y, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 머리띠(팀 색 액세서리) - 몸 전체를 팀 색으로 칠하는 대신 이걸로 아군/적 구분
    const bandY = head.y - headR * 0.1;
    ctx.strokeStyle = colors.body;
    ctx.lineWidth = headR * 0.42;
    ctx.beginPath();
    ctx.moveTo(head.x - headR * 0.95, bandY);
    ctx.lineTo(head.x + headR * 0.95, bandY);
    ctx.stroke();
    ctx.strokeStyle = colors.dark;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(head.x - headR * 0.95, bandY - headR * 0.21);
    ctx.lineTo(head.x + headR * 0.95, bandY - headR * 0.21);
    ctx.moveTo(head.x - headR * 0.95, bandY + headR * 0.21);
    ctx.lineTo(head.x + headR * 0.95, bandY + headR * 0.21);
    ctx.stroke();
    // 머리띠 매듭(뒤쪽으로 펄럭)
    ctx.fillStyle = colors.body;
    ctx.beginPath();
    ctx.moveTo(head.x - dir * headR * 0.95, bandY - headR * 0.2);
    ctx.lineTo(head.x - dir * headR * 1.5, bandY - headR * 0.05 + Math.sin(this.wobble + (t || 0) * 2) * 1.5);
    ctx.lineTo(head.x - dir * headR * 0.95, bandY + headR * 0.2);
    ctx.closePath();
    ctx.fill();

    // 볼 터치(귀여움 추가)
    ctx.fillStyle = 'rgba(255,120,140,0.35)';
    ctx.beginPath();
    ctx.arc(head.x - dir * headR * 0.25, head.y + headR * 0.3, headR * 0.3, 0, Math.PI * 2);
    ctx.fill();

    // 윤기나는 하이라이트(삶은 면발 특유의 광택)
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(head.x - dir * headR * 0.1, head.y - headR * 0.5, headR * 0.3, headR * 0.16, 0.4, 0, Math.PI * 2);
    ctx.fill();

    // 눈썹(팀마다 표정 차이: 플레이어는 또렷또렷, 적은 살짝 사나운 느낌)
    const eyeX = head.x + dir * headR * 0.4;
    const browTilt = this.team === 'enemy' ? -1 : 1;
    ctx.strokeStyle = NOODLE_BASE.dark;
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    [-1, 1].forEach((s) => {
      const ey = head.y + s * headR * 0.32;
      ctx.beginPath();
      ctx.moveTo(eyeX - headR * 0.32, ey - headR * 0.42 - s * browTilt * headR * 0.12);
      ctx.lineTo(eyeX + headR * 0.32, ey - headR * 0.42 + s * browTilt * headR * 0.12);
      ctx.stroke();
    });

    // 눈(흰자+눈동자+하이라이트) - 작아도 또렷하게 보이도록 머리 크기에 비례
    const eyeR = Math.max(2.4, headR * 0.34);
    [-1, 1].forEach((s) => {
      const ey = head.y + s * headR * 0.32;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(eyeX, ey, eyeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1a1a1a';
      ctx.beginPath();
      ctx.arc(eyeX + dir * eyeR * 0.25, ey, eyeR * 0.58, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.arc(eyeX + dir * eyeR * 0.4, ey - eyeR * 0.25, eyeR * 0.22, 0, Math.PI * 2);
      ctx.fill();
    });

    // 입(작은 미소/앙다문 입)
    ctx.strokeStyle = NOODLE_BASE.dark;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    const mouthX = head.x + dir * headR * 0.55;
    const mouthY = head.y + headR * 0.05;
    if (this.team === 'enemy') {
      ctx.moveTo(mouthX - dir * 2.5, mouthY + 1.2);
      ctx.lineTo(mouthX + dir * 2.5, mouthY - 1.2);
    } else {
      ctx.arc(mouthX, mouthY - 1, 2.6, 0.15 * Math.PI, 0.85 * Math.PI);
    }
    ctx.stroke();

    // 조준 중인 방향(가이드선) - 얼굴을 가리지 않도록 머리 바깥에서 시작, 얇고 은은하게
    if (isActive) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(head.x + Math.cos(this.aimAngle) * (headR + 2), head.y + Math.sin(this.aimAngle) * (headR + 2));
      ctx.lineTo(head.x + Math.cos(this.aimAngle) * (headR + 16), head.y + Math.sin(this.aimAngle) * (headR + 16));
      ctx.stroke();
    }
    ctx.restore();

    // 이름/체력바
    const barW = 34;
    const bx = this.x - barW / 2;
    const by = this.y - n.thickness * 2 - 26;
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
        const hitTop = terrain.isSolid(this.x, ny) && !terrain.isSolid(this.x, this.y);
        if (hitTop) this.vy = -this.vy * this.weapon.bounce;
        else this.vx = -this.vx * this.weapon.bounce;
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

// 결승 깃발
class Flag {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.t = 0;
  }
  update(dt) { this.t += dt; }
  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.strokeStyle = '#c7cde0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(0, -58);
    ctx.stroke();
    const wave = Math.sin(this.t * 3) * 4;
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(0, -58);
    ctx.quadraticCurveTo(14 + wave, -54, 28, -46);
    ctx.quadraticCurveTo(14 + wave, -42, 0, -38);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#a97e00';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
