import {
  gameState,
  getEnhancedBaseStat,
  getItemPowerScore,
  getPlayerDerivedStats,
  recomputeGreed,
  addLog,
  showLootToast,
  saveGame
} from '../state.js';
import { RARITY_CONFIG } from '../data/items.js';

const SLOT_LABELS = {
  weapon: '武器',
  helmet: '头盔',
  armor: '护甲',
  boots: '战靴',
  accessory: '饰品'
};

const STAT_LABELS = {
  atk: '攻击力',
  def: '防御力',
  maxHp: '最大生命'
};

export function iconBgStyle(iconIndex, sizePx = 42) {
  const col = iconIndex % 6;
  const row = Math.floor(iconIndex / 6);
  return `background-image:url('assets/icons.png');background-size:${sizePx * 6}px ${sizePx * 6}px;background-position:${-col * sizePx}px ${-row * sizePx}px;`;
}

// 还原第一张《贪婪洞窟》参考图的羊皮纸人物与背包面板 + 点金台选装弹窗
export class InventoryUI {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.modal = document.getElementById('inventory-modal');
    this.alchemyModal = document.getElementById('alchemy-modal');
    this.page = 0; // 0: 书签 I (1~10格), 1: 书签 II (11~20格)
    this.selected = null; // { source: 'equip'|'inv', key: slot|index }
    this._bindEvents();
  }

  _bindEvents() {
    document.getElementById('btn-close-inv')?.addEventListener('click', () => this.close());
    document.getElementById('btn-close-alchemy')?.addEventListener('click', () => this.closeAlchemy());

    document.getElementById('inv-tabs')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-page]');
      if (!btn) return;
      this.page = Number(btn.dataset.page);
      this.render();
    });

    this.modal?.addEventListener('click', e => {
      if (e.target === this.modal) this.close();
    });
  }

  isOpen() {
    return !this.modal.classList.contains('hidden');
  }

  open() {
    if (gameState.phase === 'COMBAT') return;
    if (!this.selected) {
      const firstEq = Object.keys(gameState.player.equipment).find(k => gameState.player.equipment[k]);
      if (firstEq) this.selected = { source: 'equip', key: firstEq };
      else if (gameState.player.inventory.length > 0) this.selected = { source: 'inv', key: 0 };
    }
    this.modal.classList.remove('hidden');
    this.render();
  }

  close() {
    this.modal.classList.add('hidden');
    this.cb.onChange?.();
  }

  toggle() {
    if (this.isOpen()) this.close();
    else this.open();
  }

  _getSelectedItem() {
    if (!this.selected) return null;
    if (this.selected.source === 'equip') return gameState.player.equipment[this.selected.key] || null;
    return gameState.player.inventory[this.selected.key] || null;
  }

  equipFromInventory(invIndex) {
    const p = gameState.player;
    const item = p.inventory[invIndex];
    if (!item) return;

    const prev = p.equipment[item.slot];
    if (gameState.phase === 'EXPLORE' && prev && !prev.acquiredInRun && prev.canExtract) {
      addLog(`提醒：你卸下了城镇带入的金装【${prev.name}】，若未穿回且在洞内阵亡将丢失！`, 'warn');
    }

    p.equipment[item.slot] = item;
    if (prev) {
      p.inventory[invIndex] = prev;
    } else {
      p.inventory.splice(invIndex, 1);
    }
    this.selected = { source: 'equip', key: item.slot };
    getPlayerDerivedStats();
    recomputeGreed();
    saveGame();
    this.render();
    this.cb.onChange?.();
  }

  unequipSlot(slot) {
    const p = gameState.player;
    const eq = p.equipment[slot];
    if (!eq) return;
    if (p.inventory.length >= 20) {
      addLog('背包已满（20/20），无法卸下装备！', 'warn');
      return;
    }
    if (gameState.phase === 'EXPLORE' && !eq.acquiredInRun && eq.canExtract) {
      addLog(`警告：【${eq.name}】是原有城镇金装，放入背包后若死亡将清空！`, 'danger');
    }
    p.inventory.push(eq);
    p.equipment[slot] = null;
    this.selected = { source: 'inv', key: p.inventory.length - 1 };
    getPlayerDerivedStats();
    recomputeGreed();
    saveGame();
    this.render();
    this.cb.onChange?.();
  }

  discardFromInventory(invIndex) {
    const p = gameState.player;
    const item = p.inventory[invIndex];
    if (!item) return;
    p.inventory.splice(invIndex, 1);
    this.selected = p.inventory.length > 0 ? { source: 'inv', key: Math.min(invIndex, p.inventory.length - 1) } : null;
    recomputeGreed();
    saveGame();
    addLog(`已丢弃 [${RARITY_CONFIG[item.rarity].label}] ${item.name}。`, 'normal');
    this.render();
    this.cb.onChange?.();
  }

  render() {
    const p = gameState.player;
    const stats = getPlayerDerivedStats();

    // 1. 顶部参考图风格紧凑属性栏
    document.getElementById('inv-top-stats').innerHTML = `
      <div class="inv-bars-col">
        <div class="pbar"><div class="pbar-fill hp" style="width:${(p.hp / p.maxHp) * 100}%"></div><span>❤️ ${Math.ceil(p.hp)}/${p.maxHp}</span></div>
        <div class="pbar"><div class="pbar-fill mp" style="width:${(p.mp / p.maxMp) * 100}%"></div><span>💧 ${Math.ceil(p.mp)}/${p.maxMp}</span></div>
        <div class="inv-mini-row">
          <span>🔺 Lv.${p.level} (${p.exp}/${p.maxExp})</span>
          <span>🪙 ${p.gold}${p.runGold ? ` <small>(+${p.runGold})</small>` : ''}</span>
        </div>
        <div class="inv-mini-row strong">
          <span>⚔️ 攻击 ${stats.atk}</span>
          <span>🛡️ 防御 ${stats.def}</span>
        </div>
      </div>
      <div class="inv-nums-grid">
        <div><span>暴击率</span><b>${Math.round(stats.crit * 100)}%</b></div>
        <div><span>闪避率</span><b>${Math.round(stats.dodge * 100)}%</b></div>
        <div><span>生命吸取</span><b>${Math.round(stats.lifesteal * 100)}%</b></div>
        <div><span>火属性攻</span><b>${stats.fireDmg}${stats.hasFire ? ' 🔥' : ''}</b></div>
        <div><span>当前贪婪</span><b style="color:#9e2a12">${p.greed}%</b></div>
        <div><span>掉宝加成</span><b style="color:#8a5a00">+${Math.round(stats.mfBonus * 100)}%</b></div>
      </div>
    `;

    // 2. 中左：环绕式装备槽 + 白边纸片人主角
    document.getElementById('inv-power-star').textContent = `★ ${stats.powerScore}`;
    const ringEl = document.getElementById('inv-equip-ring');
    const slots = ['helmet', 'weapon', 'armor', 'boots', 'accessory'];
    ringEl.querySelectorAll('.eq-slot-node').forEach(node => {
      const slot = node.dataset.slot;
      const item = p.equipment[slot];
      const isSel = this.selected?.source === 'equip' && this.selected.key === slot;
      node.dataset.rarity = item ? item.rarity : 'empty';
      node.classList.toggle('selected', isSel);
      if (item) {
        node.innerHTML = `
          <div class="item-sprite-icon" style="${iconBgStyle(item.iconIndex, 44)}"></div>
          ${item.enhanceLevel ? `<span class="enh-badge">+${item.enhanceLevel}</span>` : ''}
          ${item.canExtract ? `<span class="extract-dot" title="可带回城镇">★</span>` : ''}
        `;
      } else {
        node.innerHTML = `<span class="empty-slot-lbl">${SLOT_LABELS[slot]}</span>`;
      }
      node.onclick = () => {
        this.selected = { source: 'equip', key: slot };
        this.render();
      };
    });

    // 3. 中右：深色内嵌装备详情与属性对比卡
    this._renderDetailCard();

    // 4. 底部罗马数字书签 I / II + 10 格羊皮纸背包
    document.querySelectorAll('#inv-tabs .roman-tab').forEach(btn => {
      btn.classList.toggle('active', Number(btn.dataset.page) === this.page);
    });

    const gridEl = document.getElementById('inv-bag-grid');
    const startIdx = this.page * 10;
    let html = '';
    for (let i = 0; i < 10; i++) {
      const idx = startIdx + i;
      const item = p.inventory[idx];
      const isSel = this.selected?.source === 'inv' && this.selected.key === idx;
      if (item) {
        html += `
          <div class="bag-cell ${isSel ? 'selected' : ''}" data-idx="${idx}" data-rarity="${item.rarity}" title="${item.name}">
            <div class="item-sprite-icon" style="${iconBgStyle(item.iconIndex, 44)}"></div>
            ${item.enhanceLevel ? `<span class="enh-badge">+${item.enhanceLevel}</span>` : ''}
            ${item.canExtract ? `<span class="extract-dot" title="可带回城镇">★</span>` : ''}
          </div>
        `;
      } else {
        html += `<div class="bag-cell empty" data-rarity="empty"></div>`;
      }
    }
    gridEl.innerHTML = html;
    gridEl.querySelectorAll('.bag-cell[data-idx]').forEach(cell => {
      const idx = Number(cell.dataset.idx);
      cell.onclick = () => {
        this.selected = { source: 'inv', key: idx };
        this.render();
      };
      cell.ondblclick = () => this.equipFromInventory(idx);
    });
  }

  _renderDetailCard() {
    const card = document.getElementById('inv-detail-card');
    const item = this._getSelectedItem();
    if (!item) {
      card.innerHTML = `
        <div class="detail-empty">
          <div style="font-size:28px;opacity:0.45;">⚔️</div>
          <div>点击左侧装备槽或下方行囊物品<br/>查看属性对比、词条与穿戴操作</div>
        </div>
      `;
      return;
    }

    const rCfg = RARITY_CONFIG[item.rarity];
    const bs = getEnhancedBaseStat(item);
    const statKey = Object.keys(bs)[0];
    const statVal = bs[statKey];
    const score = getItemPowerScore(item);

    // 若选中背包内装备，与当前已穿戴同部位装备做绿涨红跌对比
    let diffHtml = '';
    if (this.selected.source === 'inv') {
      const curEq = gameState.player.equipment[item.slot];
      const curScore = getItemPowerScore(curEq);
      const diff = score - curScore;
      if (diff > 0) diffHtml = `<span class="diff-up">▲ +${diff}</span>`;
      else if (diff < 0) diffHtml = `<span class="diff-down">▼ ${diff}</span>`;
    }

    const isEquip = this.selected.source === 'equip';
    const extractText = item.canExtract
      ? (item.acquiredInRun ? '可带出 (+15%贪婪)' : '城镇永久装')
      : (item.rarity === 'blue' ? '不可带出 (可点金)' : '仅限本局');

    const townWarn =
      isEquip && gameState.phase === 'EXPLORE' && !item.acquiredInRun && item.canExtract
        ? `<div class="detail-warn">⚠ 原有城镇金装：卸下放入背包后若死亡将丢失</div>`
        : '';

    card.innerHTML = `
      <div class="detail-head">
        <span class="detail-name">${item.name}${item.enhanceLevel ? ` +${item.enhanceLevel}` : ''}</span>
        <span class="rarity-pill r-${item.rarity}">${rCfg.label} · ${extractText}</span>
      </div>
      <div class="detail-hero-row">
        <div class="detail-icon-frame" data-rarity="${item.rarity}">
          <div class="item-sprite-icon" style="${iconBgStyle(item.iconIndex, 54)}"></div>
        </div>
        <div class="detail-main-meta">
          <div class="detail-main-stat">${STAT_LABELS[statKey]}：<b>+${statVal}</b> ${diffHtml}</div>
          <div class="detail-sub">部位：${SLOT_LABELS[item.slot]}${item.element === 'fire' ? ' · 🔥火焰属性' : ''}</div>
          <div class="detail-power">★ 战力评分 ${score}</div>
        </div>
      </div>
      <div class="detail-affixes">
        ${(item.affixes || []).map(a => `<div class="affix-line">♦ ${a.label}</div>`).join('') || '<div class="affix-line muted">♦ 无附加词条</div>'}
        ${item.legendaryEffect ? `<div class="affix-line leg">♦ ${item.legendaryEffect}</div>` : ''}
      </div>
      ${townWarn}
      <div class="detail-lore">${item.lore || '深渊遗落的无名战利品。'}</div>
      <div class="detail-actions">
        ${
          isEquip
            ? `<button id="act-unequip" class="parch-btn">卸下放入背包</button>`
            : `<button id="act-equip" class="parch-btn primary">穿戴装备</button>
               <button id="act-discard" class="parch-btn danger">丢弃</button>`
        }
      </div>
    `;

    document.getElementById('act-equip')?.addEventListener('click', () => this.equipFromInventory(this.selected.key));
    document.getElementById('act-unequip')?.addEventListener('click', () => this.unequipSlot(this.selected.key));
    document.getElementById('act-discard')?.addEventListener('click', () => this.discardFromInventory(this.selected.key));
  }

  // ==================== 点金台选装弹窗 ====================

  openAlchemy(prop) {
    gameState.activeAlchemyProp = prop;
    this.alchemyModal.classList.remove('hidden');
    this.renderAlchemy();
  }

  closeAlchemy() {
    this.alchemyModal.classList.add('hidden');
    gameState.activeAlchemyProp = null;
  }

  renderAlchemy() {
    const p = gameState.player;
    const listEl = document.getElementById('alchemy-list');
    const candidates = [];

    p.inventory.forEach((it, idx) => {
      if (it.rarity === 'blue') candidates.push({ item: it, loc: '背包', source: 'inv', key: idx });
    });
    Object.keys(p.equipment).forEach(slot => {
      const eq = p.equipment[slot];
      if (eq && eq.rarity === 'blue') candidates.push({ item: eq, loc: '已穿戴', source: 'equip', key: slot });
    });

    if (candidates.length === 0) {
      listEl.innerHTML = `<div class="alchemy-empty">当前身上和背包里没有【精良·蓝装】可供点化。<br/>先去开启普通宝箱搜刮蓝装再来吧！</div>`;
      return;
    }

    listEl.innerHTML = candidates
      .map(
        (c, i) => `
        <div class="alchemy-row">
          <div class="bag-cell" data-rarity="blue" style="cursor:default;flex-shrink:0;">
            <div class="item-sprite-icon" style="${iconBgStyle(c.item.iconIndex, 40)}"></div>
          </div>
          <div class="alchemy-info">
            <div class="alchemy-name">${c.item.name} <small>[${c.loc}]</small></div>
            <div class="alchemy-sub">${(c.item.affixes || []).map(a => a.label).join(' · ') || '基础精良属性'}</div>
          </div>
          <button class="parch-btn gold-btn" data-alch="${i}">✨ 点化为金装</button>
        </div>
      `
      )
      .join('');

    listEl.querySelectorAll('[data-alch]').forEach(btn => {
      btn.onclick = () => {
        const chosen = candidates[Number(btn.dataset.alch)];
        const it = chosen.item;
        it.rarity = 'gold';
        it.canExtract = true;
        it.acquiredInRun = true;
        // 升金顺带微幅增幅基础属性 20%
        for (const k of Object.keys(it.baseStat)) {
          it.baseStat[k] = Math.round(it.baseStat[k] * 1.2);
        }
        if (gameState.activeAlchemyProp) {
          gameState.activeAlchemyProp.used = true;
        }
        getPlayerDerivedStats();
        recomputeGreed();
        saveGame();
        showLootToast({
          title: `点金成功：${it.name}`,
          subtitle: '已蜕变为可带出金装！（贪婪值 +15%）',
          rarity: 'gold',
          iconIndex: it.iconIndex,
          stars: 3
        });
        addLog(`点金台秘光绽放！【${it.name}】已转化为可带出金装！`, 'gold');
        this.closeAlchemy();
        this.cb.onChange?.();
      };
    });
  }
}
