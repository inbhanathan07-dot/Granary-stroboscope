import { CONFIG } from "./config.js";
import { InputHandler } from "./input.js";
import { SoundEngine } from "./audio.js";
import { GameMap } from "./map.js";
import { Player } from "./player.js";
import { Enemy } from "./enemy.js";
import { Renderer } from "./renderer.js";

const canvas = document.getElementById("gameCanvas");
const titleScreen = document.getElementById("title-screen");
const gameoverScreen = document.getElementById("gameover-screen");
const victoryScreen = document.getElementById("victory-screen");

const startBtn = document.getElementById("start-btn");
const soundBtn = document.getElementById("sound-btn");
const retryBtn = document.getElementById("retry-btn");
const playAgainBtn = document.getElementById("play-again-btn");
const menuBtnOver = document.getElementById("menu-btn-over");
const menuBtnWin = document.getElementById("menu-btn-win");

const input = new InputHandler(canvas);
const sound = new SoundEngine();
const renderer = new Renderer(canvas);

let gameState = "TITLE"; // TITLE | PLAYING | GAMEOVER | VICTORY
let currentLevel = 1;
let level1StrobeUsed = false;
let level1GearFrozen = false;
let levelBannerTimer = 0;
let levelBannerText = "";
let empTimer = 0;
let lastUsedArray = null;
let map;
let player;
let enemy;
let camera = { x: 0, y: 0 };
let lastTime = 0;

function showScreen(screen) {
  [titleScreen, gameoverScreen, victoryScreen].forEach((el) => el.classList.remove("active"));
  if (screen) screen.classList.add("active");
}

function loadLevel(level) {
  currentLevel = level;
  level1StrobeUsed = false;
  level1GearFrozen = false;
  empTimer = 0;
  lastUsedArray = null;
  map = new GameMap(level);
  player = new Player(map.playerSpawn.x, map.playerSpawn.y);
  enemy = new Enemy(map.enemySpawn.x, map.enemySpawn.y, map.patrolPoints);
  camera = { x: 0, y: 0 };
}

function startGame() {
  sound.init();
  sound.resume();
  loadLevel(1);
  gameState = "PLAYING";
  showScreen(null);
}

function updateCamera(dt) {
  const maxCamX = Math.max(0, map.width - canvas.width);
  const maxCamY = Math.max(0, map.height - canvas.height);
  const targetX = Math.max(0, Math.min(player.x - canvas.width / 2, maxCamX));
  const targetY = Math.max(0, Math.min(player.y - canvas.height / 2, maxCamY));

  const smooth = Math.min(1, 10 * dt);
  camera.x += (targetX - camera.x) * smooth;
  camera.y += (targetY - camera.y) * smooth;

  camera.x = Math.max(0, Math.min(camera.x, maxCamX));
  camera.y = Math.max(0, Math.min(camera.y, maxCamY));
}

function update(dt) {
  renderer.updateDust(dt);
  if (input.wasPressed("KeyM")) {
    const muted = sound.toggleMute();
    levelBannerText = muted ? "AUDIO MUTED [M]" : "AUDIO UNMUTED [M]";
    levelBannerTimer = 1.4;
  }
  if (input.wasPressed("KeyR") && gameState !== "TITLE") {
    startGame();
    return;
  }
  if (gameState !== "PLAYING") return;

  const { strobeTriggered } = player.update(dt, input, camera, map, sound);

  if (strobeTriggered) {
    const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    if (dist < CONFIG.FLASHLIGHT.RANGE * 1.1 && map.hasLineOfSight(player.x, player.y, enemy.x, enemy.y)) {
      enemy.stun();
    }
  }

  enemy.update(dt, player, map);
  updateCamera(dt);

  // Update fast-spinning industrial gears & flash-alignment freeze
  const flashActive = player.flashBurstTimer > 0 || player.strobeTimer > 0;
  for (const gear of map.gears) {
    if (gear.freezeTimer > 0) {
      gear.freezeTimer = Math.max(0, gear.freezeTimer - dt);
    } else {
      gear.angle += gear.speed * dt;
      if (flashActive) {
        const dGear = Math.hypot(gear.x - player.x, gear.y - player.y);
        const aligned = Math.abs(Math.sin(gear.angle)) < 0.35;
        if (dGear < CONFIG.FLASHLIGHT.RANGE && aligned && map.hasLineOfSight(player.x, player.y, gear.x, gear.y)) {
          gear.freezeTimer = currentLevel === 1 ? 5.0 : 2.6;
          if (currentLevel === 1) level1GearFrozen = true;
          sound.playClick();
        }
      }

      // Block unsafe crossing while gear is spinning
      const dx = player.x - gear.x;
      const dy = player.y - gear.y;
      const dist = Math.hypot(dx, dy);
      const minSafeDist = gear.radius + player.radius + 6;
      if (dist < minSafeDist) {
        const nx = dx / (dist || 1);
        const ny = dy / (dist || 1);
        player.x = gear.x + nx * minSafeDist;
        player.y = gear.y + ny * minSafeDist;
      }
    }
  }

  // Level 2 dual-target stroboscope gear-sync challenge
  if (currentLevel === 2 && map.gears.length >= 4) {
    const upperSynced = map.gears[0].freezeTimer > 0 && map.gears[1].freezeTimer > 0;
    const lowerSynced = map.gears[2].freezeTimer > 0 && map.gears[3].freezeTimer > 0;
    if ((upperSynced || lowerSynced) && !promptText) {
      promptText = "DUAL-LANE SYNC ACTIVE — CROSS SPLIT LANES SAFELY";
    }
  }

  // Update clogged auger hopper hazards (SAFE -> WARNING -> DANGER)
  for (const hopper of map.hoppers) {
    const prevState = hopper.state;
    hopper.timer = (hopper.timer + dt) % hopper.cycle;
    if (hopper.timer < 3.0) {
      hopper.state = "SAFE";
    } else if (hopper.timer < 4.2) {
      hopper.state = "WARNING";
      if (prevState !== "WARNING") sound.playHopperWarning();
    } else {
      hopper.state = "DANGER";
      if (Math.hypot(player.x - hopper.x, player.y - hopper.y) < hopper.radius + player.radius - 2) {
        sound.playJumpscare();
        document.getElementById("gameover-reason").textContent = "Claimed by a clogged auger hopper.";
        gameState = "GAMEOVER";
        showScreen(gameoverScreen);
        return;
      }
    }
  }

  // Update interactive stroboscope arrays near soil chutes
  const worldMouseX = input.mouse.x + camera.x;
  const worldMouseY = input.mouse.y + camera.y;
  let promptText = "";

  // Periodic EMP pulses in Level 2
  if (currentLevel === 2) {
    empTimer += dt;
    if (empTimer >= 7.5) {
      empTimer = 0;
      if (lastUsedArray) {
        lastUsedArray.empLockTimer = 6.0;
        sound.playEmpZap();
      }
    }
  }

  for (const arr of map.strobeArrays) {
    if (arr.empLockTimer > 0) arr.empLockTimer = Math.max(0, arr.empLockTimer - dt);
    if (arr.cooldown > 0) arr.cooldown = Math.max(0, arr.cooldown - dt);
    if (arr.activeTimer > 0) {
      arr.activeTimer = Math.max(0, arr.activeTimer - dt);
      arr.flutterPhase += dt * 28;
      // Stun enemy if caught in active stroboscope array beam
      const dEnemy = Math.hypot(enemy.x - arr.x, enemy.y - arr.y);
      if (dEnemy < 260 && map.hasLineOfSight(arr.x, arr.y, enemy.x, enemy.y)) {
        enemy.stun();
      }
    }

    const dPlayer = Math.hypot(arr.x - player.x, arr.y - player.y);
    if (dPlayer < CONFIG.PLAYER.INTERACT_RANGE) {
      arr.angle = Math.atan2(worldMouseY - arr.y, worldMouseX - arr.x);
      if (arr.empLockTimer > 0) {
        promptText = `EMP LOCKED (${arr.empLockTimer.toFixed(1)}s) — USE ANOTHER SWITCH`;
      } else if (arr.cooldown <= 0) {
        promptText = "[E / CLICK] ACTIVATE STROBOSCOPE ARRAY";
        if (input.wasPressed("KeyE") || input.consumeClick()) {
          arr.activeTimer = 2.4;
          arr.cooldown = 4.5;
          lastUsedArray = arr;
          if (currentLevel === 1) level1StrobeUsed = true;
          sound.playStrobe();
        }
      }
    }
  }

  // Check fuse box / exit interactions
  for (const fuse of map.fuses) {
    if (!fuse.repaired && Math.hypot(fuse.x - player.x, fuse.y - player.y) < CONFIG.PLAYER.INTERACT_RANGE) {
      promptText = "[E] REPAIR FUSE BOX";
      if (input.wasPressed("KeyE")) {
        fuse.repaired = true;
        player.fusesRepaired += 1;
        sound.playRepair();
        const requiredFuses = currentLevel === 1 ? 1 : CONFIG.GAME.TOTAL_FUSES;
        if (player.fusesRepaired >= requiredFuses) {
          map.exit.unlocked = true;
        }
      }
      break;
    }
  }

  if (!promptText && Math.hypot(map.exit.x - player.x, map.exit.y - player.y) < CONFIG.PLAYER.INTERACT_RANGE) {
    const requiredFuses = currentLevel === 1 ? 1 : CONFIG.GAME.TOTAL_FUSES;
    const level1Ready = currentLevel !== 1 || (level1StrobeUsed && level1GearFrozen);
    if (map.exit.unlocked && level1Ready) {
      promptText = currentLevel === 1 ? "[E] ENTER SILO 09 LIFT" : "[E] ENTER SERVICE LIFT";
      if (input.wasPressed("KeyE")) {
        if (currentLevel === 1) {
          levelBannerText = "LEVEL 1 COMPLETE — DESCENDING TO SILO 09";
          levelBannerTimer = 2.8;
          loadLevel(2);
          return;
        }
        gameState = "VICTORY";
        showScreen(victoryScreen);
      }
    } else if (currentLevel === 1 && !level1Ready) {
      promptText = "ACTIVATE STROBOSCOPE & FREEZE GEAR FIRST";
    } else {
      promptText = `SERVICE LIFT LOCKED (${player.fusesRepaired}/${requiredFuses} FUSES)`;
    }
  }

  if (levelBannerTimer > 0) {
    levelBannerTimer = Math.max(0, levelBannerTimer - dt);
    if (!promptText) promptText = levelBannerText;
  }

  if (!promptText && currentLevel === 1) {
    promptText = "TUTORIAL: [F] FLASH TO FREEZE GEAR | [E] STROBE & REPAIR FUSE";
  }

  // Check enemy catch
  if (
    enemy.state !== "STUNNED" &&
    Math.hypot(enemy.x - player.x, enemy.y - player.y) < CONFIG.ENEMY.CATCH_DISTANCE
  ) {
    sound.playJumpscare();
    gameState = "GAMEOVER";
    showScreen(gameoverScreen);
  }

  renderer.render({ map, player, enemy, camera, promptText, currentLevel, empTimer });
  input.endFrame();
}

function loop(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTime) / 1000 || 0);
  lastTime = timestamp;

  update(dt);
  requestAnimationFrame(loop);
}

startBtn.addEventListener("click", startGame);
retryBtn.addEventListener("click", startGame);
playAgainBtn.addEventListener("click", startGame);

soundBtn.addEventListener("click", () => {
  const muted = sound.toggleMute();
  soundBtn.textContent = muted ? "SOUND: OFF" : "SOUND: ON";
});

function returnToMenu() {
  gameState = "TITLE";
  showScreen(titleScreen);
}

menuBtnOver.addEventListener("click", returnToMenu);
menuBtnWin.addEventListener("click", returnToMenu);

requestAnimationFrame((ts) => {
  lastTime = ts;
  requestAnimationFrame(loop);
});
