// 실시간 적 AI: 플레이어가 감지 범위 안에 들어오면 조준하고 쿨다운마다 발사
const AI = {
  update(enemy, player, dt, fireCallback) {
    if (!enemy.alive || !player.alive) return;
    const dx = player.x - enemy.x;
    const dist = Math.abs(dx);

    if (dist <= ENEMY_DETECT_RANGE) {
      if (!enemy.aiActivated) {
        enemy.aiActivated = true;
        enemy.aiCooldown = ENEMY_THINK_DELAY + Math.random() * 0.3;
      }
      const dir = dx >= 0 ? 1 : -1;
      if (enemy.facing !== dir) {
        enemy.facing = dir;
      }
      const normDist = Math.max(0.15, Math.min(1, dist / 650));
      const targetElevation = Math.PI * 0.5 - normDist * Math.PI * 0.22 + (Math.random() - 0.5) * 0.12;
      enemy.elevation = Math.max(Math.PI * 0.08, Math.min(Math.PI * 0.92, targetElevation));
      enemy.updateAimAngle();

      enemy.aiCooldown -= dt;
      if (enemy.aiCooldown <= 0) {
        const power = 0.45 + normDist * 0.5 + (Math.random() - 0.5) * 0.08;
        const weaponKey = Math.random() < 0.25 ? 'grenade' : 'bazooka';
        fireCallback(enemy, Math.max(0.3, Math.min(1, power)), weaponKey);
        enemy.aiCooldown = ENEMY_FIRE_COOLDOWN_MIN + Math.random() * (ENEMY_FIRE_COOLDOWN_MAX - ENEMY_FIRE_COOLDOWN_MIN);
      }
    } else {
      enemy.aiActivated = false;
    }
  },
};
