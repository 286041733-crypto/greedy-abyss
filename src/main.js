import {
  gameState,
  recomputeGreed,
  getPlayerDerivedStats,
  prepareRunStart,
  settleEscape,
  settleDeath,
  addLog,
  showLootToast,
  spawnFloatingText,
  triggerShake,
  loadGame,
  saveGame
} from './state.js';
import { generateDungeon, updateFogOfWar, findPath, TILE, keyOf } from './engine/dungeonGen.js';
import { SpriteManager } from './engine/spriteManager.js';
import { DungeonRenderer, TILE_SIZE } from './engine/renderer.js';
import { CombatSystem } from './engine/combat.js';
import { HudUI } from './ui/hudUI.js';
import { InventoryUI } from './ui/inventoryUI.js';
import { TownUI } from './ui/townUI.js';
import { generateEquipment, RARITY_CONFIG, CONSUMABLE_ICONS } from './data/items.js';
import { createMonsterForFloor } from './data/monsters.js';

const canvas = document.getElementById('game-canvas');
const sprites = new SpriteManager();
const renderer = new DungeonRenderer(canvas, sprites);

const pressedKeys = new Set();
let keyHoldCooldown = 0;
let boilAccum = 0;
let boilTick = 0;
let globalTime = 0;

const inventoryUI = new InventoryUI({
  onChange: () => {
    if (gameState.phase === 'TOWN') townUI.render();
    if (gameState.dungeon) {
      const stats = getPlayerDerivedStats();
      updateFogOfWar(gameState.dungeon, gameState.heroPos.x, gameState.heroPos.y, 4.3 * stats.torchScale);
    }
  }
});

const townUI = new TownUI({
  onOpenBag: () => inventoryUI.open(),
  onStartRun: startFloor => {
    prepareRunStart();
    gameState.phase = 'EXPLORE';
    enterFloor(startFloor);
  }
});

const combatSystem = new CombatSystem({
  onCombatEnd: result => {
    if (result === 'defeat') {
      townUI.showSettlement();
    } else {
      const stats = getPlayerDerivedStats();
      updateFogOfWar(gameState.dungeon, gameState.heroPos.x, gameState.heroPos.y, 4.3 * stats.torchScale);
      saveGame();
    }
  }
});

const hud = new HudUI({
  onUseHpPotion: () => useHpPotion(),
  onUseMpPotion: () => useMpPotion(),
  onUseScroll: () => useEscapeScroll(),
  onOpenBag: () => inventoryUI.toggle()
});

function enterFloor(floorNum) {
  gameState.floor = floorNum;
  if (floorNum > (gameState.player.deepestFloor || 1)) {
    gameState.player.deepestFloor = floorNum;
  }

  const dungeon = generateDungeon(floorNum, gameState.hasSpawnedAlchemyInRun);
  if (dungeon.spawnedAlchemy) gameState.hasSpawnedAlchemyInRun = true;

  gameState.dungeon = dungeon;
  gameState.heroPos = { x: dungeon.spawn.x, y: dungeon.spawn.y };
  gameState.heroRender = { x: dungeon.spawn.x, y: dungeon.spawn.y };
  gameState.movePath = [];
  gameState.isMoving = false;

  const stats = getPlayerDerivedStats();
  updateFogOfWar(dungeon, dungeon.spawn.x, dungeon.spawn.y, 4.3 * stats.torchScale);

  renderer.camX = (dungeon.spawn.x + 0.5) * TILE_SIZE - renderer.width * 0.5;
  renderer.camY = (dungeon.spawn.y + 0.5) * TILE_SIZE - renderer.height * 0.5;

  addLog(`踏入深渊第 ${floorNum} 层，火把在潮湿空气中噼啪作响。`, 'gold');
  if (floorNum === 10) {
    showLootToast({
      title: '第 10 层 · 畸变看守者',
      subtitle: '深渊首领正守在楼梯附近！善用重斩打断与骨盾格挡！',
      rarity: 'legendary',
      iconIndex: 5,
      stars: 5
    });
  }
  saveGame();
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
  if (gameState.phase !== 'EXPLORE') return;
  const p = gameState.player;
  if (p.consumables.hpPotion <= 0) return addLog('生命药水已耗尽！', 'warn');
  if (p.hp >= p.maxHp) return addLog('生命值已满，无需饮用红药。', 'normal');
  p.consumables.hpPotion--;
  const heal = Math.round(p.maxHp * 0.4);
  p.hp = Math.min(p.maxHp, p.hp + heal);
  spawnFloatingText(gameState.heroPos.x, gameState.heroPos.y, `+${heal} HP`, '#6ee07a', 16);
  spawnParticles(gameState.heroPos.x, gameState.heroPos.y, '#e84855', 10, 60);
  addLog(`饮下生命药水，恢复 ${heal} 点生命。`, 'good');
}

function useMpPotion() {
  if (gameState.phase !== 'EXPLORE') return;
  const p = gameState.player;
  if (p.consumables.mpPotion <= 0) return addLog('魔力药水已耗尽！', 'warn');
  if (p.mp >= p.maxMp) return addLog('魔力值已满。', 'normal');
  p.consumables.mpPotion--;
  const heal = Math.round(p.maxMp * 0.4);
  p.mp = Math.min(p.maxMp, p.mp + heal);
  spawnFloatingText(gameState.heroPos.x, gameState.heroPos.y, `+${heal} MP`, '#66b8ff', 16);
  addLog(`饮下魔力药水，恢复 ${heal} 点魔力。`, 'good');
}

function useEscapeScroll() {
  if (gameState.phase !== 'EXPLORE') return;
  const p = gameState.player;
  if (p.consumables.escapeScroll <= 0) {
    addLog('背包里没有【逃脱卷轴】！去打破神秘罐子（15% 概率）或击败 Boss 吧！', 'warn');
    return;
  }
  p.consumables.escapeScroll--;
  inventoryUI.close();
  inventoryUI.closeAlchemy();
  settleEscape();
  townUI.showSettlement();
}

function tryStepDirection(dx, dy) {
  if (gameState.phase !== 'EXPLORE' || inventoryUI.isOpen() || gameState.activeAlchemyProp) return false;
  if (dx !== 0) gameState.heroFacing = dx > 0 ? 1 : -1;
  const d = gameState.dungeon;
  const nx = gameState.heroPos.x + dx;
  const ny = gameState.heroPos.y + dy;
  if (nx < 0 || ny < 0 || nx >= d.size || ny >= d.size) return false;

  // 1. 微光密室墙
  if (d.tiles[ny][nx] === TILE.SECRET_WALL) {
    crackSecretWall(nx, ny);
    return false;
  }
  if (d.tiles[ny][nx] === TILE.WALL) return false;

  // 2. 明雷怪物 -> 触发正式回合制战斗！
  const monsterIdx = d.monsters.findIndex(m => m.x === nx && m.y === ny);
  if (monsterIdx !== -1) {
    combatSystem.start(d.monsters[monsterIdx], monsterIdx);
    return false;
  }

  // 3. 迈步移动
  gameState.heroPos = { x: nx, y: ny };
  gameState.isMoving = true;
  spawnParticles(nx, ny + 0.12, 'rgba(205, 195, 175, 0.7)', 4, 38);

  const stats = getPlayerDerivedStats();
  updateFogOfWar(d, nx, ny, 4.3 * stats.torchScale);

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
    title: '微光密室已炸开',
    subtitle: '砂岩暗格中藏着一只耀眼的金宝箱！',
    rarity: 'gold',
    iconIndex: CONSUMABLE_ICONS.arcaneKey,
    stars: 3
  });
  addLog('你撞碎了泛着星光的石壁，暗格里藏着一座金宝箱！', 'gold');
  const stats = getPlayerDerivedStats();
  updateFogOfWar(d, gameState.heroPos.x, gameState.heroPos.y, 4.3 * stats.torchScale);
}

function handleCellInteraction(x, y) {
  const d = gameState.dungeon;
  const prop = d.props.get(keyOf(x, y));
  if (!prop) return;

  const p = gameState.player;
  const stats = getPlayerDerivedStats();

  if (prop.type === 'stairs') {
    if (gameState.floor === 10) {
      const bossAlive = d.monsters.some(m => m.isBoss);
      if (bossAlive) {
        addLog('【畸变看守者】仍在第 10 层徘徊，先击败它夺取暗金与逃脱卷轴！', 'warn');
        return;
      }
      addLog('第 10 层已通关！使用【逃脱卷轴】满载撤离回城镇，或再次挑战第 10 层。', 'gold');
      return;
    }
    const next = gameState.floor + 1;
    addLog(`顺着幽暗石阶下潜至第 ${next} 层...`, 'gold');
    enterFloor(next);
    return;
  }

  if (prop.type === 'trap' && !prop.triggered) {
    prop.triggered = true;
    const rawDmg = Math.max(1, Math.round(p.maxHp * 0.08));
    const dmg = stats.legendaryEffects.includes('abyss_flame_boots') ? Math.max(1, Math.round(rawDmg * 0.5)) : rawDmg;
    p.hp = Math.max(0, p.hp - dmg);
    gameState.hitFlashTimer = 0.12;
    triggerShake(8, 0.22);
    spawnFloatingText(x, y, `-${dmg} 地刺!`, '#ff4d4f', 16);
    spawnParticles(x, y, '#c92a2a', 12, 90);
    addLog(`踩中隐蔽地刺陷阱！损失 ${dmg} 点生命。`, 'danger');
    if (p.hp <= 0) {
      settleDeath('致命地刺陷阱');
      townUI.showSettlement();
    }
    return;
  }

  if ((prop.type === 'chest' || prop.type === 'gold_chest') && !prop.opened) {
    prop.opened = true;
    const isGold = prop.type === 'gold_chest';
    const item = generateEquipment(gameState.floor, isGold ? 'gold' : null, stats.mfBonus);
    const goldGain = (isGold ? 38 : 15) + Math.floor(Math.random() * 18) + gameState.floor * 6;
    p.runGold += goldGain;

    let bagMsg = '';
    if (p.inventory.length < 20) {
      p.inventory.push(item);
      recomputeGreed();
      updateFogOfWar(d, gameState.heroPos.x, gameState.heroPos.y, 4.3 * getPlayerDerivedStats().torchScale);
    } else {
      bagMsg = '（行囊已满，物品滑落深渊）';
    }

    spawnParticles(x, y, isGold ? '#ffd700' : '#d8b46e', 16, 100);
    spawnFloatingText(x, y, `+${goldGain}G · ${item.name}`, RARITY_CONFIG[item.rarity].color, 14);
    showLootToast({
      title: item.name,
      subtitle: `[${RARITY_CONFIG[item.rarity].label}] +${goldGain}G${item.canExtract ? ' · 贪婪+15%' : ''}${bagMsg}`,
      rarity: item.rarity,
      iconIndex: item.iconIndex,
      stars: item.rarity === 'legendary' ? 5 : item.rarity === 'gold' ? 3 : item.rarity === 'blue' ? 2 : 1
    });
    addLog(`开启${isGold ? '金宝箱' : '宝箱'}，获得 [${RARITY_CONFIG[item.rarity].label}] ${item.name} 与 ${goldGain} 金币！${bagMsg}`, isGold ? 'gold' : 'good');

    if (isGold && Math.random() < 0.22) {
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
      const g = Math.random() < 0.4 ? 0 : 10 + Math.floor(Math.random() * 16) + gameState.floor * 4;
      if (g > 0) {
        p.runGold += g;
        spawnFloatingText(x, y, `+${g} 金币`, '#ffd966', 14);
        addLog(`踢碎神秘罐子，滚出 ${g} 枚金币。`, 'normal');
      } else {
        spawnFloatingText(x, y, '空罐子...', '#b6aa95', 13);
        addLog('踢碎神秘罐子，里面空空如也。', 'normal');
      }
    } else if (roll < 0.7) {
      const isHp = Math.random() < 0.65;
      if (isHp) p.consumables.hpPotion++;
      else p.consumables.mpPotion++;
      const label = isHp ? '生命药水' : '魔力药水';
      spawnFloatingText(x, y, `+1 ${label}`, isHp ? '#ff7b7b' : '#7ac2ff', 14);
      showLootToast({
        title: label,
        subtitle: '神秘罐子里翻出的补给品',
        rarity: 'blue',
        iconIndex: isHp ? CONSUMABLE_ICONS.hpPotion : CONSUMABLE_ICONS.mpPotion,
        stars: 1
      });
      addLog(`踢碎神秘罐子，拾取 1 瓶${label}！`, 'good');
    } else if (roll < 0.85) {
      p.consumables.escapeScroll++;
      prop.dropScroll = true;
      setTimeout(() => { prop.dropScroll = false; }, 1600);
      spawnParticles(x, y, '#ffd700', 18, 110);
      spawnFloatingText(x, y, '★ 逃脱卷轴！', '#ffd700', 16);
      showLootToast({
        title: '逃脱卷轴',
        subtitle: '非战斗时使用，活着带走金币与金装！',
        rarity: 'gold',
        iconIndex: CONSUMABLE_ICONS.escapeScroll,
        stars: 1
      });
      addLog('踢碎神秘罐子，金光一闪——获得【逃脱卷轴】！', 'gold');
    } else {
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
    gameState.movePath = [];
    inventoryUI.openAlchemy(prop);
  }
}

// ==================== 键鼠控制 ====================

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'escape') {
    if (inventoryUI.isOpen()) inventoryUI.close();
    if (gameState.activeAlchemyProp) inventoryUI.closeAlchemy();
    return;
  }
  if (k === 'i' || k === 'b') {
    if (gameState.phase === 'EXPLORE' || gameState.phase === 'TOWN') {
      e.preventDefault();
      inventoryUI.toggle();
    }
    return;
  }
  if (gameState.phase !== 'EXPLORE' || inventoryUI.isOpen() || gameState.activeAlchemyProp) return;

  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    e.preventDefault();
    pressedKeys.add(k);
    gameState.movePath = [];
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
  if (gameState.phase !== 'EXPLORE') return;
  const rect = canvas.getBoundingClientRect();
  renderer.hoverCell = renderer.screenToGrid(e.clientX - rect.left, e.clientY - rect.top);
});

canvas.addEventListener('mouseleave', () => {
  renderer.hoverCell = null;
});

canvas.addEventListener('click', e => {
  if (gameState.phase !== 'EXPLORE' || inventoryUI.isOpen() || gameState.activeAlchemyProp) return;
  const rect = canvas.getBoundingClientRect();
  const target = renderer.screenToGrid(e.clientX - rect.left, e.clientY - rect.top);
  const d = gameState.dungeon;
  if (!d) return;

  const dist = Math.abs(target.x - gameState.heroPos.x) + Math.abs(target.y - gameState.heroPos.y);
  if (dist === 1) {
    gameState.movePath = [];
    tryStepDirection(target.x - gameState.heroPos.x, target.y - gameState.heroPos.y);
    return;
  }

  const path = findPath(d, gameState.heroPos.x, gameState.heroPos.y, target.x, target.y);
  if (path.length > 0) gameState.movePath = path;
});

window.addEventListener('resize', () => renderer.resize());

// ==================== 主循环 (requestAnimationFrame) ====================

let lastTs = performance.now();

function loop(now) {
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;
  globalTime += dt;

  boilAccum += dt;
  if (boilAccum >= 1 / 8) {
    boilAccum -= 1 / 8;
    boilTick++;
    sprites.setBoilTick(boilTick);
  }

  if (gameState.phase === 'EXPLORE' && gameState.dungeon) {
    const dx = gameState.heroPos.x - gameState.heroRender.x;
    const dy = gameState.heroPos.y - gameState.heroRender.y;
    const dist = Math.hypot(dx, dy);
    const moveSpeed = 7.4;

    if (dist > 0.02) {
      gameState.isMoving = true;
      const step = Math.min(dist, moveSpeed * dt);
      gameState.heroRender.x += (dx / dist) * step;
      gameState.heroRender.y += (dy / dist) * step;
      gameState.walkAnimTimer += dt * 13.5;
    } else {
      gameState.heroRender.x = gameState.heroPos.x;
      gameState.heroRender.y = gameState.heroPos.y;
      gameState.isMoving = false;

      if (!inventoryUI.isOpen() && !gameState.activeAlchemyProp) {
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
    }

    if (keyHoldCooldown > 0) keyHoldCooldown -= dt;
    if (gameState.hitFlashTimer > 0) gameState.hitFlashTimer = Math.max(0, gameState.hitFlashTimer - dt);
    if (gameState.attackAnimTimer > 0) gameState.attackAnimTimer = Math.max(0, gameState.attackAnimTimer - dt);
    if (gameState.shakeTimer > 0) gameState.shakeTimer = Math.max(0, gameState.shakeTimer - dt);

    if (gameState.activeToast) {
      gameState.activeToast.timer -= dt;
      if (gameState.activeToast.timer <= 0) gameState.activeToast = null;
    }

    if (Math.random() < 0.24) {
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

    for (let i = gameState.particles.length - 1; i >= 0; i--) {
      const pt = gameState.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) gameState.particles.splice(i, 1);
    }

    for (let i = gameState.floatingTexts.length - 1; i >= 0; i--) {
      const ft = gameState.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) gameState.floatingTexts.splice(i, 1);
    }
  }

  if (gameState.dungeon) {
    renderer.render(gameState, globalTime);
    hud.update(gameState, globalTime);
  }

  requestAnimationFrame(loop);
}

// 启动：加载图集与本地存档，默认在城镇中开启冒险循环
(async () => {
  await sprites.init();
  loadGame();
  // 背景先生成一层作为城镇背后的幽暗地牢景深
  gameState.dungeon = generateDungeon(1, false);
  gameState.heroPos = { ...gameState.dungeon.spawn };
  gameState.heroRender = { ...gameState.dungeon.spawn };
  updateFogOfWar(gameState.dungeon, gameState.heroPos.x, gameState.heroPos.y, 4.3);
  townUI.open();
  requestAnimationFrame(loop);
})();
