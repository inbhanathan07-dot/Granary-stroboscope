import { CONFIG } from "./config.js";

export class Enemy {
  constructor(x, y, patrolPoints) {
    this.x = x;
    this.y = y;
    this.radius = CONFIG.ENEMY.RADIUS;
    this.patrolPoints = patrolPoints;
    this.patrolIndex = 0;

    this.state = "PATROL"; // PATROL | CHASE | STUNNED
    this.stunTimer = 0;
    this.angle = 0;
    this.twitch = 0;
  }

  stun() {
    this.state = "STUNNED";
    this.stunTimer = CONFIG.ENEMY.STUN_DURATION;
  }

  update(dt, player, map) {
    this.twitch += dt * 14;

    if (this.state === "STUNNED") {
      this.stunTimer -= dt;
      if (this.stunTimer <= 0) {
        this.state = "PATROL";
      }
      return;
    }

    const dx = player.x - this.x;
    const dy = player.y - this.y;
    const distToPlayer = Math.hypot(dx, dy);

    const canSee =
      distToPlayer < CONFIG.ENEMY.DETECTION_RANGE &&
      map.hasLineOfSight(this.x, this.y, player.x, player.y);

    // Flashlight makes the player slightly easier to spot from afar
    const lightBonus = player.flashlightOn ? 55 : 0;
    if (canSee && distToPlayer < CONFIG.ENEMY.DETECTION_RANGE + lightBonus) {
      this.state = "CHASE";
    } else if (this.state === "CHASE" && distToPlayer > CONFIG.ENEMY.DETECTION_RANGE * 1.35) {
      this.state = "PATROL";
    }

    let targetX = this.x;
    let targetY = this.y;
    let speed = CONFIG.ENEMY.PATROL_SPEED;

    if (this.state === "CHASE") {
      targetX = player.x;
      targetY = player.y;
      speed = CONFIG.ENEMY.CHASE_SPEED;
    } else {
      const wp = this.patrolPoints[this.patrolIndex];
      targetX = wp.x;
      targetY = wp.y;
      if (Math.hypot(targetX - this.x, targetY - this.y) < 18) {
        this.patrolIndex = (this.patrolIndex + 1) % this.patrolPoints.length;
      }
    }

    const vx = targetX - this.x;
    const vy = targetY - this.y;
    const vLen = Math.hypot(vx, vy) || 1;
    this.angle = Math.atan2(vy, vx);

    this.x += (vx / vLen) * speed * dt;
    this.y += (vy / vLen) * speed * dt;
    map.resolveCircleCollision(this);
  }
}
