// 화면/월드 크기
const CANVAS_W = 960;
const CANVAS_H = 540;

// 물리
const GRAVITY = 480; // px/s^2
const WORM_MOVE_SPEED = 90; // px/s
const WORM_JUMP_VY = -220;
const WORM_RADIUS = 10;

// 턴 진행
const TURN_TIME = 20; // 초, 조준+이동 제한시간
const RETREAT_TIME = 3; // 발사 후 잠깐 더 움직일 수 있는 시간

// 바람
const WIND_MAX = 120; // px/s^2 만큼 투사체에 가해지는 최대 수평 가속

// 무기
const WEAPONS = {
  bazooka: {
    key: 'bazooka',
    label: 'Bazooka',
    projectileRadius: 4,
    speed: 520,
    gravityScale: 1,
    windScale: 1,
    explosionRadius: 38,
    damage: 35,
    fuse: null, // 충돌 즉시 폭발
  },
  grenade: {
    key: 'grenade',
    label: 'Grenade',
    projectileRadius: 5,
    speed: 420,
    gravityScale: 1,
    windScale: 0.6,
    explosionRadius: 44,
    damage: 40,
    fuse: 2.5, // 이 시간 후 강제 폭발 (바운스 가능)
    bounce: 0.55,
  },
};

const TEAM_COLORS = {
  player: { body: '#3ddc84', dark: '#145c33' },
  enemy: { body: '#ff5d5d', dark: '#7a1818' },
};

const WORMS_PER_TEAM = 5;
const WORM_MAX_HP = 100;

// 누들 타입별 외형 + 스탯 보정
const NOODLE_TYPES = {
  thin: {
    label: 'Angel Hair',
    labelKo: '가는 누들',
    hpMul: 0.85,
    speedMul: 1.3,
    jumpMul: 1,
    damageTakenMul: 1,
    thickness: 3,
    wavy: false,
  },
  medium: {
    label: 'Spaghetti',
    labelKo: '중간 누들',
    hpMul: 1,
    speedMul: 1,
    jumpMul: 1,
    damageTakenMul: 1,
    thickness: 5,
    wavy: false,
  },
  thick: {
    label: 'Udon',
    labelKo: '굵은 누들',
    hpMul: 1.25,
    speedMul: 0.78,
    jumpMul: 0.9,
    damageTakenMul: 1,
    thickness: 8,
    wavy: false,
  },
  flat: {
    label: 'Pappardelle',
    labelKo: '넙적한 누들',
    hpMul: 1,
    speedMul: 0.95,
    jumpMul: 1,
    damageTakenMul: 0.85,
    thickness: 9,
    wavy: false,
    flatShape: true,
  },
  curly: {
    label: 'Rotini',
    labelKo: '곱슬 누들',
    hpMul: 0.95,
    speedMul: 1,
    jumpMul: 1.35,
    damageTakenMul: 1,
    thickness: 5,
    wavy: true,
  },
};
const NOODLE_ORDER = ['thin', 'medium', 'thick', 'flat', 'curly'];
