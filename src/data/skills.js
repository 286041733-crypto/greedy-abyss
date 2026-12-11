// 玩家战斗技能配置（供 Milestone 2 战斗面板接入）
export const PLAYER_SKILLS = [
  {
    id: 'basic_attack',
    name: '普通攻击',
    mpCost: 0,
    atkMult: 1.0,
    desc: '造成 100% 攻击力伤害。'
  },
  {
    id: 'heavy_slash',
    name: '重斩',
    mpCost: 10,
    atkMult: 1.6,
    interruptChance: 0.5,
    desc: '造成 160% 攻击力伤害，目标蓄力时有 50% 概率打断。'
  },
  {
    id: 'siphon_strike',
    name: '虹吸打击',
    mpCost: 15,
    atkMult: 1.1,
    lifestealRatio: 0.5,
    desc: '造成 110% 攻击力伤害，并回复相当于伤害 50% 的生命。'
  },
  {
    id: 'bone_shield',
    name: '骨盾格挡',
    mpCost: 12,
    atkMult: 0,
    damageReduce: 0.6,
    reflectRatio: 0.3,
    desc: '本回合减伤 60% 并反弹 30% 受到的伤害。'
  }
];
