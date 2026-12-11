import {
  gameState,
  recomputeGreed,
  getPlayerDerivedStats,
  addLog,
  showLootToast,
  spawnFloatingText,
  triggerShake,
  saveGame
} from './state.js';
import { generateDungeon, updateFogOfWar, findPath, TILE, keyOf } from './engine/dungeonGen.js';
import { SpriteManager } from './engine/spriteManager.js';
import { DungeonRenderer, TILE_SIZE } from './engine/renderer.js';
import { HudUI } from './ui/hudUI.js';
import { generateEquipment, RARITY_CONFIG } from './data/items.js';
import { createMonsterForFloor } from './data/monsters.js';

const canvas = document.getElementById('game-canvas');
const sprites = new SpriteManager();
const renderer = new DungeonRenderer(canvas, sprites);

const pressedKeys = new Set();
let keyHoldCooldown = 0;
let boilAccum = 0;
let boilTick = 0;
let globalTime = 0;
let lastStepSoundPhase = -1;

const hud = new HudUI({
  onUseHpPotion: () => useHpPotion(),
  onUseMpPotion: () => useMpPotion(),
  onUseScroll: () => useEscapeScroll(),
  onRegenFloor: () => enterFloor(gameState.floor),
  onNextFloor: () => enterFloor(gameState.floor >= 10 ? 1 : gameState.floor + 1)
});

function enterFloor(floorNum) {
  gameState.floor = floorNum;
  const dungeon = generateDungeon(floorNum, gameState.hasSpawnedAlchemyInRun);
  if (dungeon.spawnedAlchemy) gameState.hasSpawnedAlchemyInRun = true;

  gameState.dungeon = dungeon;
  gameState.heroPos = { x: dungeon.spawn.x, y: dungeon.spawn.y };
  gameState.heroRender = { x: dungeon.spawn.x, y: dungeon.spawn.y };
  gameState.movePath = [];
  gameState.pendingInteract = null;
  gameState.isMoving = false;

  const stats = getPlayerDerivedStats();
  updateFogOfWar(dungeon, dungeon.spawn.x, dungeon.spawn.y, 4.3 * stats.torchScale);

  // 让摄像机直接对齐出生点
  renderer.camX = (dungeon.spawn.x + 0.5) * TILE_SIZE - renderer.width * 0.5;
  renderer.camY = (dungeon.spawn.y + 0.5) * TILE_SIZE - renderer.height * 0.5;

  addLog(`踏入深渊第 ${floorNum} 层，火把在潮湿空气中噼啪作响。`, 'gold');
  if (floorNum === 10) {
    showLootToast({ title: '畸变看守者', subtitle: '第 10 层深渊 Boss 正在前方徘徊', rarity: 'legendary', icon: 'sword', stars: 5 });
  }
}

function spawnParticles(gridX, gridY, color, count = 8, speed = 75) {
  const cx = (gridX + 0.5) * TILE_SIZE;
  const cy = (gridY + 0.55) * TILE_SIZE;
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = speed * (0.4 + Math.random() * 0.8);
    gameState.particles.push({
      x: cx + (Math.random() - 0.5) * 14,
      y: cy + (Math.random() - 0.5) * 10,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 20,
      r: 2.2 + Math.random() * 2.8,
      color,
      life: 0.35 + Math.random() * 0.25,
      maxLife: 0.6
    });
  }
}

function useHpPotion() {
  const p = gameState.player;
  if (p.consumables.hpPotion <= 0) {
    addLog('红药水已耗尽！', 'warn');
    return;
  }
  if (p.hp >= p.maxHp) {
    addLog('生命值已满，无需饮用红药。', 'normal');
    return;
  }
  p.consumables.hpPotion--;
  const heal = Math.round(p.maxHp * 0.4);
  p.hp = Math.min(p.maxHp, p.hp + heal);
  spawnFloatingText(gameState.heroPos.x, gameState.heroPos.y, `+${heal} HP`, '#6ee07a', 16);
  spawnParticles(gameState.heroPos.x, gameState.heroPos.y, '#e84855', 10, 60);
  addLog(`饮下生命药水，恢复 ${heal} 点生命。`, 'good');
}

function useMpPotion() {
  const p = gameState.player;
  if (p.consumables.mpPotion <= 0) {
    addLog('蓝药水已耗尽！', 'warn');
    return;
  }
  p.consumables.mpPotion--;
  const heal = Math.round(p.maxMp * 0.4);
  p.mp = Math.min(p.maxMp, p.mp + heal);
  spawnFloatingText(gameState.heroPos.x, gameState.heroPos.y, `+${heal} MP`, '#66b8ff', 16);
  addLog(`饮下魔力药水，恢复 ${heal} 点魔力。`, 'good');
}

function useEscapeScroll() {
  const p = gameState.player;
  if (p.consumables.escapeScroll <= 0) {
    addLog('背包里没有【逃脱卷轴】，快去踢神秘罐子碰运气！', 'warn');
    return;
  }
  p.consumables.escapeScroll--;
  const extractItems = p.inventory.filter(it => it.canExtract);
  showLootToast({
    title: '逃脱卷轴已激活',
    subtitle: `带走 ${p.runGold} 金币与 ${extractItems.length} 件可带出金装（城镇结算将在 Milestone 2 接入）`,
    rarity: 'gold',
    icon: 'scroll',
    stars: 3
  });
  p.gold += p.runGold;
  p.runGold = 0;
  p.hp = p.maxHp;
  p.mp = p.maxMp;
  p.inventory = extractItems.map(it => ({ ...it, acquiredInRun: false }));
  recomputeGreed();
  saveGame();
  enterFloor(1);
}

// 尝试迈出单步或触发相邻目标碰撞（楼梯/箱子/罐子/点金台/密室墙/怪物）
function tryStepDirection(dx, dy) {
  if (dx !== 0) gameState.heroFacing = dx > 0 ? 1 : -1;
  const d = gameState.dungeon;
  const nx = gameState.heroPos.x + dx;
  const ny = gameState.heroPos.y + dy;
  if (nx < 0 || ny < 0 || nx >= d.size || ny >= d.size) return false;

  // 1. 撞击微光密室墙 -> 炸开并露出金宝箱！
  if (d.tiles[ny][nx] === TILE.SECRET_WALL) {
    crackSecretWall(nx, ny);
    return false;
  }
  if (d.tiles[ny][nx] === TILE.WALL) return false;

  // 2. 撞击明雷怪物 -> 试玩交锋（Milestone 2 替换为正式回合战斗面板）
  const monsterIdx = d.monsters.findIndex(m => m.x === nx && m.y === ny);
  if (monsterIdx !== -1) {
    clashMonsterPreview(d.monsters[monsterIdx], monsterIdx);
    return false;
  }

  // 3. 移动至目标格
  gameState.heroPos = { x: nx, y: ny };
  gameState.isMoving = true;
  spawnParticles(nx, ny + 0.12, 'rgba(205, 195, 175, 0.7)', 4, 38);

  const stats = getPlayerDerivedStats();
  updateFogOfWar(d, nx, ny, 4.3 * stats.torchScale);

  // 抵达格子后处理地面互动件
  handleCellInteraction(nx, ny);
  return true;
}

function crackSecretWall(x, y) {
  const d = gameState.dungeon;
  d.tiles[y][x] = TILE.FLOOR;
  d.props.set(keyOf(x, y), { type: 'gold_chest', opened: false });
  triggerShake(9, 0.25);
  spawnParticles(x, y, '#c4a66a', 18, 120);
  spawnParticles(x, y, '#6ceeff', 12, 95);
  spawnFloatingText(x, y, '✦ 发现微光密室！', '#6ceeff', 16);
  showLootToast({
    title: '微光密室已开启',
    subtitle: '石壁崩塌，露出一只耀眼的金宝箱！',
    rarity: 'gold',
    icon: 'secret',
    stars: 3
  });
  addLog('你敲碎了泛着星光的石壁，暗格里藏着一座金宝箱！', 'gold');
  const stats = getPlayerDerivedStats();
  updateFogOfWar(d, gameState.heroPos.x, gameState.heroPos.y, 4.3 * stats.torchScale);
}

function handleCellInteraction(x, y) {
  const d = gameState.dungeon;
  const k = keyOf(x, y);
  const prop = d.props.get(k);
  if (!prop) return;

  const p = gameState.player;
  const stats = getPlayerDerivedStats();

  if (prop.type === 'stairs') {
    const next = gameState.floor >= 10 ? 1 : gameState.floor + 1;
    addLog(`顺着幽暗石阶下潜至第 ${next} 层...`, 'gold');
    enterFloor(next);
    return;
  }

  if (prop.type === 'trap' && !prop.triggered) {
    prop.triggered = true;
    const dmg = Math.max(1, Math.round(p.maxHp * 0.08));
    p.hp = Math.max(1, p.hp - dmg);
    gameState.hitFlashTimer = 0.12;
    triggerShake(8, 0.22);
    spawnFloatingText(x, y, `-${dmg} 地刺!`, '#ff4d4f', 16);
    spawnParticles(x, y, '#c92a2a', 12, 90);
    addLog(`踩中隐蔽地刺陷阱！损失 ${dmg} 点生命（8% 最大生命）。`, 'danger');
    return;
  }

  if ((prop.type === 'chest' || prop.type === 'gold_chest') && !prop.opened) {
    prop.opened = true;
    const isGold = prop.type === 'gold_chest';
    const item = generateEquipment(gameState.floor, isGold ? 'gold' : null, stats.mfBonus);
    const goldGain = (isGold ? 35 : 14) + Math.floor(Math.random() * 18) + gameState.floor * 5;
    p.runGold += goldGain;

    if (p.inventory.length < 20) {
      p.inventory.push(item);
      recomputeGreed();
    }
    spawnParticles(x, y, isGold ? '#ffd700' : '#d8b46e', 16, 100);
    spawnFloatingText(x, y, `+${goldGain}G · ${item.name}`, RARITY_CONFIG[item.rarity].color, 14);
    showLootToast({
      title: item.name,
      subtitle: `${RARITY_CONFIG[item.rarity].label}装备 · +${goldGain} 金币${item.canExtract ? '（可带出 +15%贪婪）' : ''}`,
      rarity: item.rarity,
      icon: isGold ? 'gold_chest' : 'chest',
      stars: item.rarity === 'legendary' ? 5 : item.rarity === 'gold' ? 3 : item.rarity === 'blue' ? 2 : 1
    });
    addLog(`开启${isGold ? '金宝箱' : '宝箱'}，获得 [${RARITY_CONFIG[item.rarity].label}] ${item.name} 与 ${goldGain} 金币！`, isGold ? 'gold' : 'good');

    // 金箱低概率附带逃脱卷轴
    if (isGold && Math.random() < 0.25) {
      p.consumables.escapeScroll++;
      addLog('箱底竟压着一张【逃脱卷轴】！', 'gold');
    }
    return;
  }

  if (prop.type === 'pot' && !prop.broken) {
    prop.broken = true;
    spawnParticles(x, y, '#8f6443', 14, 95);
    const roll = Math.random();
    if (roll < 0.4) {
      const g = Math.random() < 0.45 ? 0 : 8 + Math.floor(Math.random() * 15) + gameState.floor * 3;
      if (g > 0) {
        p.runGold += g;
        spawnFloatingText(x, y, `+${g} 金币`, '#ffd966', 14);
        addLog(`踢碎神秘罐子，滚出 ${g} 枚金币。`, 'normal');
      } else {
        spawnFloatingText(x, y, '空罐子...', '#b6aa95', 13);
        addLog('踢碎神秘罐子，里面只有几粒灰尘。', 'normal');
      }
    } else if (roll < 0.7) {
      const isHp = Math.random() < 0.65;
      if (isHp) p.consumables.hpPotion++;
      else p.consumables.mpPotion++;
      const label = isHp ? '生命药水' : '魔力药水';
      spawnFloatingText(x, y, `+1 ${label}`, isHp ? '#ff7b7b' : '#7ac2ff', 14);
      showLootToast({ title: label, subtitle: '神秘罐子里翻出的补给品', rarity: 'blue', icon: 'potion', stars: 1 });
      addLog(`踢碎神秘罐子，拾取 1 瓶${label}！`, 'good');
    } else if (roll < 0.85) {
      p.consumables.escapeScroll++;
      prop.dropScroll = true;
      setTimeout(() => { prop.dropScroll = false; }, 1600);
      spawnParticles(x, y, '#ffd700', 18, 110);
      spawnFloatingText(x, y, '★ 逃脱卷轴！', '#ffd700', 16);
      showLootToast({
        title: '逃脱卷轴',
        subtitle: '非战斗时使用，活着带走所有金装与金币！',
        rarity: 'gold',
        icon: 'scroll',
        stars: 1
      });
      addLog('踢碎神秘罐子，金光一闪——获得【逃脱卷轴】！', 'gold');
    } else {
      // 15% 蹦出偷袭小怪（生成到相邻空地）
      const adj = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
        .find(c =>
          c.x > 0 && c.y > 0 && c.x < d.size - 1 && c.y < d.size - 1 &&
          d.tiles[c.y][c.x] === TILE.FLOOR &&
          !d.monsters.some(m => m.x === c.x && m.y === c.y)
        );
      if (adj) {
        const ambush = createMonsterForFloor(gameState.floor, false);
        ambush.x = adj.x;
        ambush.y = adj.y;
        d.monsters.push(ambush);
        triggerShake(6, 0.18);
        spawnFloatingText(adj.x, adj.y, `伏击！${ambush.name}`, '#ff6b6b', 14);
        addLog(`罐子碎裂，一只【${ambush.name}】突然窜了出来！`, 'danger');
      }
    }
    return;
  }

  if (prop.type === 'alchemy' && !prop.used) {
    const blueItem = p.inventory.find(it => it.rarity === 'blue');
    if (blueItem) {
      prop.used = true;
      blueItem.rarity = 'gold';
      blueItem.canExtract = true;
      recomputeGreed();
      spawnParticles(x, y, '#5ce8ff', 18, 110);
      spawnParticles(x, y, '#ffd700', 14, 90);
      showLootToast({
        title: `点金成功：${blueItem.name}`,
        subtitle: '精良蓝装已点化为可带出金装（贪婪值 +15%）',
        rarity: 'gold',
        icon: 'alchemy',
        stars: 3
      });
      addLog(`点金台迸发青金秘光，【${blueItem.name}】已转化为可带出金装！`, 'gold');
    } else {
      showLootToast({
        title: '点金台（可用）',
        subtitle: '背包暂无蓝装可点化，先去开宝箱搜刮吧',
        rarity: 'blue',
        icon: 'alchemy',
        stars: 2
      });
      addLog('靠近点金台：可将背包内 1 件蓝装点化为可带出金装（当前无蓝装）。', 'normal');
    }
  }
}

// Milestone 1 碰怪试玩交锋（Milestone 2 会切入完整回合制战斗界面）
function clashMonsterPreview(monster, idx) {
  const stats = getPlayerDerivedStats();
  const p = gameState.player;
  gameState.attackAnimTimer = 0.2;

  const isCrit = Math.random() < stats.crit;
  const elemMult = stats.hasFire && monster.weakness === 'fire' ? 1.3 : 1.0;
  const dmg = Math.max(1, Math.round((stats.atk - monster.def * 0.6) * (isCrit ? 1.5 : 1) * elemMult));
  monster.hp -= dmg;

  spawnFloatingText(monster.x, monster.y, `${isCrit ? '暴击 ' : ''}-${dmg}`, isCrit ? '#ffd700' : '#fff2d0', isCrit ? 17 : 15);
  spawnParticles(monster.x, monster.y, '#ffbe55', 10, 85);
  triggerShake(5, 0.14);

  if (monster.hp <= 0) {
    gameState.dungeon.monsters.splice(idx, 1);
    const goldGain = monster.goldRange[0] + Math.floor(Math.random() * (monster.goldRange[1] - monster.goldRange[0] + 1));
    p.runGold += goldGain;
    p.exp += monster.exp;
    if (p.exp >= p.maxExp) {
      p.exp -= p.maxExp;
      p.level++;
      p.maxExp = Math.round(p.maxExp * 1.35);
      getPlayerDerivedStats();
      p.hp = p.maxHp;
      p.mp = p.maxMp;
      spawnFloatingText(gameState.heroPos.x, gameState.heroPos.y, `LEVEL UP! Lv.${p.level}`, '#ffd700', 17);
      addLog(`升级至 Lv.${p.level}！生命与魔力全满！`, 'gold');
    }
    spawnFloatingText(monster.x, monster.y - 0.25, `+${goldGain}G +${monster.exp}EXP`, '#ffd966', 13);
    addLog(`击倒【${monster.name}】，获得 ${goldGain} 金币与 ${monster.exp} 经验。`, 'good');
  } else {
    const mDmg = Math.max(1, Math.round((monster.atk * stats.monsterDmgMult - stats.def * 0.6)));
    p.hp = Math.max(1, p.hp - mDmg);
    gameState.hitFlashTimer = 0.11;
    spawnFloatingText(gameState.heroPos.x, gameState.heroPos.y, `-${mDmg}`, '#ff5c5c', 15);
    addLog(`与【${monster.name}】交锋：造成 ${dmg} 伤，受反击 -${mDmg} HP。`, 'warn');
  }
}

// ==================== 键鼠控制 ====================

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    e.preventDefault();
    pressedKeys.add(k);
    gameState.movePath = []; // 键盘操作立即打断鼠标自动寻路
  } else if (k === '1') {
    useHpPotion();
  } else if (k === '2') {
    useMpPotion();
  } else if (k === '3') {
    useEscapeScroll();
  }
});

window.addEventListener('keyup', e => {
  pressedKeys.delete(e.key.toLowerCase());
});

canvas.addEventListener('mousemove', e => {
  const rect = canvas.getBoundingClientRect();
  renderer.hoverCell = renderer.screenToGrid(e.clientX - rect.left, e.clientY - rect.top);
});

canvas.addEventListener('mouseleave', () => {
  renderer.hoverCell = null;
});

canvas.addEventListener('click', e => {
  const rect = canvas.getBoundingClientRect();
  const target = renderer.screenToGrid(e.clientX - rect.left, e.clientY - rect.top);
  const d = gameState.dungeon;
  if (!d) return;

  // 若点击的是紧邻的密室墙或怪物，直接交互
  const dist = Math.abs(target.x - gameState.heroPos.x) + Math.abs(target.y - gameState.heroPos.y);
  if (dist === 1) {
    gameState.movePath = [];
    tryStepDirection(target.x - gameState.heroPos.x, target.y - gameState.heroPos.y);
    return;
  }

  const path = findPath(d, gameState.heroPos.x, gameState.heroPos.y, target.x, target.y);
  if (path.length > 0) {
    gameState.movePath = path;
  }
});

window.addEventListener('resize', () => renderer.resize());

// ==================== 主循环 (requestAnimationFrame) ====================

let lastTs = performance.now();

function loop(now) {
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;
  globalTime += dt;

  // 8fps 哥特手绘抖动线稿时钟
  boilAccum += dt;
  if (boilAccum >= 1 / 8) {
    boilAccum -= 1 / 8;
    boilTick++;
    sprites.setBoilTick(boilTick);
  }

  // 主角平滑插值移动
  const dx = gameState.heroPos.x - gameState.heroRender.x;
  const dy = gameState.heroPos.y - gameState.heroRender.y;
  const dist = Math.hypot(dx, dy);
  const moveSpeed = 7.4; // 格/秒

  if (dist > 0.02) {
    gameState.isMoving = true;
    const step = Math.min(dist, moveSpeed * dt);
    gameState.heroRender.x += (dx / dist) * step;
    gameState.heroRender.y += (dy / dist) * step;
    gameState.walkAnimTimer += dt * 13.5;

    const stepIdx = Math.floor(gameState.walkAnimTimer / Math.PI);
    if (stepIdx !== lastStepSoundPhase) {
      lastStepSoundPhase = stepIdx;
    }
  } else {
    gameState.heroRender.x = gameState.heroPos.x;
    gameState.heroRender.y = gameState.heroPos.y;
    gameState.isMoving = false;

    // 连续消耗鼠标 A* 路径或键盘按住方向
    if (gameState.movePath.length > 0) {
      const next = gameState.movePath.shift();
      const stepped = tryStepDirection(next.x - gameState.heroPos.x, next.y - gameState.heroPos.y);
      if (!stepped) gameState.movePath = [];
    } else if (keyHoldCooldown <= 0) {
      let kx = 0, ky = 0;
      if (pressedKeys.has('w') || pressedKeys.has('arrowup')) ky = -1;
      else if (pressedKeys.has('s') || pressedKeys.has('arrowdown')) ky = 1;
      else if (pressedKeys.has('a') || pressedKeys.has('arrowleft')) kx = -1;
      else if (pressedKeys.has('d') || pressedKeys.has('arrowright')) kx = 1;
      if (kx !== 0 || ky !== 0) {
        tryStepDirection(kx, ky);
        keyHoldCooldown = 0.04;
      }
    }
  }

  if (keyHoldCooldown > 0) keyHoldCooldown -= dt;
  if (gameState.hitFlashTimer > 0) gameState.hitFlashTimer = Math.max(0, gameState.hitFlashTimer - dt);
  if (gameState.attackAnimTimer > 0) gameState.attackAnimTimer = Math.max(0, gameState.attackAnimTimer - dt);
  if (gameState.shakeTimer > 0) gameState.shakeTimer = Math.max(0, gameState.shakeTimer - dt);

  if (gameState.activeToast) {
    gameState.activeToast.timer -= dt;
    if (gameState.activeToast.timer <= 0) gameState.activeToast = null;
  }

  // 火把随机飘落微火星
  if (Math.random() < 0.25) {
    const hx = (gameState.heroRender.x + 0.5) * TILE_SIZE + gameState.heroFacing * 15;
    const hy = (gameState.heroRender.y + 0.42) * TILE_SIZE;
    gameState.particles.push({
      x: hx + (Math.random() - 0.5) * 6,
      y: hy,
      vx: (Math.random() - 0.5) * 16,
      vy: -22 - Math.random() * 24,
      r: 1.5 + Math.random() * 1.4,
      color: Math.random() < 0.5 ? '#ffe07d' : '#ff7a29',
      life: 0.45,
      maxLife: 0.45
    });
  }

  // 更新粒子
  for (let i = gameState.particles.length - 1; i >= 0; i--) {
    const pt = gameState.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) gameState.particles.splice(i, 1);
  }

  // 更新飘字
  for (let i = gameState.floatingTexts.length - 1; i >= 0; i--) {
    const ft = gameState.floatingTexts[i];
    ft.life -= dt;
    if (ft.life <= 0) gameState.floatingTexts.splice(i, 1);
  }

  renderer.render(gameState, globalTime);
  hud.update(gameState, globalTime);

  requestAnimationFrame(loop);
}

// 启动
(async () => {
  await sprites.init();
  enterFloor(1);
  requestAnimationFrame(loop);
})();
