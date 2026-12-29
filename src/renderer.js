import { CONFIG } from "./config.js";

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");

    // Offscreen canvas for dynamic darkness & flashlight mask
    this.lightCanvas = document.createElement("canvas");
    this.lightCanvas.width = canvas.width;
    this.lightCanvas.height = canvas.height;
    this.lightCtx = this.lightCanvas.getContext("2d");

    // Floating grain dust motes
    this.dust = Array.from({ length: CONFIG.GAME.DUST_COUNT }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 0.8 + Math.random() * 1.8,
      vx: -8 + Math.random() * 16,
      vy: 6 + Math.random() * 14,
      alpha: 0.15 + Math.random() * 0.35,
    }));

    this.fxTime = 0;
    this.distortionTimer = 0;
  }

  updateDust(dt) {
    this.fxTime += dt;
    if (this.distortionTimer > 0) {
      this.distortionTimer = Math.max(0, this.distortionTimer - dt);
    } else if (Math.random() < dt * 0.18) {
      this.distortionTimer = 0.12;
    }

    for (const p of this.dust) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < 0) p.x = this.canvas.width;
      if (p.x > this.canvas.width) p.x = 0;
      if (p.y > this.canvas.height) p.y = 0;
    }
  }

  render(state) {
    const { ctx, canvas } = this;
    const { map, player, enemy, camera, promptText, currentLevel, empTimer } = state;

    ctx.fillStyle = "#08090a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(-camera.x, -camera.y);

    this.drawMap(ctx, map);
    this.drawIndustrialPipes(ctx, map);
    this.drawHoppers(ctx, map);
    this.drawGears(ctx, map);
    this.drawStrobeArrays(ctx, map);
    this.drawObjectives(ctx, map);
    this.drawEnemy(ctx, enemy);
    this.drawPlayer(ctx, player);

    ctx.restore();

    this.drawLighting(ctx, map, player, camera);
    this.drawIndustrialFog(ctx);
    this.drawDust(ctx);
    this.drawVignette(ctx);
    this.drawDistortion(ctx);
    this.drawHUD(ctx, player, map, promptText, currentLevel, empTimer);
  }

  drawMap(ctx, map) {
    const ts = map.tileSize;
    for (let r = 0; r < map.rows; r++) {
      for (let c = 0; c < map.cols; c++) {
        const t = map.tiles[r][c];
        const x = c * ts;
        const y = r * ts;

        if (t === "#" || t === "S") {
          // Terraced soil & reinforced concrete walls
          ctx.fillStyle = t === "S" ? "#241e19" : "#191512";
          ctx.fillRect(x, y, ts, ts);

          // Soil strata / terrace lines
          ctx.strokeStyle = t === "S" ? "#342a21" : "#26201b";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x + 4, y + ts * 0.3);
          ctx.lineTo(x + ts - 4, y + ts * 0.3);
          ctx.moveTo(x + 6, y + ts * 0.68);
          ctx.lineTo(x + ts - 6, y + ts * 0.68);
          ctx.stroke();

          // Outer retaining border
          ctx.strokeStyle = "#2d2a27";
          ctx.strokeRect(x + 0.5, y + 0.5, ts - 1, ts - 1);

          if (t === "S") {
            // Cylindrical grain silo / chute hopper
            ctx.beginPath();
            ctx.arc(x + ts / 2, y + ts / 2, ts * 0.36, 0, Math.PI * 2);
            ctx.fillStyle = "#2e2720";
            ctx.fill();
            ctx.strokeStyle = "#524638";
            ctx.lineWidth = 2;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(x + ts / 2, y + ts / 2, ts * 0.14, 0, Math.PI * 2);
            ctx.fillStyle = "#120f0c";
            ctx.fill();
          }

          // Drop shadow onto floor below for terraced depth
          if (r + 1 < map.rows && !map.isSolid(c, r + 1)) {
            const shadowGrad = ctx.createLinearGradient(x, y + ts, x, y + ts + 14);
            shadowGrad.addColorStop(0, "rgba(0, 0, 0, 0.65)");
            shadowGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
            ctx.fillStyle = shadowGrad;
            ctx.fillRect(x, y + ts, ts, 14);
          }
        } else {
          // Metal grated platform floor
          ctx.fillStyle = t === "G" ? "#261f15" : "#121417";
          ctx.fillRect(x, y, ts, ts);

          // Subtle metal grate lines
          ctx.strokeStyle = "rgba(255, 255, 255, 0.03)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, y + ts * 0.5);
          ctx.lineTo(x + ts, y + ts * 0.5);
          ctx.moveTo(x + ts * 0.5, y);
          ctx.lineTo(x + ts * 0.5, y + ts);
          ctx.stroke();

          if (t === "G") {
            // Grain chute spill mound
            const grainGrad = ctx.createRadialGradient(
              x + ts * 0.5,
              y + ts * 0.5,
              3,
              x + ts * 0.5,
              y + ts * 0.5,
              ts * 0.42
            );
            grainGrad.addColorStop(0, "rgba(196, 152, 74, 0.34)");
            grainGrad.addColorStop(1, "rgba(120, 88, 38, 0)");
            ctx.fillStyle = grainGrad;
            ctx.beginPath();
            ctx.arc(x + ts * 0.5, y + ts * 0.5, ts * 0.42, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
  }

  drawIndustrialPipes(ctx, map) {
    const ts = map.tileSize;
    ctx.save();
    ctx.strokeStyle = "#3a312a";
    ctx.lineWidth = 5;

    // Horizontal overhead pipes along upper and lower catwalks
    const pipeRows = [2, 14];
    for (const r of pipeRows) {
      const py = r * ts + 8;
      ctx.beginPath();
      ctx.moveTo(ts, py);
      ctx.lineTo(map.width - ts, py);
      ctx.stroke();

      // Pipe flange joints
      ctx.fillStyle = "#52463c";
      for (let x = ts * 2; x < map.width - ts; x += ts * 3) {
        ctx.fillRect(x - 2, py - 5, 4, 10);
      }
    }
    ctx.restore();
  }

  drawHoppers(ctx, map) {
    for (const hopper of map.hoppers) {
      ctx.save();
      ctx.translate(hopper.x, hopper.y);

      // Hopper pit
      ctx.fillStyle = "#100d0b";
      ctx.beginPath();
      ctx.arc(0, 0, hopper.radius, 0, Math.PI * 2);
      ctx.fill();

      if (hopper.state === "WARNING") {
        const pulse = 0.5 + 0.5 * Math.sin(hopper.timer * 18);
        ctx.strokeStyle = `rgba(240, 168, 72, ${0.4 + pulse * 0.6})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, hopper.radius + 3, 0, Math.PI * 2);
        ctx.stroke();
      } else if (hopper.state === "DANGER") {
        ctx.strokeStyle = "#d93838";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, hopper.radius + 2, 0, Math.PI * 2);
        ctx.stroke();

        // Spinning auger blades
        ctx.rotate(hopper.timer * 16);
        ctx.strokeStyle = "#e05a47";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-hopper.radius + 3, 0);
        ctx.lineTo(hopper.radius - 3, 0);
        ctx.moveTo(0, -hopper.radius + 3);
        ctx.lineTo(0, hopper.radius - 3);
        ctx.stroke();
      } else {
        ctx.strokeStyle = "#3a3530";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, hopper.radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  drawGears(ctx, map) {
    for (const gear of map.gears) {
      const frozen = gear.freezeTimer > 0;
      ctx.save();
      ctx.translate(gear.x, gear.y);
      ctx.rotate(gear.angle);

      // Gear teeth
      ctx.fillStyle = frozen ? "#4f7c91" : "#4a433d";
      ctx.strokeStyle = frozen ? "#9be7ff" : "#6b6158";
      ctx.lineWidth = 1.5;
      const teeth = 8;
      for (let i = 0; i < teeth; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / teeth);
        ctx.fillRect(-3, -gear.radius - 4, 6, 7);
        ctx.restore();
      }

      // Gear body
      ctx.beginPath();
      ctx.arc(0, 0, gear.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner spokes
      ctx.strokeStyle = frozen ? "#7bc4d8" : "#2b2622";
      ctx.lineWidth = 2;
      for (let s = 0; s < 4; s++) {
        const a = (s * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * (gear.radius - 3), Math.sin(a) * (gear.radius - 3));
        ctx.stroke();
      }

      // Alignment notch
      ctx.fillStyle = frozen ? "#c8f4ff" : "#d99b38";
      ctx.fillRect(-2, -gear.radius + 2, 4, 8);

      // Center axle
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fillStyle = "#181a1d";
      ctx.fill();
      ctx.restore();

      // Visual freeze effect & safe boarding gap indicator
      ctx.save();
      ctx.translate(gear.x, gear.y);
      if (frozen) {
        ctx.strokeStyle = "rgba(110, 235, 165, 0.85)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, gear.radius + 9, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = "rgba(184, 50, 50, 0.45)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, gear.radius + 8, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawStrobeArrays(ctx, map) {
    for (const arr of map.strobeArrays) {
      ctx.save();
      ctx.translate(arr.x, arr.y);
      ctx.rotate(arr.angle);

      // Array housing
      ctx.fillStyle = "#2b3036";
      ctx.fillRect(-10, -10, 20, 20);
      ctx.strokeStyle = arr.activeTimer > 0 ? "#ffd27d" : "#6c737d";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-10, -10, 20, 20);

      // Spinning flutter disc
      ctx.save();
      ctx.rotate(arr.flutterPhase);
      ctx.strokeStyle = arr.activeTimer > 0 ? "#fff3c4" : "#8f96a0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.moveTo(-7, 0);
      ctx.lineTo(7, 0);
      ctx.stroke();
      ctx.restore();

      // Active strobe beam
      if (arr.activeTimer > 0 && Math.sin(arr.flutterPhase * 2) > -0.2) {
        ctx.fillStyle = "rgba(255, 228, 158, 0.22)";
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 260, -0.28, 0.28);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Electrical warning effect & lock timer when EMP locked
      if (arr.empLockTimer > 0) {
        ctx.save();
        ctx.translate(arr.x, arr.y);
        ctx.strokeStyle = "#5ce1e6";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = "bold 11px 'Courier New', monospace";
        ctx.fillStyle = "#5ce1e6";
        ctx.fillText(`${arr.empLockTimer.toFixed(1)}s`, -12, -18);
        ctx.restore();
      }
    }
  }

  drawObjectives(ctx, map) {
    for (const fuse of map.fuses) {
      ctx.save();
      ctx.translate(fuse.x, fuse.y);
      ctx.fillStyle = fuse.repaired ? "#3f7a4d" : "#8c5627";
      ctx.fillRect(-10, -10, 20, 20);
      ctx.strokeStyle = fuse.repaired ? "#7ee094" : "#f0a848";
      ctx.lineWidth = 2;
      ctx.strokeRect(-10, -10, 20, 20);
      ctx.restore();
    }

    const { exit } = map;
    ctx.save();
    ctx.translate(exit.x, exit.y);
    ctx.fillStyle = exit.unlocked ? "rgba(95, 158, 110, 0.35)" : "rgba(130, 45, 45, 0.3)";
    ctx.fillRect(-16, -16, 32, 32);
    ctx.strokeStyle = exit.unlocked ? "#6bd184" : "#b84444";
    ctx.lineWidth = 2;
    ctx.strokeRect(-16, -16, 32, 32);
    ctx.restore();
  }

  drawPlayer(ctx, player) {
    ctx.save();
    // Ground shadow when jumping
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 4, player.radius * 0.9, player.radius * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();

    const scale = 1 + player.z * 0.004;
    let breath = 1;
    let stride = 0;
    if (player.animState === "IDLE") {
      breath = 1 + Math.sin(player.animTime * 3) * 0.035;
    } else if (player.animState === "WALK") {
      stride = Math.sin(player.animTime * 12) * 5;
    } else if (player.animState === "JUMP") {
      breath = 1.08;
    } else if (player.animState === "FALL") {
      breath = 0.94;
    }

    ctx.translate(player.x, player.y - player.z * 0.45);
    ctx.scale(scale * breath, scale * breath);
    ctx.rotate(player.facingAngle);

    // Animated feet / stride
    ctx.fillStyle = "#7a7263";
    ctx.beginPath();
    ctx.arc(stride, -6, 4, 0, Math.PI * 2);
    ctx.arc(-stride, 6, 4, 0, Math.PI * 2);
    ctx.fill();

    // Torso / head
    ctx.fillStyle = "#c9bfa8";
    ctx.beginPath();
    ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
    ctx.fill();

    // Flashlight barrel
    ctx.fillStyle = "#595e66";
    ctx.fillRect(player.radius - 3, -3, 10, 6);
    ctx.restore();
  }

  drawEnemy(ctx, enemy) {
    ctx.save();
    const jitterX = enemy.state === "STUNNED" ? Math.sin(enemy.twitch * 3) * 3 : 0;
    const jitterY = enemy.state === "STUNNED" ? Math.cos(enemy.twitch * 3) * 3 : 0;
    ctx.translate(enemy.x + jitterX, enemy.y + jitterY);
    ctx.rotate(enemy.angle);

    ctx.fillStyle = enemy.state === "STUNNED" ? "#6d655c" : "#1c1817";
    ctx.beginPath();
    ctx.arc(0, 0, enemy.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#4b2c2c";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Glowing eyes
    ctx.fillStyle = enemy.state === "STUNNED" ? "#ffd27d" : "#e03c3c";
    ctx.beginPath();
    ctx.arc(6, -5, 2.5, 0, Math.PI * 2);
    ctx.arc(6, 5, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawLighting(ctx, map, player, camera) {
    const lCtx = this.lightCtx;
    const { width, height } = this.lightCanvas;

    lCtx.globalCompositeOperation = "source-over";
    lCtx.clearRect(0, 0, width, height);

    // Strobe flash briefly illuminates the whole room; subtle horror light flicker
    const flicker = Math.sin(this.fxTime * 23) * 0.015 + (Math.random() < 0.04 ? 0.04 : 0);
    const darknessAlpha = player.strobeTimer > 0 ? 0.18 : Math.min(0.97, 0.93 + flicker);
    lCtx.fillStyle = `rgba(4, 5, 7, ${darknessAlpha})`;
    lCtx.fillRect(0, 0, width, height);

    const px = player.x - camera.x;
    const py = player.y - camera.y;

    lCtx.globalCompositeOperation = "destination-out";

    // Dim emergency glow around fuse boxes and exit
    for (const fuse of map.fuses) {
      const fx = fuse.x - camera.x;
      const fy = fuse.y - camera.y;
      const fGrad = lCtx.createRadialGradient(fx, fy, 4, fx, fy, 46);
      fGrad.addColorStop(0, "rgba(0,0,0,0.55)");
      fGrad.addColorStop(1, "rgba(0,0,0,0)");
      lCtx.fillStyle = fGrad;
      lCtx.beginPath();
      lCtx.arc(fx, fy, 46, 0, Math.PI * 2);
      lCtx.fill();
    }

    const ex = map.exit.x - camera.x;
    const ey = map.exit.y - camera.y;
    const eGrad = lCtx.createRadialGradient(ex, ey, 6, ex, ey, 64);
    eGrad.addColorStop(0, "rgba(0,0,0,0.65)");
    eGrad.addColorStop(1, "rgba(0,0,0,0)");
    lCtx.fillStyle = eGrad;
    lCtx.beginPath();
    lCtx.arc(ex, ey, 64, 0, Math.PI * 2);
    lCtx.fill();

    // Soft ambient aura around player
    const ambGrad = lCtx.createRadialGradient(
      px,
      py,
      8,
      px,
      py,
      CONFIG.FLASHLIGHT.AMBIENT_RADIUS
    );
    ambGrad.addColorStop(0, "rgba(0,0,0,0.9)");
    ambGrad.addColorStop(1, "rgba(0,0,0,0)");
    lCtx.fillStyle = ambGrad;
    lCtx.beginPath();
    lCtx.arc(px, py, CONFIG.FLASHLIGHT.AMBIENT_RADIUS, 0, Math.PI * 2);
    lCtx.fill();

    // Directional flashlight cone
    if (player.flashlightOn && player.battery > 0) {
      const burstBoost = player.flashBurstTimer > 0 ? 1.28 : 1;
      const range = CONFIG.FLASHLIGHT.RANGE * burstBoost;
      const half = CONFIG.FLASHLIGHT.HALF_ANGLE * (player.flashBurstTimer > 0 ? 1.25 : 1);
      const coneGrad = lCtx.createRadialGradient(px, py, 12, px, py, range);
      coneGrad.addColorStop(0, "rgba(0,0,0,1)");
      coneGrad.addColorStop(0.7, "rgba(0,0,0,0.8)");
      coneGrad.addColorStop(1, "rgba(0,0,0,0)");

      lCtx.fillStyle = coneGrad;
      lCtx.beginPath();
      lCtx.moveTo(px, py);
      lCtx.arc(px, py, range, player.angle - half, player.angle + half);
      lCtx.closePath();
      lCtx.fill();
    }

    ctx.drawImage(this.lightCanvas, 0, 0);

    // Visible additive light cone & temporary flash illumination
    if (player.flashlightOn && player.battery > 0) {
      const burstAlpha = player.flashBurstTimer > 0 ? 0.24 : 0.1;
      const range = CONFIG.FLASHLIGHT.RANGE * (player.flashBurstTimer > 0 ? 1.28 : 1);
      const half = CONFIG.FLASHLIGHT.HALF_ANGLE * (player.flashBurstTimer > 0 ? 1.25 : 1);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const beamGrad = ctx.createRadialGradient(px, py, 8, px, py, range);
      beamGrad.addColorStop(0, `rgba(255, 226, 165, ${burstAlpha})`);
      beamGrad.addColorStop(0.6, `rgba(217, 175, 105, ${burstAlpha * 0.45})`);
      beamGrad.addColorStop(1, "rgba(0, 0, 0, 0)");

      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, range, player.angle - half, player.angle + half);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  drawIndustrialFog(ctx) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const y = ((this.fxTime * 12 + i * 190) % (this.canvas.height + 120)) - 60;
      const fogGrad = ctx.createLinearGradient(0, y - 40, 0, y + 40);
      fogGrad.addColorStop(0, "rgba(28, 32, 36, 0)");
      fogGrad.addColorStop(0.5, "rgba(42, 46, 50, 0.09)");
      fogGrad.addColorStop(1, "rgba(28, 32, 36, 0)");
      ctx.fillStyle = fogGrad;
      ctx.fillRect(0, y - 40, this.canvas.width, 80);
    }
    ctx.restore();
  }

  drawDistortion(ctx) {
    if (this.distortionTimer <= 0) return;
    ctx.save();
    ctx.fillStyle = "rgba(217, 155, 56, 0.07)";
    for (let i = 0; i < 4; i++) {
      const sy = Math.random() * this.canvas.height;
      ctx.fillRect(0, sy, this.canvas.width, 2 + Math.random() * 4);
    }
    ctx.restore();
  }

  drawDust(ctx) {
    ctx.fillStyle = "#d8c39e";
    for (const p of this.dust) {
      ctx.globalAlpha = p.alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawVignette(ctx) {
    const { width, height } = this.canvas;
    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      height * 0.3,
      width / 2,
      height / 2,
      width * 0.72
    );
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(1, "rgba(0, 0, 0, 0.58)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  drawHUD(ctx, player, map, promptText, currentLevel = 1, empTimer = 0) {
    ctx.save();
    ctx.font = "12px 'Courier New', monospace";

    // Top-left status panel
    const barW = 140;
    const barH = 9;
    ctx.fillStyle = "rgba(8, 10, 12, 0.82)";
    ctx.fillRect(14, 14, 246, 108);
    ctx.strokeStyle = "#343a42";
    ctx.strokeRect(14, 14, 246, 108);

    ctx.fillStyle = "#d99b38";
    ctx.fillText(currentLevel === 1 ? "LVL 1 // TUTORIAL" : "LVL 2 // SILO 09", 24, 32);

    ctx.fillStyle = "#d7d2c8";
    ctx.fillText("HEALTH", 24, 50);
    ctx.fillStyle = "#22262b";
    ctx.fillRect(98, 41, barW, barH);
    ctx.fillStyle = "#5f9e6e";
    ctx.fillRect(98, 41, barW, barH);

    ctx.fillStyle = "#d7d2c8";
    ctx.fillText("BATTERY", 24, 70);
    ctx.fillStyle = "#22262b";
    ctx.fillRect(98, 61, barW, barH);
    ctx.fillStyle = player.battery > 25 ? "#d99b38" : "#b83232";
    ctx.fillRect(98, 61, (player.battery / CONFIG.PLAYER.MAX_BATTERY) * barW, barH);

    ctx.fillStyle = "#d7d2c8";
    ctx.fillText("STAMINA", 24, 90);
    ctx.fillStyle = "#22262b";
    ctx.fillRect(98, 81, barW, barH);
    ctx.fillStyle = "#6c9e78";
    ctx.fillRect(98, 81, (player.stamina / CONFIG.PLAYER.MAX_STAMINA) * barW, barH);

    ctx.fillStyle = "#8f96a0";
    ctx.fillText("[M] MUTE AUDIO", 24, 110);

    // Top-right objectives & machinery panel
    const rx = this.canvas.width - 254;
    ctx.fillStyle = "rgba(8, 10, 12, 0.82)";
    ctx.fillRect(rx, 14, 240, 108);
    ctx.strokeStyle = "#343a42";
    ctx.strokeRect(rx, 14, 240, 108);

    const reqFuses = currentLevel === 1 ? 1 : CONFIG.GAME.TOTAL_FUSES;
    const frozenGears = map.gears.filter((g) => g.freezeTimer > 0).length;
    const strobeText =
      player.strobeTimer > 0
        ? "ACTIVE"
        : player.strobeCooldown > 0
        ? `CD ${player.strobeCooldown.toFixed(1)}s`
        : "READY";
    const empText = currentLevel === 2 ? `${Math.max(0, 7.5 - empTimer).toFixed(1)}s` : "OFFLINE";

    ctx.fillStyle = "#d99b38";
    ctx.fillText(`FUSES: ${player.fusesRepaired}/${reqFuses} (${map.exit.unlocked ? "OPEN" : "LOCKED"})`, rx + 12, 34);
    ctx.fillStyle = frozenGears > 0 ? "#6eeaa5" : "#d7d2c8";
    ctx.fillText(`GEARS FROZEN: ${frozenGears}/${map.gears.length}`, rx + 12, 56);
    ctx.fillStyle = player.strobeCooldown > 0 ? "#b83232" : "#7ee094";
    ctx.fillText(`STROBOSCOPE: ${strobeText}`, rx + 12, 78);
    ctx.fillStyle = "#5ce1e6";
    ctx.fillText(`EMP PULSE: ${empText}`, rx + 12, 100);

    if (promptText) {
      ctx.font = "bold 15px 'Courier New', monospace";
      const tw = ctx.measureText(promptText).width;
      ctx.fillStyle = "rgba(8, 10, 12, 0.85)";
      ctx.fillRect(this.canvas.width / 2 - tw / 2 - 14, this.canvas.height - 58, tw + 28, 30);
      ctx.fillStyle = "#f0c272";
      ctx.fillText(promptText, this.canvas.width / 2 - tw / 2, this.canvas.height - 38);
    }

    ctx.restore();
  }
}
