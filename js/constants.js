// 화면 크기 (카메라 뷰포트)
const CANVAS_W = 960;
const CANVAS_H = 540;

// 물리
const GRAVITY = 480;
const WORM_MOVE_SPEED = 130; // px/s
const WORM_JUMP_VY = -230;
const WORM_RADIUS = 10;

// 레벨/스테이지
const MAX_STAGE = 120; // "100종 이상" 요청 충족: 시드 기반 절차적 생성으로 사실상 무한대, 120에서 엔딩
const LEVEL_BASE_WIDTH = 1700;
const LEVEL_WIDTH_PER_STAGE = 55;
const LEVEL_MAX_WIDTH = 5200;
const FLAG_SAFE_ZONE = 120; // 깃발 주변은 평탄하게 확보

// 바람
const WIND_MAX = 90;

// 무기
const WEAPONS = {
  bazooka: {
    key: 'bazooka',
    label: 'Bazooka',
    projectileRadius: 4,
    speed: 560,
    gravityScale: 1,
    windScale: 0.7,
    explosionRadius: 36,
    damage: 34,
    fuse: null,
  },
  grenade: {
    key: 'grenade',
    label: 'Grenade',
    projectileRadius: 5,
    speed: 440,
    gravityScale: 1,
    windScale: 0.4,
    explosionRadius: 42,
    damage: 40,
    fuse: 2.2,
    bounce: 0.55,
  },
};

const TEAM_COLORS = {
  player: { body: '#3ddc84', dark: '#145c33' },
  enemy: { body: '#ff5d5d', dark: '#7a1818' },
};

// 몸통 자체는 팀 색이 아니라 실제 면발 색(크림/황금색)으로: 팀 구분은 머리띠·이름표·체력바로.
const NOODLE_BASE = { fill: '#f3d89a', dark: '#c99c4e', glossy: 'rgba(255,255,255,0.55)' };

// 갈고리(그래플링 훅)
const GRAPPLE_SPEED = 520;
const GRAPPLE_MAX_LENGTH = 420;
const GRAPPLE_PULL_SPEED = 360;
const GRAPPLE_SWING_ACCEL = 900;

const WORM_MAX_HP = 100;

// 적 AI(실시간 고정 포지션 "누들 터렛")
const ENEMY_DETECT_RANGE = 420;
const ENEMY_FIRE_COOLDOWN_MIN = 1.3;
const ENEMY_FIRE_COOLDOWN_MAX = 2.3;
const ENEMY_THINK_DELAY = 0.45; // 플레이어 감지 후 첫 발사까지 딜레이

// 누들 타입별 외형 + 스탯 보정 (플레이어 캐릭터 선택용)
const NOODLE_TYPES = {
  thin: {
    label: 'Angel Hair', labelKo: '가는 누들',
    hpMul: 0.8, speedMul: 1.35, jumpMul: 1.05, damageTakenMul: 1,
    thickness: 3.2, length: 17, waveAmp: 3.2, wavy: false,
  },
  medium: {
    label: 'Spaghetti', labelKo: '중간 누들',
    hpMul: 1, speedMul: 1, jumpMul: 1, damageTakenMul: 1,
    thickness: 4.6, length: 19, waveAmp: 2.6, wavy: false,
  },
  thick: {
    label: 'Udon', labelKo: '굵은 누들',
    hpMul: 1.3, speedMul: 0.8, jumpMul: 0.9, damageTakenMul: 1,
    thickness: 7.5, length: 18, waveAmp: 1.6, wavy: false,
  },
  flat: {
    label: 'Pappardelle', labelKo: '넙적한 누들',
    hpMul: 1.05, speedMul: 0.95, jumpMul: 1, damageTakenMul: 0.82,
    thickness: 6.5, length: 20, waveAmp: 2, wavy: false, flatShape: true,
  },
  curly: {
    label: 'Rotini', labelKo: '곱슬 누들',
    hpMul: 0.9, speedMul: 1.05, jumpMul: 1.4, damageTakenMul: 1,
    thickness: 4.6, length: 16, waveAmp: 5.5, wavy: true,
  },
};
const NOODLE_ORDER = ['thin', 'medium', 'thick', 'flat', 'curly'];

const DIFFICULTIES = {
  easy: { label: 'EASY', enemyBase: 1, enemyPerStage: 0.18, enemyDamageMul: 0.8, hpMul: 1.2 },
  normal: { label: 'NORMAL', enemyBase: 2, enemyPerStage: 0.26, enemyDamageMul: 1, hpMul: 1 },
  hard: { label: 'HARD', enemyBase: 3, enemyPerStage: 0.36, enemyDamageMul: 1.3, hpMul: 0.85 },
};
