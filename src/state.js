// 全局状态机（TOWN <-> EXPLORE <-> COMBAT -> SETTLEMENT）与存档管理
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
    gold: 150,          // 城镇永久金币
    runGold: 0,         // 本次洞内临时金币
    greed: 0,           // 0 ~ 100
    equipment: {
      weapon: null,
      helmet: null,
      armor: null,
      boots: null,
      accessory: null
    },
    inventory: [],      // 洞内/随身背包（上限 20 格）
    consumables: {
      hpPotion: 3,
      mpPotion: 2,
      escapeScroll: 0
    },
    warehouse: [],      // 城镇仓库（上限 40 格）
    clearedFloor10: false,
    runsCount: 0,
    deepestFloor: 1
  };
}

export const gameState = {
  phase: 'TOWN', // TOWN | EXPLORE | COMBAT | SETTLEMENT
  floor: 1,
  hasSpawnedAlchemyInRun: false,
  player: createInitialPlayer(),
  dungeon: null,
  combat: null,
  settlement: null,
  activeAlchemyProp: null,
  heroPos: { x: 1, y: 1 },
  heroRender: { x: 1, y: 1 },
  heroFacing: 1,
  movePath: [],
  isMoving: false,
  walkAnimTimer: 0,
  hitFlashTimer: 0,
  attackAnimTimer: 0,
  shakeTimer: 0,
  shakeIntensity: 0,
  floatingTexts: [],
  particles: [],
  activeToast: null,
  logs: []
};

export function getEnhancedBaseStat(item) {
  const mult = 1 + (item.enhanceLevel || 0) * 0.12;
  const out = {};
  for (const [k, v] of Object.entries(item.baseStat || {})) {
    out[k] = Math.max(1, Math.round(v * mult));
  }
  return out;
}

export function getItemPowerScore(item) {
  if (!item) return 0;
  const bs = getEnhancedBaseStat(item);
  let score = (bs.atk || 0) * 12 + (bs.def || 0) * 14 + (bs.maxHp || 0) * 3;
  for (const af of item.affixes || []) {
    if (af.type === 'atk' || af.type === 'fireDmg') score += af.value * 10;
    else if (af.type === 'def') score += af.value * 12;
    else if (af.type === 'maxHp') score += af.value * 2.5;
    else score += af.value * 900;
  }
  if (item.legendaryEffect) score += 280;
  return Math.round(score);
}

export function getEnhanceCost(item) {
  const lv = item.enhanceLevel || 0;
  return 50 * Math.pow(lv + 1, 2);
}

// GDD 2.2: 背包 + 身上本次新获得的金色/暗金装备，每件 +15% 贪婪值（上限 100%）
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
  let maxHp = 120 + (p.level - 1) * 20;
  let maxMp = 50 + (p.level - 1) * 6;
  let crit = p.baseCrit;
  let dodge = p.baseDodge;
  let lifesteal = 0;
  let fireDmg = 0;
  let hasFire = false;
  const legendaryEffects = [];

  for (const slot of Object.keys(p.equipment)) {
    const item = p.equipment[slot];
    if (!item) continue;
    const bs = getEnhancedBaseStat(item);
    if (bs.atk) atk += bs.atk;
    if (bs.def) def += bs.def;
    if (bs.maxHp) maxHp += bs.maxHp;
    if (item.element === 'fire') hasFire = true;
    if (item.legendaryEffect) legendaryEffects.push(item.templateId);
    for (const af of item.affixes || []) {
      if (af.type === 'atk') atk += af.value;
      if (af.type === 'def') def += af.value;
      if (af.type === 'maxHp') maxHp += af.value;
      if (af.type === 'critRate') crit += af.value;
      if (af.type === 'dodgeRate') dodge += af.value;
      if (af.type === 'lifesteal') lifesteal += af.value;
      if (af.type === 'fireDmg') {
        fireDmg += af.value;
        hasFire = true;
      }
    }
  }

  p.maxHp = Math.round(maxHp);
  p.maxMp = Math.round(maxMp);
  if (p.hp > p.maxHp) p.hp = p.maxHp;
  if (p.mp > p.maxMp) p.mp = p.maxMp;

  const powerScore = Math.round(atk * 14 + def * 16 + p.maxHp * 2.5 + crit * 1200 + dodge * 1000 + fireDmg * 10);

  return {
    atk: Math.round(atk),
    def: Math.round(def),
    maxHp: p.maxHp,
    maxMp: p.maxMp,
    crit: Math.min(0.85, crit),
    dodge: Math.min(0.6, dodge),
    lifesteal: Math.min(0.4, lifesteal),
    fireDmg: Math.round(fireDmg),
    hasFire,
    legendaryEffects,
    powerScore,
    mfBonus: (p.greed / 100) * 0.8,
    monsterDmgMult: 1 + (p.greed / 100) * 0.5,
    torchScale: 1 - (p.greed / 100) * 0.3
  };
}

export function grantPlayerExp(amount) {
  const p = gameState.player;
  p.exp += amount;
  let leveled = false;
  while (p.exp >= p.maxExp) {
    p.exp -= p.maxExp;
    p.level++;
    p.maxExp = Math.round(p.maxExp * 1.35);
    getPlayerDerivedStats();
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    leveled = true;
  }
  return leveled;
}

// 进入新探险前，将已有装备标记为城镇带入装（死亡时已穿戴的原城镇金装保留）
export function prepareRunStart() {
  const p = gameState.player;
  p.runsCount = (p.runsCount || 0) + 1;
  p.runGold = 0;
  p.consumables.escapeScroll = 0;
  gameState.hasSpawnedAlchemyInRun = false;

  for (const slot of Object.keys(p.equipment)) {
    if (p.equipment[slot]) {
      p.equipment[slot].acquiredInRun = false;
    }
  }
  p.inventory = p.inventory.map(it => ({ ...it, acquiredInRun: false }));
  getPlayerDerivedStats();
  p.hp = p.maxHp;
  p.mp = p.maxMp;
  recomputeGreed();
}

// 成功撤离结算（GDD 2.1）
export function settleEscape() {
  const p = gameState.player;
  const bankedGold = p.runGold;
  const keptItems = [];
  const discardedItems = [];

  // 处理背包：只带出 canExtract = true 的金/暗金装
  const nextInv = [];
  for (const it of p.inventory) {
    if (it.canExtract) {
      const clean = { ...it, acquiredInRun: false };
      nextInv.push(clean);
      if (it.acquiredInRun) keptItems.push(clean);
    } else {
      discardedItems.push(it);
    }
  }
  p.inventory = nextInv;

  // 处理身上穿戴：白/蓝装仅限当次洞窟内使用，撤离时消散；金/暗金装永久保留
  for (const slot of Object.keys(p.equipment)) {
    const eq = p.equipment[slot];
    if (!eq) continue;
    if (eq.canExtract) {
      if (eq.acquiredInRun) keptItems.push({ ...eq, acquiredInRun: false });
      eq.acquiredInRun = false;
    } else {
      discardedItems.push(eq);
      p.equipment[slot] = null;
    }
  }

  p.gold += bankedGold;
  p.runGold = 0;
  p.consumables.escapeScroll = 0;
  getPlayerDerivedStats();
  p.hp = p.maxHp;
  p.mp = p.maxMp;
  recomputeGreed();
  saveGame();

  gameState.settlement = {
    type: 'ESCAPE',
    floor: gameState.floor,
    goldBanked: bankedGold,
    keptItems,
    discardedItems
  };
  gameState.phase = 'SETTLEMENT';
}

// 洞窟死亡结算（GDD 2.1：本次新得装备含金装、未用卷轴、洞内金币全清；仅保留仓库与已穿戴原有城镇金装）
export function settleDeath(killerName = '深渊怪物') {
  const p = gameState.player;
  const lostGold = p.runGold;
  const lostItems = [];

  for (const it of p.inventory) {
    lostItems.push(it);
  }
  p.inventory = [];

  const preservedWorn = [];
  for (const slot of Object.keys(p.equipment)) {
    const eq = p.equipment[slot];
    if (!eq) continue;
    if (!eq.acquiredInRun && eq.canExtract) {
      preservedWorn.push(eq);
    } else {
      lostItems.push(eq);
      p.equipment[slot] = null;
    }
  }

  const lostScrolls = p.consumables.escapeScroll;
  p.runGold = 0;
  p.consumables.escapeScroll = 0;
  getPlayerDerivedStats();
  p.hp = p.maxHp;
  p.mp = p.maxMp;
  recomputeGreed();
  saveGame();

  gameState.settlement = {
    type: 'DEATH',
    floor: gameState.floor,
    killerName,
    lostGold,
    lostScrolls,
    lostItems,
    preservedWorn
  };
  gameState.phase = 'SETTLEMENT';
}

export function addLog(msg, tone = 'normal') {
  gameState.logs.unshift({ text: msg, tone, time: Date.now() });
  if (gameState.logs.length > 24) gameState.logs.pop();
}

export function showLootToast({ title, subtitle = '', rarity = 'gold', iconIndex = 33, stars = 1 }) {
  gameState.activeToast = {
    title,
    subtitle,
    rarity,
    iconIndex,
    stars,
    timer: 3.2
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
      savedAt: new Date().toISOString(),
      player: gameState.player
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
      gameState.player.consumables = {
        ...createInitialPlayer().consumables,
        ...(parsed.player.consumables || {})
      };
      gameState.player.equipment = {
        ...createInitialPlayer().equipment,
        ...(parsed.player.equipment || {})
      };
      getPlayerDerivedStats();
      recomputeGreed();
      return true;
    }
  } catch (err) {
    console.warn('读档失败:', err);
  }
  return false;
}

export function exportSaveJSON() {
  return JSON.stringify({
    version: 1,
    exportedAt: new Date().toISOString(),
    player: gameState.player
  }, null, 2);
}

export function importSaveJSON(jsonText) {
  const parsed = JSON.parse(jsonText);
  if (!parsed || !parsed.player || typeof parsed.player.gold !== 'number') {
    throw new Error('无效的《贪婪深渊》存档文件');
  }
  gameState.player = { ...createInitialPlayer(), ...parsed.player };
  getPlayerDerivedStats();
  recomputeGreed();
  saveGame();
}

export function resetSave() {
  localStorage.removeItem(SAVE_KEY);
  gameState.player = createInitialPlayer();
  getPlayerDerivedStats();
  recomputeGreed();
  saveGame();
}
