import { CONFIG } from "./config.js";

export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.z = 0;
    this.vz = 0;
    this.isGrounded = true;
    this.radius = CONFIG.PLAYER.RADIUS;
    this.angle = 0;
    this.facingAngle = 0;
    this.animState = "IDLE"; // IDLE | WALK | JUMP | FALL
    this.animTime = 0;

    this.stamina = CONFIG.PLAYER.MAX_STAMINA;
    this.battery = CONFIG.PLAYER.MAX_BATTERY;
    this.flashlightOn = true;

    this.strobeTimer = 0;
    this.strobeCooldown = 0;
    this.flashBurstTimer = 0;
    this.fusesRepaired = 0;
  }

  update(dt, input, camera, map, sound) {
    // Aim toward mouse in world space with smooth facing transition
    const worldMouseX = input.mouse.x + camera.x;
    const worldMouseY = input.mouse.y + camera.y;
    const targetAngle = Math.atan2(worldMouseY - this.y, worldMouseX - this.x);
    let diff = targetAngle - this.facingAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.facingAngle += diff * Math.min(1, 14 * dt);
    this.angle = this.facingAngle;

    // Movement input
    let mx = 0;
    let my = 0;
    if (input.isDown("KeyW") || input.isDown("ArrowUp")) my -= 1;
    if (input.isDown("KeyS") || input.isDown("ArrowDown")) my += 1;
    if (input.isDown("KeyA") || input.isDown("ArrowLeft")) mx -= 1;
    if (input.isDown("KeyD") || input.isDown("ArrowRight")) mx += 1;

    const moving = mx !== 0 || my !== 0;
    const wantsSprint =
      (input.isDown("ShiftLeft") || input.isDown("ShiftRight")) && moving && this.stamina > 2;

    if (wantsSprint) {
      this.stamina = Math.max(0, this.stamina - CONFIG.PLAYER.STAMINA_DRAIN * dt);
    } else {
      this.stamina = Math.min(
        CONFIG.PLAYER.MAX_STAMINA,
        this.stamina + CONFIG.PLAYER.STAMINA_REGEN * dt
      );
    }

    if (moving) {
      const len = Math.hypot(mx, my);
      const maxSpeed = wantsSprint ? CONFIG.PLAYER.SPRINT_SPEED : CONFIG.PLAYER.WALK_SPEED;
      const targetVx = (mx / len) * maxSpeed;
      const targetVy = (my / len) * maxSpeed;
      const blend = Math.min(1, CONFIG.PLAYER.ACCEL * dt / maxSpeed);
      this.vx += (targetVx - this.vx) * blend;
      this.vy += (targetVy - this.vy) * blend;
    } else {
      const damp = Math.exp(-CONFIG.PLAYER.FRICTION * dt);
      this.vx *= damp;
      this.vy *= damp;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    map.resolveCircleCollision(this);

    // Jumping & Gravity
    if (input.wasPressed("KeyJ") && this.isGrounded) {
      this.vz = CONFIG.PLAYER.JUMP_VELOCITY;
      this.isGrounded = false;
    }

    if (!this.isGrounded) {
      this.vz -= CONFIG.PLAYER.GRAVITY * dt;
      this.z += this.vz * dt;
      if (this.z <= 0) {
        this.z = 0;
        this.vz = 0;
        this.isGrounded = true;
      }
    }

    // Update animation state
    this.animTime += dt;
    const speed = Math.hypot(this.vx, this.vy);
    if (!this.isGrounded) {
      this.animState = this.vz >= 0 ? "JUMP" : "FALL";
    } else if (speed > 18) {
      this.animState = "WALK";
    } else {
      this.animState = "IDLE";
    }

    // Flashlight toggle + temporary powerful flash on activation
    if (this.flashBurstTimer > 0) {
      this.flashBurstTimer = Math.max(0, this.flashBurstTimer - dt);
    }

    if (input.wasPressed("KeyF") || input.consumeClick()) {
      if (this.battery > 0) {
        this.flashlightOn = !this.flashlightOn;
        if (this.flashlightOn) {
          this.flashBurstTimer = 0.35;
        }
        sound.playClick();
      }
    }

    // Battery drain / regen
    if (this.flashlightOn) {
      this.battery = Math.max(0, this.battery - CONFIG.PLAYER.BATTERY_DRAIN * dt);
      if (this.battery <= 0) {
        this.flashlightOn = false;
        sound.playClick();
      }
    } else {
      this.battery = Math.min(
        CONFIG.PLAYER.MAX_BATTERY,
        this.battery + CONFIG.PLAYER.BATTERY_REGEN * dt
      );
    }

    // Strobe pulse
    if (this.strobeTimer > 0) this.strobeTimer = Math.max(0, this.strobeTimer - dt);
    if (this.strobeCooldown > 0) this.strobeCooldown = Math.max(0, this.strobeCooldown - dt);

    if (
      input.wasPressed("Space") &&
      this.strobeCooldown <= 0 &&
      this.battery >= CONFIG.PLAYER.STROBE_COST
    ) {
      this.battery -= CONFIG.PLAYER.STROBE_COST;
      this.strobeTimer = CONFIG.PLAYER.STROBE_DURATION;
      this.strobeCooldown = CONFIG.PLAYER.STROBE_COOLDOWN;
      sound.playStrobe();
      return { strobeTriggered: true };
    }

    return { strobeTriggered: false };
  }
}
