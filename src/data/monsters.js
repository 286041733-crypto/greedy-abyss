// 1~10层怪物与 Boss 配置
export const MONSTER_TEMPLATES = {
  slime: {
    id: 'slime',
    name: '腐烂史莱姆',
    spriteKey: 'slime',
    floors: [1, 3],
    weakness: 'fire',
    baseHp: 46,
    baseAtk: 10,
    baseDef: 2,
    dodge: 0.04,
    crit: 0.05,
    exp: 22,
    gold: [8, 16],
    intents: ['ATTACK', 'ATTACK', 'POISON'],
    color: '#6b8e4e'
  },
  bat: {
    id: 'bat',
    name: '洞穴蝙蝠',
    spriteKey: 'bat',
    floors: [1, 3],
    weakness: null,
    baseHp: 38,
    baseAtk: 12,
    baseDef: 1,
    dodge: 0.22,
    crit: 0.1,
    exp: 25,
    gold: [10, 18],
    intents: ['ATTACK', 'ATTACK', 'HEAVY_CHARGE'],
    color: '#6b5375'
  },
  skeleton: {
    id: 'skeleton',
    name: '枯骨卫士',
    spriteKey: 'skeleton',
    floors: [4, 6],
    weakness: null,
    baseHp: 92,
    baseAtk: 19,
    baseDef: 10,
    dodge: 0.05,
    crit: 0.08,
    exp: 48,
    gold: [20, 34],
    intents: ['ATTACK', 'HEAVY_CHARGE', 'ATTACK'],
    color: '#c9bea7'
  },
  spider: {
    id: 'spider',
    name: '剧毒蜘蛛',
    spriteKey: 'spider',
    floors: [4, 6],
    weakness: 'fire',
    baseHp: 78,
    baseAtk: 21,
    baseDef: 5,
    dodge: 0.12,
    crit: 0.12,
    exp: 52,
    gold: [22, 38],
    intents: ['POISON', 'ATTACK', 'ATTACK'],
    color: '#4e3c59'
  },
  reaper: {
    id: 'reaper',
    name: '暗影掠夺者',
    spriteKey: 'reaper',
    floors: [7, 9],
    weakness: null,
    baseHp: 138,
    baseAtk: 31,
    baseDef: 12,
    dodge: 0.14,
    crit: 0.28,
    exp: 85,
    gold: [36, 62],
    intents: ['ATTACK', 'HEAVY_CHARGE', 'ATTACK'],
    color: '#4d364d'
  },
  boss_warden: {
    id: 'boss_warden',
    name: '畸变看守者',
    spriteKey: 'boss_warden',
    floors: [10, 10],
    isBoss: true,
    weakness: 'fire',
    baseHp: 560,
    baseAtk: 42,
    baseDef: 18,
    dodge: 0.06,
    crit: 0.15,
    exp: 350,
    gold: [240, 320],
    intents: ['ATTACK', 'ATTACK', 'HEAVY_CHARGE', 'DEVASTATE'],
    color: '#8e3838'
  }
};

export function createMonsterForFloor(floor, forceBoss = false) {
  let tpl;
  if (forceBoss || floor === 10) {
    tpl = MONSTER_TEMPLATES.boss_warden;
  } else {
    const pool = Object.values(MONSTER_TEMPLATES).filter(
      m => !m.isBoss && floor >= m.floors[0] && floor <= m.floors[1]
    );
    tpl = pool[Math.floor(Math.random() * pool.length)] || MONSTER_TEMPLATES.slime;
  }

  const scale = 1 + (floor - 1) * 0.16;
  let prefix = '';
  let hpMult = 1;
  let atkMult = 1;
  let defMult = 1;
  let isElite = false;

  if (!tpl.isBoss && floor >= 7 && Math.random() < 0.35) {
    isElite = true;
    if (Math.random() < 0.5) {
      prefix = '狂暴·';
      atkMult = 1.28;
      hpMult = 1.2;
    } else {
      prefix = '厚皮·';
      defMult = 1.45;
      hpMult = 1.35;
    }
  }

  const maxHp = Math.round(tpl.baseHp * scale * hpMult);
  return {
    uid: `m_${floor}_${Math.random().toString(36).slice(2, 8)}`,
    templateId: tpl.id,
    name: `${prefix}${tpl.name}`,
    spriteKey: tpl.spriteKey,
    isBoss: !!tpl.isBoss,
    isElite,
    weakness: tpl.weakness,
    hp: maxHp,
    maxHp,
    atk: Math.round(tpl.baseAtk * scale * atkMult),
    def: Math.round(tpl.baseDef * scale * defMult),
    dodge: tpl.dodge,
    crit: tpl.crit,
    exp: Math.round(tpl.exp * (isElite ? 1.5 : 1)),
    goldRange: tpl.gold,
    intents: tpl.intents,
    intentIdx: 0,
    facing: Math.random() < 0.5 ? 1 : -1,
    bobOffset: Math.random() * Math.PI * 2
  };
}
