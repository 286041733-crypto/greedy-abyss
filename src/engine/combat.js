import {
  gameState,
  getPlayerDerivedStats,
  grantPlayerExp,
  recomputeGreed,
  settleDeath,
  addLog,
  showLootToast,
  saveGame
} from '../state.js';
import { PLAYER_SKILLS } from '../data/skills.js';
import { generateEquipment, RARITY_CONFIG, CONSUMABLE_ICONS } from '../data/items.js';

const MONSTER_SPRITE_POS = {
  slime: [0, 0],
  bat: [1, 0],
  skeleton: [2, 0],
  spider: [0, 1],
  reaper: [1, 1],
  boss_warden: [2, 1]
};

export class CombatSystem {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.el = document.getElementById('combat-overlay');
    this.busy = false;
    this._bindEvents();
  }

  _bindEvents() {
    document.getElementById('combat-skills')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-skill]');
      if (!btn || this.busy || gameState.phase !== 'COMBAT') return;
      this.playerAct(btn.dataset.skill);
    });
    document.getElementById('combat-hp-pot')?.addEventListener('click', () => {
      if (!this.busy && gameState.phase === 'COMBAT') this.playerUsePotion('hp');
    });
    document.getElementById('combat-mp-pot')?.addEventListener('click', () => {
      if (!this.busy && gameState.phase === 'COMBAT') this.playerUsePotion('mp');
    });
  }

  start(monster, monsterIndex) {
    gameState.phase = 'COMBAT';
    gameState.movePath = [];
    this.busy = false;

    gameState.combat = {
      monster,
      monsterIndex,
      turn: 1,
      poisonTurns: 0,
      shieldActive: false,
      charging: false,
      intent: this._rollNextIntent(monster, 0),
      logs: [`遭遇【${monster.name}】！${monster.weakness === 'fire' ? '（弱火：火焰伤害 1.3×）' : ''}`],
      heroFrame: 0,
      heroAnim: '',
      monsterAnim: ''
    };

    this.el.classList.remove('hidden');
    this.render();
  }

  _rollNextIntent(monster, stepIndex) {
    const seq = monster.intents || ['ATTACK'];
    const raw = seq[stepIndex % seq.length];
    if (raw === 'HEAVY_CHARGE') return 'HEAVY_CHARGE';
    if (raw === 'DEVASTATE') return 'DEVASTATE';
    if (raw === 'POISON') return 'POISON';
    return 'ATTACK';
  }

  _getIntentInfo(combat) {
    const stats = getPlayerDerivedStats();
    const m = combat.monster;
    const rawAtk = m.atk * stats.monsterDmgMult;
    const baseEst = Math.max(1, Math.round(rawAtk - stats.def * 0.6));

    switch (combat.intent) {
      case 'HEAVY_CHARGE':
        return {
          icon: '🔥',
          label: '正在蓄力！',
          detail: `下回合将发动 ${m.isBoss ? '2.5× 毁灭重砸' : '2.2× 重击'}（可用重斩打断）`,
          cls: 'intent-charge'
        };
      case 'DEVASTATE':
        return {
          icon: '💥',
          label: m.isBoss ? '毁灭重砸 (2.5×)' : '蓄力重击 (2.2×)',
          detail: `预计造成 ~${Math.round(baseEst * (m.isBoss ? 2.5 : 2.2))} 伤害（推荐骨盾格挡！）`,
          cls: 'intent-heavy'
        };
      case 'POISON':
        return {
          icon: '☠️',
          label: '剧毒喷吐',
          detail: `约 ${Math.round(baseEst * 0.75)} 伤害 + 3 回合中毒 (每回合 -5% 生命)`,
          cls: 'intent-poison'
        };
      default:
        return {
          icon: '⚔️',
          label: '普通攻击',
          detail: `预计造成 ~${baseEst} 伤害`,
          cls: 'intent-attack'
        };
    }
  }

  playerUsePotion(type) {
    const p = gameState.player;
    const c = gameState.combat;
    if (type === 'hp') {
      if (p.consumables.hpPotion <= 0) return this._pushCombatLog('生命药水已耗尽！', 'warn');
      p.consumables.hpPotion--;
      const heal = Math.round(p.maxHp * 0.4);
      p.hp = Math.min(p.maxHp, p.hp + heal);
      this._pushCombatLog(`你饮下生命药水，回复 ${heal} HP！`, 'good');
      this._spawnCombatPop('hero', `+${heal} HP`, '#6ee07a');
    } else {
      if (p.consumables.mpPotion <= 0) return this._pushCombatLog('魔力药水已耗尽！', 'warn');
      p.consumables.mpPotion--;
      const heal = Math.round(p.maxMp * 0.4);
      p.mp = Math.min(p.maxMp, p.mp + heal);
      this._pushCombatLog(`你饮下魔力药水，回复 ${heal} MP！`, 'good');
      this._spawnCombatPop('hero', `+${heal} MP`, '#66b8ff');
    }
    this.busy = true;
    this.render();
    setTimeout(() => this._enemyTurn(), 420);
  }

  playerAct(skillId) {
    const skill = PLAYER_SKILLS.find(s => s.id === skillId);
    if (!skill) return;
    const p = gameState.player;
    const c = gameState.combat;
    const m = c.monster;
    const stats = getPlayerDerivedStats();

    if (p.mp < skill.mpCost) {
      this._pushCombatLog(`魔力不足，释放【${skill.name}】需要 ${skill.mpCost} MP！`, 'warn');
      this.render();
      return;
    }

    p.mp -= skill.mpCost;
    this.busy = true;
    c.shieldActive = false;

    if (skill.id === 'bone_shield') {
      c.shieldActive = true;
      c.heroFrame = 0;
      this._pushCombatLog('你举起【骨盾格挡】：本回合减伤 60% 并反弹 30% 伤害！', 'good');
      this._spawnCombatPop('hero', '🛡️ 骨盾格挡', '#7cd4ff');
      this.render();
      setTimeout(() => this._enemyTurn(), 480);
      return;
    }

    // 攻击类技能结算
    c.heroFrame = 2; // 重斩帧
    c.heroAnim = 'lunge';

    // 怪物闪避判定
    if (Math.random() < m.dodge) {
      this._pushCombatLog(`【${m.name}】身形一闪，躲开了你的${skill.name}！`, 'warn');
      this._spawnCombatPop('monster', 'MISS 闪避', '#d8d0c0');
      this.render();
      setTimeout(() => {
        c.heroFrame = 0;
        c.heroAnim = '';
        this._enemyTurn();
      }, 480);
      return;
    }

    // GDD 5.1 核心伤害公式：max(1, ATK - DEF * 0.6) * CritMult * ElemMult
    const isCrit = Math.random() < stats.crit;
    let critMult = isCrit ? 1.5 : 1.0;
    if (isCrit && stats.legendaryEffects.includes('abyss_demon_helm')) {
      critMult += 0.25;
    }
    const isWeak = stats.hasFire && m.weakness === 'fire';
    const elemMult = isWeak ? 1.3 : 1.0;
    const baseDmg = Math.max(1, (stats.atk + stats.fireDmg * 0.35) * skill.atkMult - m.def * 0.6);
    const dmg = Math.max(1, Math.round(baseDmg * critMult * elemMult));

    m.hp = Math.max(0, m.hp - dmg);
    c.monsterAnim = 'hit';

    let tag = `-${dmg}`;
    if (isCrit) tag = `暴击 -${dmg}`;
    if (isWeak) tag += ' 🔥弱点';
    this._spawnCombatPop('monster', tag, isCrit ? '#ffd700' : isWeak ? '#ff8b3d' : '#fff2d0');
    this._pushCombatLog(
      `你使用【${skill.name}】造成 ${dmg} 点伤害${isCrit ? '（暴击！）' : ''}${isWeak ? '（火克制 1.3×！）' : ''}。`,
      isCrit ? 'gold' : 'normal'
    );

    // 吸血（技能虹吸 + 装备吸血词条）
    const totalLs = (skill.lifestealRatio || 0) + stats.lifesteal;
    if (totalLs > 0) {
      const heal = Math.max(1, Math.round(dmg * totalLs));
      p.hp = Math.min(p.maxHp, p.hp + heal);
      this._spawnCombatPop('hero', `+${heal} HP`, '#6ee07a');
      this._pushCombatLog(`汲取生命回复 ${heal} HP。`, 'good');
    }

    // 重斩 50% 打断蓄力 + 暗金【破法者】25% 封印蓄力
    const isChargingIntent = c.intent === 'HEAVY_CHARGE' || c.intent === 'DEVASTATE';
    if (m.hp > 0 && isChargingIntent) {
      const interruptChance = (skill.interruptChance || 0) + (stats.legendaryEffects.includes('spellbreaker') ? 0.25 : 0);
      if (interruptChance > 0 && Math.random() < interruptChance) {
        c.intent = 'ATTACK';
        c.charging = false;
        this._spawnCombatPop('monster', '⚡ 蓄力被打断！', '#6ceeff');
        this._pushCombatLog(`精准一击打断了【${m.name}】的蓄力！`, 'gold');
      }
    }

    this.render();

    setTimeout(() => {
      c.heroFrame = 0;
      c.heroAnim = '';
      c.monsterAnim = '';
      if (m.hp <= 0) {
        this._handleVictory();
      } else {
        this._enemyTurn();
      }
    }, 520);
  }

  _enemyTurn() {
    const p = gameState.player;
    const c = gameState.combat;
    const m = c.monster;
    const stats = getPlayerDerivedStats();

    // 中毒持续伤害结算（每回合 5% 最大生命）
    if (c.poisonTurns > 0) {
      const pDmg = Math.max(1, Math.round(p.maxHp * 0.05));
      p.hp = Math.max(0, p.hp - pDmg);
      c.poisonTurns--;
      this._spawnCombatPop('hero', `☠️ -${pDmg} 中毒`, '#8ef054');
      this._pushCombatLog(`毒素发作，损失 ${pDmg} HP（剩余 ${c.poisonTurns} 回合）。`, 'danger');
      if (p.hp <= 0) return this._handleDefeat();
    }

    const intent = c.intent;

    if (intent === 'HEAVY_CHARGE') {
      c.charging = true;
      c.monsterAnim = 'charge';
      this._spawnCombatPop('monster', '🔥 蓄力完毕！', '#ff8b3d');
      this._pushCombatLog(`【${m.name}】正在蓄积毁灭性的力量，下回合必放重击！`, 'danger');
      this.render();
      setTimeout(() => {
        c.monsterAnim = '';
        c.turn++;
        m.intentIdx++;
        // 若为 Boss 固定序列直接走 DEVASTATE；普通怪蓄力下一回合固定转重击
        c.intent = 'DEVASTATE';
        this.busy = false;
        this.render();
      }, 520);
      return;
    }

    c.monsterAnim = 'lunge';

    // 玩家闪避判定
    if (Math.random() < stats.dodge) {
      this._spawnCombatPop('hero', '💨 闪避！', '#b8f2ff');
      this._pushCombatLog(`你敏捷侧身，闪避了【${m.name}】的攻击！`, 'good');
    } else {
      let mult = 1.0;
      if (intent === 'DEVASTATE') mult = m.isBoss ? 2.5 : 2.2;
      else if (intent === 'POISON') mult = 0.75;

      const mCrit = Math.random() < m.crit;
      const rawAtk = m.atk * stats.monsterDmgMult * mult;
      let dmg = Math.max(1, Math.round((rawAtk - stats.def * 0.6) * (mCrit ? 1.5 : 1.0)));

      let reflectDmg = 0;
      if (c.shieldActive) {
        reflectDmg += Math.max(1, Math.round(dmg * 0.3));
        dmg = Math.max(1, Math.round(dmg * 0.4));
      }
      if (stats.legendaryEffects.includes('abyss_crimson_plate')) {
        reflectDmg += Math.max(1, Math.round(dmg * 0.2));
      }

      p.hp = Math.max(0, p.hp - dmg);
      c.heroFrame = 3; // 受击惊恐帧
      c.heroAnim = 'hit';

      this._spawnCombatPop('hero', `${mCrit ? '暴击 ' : ''}-${dmg}`, '#ff4d4f');
      this._pushCombatLog(
        `【${m.name}】${intent === 'DEVASTATE' ? '发动毁灭重击' : intent === 'POISON' ? '喷吐剧毒' : '发动攻击'}，造成 ${dmg} 点伤害${c.shieldActive ? '（骨盾已减伤 60%）' : ''}！`,
        'danger'
      );

      if (intent === 'POISON') {
        c.poisonTurns = 3;
        this._pushCombatLog('你陷入了 3 回合中毒状态！', 'warn');
      }

      if (reflectDmg > 0 && p.hp > 0) {
        m.hp = Math.max(0, m.hp - reflectDmg);
        this._spawnCombatPop('monster', `反弹 -${reflectDmg}`, '#7cd4ff');
        this._pushCombatLog(`反伤对【${m.name}】造成 ${reflectDmg} 点伤害！`, 'gold');
      }
    }

    this.render();

    setTimeout(() => {
      c.heroFrame = 0;
      c.heroAnim = '';
      c.monsterAnim = '';
      c.shieldActive = false;

      if (p.hp <= 0) {
        this._handleDefeat();
        return;
      }
      if (m.hp <= 0) {
        this._handleVictory();
        return;
      }

      c.turn++;
      m.intentIdx++;
      c.intent = this._rollNextIntent(m, m.intentIdx);
      this.busy = false;
      this.render();
    }, 560);
  }

  _handleVictory() {
    const p = gameState.player;
    const c = gameState.combat;
    const m = c.monster;
    const stats = getPlayerDerivedStats();

    // 从地牢移除已击败怪物
    gameState.dungeon.monsters.splice(c.monsterIndex, 1);

    const goldGain = m.goldRange[0] + Math.floor(Math.random() * (m.goldRange[1] - m.goldRange[0] + 1));
    p.runGold += goldGain;

    // 暗金饰品【深渊魔心】击杀回血 8%
    if (stats.legendaryEffects.includes('abyss_heart')) {
      const heal = Math.round(p.maxHp * 0.08);
      p.hp = Math.min(p.maxHp, p.hp + heal);
    }

    const leveled = grantPlayerExp(m.exp);
    addLog(`击败【${m.name}】！获得 ${goldGain} 金币与 ${m.exp} 经验${leveled ? `，并升至 Lv.${p.level}！` : '。'}`, 'good');

    // 掉落判定（Boss 必掉 1 暗金 + 1 逃脱卷轴，并解锁第 6 层切入！）
    if (m.isBoss) {
      p.clearedFloor10 = true;
      const legItem = generateEquipment(10, 'legendary', stats.mfBonus);
      if (p.inventory.length < 20) p.inventory.push(legItem);
      p.consumables.escapeScroll++;
      recomputeGreed();
      saveGame();
      showLootToast({
        title: `讨伐成功！获得 ${legItem.name}`,
        subtitle: '暗金装备 + 逃脱卷轴 ×1！城镇已解锁第 6 层切入！',
        rarity: 'legendary',
        iconIndex: legItem.iconIndex,
        stars: 5
      });
      addLog(`传奇胜利！击杀第 10 层 Boss【畸变看守者】，必掉暗金【${legItem.name}】与【逃脱卷轴】！`, 'gold');
    } else {
      const dropChance = Math.min(0.85, (m.isElite ? 0.65 : 0.36) * (1 + stats.mfBonus * 0.5));
      if (Math.random() < dropChance && p.inventory.length < 20) {
        const drop = generateEquipment(gameState.floor, m.isElite && Math.random() < 0.45 ? 'gold' : null, stats.mfBonus);
        p.inventory.push(drop);
        recomputeGreed();
        showLootToast({
          title: drop.name,
          subtitle: `[${RARITY_CONFIG[drop.rarity].label}] 战利品 · +${goldGain} 金币`,
          rarity: drop.rarity,
          iconIndex: drop.iconIndex,
          stars: drop.rarity === 'legendary' ? 5 : drop.rarity === 'gold' ? 3 : drop.rarity === 'blue' ? 2 : 1
        });
        addLog(`战利品掉落：[${RARITY_CONFIG[drop.rarity].label}] ${drop.name}！`, drop.canExtract ? 'gold' : 'good');
      }
    }

    this.el.classList.add('hidden');
    gameState.combat = null;
    gameState.phase = 'EXPLORE';
    this.busy = false;
    this.cb.onCombatEnd?.('victory');
  }

  _handleDefeat() {
    const killer = gameState.combat?.monster?.name || '深渊怪物';
    this.el.classList.add('hidden');
    gameState.combat = null;
    this.busy = false;
    settleDeath(killer);
    this.cb.onCombatEnd?.('defeat');
  }

  _pushCombatLog(msg, tone = 'normal') {
    const c = gameState.combat;
    if (!c) return;
    c.logs.unshift({ msg, tone });
    if (c.logs.length > 5) c.logs.pop();
  }

  _spawnCombatPop(side, text, color) {
    const host = document.getElementById(side === 'hero' ? 'combat-hero-pops' : 'combat-monster-pops');
    if (!host) return;
    const div = document.createElement('div');
    div.className = 'combat-pop';
    div.textContent = text;
    div.style.color = color;
    host.appendChild(div);
    setTimeout(() => div.remove(), 900);
  }

  render() {
    const c = gameState.combat;
    if (!c) return;
    const p = gameState.player;
    const m = c.monster;
    const stats = getPlayerDerivedStats();
    const intent = this._getIntentInfo(c);

    document.getElementById('combat-turn').textContent = `第 ${c.turn} 回合 · 第 ${gameState.floor} 层`;
    document.getElementById('combat-monster-name').textContent = m.name;
    document.getElementById('combat-monster-tags').textContent =
      `${m.isBoss ? '👑 深渊首领 · ' : m.isElite ? '⚡ 精英 · ' : ''}攻 ${Math.round(m.atk * stats.monsterDmgMult)} · 防 ${m.def}${m.weakness === 'fire' ? ' · 🔥弱火' : ''}`;

    // 怪物头顶意图预警
    const intentEl = document.getElementById('combat-intent-box');
    intentEl.className = `intent-badge ${intent.cls}`;
    intentEl.innerHTML = `<span class="intent-ic">${intent.icon}</span><div><div class="intent-title">${intent.label}</div><div class="intent-sub">${intent.detail}</div></div>`;

    // 双方血蓝条
    document.getElementById('c-hero-hp').style.width = `${(p.hp / p.maxHp) * 100}%`;
    document.getElementById('c-hero-hp-txt').textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
    document.getElementById('c-hero-mp').style.width = `${(p.mp / p.maxMp) * 100}%`;
    document.getElementById('c-hero-mp-txt').textContent = `${Math.ceil(p.mp)} / ${p.maxMp}`;
    document.getElementById('c-hero-status').textContent =
      `攻 ${stats.atk} · 防 ${stats.def}${c.poisonTurns > 0 ? ` · ☠️中毒(${c.poisonTurns})` : ''}${c.shieldActive ? ' · 🛡️骨盾' : ''}`;

    document.getElementById('c-mon-hp').style.width = `${(m.hp / m.maxHp) * 100}%`;
    document.getElementById('c-mon-hp-txt').textContent = `${Math.ceil(m.hp)} / ${m.maxHp}`;

    // 主角与怪物真实透明精灵图展示
    const heroSprite = document.getElementById('c-hero-sprite');
    heroSprite.style.backgroundPosition = `${-c.heroFrame * 136}px 0px`;
    heroSprite.className = `combat-hero-sprite ${c.heroAnim}`;

    const monSprite = document.getElementById('c-mon-sprite');
    const [mc, mr] = MONSTER_SPRITE_POS[m.spriteKey] || [0, 0];
    const mSize = m.isBoss ? 172 : 144;
    monSprite.style.width = `${mSize}px`;
    monSprite.style.height = `${mSize}px`;
    monSprite.style.backgroundSize = `${mSize * 3}px ${mSize * 2}px`;
    monSprite.style.backgroundPosition = `${-mc * mSize}px ${-mr * mSize}px`;
    monSprite.className = `combat-mon-sprite ${c.monsterAnim}`;

    // 技能按钮状态
    const skillsBox = document.getElementById('combat-skills');
    skillsBox.innerHTML = PLAYER_SKILLS.map(s => {
      const noMp = p.mp < s.mpCost;
      return `
        <button class="combat-skill-btn ${noMp ? 'disabled' : ''}" data-skill="${s.id}" ${this.busy || noMp ? 'disabled' : ''}>
          <div class="cs-head"><span>${s.name}</span><span class="cs-mp">${s.mpCost ? s.mpCost + ' MP' : '免费'}</span></div>
          <div class="cs-desc">${s.desc}</div>
        </button>
      `;
    }).join('');

    document.getElementById('c-hp-pot-cnt').textContent = p.consumables.hpPotion;
    document.getElementById('c-mp-pot-cnt').textContent = p.consumables.mpPotion;

    // 战报日志
    const logEl = document.getElementById('combat-log-box');
    logEl.innerHTML = c.logs
      .map(l => {
        const text = typeof l === 'string' ? l : l.msg;
        const tone = typeof l === 'string' ? 'gold' : l.tone;
        return `<div class="clog-line tone-${tone}">${text}</div>`;
      })
      .join('');
  }
}
