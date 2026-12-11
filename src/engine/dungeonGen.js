import { createMonsterForFloor } from '../data/monsters.js';

export const GRID_SIZE = 15;

export const TILE = {
  WALL: 0,
  FLOOR: 1,
  SECRET_WALL: 2
};

export const FOG = {
  UNEXPLORED: 0,
  EXPLORED: 1,
  VISIBLE: 2
};

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1]
];

function randInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function manhattan(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

// 15x15 地牢随机生成与 BFS 100% 连通性校验（严格遵循 GDD 第 6 节）
export function generateDungeon(floor = 1, hasSpawnedAlchemyInRun = false) {
  const tiles = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(TILE.WALL));
  const floorVariant = Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => Math.random())
  );
  const smudgeMap = Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => (Math.random() < 0.1 ? Math.random() : 0))
  );
  const fog = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(FOG.UNEXPLORED));

  // 1. 房间 + 走廊骨架生成，挖出占总面积 45%~55% (101~124 格) 的可行走地板
  const rooms = [];
  const targetFloorCount = randInt(104, 122);

  for (let attempt = 0; attempt < 26 && rooms.length < 7; attempt++) {
    const rw = randInt(3, 5);
    const rh = randInt(3, 5);
    const rx = randInt(1, GRID_SIZE - rw - 2);
    const ry = randInt(1, GRID_SIZE - rh - 2);

    const overlaps = rooms.some(
      r => rx < r.x + r.w + 1 && rx + rw + 1 > r.x && ry < r.y + r.h + 1 && ry + rh + 1 > r.y
    );
    if (overlaps && rooms.length >= 3) continue;

    rooms.push({ x: rx, y: ry, w: rw, h: rh, cx: Math.floor(rx + rw / 2), cy: Math.floor(ry + rh / 2) });
    for (let y = ry; y < ry + rh; y++) {
      for (let x = rx; x < rx + rw; x++) {
        tiles[y][x] = TILE.FLOOR;
      }
    }
  }

  // 用 L 型走廊依次连接所有房间
  for (let i = 1; i < rooms.length; i++) {
    carveCorridor(tiles, rooms[i - 1].cx, rooms[i - 1].cy, rooms[i].cx, rooms[i].cy);
  }
  // 额外形成 1~2 条环路让探索路线更像贪婪洞窟
  if (rooms.length >= 4) {
    carveCorridor(tiles, rooms[0].cx, rooms[0].cy, rooms[rooms.length - 1].cx, rooms[rooms.length - 1].cy);
  }

  // 醉汉漫步微调补足地板比例至 45%~55%
  let floorCells = collectFloors(tiles);
  let walker = floorCells[Math.floor(Math.random() * floorCells.length)] || { x: 7, y: 7 };
  let guard = 0;
  while (floorCells.length < targetFloorCount && guard < 400) {
    guard++;
    const [dx, dy] = DIRS[randInt(0, 3)];
    const nx = Math.max(1, Math.min(GRID_SIZE - 2, walker.x + dx));
    const ny = Math.max(1, Math.min(GRID_SIZE - 2, walker.y + dy));
    walker = { x: nx, y: ny };
    if (tiles[ny][nx] === TILE.WALL) {
      tiles[ny][nx] = TILE.FLOOR;
      floorCells.push({ x: nx, y: ny });
    }
  }

  // 2. 出生点与 BFS 连通性校验（确保 100% 连通，孤立区域强制打通）
  const spawn = rooms.length > 0
    ? { x: rooms[0].cx, y: rooms[0].cy }
    : floorCells[0];

  ensureFullConnectivity(tiles, spawn);
  floorCells = collectFloors(tiles);

  // 3. 楼梯放置在距离出生点曼哈顿距离最远的位置
  let stairs = floorCells[0];
  let bestDist = -1;
  for (const c of floorCells) {
    const d = manhattan(spawn, c);
    if (d > bestDist) {
      bestDist = d;
      stairs = c;
    }
  }

  const occupied = new Set([keyOf(spawn.x, spawn.y), keyOf(stairs.x, stairs.y)]);
  const props = new Map();
  const monsters = [];

  props.set(keyOf(stairs.x, stairs.y), { type: 'stairs', used: false });

  function pickFreeCell(minDistFromSpawn = 2) {
    const candidates = floorCells.filter(
      c => !occupied.has(keyOf(c.x, c.y)) && manhattan(c, spawn) >= minDistFromSpawn
    );
    if (!candidates.length) return null;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    occupied.add(keyOf(chosen.x, chosen.y));
    return chosen;
  }

  // 4. 怪物投放：每层 5~8 只，随层数递增；第 10 层必刷 Boss 畸变看守者
  const monsterCount = Math.min(8, 5 + Math.floor((floor - 1) / 3) + (Math.random() < 0.45 ? 1 : 0));
  if (floor === 10) {
    // Boss 守在楼梯附近
    const nearStairs = floorCells
      .filter(c => !occupied.has(keyOf(c.x, c.y)) && manhattan(c, stairs) <= 3 && manhattan(c, spawn) >= 4)
      .sort((a, b) => manhattan(a, stairs) - manhattan(b, stairs));
    const bossCell = nearStairs[0] || pickFreeCell(4);
    if (bossCell) {
      occupied.add(keyOf(bossCell.x, bossCell.y));
      const boss = createMonsterForFloor(10, true);
      boss.x = bossCell.x;
      boss.y = bossCell.y;
      monsters.push(boss);
    }
  }
  for (let i = 0; i < monsterCount; i++) {
    const c = pickFreeCell(3);
    if (!c) break;
    const m = createMonsterForFloor(floor, false);
    m.x = c.x;
    m.y = c.y;
    monsters.push(m);
  }

  // 5. 宝箱：2~3 普通箱 + 0~1 金箱（第 5 层起保底 1 金箱）
  const normalChestCount = randInt(2, 3);
  for (let i = 0; i < normalChestCount; i++) {
    const c = pickFreeCell(2);
    if (c) props.set(keyOf(c.x, c.y), { type: 'chest', opened: false });
  }
  const hasGoldChest = floor >= 5 || Math.random() < 0.45;
  if (hasGoldChest) {
    const c = pickFreeCell(4);
    if (c) props.set(keyOf(c.x, c.y), { type: 'gold_chest', opened: false });
  }

  // 6. 神秘罐子：每层 4~6 个
  const potCount = randInt(4, 6);
  for (let i = 0; i < potCount; i++) {
    const c = pickFreeCell(2);
    if (c) props.set(keyOf(c.x, c.y), { type: 'pot', broken: false });
  }

  // 7. 点金台：每层 35% 概率（前 5 层保底至少 1 座）
  let spawnedAlchemy = false;
  const mustSpawnAlchemy = !hasSpawnedAlchemyInRun && floor === 5;
  if (mustSpawnAlchemy || Math.random() < 0.35) {
    const c = pickFreeCell(3);
    if (c) {
      props.set(keyOf(c.x, c.y), { type: 'alchemy', used: false });
      spawnedAlchemy = true;
    }
  }

  // 8. 陷阱：每层 2~4 个地刺
  const trapCount = randInt(2, 4);
  for (let i = 0; i < trapCount; i++) {
    const c = pickFreeCell(2);
    if (c) props.set(keyOf(c.x, c.y), { type: 'trap', triggered: false });
  }

  // 9. 微光密室：25% 概率（第 1 层为了方便体验调至 50%，其余 25%）在实心墙面生成星光粒子密室
  let secretWallPos = null;
  const secretChance = floor === 1 ? 0.55 : 0.25;
  if (Math.random() < secretChance) {
    const wallCandidates = [];
    for (let y = 1; y < GRID_SIZE - 1; y++) {
      for (let x = 1; x < GRID_SIZE - 1; x++) {
        if (tiles[y][x] !== TILE.WALL) continue;
        // 至少紧挨 1 个可行走地板（最好南侧或侧边是地板，视觉最明显）
        const adjFloors = DIRS.filter(([dx, dy]) => tiles[y + dy][x + dx] === TILE.FLOOR);
        if (adjFloors.length >= 1 && adjFloors.length <= 2) {
          wallCandidates.push({ x, y, southFloor: tiles[y + 1][x] === TILE.FLOOR });
        }
      }
    }
    wallCandidates.sort((a, b) => Number(b.southFloor) - Number(a.southFloor));
    const pool = wallCandidates.slice(0, Math.min(8, wallCandidates.length));
    if (pool.length > 0) {
      const pick = pool[Math.floor(Math.random() * pool.length)];
      tiles[pick.y][pick.x] = TILE.SECRET_WALL;
      secretWallPos = { x: pick.x, y: pick.y };
    }
  }

  return {
    floor,
    size: GRID_SIZE,
    tiles,
    floorVariant,
    smudgeMap,
    fog,
    spawn,
    stairs,
    props,
    monsters,
    spawnedAlchemy,
    secretWallPos
  };
}

function carveCorridor(tiles, x1, y1, x2, y2) {
  let x = x1;
  let y = y1;
  const horizFirst = Math.random() < 0.5;
  if (horizFirst) {
    while (x !== x2) {
      tiles[y][x] = TILE.FLOOR;
      x += x < x2 ? 1 : -1;
    }
    while (y !== y2) {
      tiles[y][x] = TILE.FLOOR;
      y += y < y2 ? 1 : -1;
    }
  } else {
    while (y !== y2) {
      tiles[y][x] = TILE.FLOOR;
      y += y < y2 ? 1 : -1;
    }
    while (x !== x2) {
      tiles[y][x] = TILE.FLOOR;
      x += x < x2 ? 1 : -1;
    }
  }
  tiles[y2][x2] = TILE.FLOOR;
}

function collectFloors(tiles) {
  const out = [];
  for (let y = 1; y < GRID_SIZE - 1; y++) {
    for (let x = 1; x < GRID_SIZE - 1; x++) {
      if (tiles[y][x] === TILE.FLOOR) out.push({ x, y });
    }
  }
  return out;
}

function ensureFullConnectivity(tiles, spawn) {
  while (true) {
    const visited = new Set();
    const queue = [spawn];
    visited.add(keyOf(spawn.x, spawn.y));
    while (queue.length > 0) {
      const cur = queue.shift();
      for (const [dx, dy] of DIRS) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        if (nx <= 0 || ny <= 0 || nx >= GRID_SIZE - 1 || ny >= GRID_SIZE - 1) continue;
        const k = keyOf(nx, ny);
        if (tiles[ny][nx] === TILE.FLOOR && !visited.has(k)) {
          visited.add(k);
          queue.push({ x: nx, y: ny });
        }
      }
    }

    const allFloors = collectFloors(tiles);
    const unvisited = allFloors.filter(c => !visited.has(keyOf(c.x, c.y)));
    if (unvisited.length === 0) break;

    // 找距离已连通区域最近的孤立格子并强制打通
    const target = unvisited[0];
    let nearest = spawn;
    let bestD = Infinity;
    for (const k of visited) {
      const [vx, vy] = k.split(',').map(Number);
      const d = Math.abs(vx - target.x) + Math.abs(vy - target.y);
      if (d < bestD) {
        bestD = d;
        nearest = { x: vx, y: vy };
      }
    }
    carveCorridor(tiles, target.x, target.y, nearest.x, nearest.y);
  }
}

// 更新战争迷雾（基于火把视野半径 + 简易射线遮挡）
export function updateFogOfWar(dungeon, px, py, radius = 4.2) {
  for (let y = 0; y < dungeon.size; y++) {
    for (let x = 0; x < dungeon.size; x++) {
      if (dungeon.fog[y][x] === FOG.VISIBLE) {
        dungeon.fog[y][x] = FOG.EXPLORED;
      }
    }
  }

  const rCeil = Math.ceil(radius + 1);
  for (let dy = -rCeil; dy <= rCeil; dy++) {
    for (let dx = -rCeil; dx <= rCeil; dx++) {
      const tx = px + dx;
      const ty = py + dy;
      if (tx < 0 || ty < 0 || tx >= dungeon.size || ty >= dungeon.size) continue;
      const dist = Math.hypot(dx, dy);
      if (dist > radius + 0.45) continue;
      if (hasLineOfSight(dungeon, px, py, tx, ty)) {
        dungeon.fog[ty][tx] = FOG.VISIBLE;
      }
    }
  }
}

function hasLineOfSight(dungeon, x0, y0, x1, y1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2;
  if (steps === 0) return true;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const cx = Math.round(x0 + (x1 - x0) * t);
    const cy = Math.round(y0 + (y1 - y0) * t);
    if (cx === x1 && cy === y1) return true;
    if (dungeon.tiles[cy][cx] !== TILE.FLOOR) return false;
  }
  return true;
}

// A* 点击寻路（仅经过已探索且非墙格；支持点击相邻微光密室墙/怪物/箱子）
export function findPath(dungeon, sx, sy, gx, gy) {
  if (sx === gx && sy === gy) return [];
  if (gx < 0 || gy < 0 || gx >= dungeon.size || gy >= dungeon.size) return [];
  if (dungeon.fog[gy][gx] === FOG.UNEXPLORED) return [];

  const targetIsSecretWall = dungeon.tiles[gy][gx] === TILE.SECRET_WALL;
  const targetIsMonster = dungeon.monsters.some(m => m.x === gx && m.y === gy);
  if (dungeon.tiles[gy][gx] === TILE.WALL) return [];

  const startKey = keyOf(sx, sy);
  const goalKey = keyOf(gx, gy);
  const open = [{ x: sx, y: sy, g: 0, f: manhattan({ x: sx, y: sy }, { x: gx, y: gy }) }];
  const cameFrom = new Map();
  const gScore = new Map([[startKey, 0]]);

  while (open.length > 0) {
    open.sort((a, b) => a.f - b.f);
    const cur = open.shift();
    const cKey = keyOf(cur.x, cur.y);
    if (cKey === goalKey) {
      const path = [];
      let k = goalKey;
      while (k !== startKey) {
        const [px, py] = k.split(',').map(Number);
        path.unshift({ x: px, y: py });
        k = cameFrom.get(k);
      }
      return path;
    }

    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= dungeon.size || ny >= dungeon.size) continue;
      const nKey = keyOf(nx, ny);
      const isGoal = nKey === goalKey;

      if (!isGoal) {
        if (dungeon.tiles[ny][nx] !== TILE.FLOOR) continue;
        if (dungeon.fog[ny][nx] === FOG.UNEXPLORED) continue;
        // 寻路尽量绕开路上的活怪物
        if (dungeon.monsters.some(m => m.x === nx && m.y === ny)) continue;
      } else {
        if (dungeon.tiles[ny][nx] !== TILE.FLOOR && !targetIsSecretWall) continue;
      }

      const tentativeG = cur.g + 1;
      if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
        cameFrom.set(nKey, cKey);
        gScore.set(nKey, tentativeG);
        open.push({
          x: nx,
          y: ny,
          g: tentativeG,
          f: tentativeG + manhattan({ x: nx, y: ny }, { x: gx, y: gy })
        });
      }
    }
  }

  // 如果目标在怪物身后导致无法直接到达，返回空
  if (targetIsMonster || targetIsSecretWall) return [];
  return [];
}

export function keyOf(x, y) {
  return `${x},${y}`;
}
