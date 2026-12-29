import { CONFIG } from "./config.js";

// Legend:
// '#' = Concrete Wall / Silo Pillar
// '.' = Floor / Catwalk
// 'G' = Grain Pile (walkable, dusty)
// 'F' = Fuse Box
// 'E' = Service Lift (Exit)
// 'P' = Player Spawn
// 'M' = Enemy Spawn
const TUTORIAL_MAP = [
  "###############",
  "#P..G.......F.#",
  "#.............#",
  "#......S......#",
  "#.............#",
  "#...........E.#",
  "###############",
];

const RAW_MAP = [
  "#########################",
  "#P..#.......G.......#..F#",
  "#...#..###.....###..#...#",
  "#......#S#.....#S#......#",
  "#..##..###.....###..##..#",
  "#..##.......G.......##..#",
  "#......###.....###......#",
  "###..###S#.....#S###..###",
  "#F.......G.....G.......F#",
  "#..###.............###..#",
  "#..#S#...#######...#S#..#",
  "#..###...#..M..#...###..#",
  "#........#.....#........#",
  "#..###.............###..#",
  "#..#S#..G.......G..#S#..#",
  "#..###.............###..#",
  "#F..........E..........##",
  "#########################",
];

export class GameMap {
  constructor(level = 1) {
    this.level = level;
    this.rawMap = level === 1 ? TUTORIAL_MAP : RAW_MAP;
    this.tileSize = CONFIG.TILE_SIZE;
    this.rows = this.rawMap.length;
    this.cols = this.rawMap[0].length;
    this.width = this.cols * this.tileSize;
    this.height = this.rows * this.tileSize;

    this.tiles = [];
    this.fuses = [];
    this.strobeArrays = [];
    this.gears = [];
    this.hoppers = [];
    this.exit = { x: 0, y: 0, unlocked: false };
    this.playerSpawn = { x: 0, y: 0 };
    this.enemySpawn = { x: 0, y: 0 };
    this.patrolPoints = [];

    this.parse();
  }

  parse() {
    for (let r = 0; r < this.rows; r++) {
      const row = [];
      for (let c = 0; c < this.cols; c++) {
        const ch = this.rawMap[r][c];
        const cx = (c + 0.5) * this.tileSize;
        const cy = (r + 0.5) * this.tileSize;

        if (ch === "#" || ch === "S") {
          row.push(ch);
        } else {
          row.push(ch === "G" ? "G" : ".");
          if (ch === "P") {
            this.playerSpawn = { x: cx, y: cy };
          } else if (ch === "M") {
            this.enemySpawn = { x: cx, y: cy };
          } else if (ch === "F") {
            this.fuses.push({ x: cx, y: cy, repaired: false });
          } else if (ch === "E") {
            this.exit = { x: cx, y: cy, unlocked: false };
          } else if (ch === "G") {
            this.strobeArrays.push({
              x: cx,
              y: cy,
              angle: 0,
              activeTimer: 0,
              cooldown: 0,
              flutterPhase: 0,
            });
          }
        }
      }
      this.tiles.push(row);
    }

    if (this.level === 1) {
      this.patrolPoints = [{ x: 12.5 * this.tileSize, y: 3.5 * this.tileSize }];
      this.gears = [
        { x: 7.5 * this.tileSize, y: 1.5 * this.tileSize, radius: 20, angle: 0, speed: 5.5, freezeTimer: 0 },
      ];
      this.hoppers = [
        { x: 10.5 * this.tileSize, y: 4.5 * this.tileSize, radius: 18, timer: 0, cycle: 5.5, state: "SAFE" },
      ];
      this.enemySpawn = { x: -200, y: -200 };
      return;
    }

    // Key intersections for the Stalker to patrol
    this.patrolPoints = [
      { x: 5.5 * this.tileSize, y: 5.5 * this.tileSize },
      { x: 19.5 * this.tileSize, y: 5.5 * this.tileSize },
      { x: 12.5 * this.tileSize, y: 8.5 * this.tileSize },
      { x: 5.5 * this.tileSize, y: 12.5 * this.tileSize },
      { x: 19.5 * this.tileSize, y: 12.5 * this.tileSize },
      { x: 12.5 * this.tileSize, y: 15.5 * this.tileSize },
    ];

    // Fast-spinning industrial gears (split-lane machinery)
    this.gears = [
      { x: 8.5 * this.tileSize, y: 5.5 * this.tileSize, radius: 20, angle: 0, speed: 6.5, freezeTimer: 0 },
      { x: 16.5 * this.tileSize, y: 5.5 * this.tileSize, radius: 20, angle: 1.1, speed: -7.2, freezeTimer: 0 },
      { x: 8.5 * this.tileSize, y: 12.5 * this.tileSize, radius: 20, angle: 0.5, speed: 7.0, freezeTimer: 0 },
      { x: 16.5 * this.tileSize, y: 12.5 * this.tileSize, radius: 20, angle: 2.0, speed: -6.8, freezeTimer: 0 },
      { x: 12.5 * this.tileSize, y: 2.5 * this.tileSize, radius: 20, angle: 0.8, speed: 7.8, freezeTimer: 0 },
      { x: 12.5 * this.tileSize, y: 14.5 * this.tileSize, radius: 20, angle: 1.7, speed: -7.5, freezeTimer: 0 },
    ];

    // Clogged auger hopper hazards
    this.hoppers = [
      { x: 12.5 * this.tileSize, y: 5.5 * this.tileSize, radius: 18, timer: 0, cycle: 5.0, state: "SAFE" },
      { x: 6.5 * this.tileSize, y: 8.5 * this.tileSize, radius: 18, timer: 2.0, cycle: 5.0, state: "SAFE" },
      { x: 18.5 * this.tileSize, y: 8.5 * this.tileSize, radius: 18, timer: 3.5, cycle: 5.0, state: "SAFE" },
      { x: 12.5 * this.tileSize, y: 15.0 * this.tileSize, radius: 18, timer: 1.0, cycle: 5.0, state: "SAFE" },
      { x: 4.5 * this.tileSize, y: 5.5 * this.tileSize, radius: 18, timer: 2.8, cycle: 5.0, state: "SAFE" },
      { x: 20.5 * this.tileSize, y: 12.5 * this.tileSize, radius: 18, timer: 4.1, cycle: 5.0, state: "SAFE" },
    ];
  }

  isSolid(col, row) {
    if (row < 0 || row >= this.rows || col < 0 || col >= this.cols) return true;
    const t = this.tiles[row][col];
    return t === "#" || t === "S";
  }

  resolveCircleCollision(entity) {
    const r = entity.radius;
    const minCol = Math.floor((entity.x - r) / this.tileSize) - 1;
    const maxCol = Math.floor((entity.x + r) / this.tileSize) + 1;
    const minRow = Math.floor((entity.y - r) / this.tileSize) - 1;
    const maxRow = Math.floor((entity.y + r) / this.tileSize) + 1;

    for (let row = minRow; row <= maxRow; row++) {
      for (let col = minCol; col <= maxCol; col++) {
        if (!this.isSolid(col, row)) continue;

        const rx = col * this.tileSize;
        const ry = row * this.tileSize;
        const closestX = Math.max(rx, Math.min(entity.x, rx + this.tileSize));
        const closestY = Math.max(ry, Math.min(entity.y, ry + this.tileSize));

        const dx = entity.x - closestX;
        const dy = entity.y - closestY;
        const distSq = dx * dx + dy * dy;

        if (distSq < r * r) {
          const dist = Math.sqrt(distSq) || 0.001;
          const overlap = r - dist;
          entity.x += (dx / dist) * overlap;
          entity.y += (dy / dist) * overlap;
        }
      }
    }

    // Clamp entity strictly inside the playable area
    entity.x = Math.max(r, Math.min(entity.x, this.width - r));
    entity.y = Math.max(r, Math.min(entity.y, this.height - r));
  }

  hasLineOfSight(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    const steps = Math.ceil(dist / 12);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = x1 + dx * t;
      const py = y1 + dy * t;
      const col = Math.floor(px / this.tileSize);
      const row = Math.floor(py / this.tileSize);
      if (this.isSolid(col, row)) return false;
    }
    return true;
  }
}
