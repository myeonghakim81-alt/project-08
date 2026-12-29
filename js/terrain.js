// 파괴 가능한 2D 지형: 오프스크린 캔버스에 그린 뒤, 알파값 배열을 따로 캐싱해서
// 픽셀 단위 충돌 판정에 사용한다. 폭발이 일어날 때만 다시 계산한다(매 프레임 X).
class Terrain {
  constructor(w, h, seed) {
    this.w = w;
    this.h = h;
    this.seed = seed;
    this.canvas = document.createElement('canvas');
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this._rand = mulberry32(seed);
    this.heightline = this._generateHeightline();
    this._draw();
    this._refreshSolidMap();
  }

  _generateHeightline() {
    // 중점 변위(midpoint displacement)로 자연스러운 언덕 모양 생성
    const n = this.w > 3200 ? 12 : this.w > 1800 ? 11 : 9; // 2^n + 1 지점
    const size = Math.pow(2, n);
    const pts = new Float32Array(size + 1);
    const baseline = this.h * 0.55;
    pts[0] = baseline + (this._rand() - 0.5) * this.h * 0.2;
    pts[size] = baseline + (this._rand() - 0.5) * this.h * 0.2;
    let step = size;
    let roughness = this.h * 0.35;
    while (step > 1) {
      const half = step / 2;
      for (let i = half; i < size; i += step) {
        const avg = (pts[i - half] + pts[i + half]) / 2;
        pts[i] = avg + (this._rand() - 0.5) * roughness;
      }
      step = half;
      roughness *= 0.52;
    }
    // size+1개의 점을 캔버스 폭에 맞춰 리샘플
    const line = new Float32Array(this.w);
    for (let x = 0; x < this.w; x++) {
      const t = (x / (this.w - 1)) * size;
      const i0 = Math.floor(t);
      const i1 = Math.min(size, i0 + 1);
      const f = t - i0;
      let y = pts[i0] * (1 - f) + pts[i1] * f;
      y = Math.max(this.h * 0.25, Math.min(this.h * 0.85, y));
      line[x] = y;
    }
    return line;
  }

  _draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.beginPath();
    ctx.moveTo(0, this.h);
    for (let x = 0; x < this.w; x++) ctx.lineTo(x, this.heightline[x]);
    ctx.lineTo(this.w, this.h);
    ctx.closePath();

    ctx.save();
    ctx.clip();
    // 면발+소스 덩어리 느낌의 그라디언트 (풀/흙 대신 음식 테마)
    const grad = ctx.createLinearGradient(0, this.h * 0.3, 0, this.h);
    grad.addColorStop(0, '#f3d587');
    grad.addColorStop(0.05, '#e3af55');
    grad.addColorStop(0.05, '#d2672c');
    grad.addColorStop(0.42, '#a8431d');
    grad.addColorStop(1, '#4e1d0d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.w, this.h);

    // 후추/허브 알갱이 텍스처(시드 고정이라 다시 그려도 같은 모양)
    if (!this._speckles) {
      const sr = mulberry32((this.seed ^ 0x51ed) >>> 0);
      const count = Math.floor(this.w / 16);
      this._speckles = [];
      for (let i = 0; i < count; i++) {
        this._speckles.push({ x: sr() * this.w, depth: 6 + sr() * 42, r: 1 + sr() * 2, dark: sr() > 0.4 });
      }
    }
    this._speckles.forEach((s) => {
      const baseY = this.heightline[Math.min(this.w - 1, Math.max(0, s.x | 0))];
      ctx.fillStyle = s.dark ? 'rgba(40,18,8,0.5)' : 'rgba(255,224,160,0.4)';
      ctx.beginPath();
      ctx.arc(s.x, baseY + s.depth, s.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();

    // 표면 라인(윤기나는 하이라이트)
    ctx.strokeStyle = 'rgba(255,245,210,0.6)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let x = 0; x < this.w; x++) {
      if (x === 0) ctx.moveTo(x, this.heightline[x]);
      else ctx.lineTo(x, this.heightline[x]);
    }
    ctx.stroke();
  }

  _refreshSolidMap() {
    const img = this.ctx.getImageData(0, 0, this.w, this.h).data;
    const solid = new Uint8Array(this.w * this.h);
    for (let i = 0, p = 3; i < solid.length; i++, p += 4) {
      solid[i] = img[p] > 32 ? 1 : 0; // 알파값으로 판정
    }
    this.solid = solid;
  }

  isSolid(x, y) {
    const xi = x | 0;
    const yi = y | 0;
    if (xi < 0 || xi >= this.w || yi < 0 || yi >= this.h) return false;
    return this.solid[yi * this.w + xi] === 1;
  }

  // 폭발로 지형을 들쭉날쭉하게 깎다 보면 폭 1~2px짜리 뾰족한 파편이 남을 수 있는데,
  // 이런 걸 "디딜 수 있는 바닥"으로 오판하면 실제로는 허공인데 멈춰 서는(붕 뜬 것처럼
  // 보이는) 버그가 생긴다. 중심 지점은 정확히 이 y에서 단단해야 하고(실제 접지점이므로
  // y에 여유를 두면 안 됨 — 두었더니 바닥보다 몇 px 위에 뜬 채로 "착지"해버리는 버그가
  // 났었다), 좌우 지점만 완만한 경사를 허용하기 위해 ±2px 정도의 여유를 둔다.
  solidFootprint(x, y) {
    const xi = x | 0;
    const yi = y | 0;
    if (!this.isSolid(xi, yi)) return false;
    const sideOk = (cx) => this.isSolid(cx, yi - 2) || this.isSolid(cx, yi - 1) || this.isSolid(cx, yi) || this.isSolid(cx, yi + 1) || this.isSolid(cx, yi + 2);
    return sideOk(xi - 3) && sideOk(xi + 3);
  }

  // x 위치에서 가장 위쪽(처음 만나는) 지면 y좌표. 없으면 바닥(h) 반환
  // 주의: 폭발로 생긴 크레이터/오버행이 있으면 이 값이 실제 발밑 바닥이 아닐 수 있다(아래 localSurfaceNear 참고).
  // 스폰/깃발처럼 아직 지형이 멀쩡한 시점에만 쓸 것.
  groundHeightAt(x) {
    const xi = Math.max(0, Math.min(this.w - 1, x | 0));
    for (let y = 0; y < this.h; y++) {
      if (this.solid[y * this.w + xi] === 1) return y;
    }
    return this.h;
  }

  // 폭발로 오버행/크레이터가 생긴 뒤에도 안전하게 쓸 수 있는 발밑 탐색:
  // 캐릭터의 "현재" y 근처(nearY)에서 가까운 표면만 찾는다(전체 컬럼을 위에서부터 훑지 않음).
  // 이미 묻혀 있으면 위로, 공중이면 아래로 훑어서 첫 경계를 반환. 범위 안에 없으면 null(낭떠러지로 간주).
  localSurfaceNear(x, nearY, maxRange) {
    const xi = Math.max(0, Math.min(this.w - 1, x | 0));
    const footSolid = (y) => this.solidFootprint(xi, y + WORM_RADIUS);
    const start = Math.max(0, Math.min(this.h - 1, nearY | 0));
    if (!footSolid(start)) {
      for (let y = start; y <= start + maxRange; y++) {
        if (footSolid(y)) return y;
      }
      return null;
    }
    for (let y = start; y >= start - maxRange; y--) {
      // footSolid(y)가 처음으로 false가 되는 지점을 찾으면, 그 바로 한 칸 아래(y+1)가
      // "아직 단단했던 마지막 지점" = 진짜 표면이다. y를 그대로 반환하면 표면보다 1px
      // 위에 서게 되어, 매 프레임 재착지 판정할 때마다 그 1px 차이로 착지↔낙하가
      // 번갈아 반복되는(캐릭터가 미세하게 붕 떴다 안 떴다 하는) 버그가 있었다.
      if (!footSolid(y)) return y + 1;
    }
    return start - maxRange;
  }

  explodeAt(cx, cy, radius) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // 가장자리를 살짝 그을린 느낌으로
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const grad = ctx.createRadialGradient(cx, cy, radius * 0.6, cx, cy, radius * 1.15);
    grad.addColorStop(0, 'rgba(20,10,5,0)');
    grad.addColorStop(1, 'rgba(20,10,5,0.35)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    this._refreshSolidMap();
  }

  draw(ctx, camX, viewW) {
    const sx = Math.max(0, Math.floor(camX));
    const sw = Math.min(this.w - sx, Math.ceil(viewW) + 2);
    ctx.drawImage(this.canvas, sx, 0, sw, this.h, sx - camX, 0, sw, this.h);
  }

  // 특정 구간을 평탄하게 고정(스폰/깃발 지점용). 가장자리는 부드럽게 블렌드.
  flattenRange(x0, x1, targetY, margin) {
    margin = margin == null ? 60 : margin;
    const a0 = Math.max(0, Math.floor(x0 - margin));
    const a1 = Math.min(this.w - 1, Math.ceil(x1 + margin));
    for (let x = a0; x <= a1; x++) {
      let blend = 1;
      if (x < x0) blend = 1 - Math.min(1, (x0 - x) / margin);
      else if (x > x1) blend = 1 - Math.min(1, (x - x1) / margin);
      this.heightline[x] = this.heightline[x] * (1 - blend) + targetY * blend;
    }
    this._draw();
    this._refreshSolidMap();
  }
}

// 결정론적 시드 랜덤 (mulberry32)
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
