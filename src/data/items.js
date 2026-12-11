// 装备底材（30 件白/蓝/金/暗金对应 icons.png 0~29）、词条池与品质定义
export const RARITY_CONFIG = {
  white: { label: '普通', color: '#d4d4d4', border: '#8c8170', affixes: [0, 1], canExtract: false, mult: 1.0 },
  blue: { label: '精良', color: '#4da6ff', border: '#3e7bb6', affixes: [2, 2], canExtract: false, mult: 1.28 },
  gold: { label: '稀有', color: '#ffd700', border: '#d4a024', affixes: [3, 3], canExtract: true, mult: 1.65 },
  legendary: { label: '暗金', color: '#ff6a00', border: '#d9581e', affixes: [3, 3], canExtract: true, mult: 2.15 }
};

// 严格对应 assets/icons.png 的 6x6 网格索引 (0~29 装备, 30~35 消耗品/珍宝)
export const ITEM_TEMPLATES = [
  // Row 1: 武器 (0~5)
  { templateId: 'rusty_sword', name: '生锈短剑', slot: 'weapon', statKey: 'atk', base: 9, rarities: ['white'], iconIndex: 0, lore: '剑刃卷口，但勉强能捅穿史莱姆。' },
  { templateId: 'steel_scimitar', name: '精钢弯刀', slot: 'weapon', statKey: 'atk', base: 12, rarities: ['blue'], iconIndex: 1, lore: '洞窟盗贼偏爱的轻快弧刃。' },
  { templateId: 'bone_axe', name: '断骨重斧', slot: 'weapon', statKey: 'atk', base: 14, rarities: ['blue'], iconIndex: 2, lore: '沉重的斧背足以震碎枯骨卫士的盾牌。' },
  { templateId: 'gilded_greatsword', name: '鎏金大剑', slot: 'weapon', statKey: 'atk', base: 17, rarities: ['gold'], iconIndex: 3, lore: '镀满纯金的骑士重剑，越看越让人舍不得丢下。' },
  { templateId: 'ember_blade', name: '余烬火刃', slot: 'weapon', statKey: 'atk', base: 18, element: 'fire', rarities: ['gold'], iconIndex: 4, lore: '剑身流淌着永不熄灭的深渊熔火，专克弱火怪物。' },
  { templateId: 'spellbreaker', name: '破法者', slot: 'weapon', statKey: 'atk', base: 23, element: 'fire', rarities: ['legendary'], iconIndex: 5, legendaryEffect: '攻击有 25% 概率灼烧并封印敌人下回合蓄力', lore: '曾经抵御过深渊魔潮的传奇符文巨剑。' },

  // Row 2: 头盔 (6~11)
  { templateId: 'leather_hood', name: '破旧皮兜帽', slot: 'helmet', statKey: 'def', base: 3, rarities: ['white'], iconIndex: 6, lore: '粗糙缝补的布皮兜帽，只能挡点滴水。' },
  { templateId: 'iron_helm', name: '铁面骑士盔', slot: 'helmet', statKey: 'def', base: 6, rarities: ['blue'], iconIndex: 7, lore: '视野狭窄，但能护住你脆弱的脑袋。' },
  { templateId: 'skull_helm', name: '尖刺骨盔', slot: 'helmet', statKey: 'def', base: 7, rarities: ['blue'], iconIndex: 8, lore: '用不知名巨兽的头骨雕琢而成。' },
  { templateId: 'crescent_gold_helm', name: '黄金弯月盔', slot: 'helmet', statKey: 'def', base: 10, rarities: ['gold'], iconIndex: 9, lore: '耀眼的纯金翼盔，在火把下熠熠生辉。' },
  { templateId: 'thorn_crown', name: '秘银荆棘冠', slot: 'helmet', statKey: 'def', base: 11, rarities: ['gold'], iconIndex: 10, lore: '佩戴者会感到微痛，却能看清暗影中的破绽。' },
  { templateId: 'abyss_demon_helm', name: '深渊角魔盔', slot: 'helmet', statKey: 'def', base: 15, rarities: ['legendary'], iconIndex: 11, legendaryEffect: '暴击伤害额外提升 +25%', lore: '面甲缝隙中始终燃烧着贪婪的猩红微光。' },

  // Row 3: 胸甲 (12~17)
  { templateId: 'leather_vest', name: '补丁皮背心', slot: 'armor', statKey: 'def', base: 5, rarities: ['white'], iconIndex: 12, lore: '打满补丁的旧皮衣，带着潮湿苔藓味。' },
  { templateId: 'chain_mail', name: '铆钉锁子甲', slot: 'armor', statKey: 'def', base: 8, rarities: ['blue'], iconIndex: 13, lore: '细密铁环能有效抵挡毒牙与暗箭。' },
  { templateId: 'knight_plate', name: '暗钢骑士甲', slot: 'armor', statKey: 'def', base: 10, rarities: ['blue'], iconIndex: 14, lore: '前代探险者遗留的厚实钢甲。' },
  { templateId: 'sun_gold_cuirass', name: '圣辉黄金甲', slot: 'armor', statKey: 'def', base: 14, rarities: ['gold'], iconIndex: 15, lore: '胸前铭刻太阳徽记，仿佛能驱散深渊寒意。' },
  { templateId: 'dragon_scale_armor', name: '翡翠龙鳞铠', slot: 'armor', statKey: 'def', base: 15, rarities: ['gold'], iconIndex: 16, lore: '翠绿鳞片轻若无物，却坚硬异常。' },
  { templateId: 'abyss_crimson_plate', name: '暗渊猩红魔甲', slot: 'armor', statKey: 'def', base: 20, rarities: ['legendary'], iconIndex: 17, legendaryEffect: '受击时反弹 20% 伤害给攻击者', lore: '由深渊看守者的残甲重铸，渴望鲜血。' },

  // Row 4: 战靴 (18~23)
  { templateId: 'cloth_boots', name: '磨损布靴', slot: 'boots', statKey: 'def', base: 3, rarities: ['white'], iconIndex: 18, lore: '靴底已经磨薄，踩到地刺格外钻心。' },
  { templateId: 'iron_boots', name: '铁头短靴', slot: 'boots', statKey: 'def', base: 5, rarities: ['blue'], iconIndex: 19, lore: '踢碎神秘罐子时特别顺脚。' },
  { templateId: 'shadow_boots', name: '潜影皮靴', slot: 'boots', statKey: 'def', base: 6, rarities: ['blue'], iconIndex: 20, lore: '脚步轻盈无声，便于躲避致命重击。' },
  { templateId: 'gold_greaves', name: '鎏金马刺靴', slot: 'boots', statKey: 'def', base: 9, rarities: ['gold'], iconIndex: 21, lore: '迈步时会发出悦耳的金石脆响。' },
  { templateId: 'winged_boots', name: '疾风羽翼靴', slot: 'boots', statKey: 'def', base: 10, rarities: ['gold'], iconIndex: 22, lore: '银翼轻振，闪避率宛如鬼魅。' },
  { templateId: 'abyss_flame_boots', name: '深渊烈焰战靴', slot: 'boots', statKey: 'def', base: 13, element: 'fire', rarities: ['legendary'], iconIndex: 23, legendaryEffect: '踩中地刺陷阱的伤害减半', lore: '每一步都在青石地板上留下余烬焦痕。' },

  // Row 5: 饰品 (24~29)
  { templateId: 'copper_ring', name: '磨损铜戒', slot: 'accessory', statKey: 'maxHp', base: 16, rarities: ['white'], iconIndex: 24, lore: '一枚廉价的旧铜圈。' },
  { templateId: 'sapphire_pendant', name: '蓝宝石吊坠', slot: 'accessory', statKey: 'maxHp', base: 26, rarities: ['blue'], iconIndex: 25, lore: '冰凉的蓝宝石能让探险者保持理智。' },
  { templateId: 'skull_amulet', name: '骨雕护符', slot: 'accessory', statKey: 'atk', base: 7, rarities: ['blue'], iconIndex: 26, lore: '串着指骨的诡异项链，赋予危险的力量。' },
  { templateId: 'greed_ring', name: '贪婪黄金钻戒', slot: 'accessory', statKey: 'maxHp', base: 42, rarities: ['gold'], iconIndex: 27, lore: '它低声诱惑着你：再下一层，一定还有更值钱的。' },
  { templateId: 'eye_chalice', name: '魔眼圣杯', slot: 'accessory', statKey: 'atk', base: 12, rarities: ['gold'], iconIndex: 28, lore: '杯身嵌满猩红魔眼，注视着每一个贪心之人。' },
  { templateId: 'abyss_heart', name: '深渊魔心', slot: 'accessory', statKey: 'maxHp', base: 68, rarities: ['legendary'], iconIndex: 29, legendaryEffect: '每次击败怪物回复 8% 最大生命', lore: '仍在掌心微弱搏动的暗红结晶心脏。' }
];

export const CONSUMABLE_ICONS = {
  hpPotion: 30,
  hpPotionLarge: 31,
  mpPotion: 32,
  escapeScroll: 33,
  goldPile: 34,
  arcaneKey: 35
};

export const AFFIX_POOL = [
  { type: 'atk', label: v => `攻击力 +${v}`, range: [3, 9], scaleFloor: true },
  { type: 'def', label: v => `防御力 +${v}`, range: [2, 6], scaleFloor: true },
  { type: 'maxHp', label: v => `最大生命 +${v}`, range: [14, 38], scaleFloor: true },
  { type: 'critRate', label: v => `暴击率 +${Math.round(v * 100)}%`, range: [0.03, 0.09], isPct: true },
  { type: 'dodgeRate', label: v => `闪避率 +${Math.round(v * 100)}%`, range: [0.03, 0.08], isPct: true },
  { type: 'lifesteal', label: v => `吸血 +${Math.round(v * 100)}%`, range: [0.03, 0.07], isPct: true },
  { type: 'fireDmg', label: v => `火攻击 +${v}`, range: [4, 12], scaleFloor: true }
];

export function generateEquipment(floor = 1, forcedRarity = null, mfBonus = 0) {
  let rarity = forcedRarity;
  if (!rarity) {
    const roll = Math.random();
    const goldChance = Math.min(0.45, (0.08 + floor * 0.015) * (1 + mfBonus));
    const blueChance = Math.min(0.45, 0.32 * (1 + mfBonus * 0.4));
    if (roll < goldChance * 0.16 && floor >= 4) rarity = 'legendary';
    else if (roll < goldChance) rarity = 'gold';
    else if (roll < goldChance + blueChance) rarity = 'blue';
    else rarity = 'white';
  }

  const cfg = RARITY_CONFIG[rarity];
  const pool = ITEM_TEMPLATES.filter(t => t.rarities.includes(rarity));
  const tpl = (pool.length ? pool : ITEM_TEMPLATES)[Math.floor(Math.random() * (pool.length || ITEM_TEMPLATES.length))];
  const floorScale = 1 + (floor - 1) * 0.18;
  const val = Math.max(1, Math.round(tpl.base * floorScale * cfg.mult));

  const [minA, maxA] = cfg.affixes;
  const count = minA + Math.floor(Math.random() * (maxA - minA + 1));
  const used = new Set();
  const affixes = [];
  for (let i = 0; i < count; i++) {
    const candidates = AFFIX_POOL.filter(a => !used.has(a.type));
    if (!candidates.length) break;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    used.add(pick.type);
    const raw = pick.range[0] + Math.random() * (pick.range[1] - pick.range[0]);
    const finalVal = pick.isPct
      ? Math.round(raw * 100) / 100
      : Math.max(1, Math.round(raw * (pick.scaleFloor ? floorScale : 1)));
    affixes.push({ type: pick.type, value: finalVal, label: pick.label(finalVal) });
  }

  return {
    uid: `item_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    templateId: tpl.templateId,
    name: tpl.name,
    slot: tpl.slot,
    rarity,
    element: tpl.element || (affixes.some(a => a.type === 'fireDmg') ? 'fire' : null),
    canExtract: cfg.canExtract,
    acquiredInRun: true,
    enhanceLevel: 0,
    baseStat: { [tpl.statKey]: val },
    affixes,
    legendaryEffect: tpl.legendaryEffect || null,
    lore: tpl.lore || '',
    iconIndex: tpl.iconIndex
  };
}
