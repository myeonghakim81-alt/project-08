// 아주 단순한 적 AI: 살아있는 상대 팀 지렁이 중 하나를 목표로 삼아
// 대략적인 탄도(고도각+파워)를 추정하고, 약간의 오차를 섞어서 반환한다.
const AI = {
  decide(worm, enemyTargets, weaponKey) {
    const alive = enemyTargets.filter((w) => w.alive);
    if (alive.length === 0) return null;
    const target = alive[Math.floor(Math.random() * alive.length)];

    const dx = target.x - worm.x;
    const dist = Math.min(1000, Math.abs(dx));
    const facing = dx >= 0 ? 1 : -1;

    const normDist = Math.max(0.2, Math.min(1, dist / 650));
    let power = 0.35 + normDist * 0.6;
    let elevation = Math.PI * 0.52 - normDist * Math.PI * 0.22; // 가까우면 더 높게, 멀면 더 낮게

    // 난이도용 오차(완전히 정확하면 재미없음)
    power += (Math.random() - 0.5) * 0.14;
    elevation += (Math.random() - 0.5) * 0.22;
    power = Math.max(0.3, Math.min(1, power));
    elevation = Math.max(Math.PI * 0.12, Math.min(Math.PI * 0.62, elevation));

    return { facing, elevation, power, weaponKey };
  },
};
