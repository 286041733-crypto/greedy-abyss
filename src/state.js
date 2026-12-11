// 全局状态机与存档管理
const SAVE_KEY = 'greedy_abyss_save_v1';

export function createInitialPlayer() {
  return {
    level: 1,
    exp: 0,
    maxExp: 100,
    hp: 120,
    maxHp: 120,
    mp: 50,
    maxMp: 50,
    baseAtk: 14,
    baseDef: 5,
    baseCrit: 0.06,
    baseDodge: 0.05,
    gold: 100,
    runGold: 0,
    greed: 0,
    equipment: {
      weapon: null,
      helmet: null,
      armor: null,
      boots: null,
      accessory: null
    },
    inventory: [],
    consumables: {
      hpPotion: 3,
      mpPotion: 1,
      escapeScroll: 1 // Milestone 1 默认给 1 张方便测试或由罐子获取
    },
    warehouse: [],
    clearedFloor10: false
  };
}

export const gameState = {
  phase: 'EXPLORE', // TOWN | EXPLORE | COMBAT | SETTLEMENT
  floor: 1,
  hasSpawnedAlchemyInRun: false,
  player: createInitialPlayer(),
  dungeon: null,
  heroPos: { x: 1, y: 1 },        // 逻辑格子坐标
  heroRender: { x: 1, y: 1 },     // 平滑插值坐标
  heroFacing: 1,                  // 1 右, -1 左
  movePath: [],                   // A* 寻路队列
  pendingInteract: null,          // 抵达目标格时触发的互动
  isMoving: false,
  walkAnimTimer: 0,
  hitFlashTimer: 0,
  attackAnimTimer: 0,
  shakeTimer: 0,
  shakeIntensity: 0,
  floatingTexts: [],
  particles: [],
  toastQueue: [],
  activeToast: null,
  logs: []
};

export function recomputeGreed() {
  const p = gameState.player;
  let newGoldCount = 0;
  for (const item of p.inventory) {
    if (item && item.acquiredInRun && (item.rarity === 'gold' || item.rarity === 'legendary')) {
      newGoldCount++;
    }
  }
  for (const slot of Object.keys(p.equipment)) {
    const eq = p.equipment[slot];
    if (eq && eq.acquiredInRun && (eq.rarity === 'gold' || eq.rarity === 'legendary')) {
      newGoldCount++;
    }
  }
  p.greed = Math.min(100, newGoldCount * 15);
  return p.greed;
}

export function getPlayerDerivedStats() {
  const p = gameState.player;
  let atk = p.baseAtk + (p.level - 1) * 3;
  let def = p.baseDef + (p.level - 1) * 1.5;
  let maxHp = 120 + (p.level - 1) * 18;
  let maxMp = 50 + (p.level - 1) * 6;
  let crit = p.baseCrit;
  let dodge = p.baseDodge;
  let hasFire = false;

  for (const slot of Object.keys(p.equipment)) {
    const item = p.equipment[slot];
    if (!item) continue;
    const enhanceMult = 1 + (item.enhanceLevel || 0) * 0.12;
    if (item.baseStat.atk) atk += Math.round(item.baseStat.atk * enhanceMult);
    if (item.baseStat.def) def += Math.round(item.baseStat.def * enhanceMult);
    if (item.baseStat.maxHp) maxHp += Math.round(item.baseStat.maxHp * enhanceMult);
    if (item.element === 'fire') hasFire = true;
    for (const af of item.affixes || []) {
      if (af.type === 'atk') atk += af.value;
      if (af.type === 'def') def += af.value;
      if (af.type === 'maxHp') maxHp += af.value;
      if (af.type === 'critRate') crit += af.value;
      if (af.type === 'dodgeRate') dodge += af.value;
      if (af.type === 'fireDmg') hasFire = true;
    }
  }

  p.maxHp = Math.round(maxHp);
  p.maxMp = Math.round(maxMp);
  if (p.hp > p.maxHp) p.hp = p.maxHp;
  if (p.mp > p.maxMp) p.mp = p.maxMp;

  return {
    atk: Math.round(atk),
    def: Math.round(def),
    maxHp: p.maxHp,
    maxMp: p.maxMp,
    crit: Math.min(0.85, crit),
    dodge: Math.min(0.6, dodge),
    hasFire,
    mfBonus: (p.greed / 100) * 0.8,
    monsterDmgMult: 1 + (p.greed / 100) * 0.5,
    torchScale: 1 - (p.greed / 100) * 0.3
  };
}

export function addLog(msg, tone = 'normal') {
  gameState.logs.unshift({ text: msg, tone, time: Date.now() });
  if (gameState.logs.length > 24) gameState.logs.pop();
}

export function showLootToast({ title, subtitle = '', rarity = 'gold', icon = 'scroll', stars = 1 }) {
  gameState.activeToast = {
    title,
    subtitle,
    rarity,
    icon,
    stars,
    timer: 3.1
  };
}

export function spawnFloatingText(gridX, gridY, text, color = '#f6e7c6', size = 15) {
  gameState.floatingTexts.push({
    x: gridX,
    y: gridY - 0.35,
    text,
    color,
    size,
    life: 1.05,
    maxLife: 1.05
  });
}

export function triggerShake(intensity = 7, duration = 0.22) {
  gameState.shakeIntensity = Math.max(gameState.shakeIntensity, intensity);
  gameState.shakeTimer = Math.max(gameState.shakeTimer, duration);
}

export function saveGame() {
  try {
    const payload = {
      version: 1,
      player: gameState.player,
      floor: gameState.floor
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch (err) {
    console.warn('存档失败:', err);
  }
}

export function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.player) {
      gameState.player = { ...createInitialPlayer(), ...parsed.player };
      recomputeGreed();
      return true;
    }
  } catch (err) {
    console.warn('读档失败:', err);
  }
  return false;
}
