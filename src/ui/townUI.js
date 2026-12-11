import {
  gameState,
  getEnhancedBaseStat,
  getEnhanceCost,
  getPlayerDerivedStats,
  saveGame,
  exportSaveJSON,
  importSaveJSON,
  resetSave
} from '../state.js';
import { RARITY_CONFIG, CONSUMABLE_ICONS } from '../data/items.js';
import { iconBgStyle } from './inventoryUI.js';

const STAT_CN = { atk: '攻击', def: '防御', maxHp: '生命' };

export class TownUI {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.townEl = document.getElementById('town-overlay');
    this.settleEl = document.getElementById('settlement-overlay');
    this.activeTab = 'enter'; // enter | warehouse | blacksmith | shop
    this.message = '';
    this._bindEvents();
  }

  _bindEvents() {
    document.getElementById('town-tabs')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-tab]');
      if (!btn) return;
      this.activeTab = btn.dataset.tab;
      this.message = '';
      this.render();
    });

    document.getElementById('btn-town-bag')?.addEventListener('click', () => {
      this.cb.onOpenBag?.();
    });

    document.getElementById('btn-export-save')?.addEventListener('click', () => {
      const data = exportSaveJSON();
      const blob = new Blob([data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `greedy-abyss-save-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      this._flashMsg('存档 JSON 已导出到本地！');
    });

    const importInput = document.getElementById('import-save-input');
    document.getElementById('btn-import-save')?.addEventListener('click', () => importInput?.click());
    importInput?.addEventListener('change', async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        importSaveJSON(text);
        this._flashMsg('存档导入成功！');
      } catch (err) {
        this._flashMsg('导入失败：' + err.message);
      }
      e.target.value = '';
    });

    document.getElementById('btn-reset-save')?.addEventListener('click', () => {
      if (confirm('确定清空本地存档并重新开始冒险吗？')) {
        resetSave();
        this._flashMsg('存档已重置。');
      }
    });

    document.getElementById('btn-settle-confirm')?.addEventListener('click', () => {
      this.settleEl.classList.add('hidden');
      gameState.settlement = null;
      this.open();
    });
  }

  _flashMsg(msg) {
    this.message = msg;
    this.render();
  }

  open() {
    gameState.phase = 'TOWN';
    this.townEl.classList.remove('hidden');
    this.render();
  }

  close() {
    this.townEl.classList.add('hidden');
  }

  showSettlement() {
    const s = gameState.settlement;
    if (!s) return;
    this.settleEl.classList.remove('hidden');

    const titleEl = document.getElementById('settle-title');
    const subEl = document.getElementById('settle-sub');
    const bodyEl = document.getElementById('settle-body');

    if (s.type === 'ESCAPE') {
      titleEl.textContent = '✨ 成功撤离深渊！';
      titleEl.className = 'settle-title victory';
      subEl.textContent = `你从第 ${s.floor} 层撕碎【逃脱卷轴】活着回到了城镇`;
      bodyEl.innerHTML = `
        <div class="settle-stat-row">
          <div class="settle-box"><span>入库金币</span><b style="color:#b87d00">+${s.goldBanked} 🪙</b></div>
          <div class="settle-box"><span>带出金/暗金装</span><b style="color:#b87d00">${s.keptItems.length} 件</b></div>
          <div class="settle-box"><span>消散白/蓝装</span><b style="color:#6d5f4e">${s.discardedItems.length} 件</b></div>
        </div>
        ${
          s.keptItems.length
            ? `<div class="settle-section-title">永久保留的珍贵战利品：</div>
               <div class="settle-items">${s.keptItems.map(it => this._miniChip(it)).join('')}</div>`
            : `<div class="settle-note">本次未带出新的金/暗金装，但保住了全部金币与性命！</div>`
        }
      `;
    } else {
      titleEl.textContent = '💀 陨落于深渊';
      titleEl.className = 'settle-title defeat';
      subEl.textContent = `你在第 ${s.floor} 层倒在了【${s.killerName}】的利爪下`;
      bodyEl.innerHTML = `
        <div class="settle-stat-row">
          <div class="settle-box"><span>损失洞内金币</span><b style="color:#a82020">-${s.lostGold} 🪙</b></div>
          <div class="settle-box"><span>损失本次战利品</span><b style="color:#a82020">${s.lostItems.length} 件</b></div>
          <div class="settle-box"><span>遗失逃脱卷轴</span><b style="color:#a82020">${s.lostScrolls} 张</b></div>
        </div>
        <div class="settle-note">
          城镇仓库（${gameState.player.warehouse.length} 件）与你入洞前穿戴的原有城镇金装（${s.preservedWorn.length} 件）已安全保留。
        </div>
      `;
    }
  }

  _miniChip(item) {
    return `
      <div class="mini-item-chip" data-rarity="${item.rarity}">
        <div class="item-sprite-icon" style="${iconBgStyle(item.iconIndex, 28)};width:28px;height:28px;"></div>
        <span>${item.name}${item.enhanceLevel ? ` +${item.enhanceLevel}` : ''}</span>
      </div>
    `;
  }

  render() {
    const p = gameState.player;
    const stats = getPlayerDerivedStats();

    document.getElementById('town-gold').textContent = `🪙 ${p.gold}`;
    document.getElementById('town-hero-meta').textContent =
      `Lv.${p.level} · ⚔️ ${stats.atk} · 🛡️ ${stats.def} · ❤️ ${p.maxHp} · ★ ${stats.powerScore}`;

    const msgEl = document.getElementById('town-toast-bar');
    if (this.message) {
      msgEl.textContent = this.message;
      msgEl.classList.remove('hidden');
    } else {
      msgEl.classList.add('hidden');
    }

    document.querySelectorAll('#town-tabs .town-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === this.activeTab);
    });

    const content = document.getElementById('town-content');
    if (this.activeTab === 'enter') this._renderEnterTab(content, p, stats);
    else if (this.activeTab === 'warehouse') this._renderWarehouseTab(content, p);
    else if (this.activeTab === 'blacksmith') this._renderBlacksmithTab(content, p);
    else if (this.activeTab === 'shop') this._renderShopTab(content, p);
  }

  _renderEnterTab(el, p, stats) {
    const unlocked6 = !!p.clearedFloor10;
    const wornCount = Object.values(p.equipment).filter(Boolean).length;
    el.innerHTML = `
      <div class="town-enter-grid">
        <div class="town-hero-showcase">
          <div class="town-hero-art"></div>
          <div class="town-hero-caption">
            <div class="cap-title">深渊探险者 · Lv.${p.level}</div>
            <div class="cap-sub">已穿戴 ${wornCount}/5 件装备 · 红药 ×${p.consumables.hpPotion} · 蓝药 ×${p.consumables.mpPotion}</div>
            <div class="cap-sub">历史最深：第 ${p.deepestFloor || 1} 层 · 探险次数：${p.runsCount || 0}</div>
          </div>
        </div>
        <div class="town-floor-picker">
          <div class="picker-title">选择深渊切入层数</div>
          <div class="floor-card" id="start-f1">
            <div>
              <div class="fc-name">🕯️ 第 1 层 · 幽暗入口</div>
              <div class="fc-desc">腐烂史莱姆与洞穴蝙蝠徘徊之地，适合从零搜刮装备与逃脱卷轴。</div>
            </div>
            <button class="parch-btn primary" data-start-floor="1">点亮火把进入</button>
          </div>
          <div class="floor-card ${unlocked6 ? '' : 'locked'}" id="start-f6">
            <div>
              <div class="fc-name">${unlocked6 ? '🔥' : '🔒'} 第 6 层 · 深渊中段</div>
              <div class="fc-desc">${
                unlocked6
                  ? '已击败【畸变看守者】解锁！直入高爆率金箱与精英怪区域。'
                  : '击败第 10 层 Boss【畸变看守者】后解锁此切入点。'
              }</div>
            </div>
            <button class="parch-btn ${unlocked6 ? 'gold-btn' : ''}" data-start-floor="6" ${unlocked6 ? '' : 'disabled'}>${
              unlocked6 ? '切入第 6 层' : '未解锁'
            }</button>
          </div>
          <div class="town-rules-tip">
            <b>生死撤离铁律：</b>白/蓝装仅限洞内使用；金/暗金装可借【逃脱卷轴】永久带回城镇，但每件新获金装都会推高 <b>+15% 贪婪值</b>（掉宝大涨，怪伤暴增、火把变暗）。洞内死亡则本次收获全清！
          </div>
        </div>
      </div>
    `;

    el.querySelectorAll('[data-start-floor]').forEach(btn => {
      btn.onclick = () => {
        const startFloor = Number(btn.dataset.startFloor);
        this.close();
        this.cb.onStartRun?.(startFloor);
      };
    });
  }

  _renderWarehouseTab(el, p) {
    const renderItemList = (items, actionLabel, dataAttr) => {
      if (!items.length) return `<div class="list-empty">空空如也</div>`;
      return items
        .map(
          (it, idx) => `
          <div class="town-item-row">
            <div class="bag-cell sm" data-rarity="${it.rarity}">
              <div class="item-sprite-icon" style="${iconBgStyle(it.iconIndex, 34)};width:34px;height:34px;"></div>
              ${it.enhanceLevel ? `<span class="enh-badge">+${it.enhanceLevel}</span>` : ''}
            </div>
            <div class="tir-info">
              <div class="tir-name">${it.name}${it.enhanceLevel ? ` +${it.enhanceLevel}` : ''}</div>
              <div class="tir-sub">${RARITY_CONFIG[it.rarity].label} · ${Object.entries(getEnhancedBaseStat(it)).map(([k, v]) => `${STAT_CN[k]}+${v}`).join(' ')}</div>
            </div>
            <button class="parch-btn sm" ${dataAttr}="${idx}">${actionLabel}</button>
          </div>
        `
        )
        .join('');
    };

    el.innerHTML = `
      <div class="warehouse-split">
        <div class="wh-col">
          <div class="wh-head">🎒 随身行囊 (${p.inventory.length}/20)</div>
          <div class="wh-list">${renderItemList(p.inventory, '存入仓库 →', 'data-deposit')}</div>
        </div>
        <div class="wh-col">
          <div class="wh-head">🏛️ 城镇仓库 (${p.warehouse.length}/40)</div>
          <div class="wh-list">${renderItemList(p.warehouse, '← 取出行囊', 'data-withdraw')}</div>
        </div>
      </div>
    `;

    el.querySelectorAll('[data-deposit]').forEach(btn => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.deposit);
        const item = p.inventory[idx];
        if (!item) return;
        if (!item.canExtract) return this._flashMsg('只有金装/暗金装才能存入城镇仓库！');
        if (p.warehouse.length >= 40) return this._flashMsg('城镇仓库已满（40/40）！');
        p.inventory.splice(idx, 1);
        p.warehouse.push(item);
        saveGame();
        this._flashMsg(`已将【${item.name}】安全存入城镇仓库。`);
      };
    });

    el.querySelectorAll('[data-withdraw]').forEach(btn => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.withdraw);
        const item = p.warehouse[idx];
        if (!item) return;
        if (p.inventory.length >= 20) return this._flashMsg('随身行囊已满（20/20）！');
        p.warehouse.splice(idx, 1);
        p.inventory.push(item);
        saveGame();
        this._flashMsg(`已取出【${item.name}】到随身行囊（可点右上“人物与行囊”穿戴）。`);
      };
    });
  }

  _renderBlacksmithTab(el, p) {
    const targets = [];
    Object.keys(p.equipment).forEach(slot => {
      const eq = p.equipment[slot];
      if (eq && eq.canExtract) targets.push({ item: eq, loc: '已穿戴' });
    });
    p.inventory.forEach(it => {
      if (it.canExtract) targets.push({ item: it, loc: '行囊' });
    });
    p.warehouse.forEach(it => {
      if (it.canExtract) targets.push({ item: it, loc: '仓库' });
    });

    if (!targets.length) {
      el.innerHTML = `<div class="list-empty large">铁匠铺仅锻造【稀有·金装】与【暗金装备】。<br/>先下洞窟寻找金宝箱或利用点金台，活着带回金装再找老铁匠吧！</div>`;
      return;
    }

    el.innerHTML = `
      <div class="smith-hint">每强化 +1，基础主属性提升 <b>+12%</b>（上限 +10），费用公式：<code>50 × (当前等级 + 1)²</code> 金币</div>
      <div class="smith-list">
        ${targets
          .map(({ item, loc }, i) => {
            const lv = item.enhanceLevel || 0;
            const maxed = lv >= 10;
            const cost = getEnhanceCost(item);
            const curStat = getEnhancedBaseStat(item);
            const statKey = Object.keys(curStat)[0];
            const nextVal = Math.max(1, Math.round(item.baseStat[statKey] * (1 + (lv + 1) * 0.12)));
            const canAfford = p.gold >= cost;
            return `
              <div class="town-item-row">
                <div class="bag-cell sm" data-rarity="${item.rarity}">
                  <div class="item-sprite-icon" style="${iconBgStyle(item.iconIndex, 34)};width:34px;height:34px;"></div>
                  ${lv ? `<span class="enh-badge">+${lv}</span>` : ''}
                </div>
                <div class="tir-info">
                  <div class="tir-name">${item.name} <small>[${loc}]</small></div>
                  <div class="tir-sub">${STAT_CN[statKey]}：<b>+${curStat[statKey]}</b> ${
                    maxed ? '（已达满级 +10）' : `→ <span style="color:#1b6b22">+${nextVal}</span>`
                  }</div>
                </div>
                <button class="parch-btn ${!maxed && canAfford ? 'gold-btn' : ''}" data-enh="${i}" ${maxed || !canAfford ? 'disabled' : ''}>
                  ${maxed ? '已满级' : `🔨 强化 (${cost}G)`}
                </button>
              </div>
            `;
          })
          .join('')}
      </div>
    `;

    el.querySelectorAll('[data-enh]').forEach(btn => {
      btn.onclick = () => {
        const entry = targets[Number(btn.dataset.enh)];
        const it = entry.item;
        const cost = getEnhanceCost(it);
        if ((it.enhanceLevel || 0) >= 10 || p.gold < cost) return;
        p.gold -= cost;
        it.enhanceLevel = (it.enhanceLevel || 0) + 1;
        getPlayerDerivedStats();
        saveGame();
        this._flashMsg(`叮当一声！你的【${it.name}】成功强化至 +${it.enhanceLevel}！`);
      };
    });
  }

  _renderShopTab(el, p) {
    const sellables = p.inventory.filter(it => it.canExtract);
    el.innerHTML = `
      <div class="shop-grid">
        <div class="shop-card">
          <div class="bag-cell" data-rarity="item" style="cursor:default;">
            <div class="item-sprite-icon" style="${iconBgStyle(CONSUMABLE_ICONS.hpPotion, 42)}"></div>
          </div>
          <div class="sc-body">
            <div class="sc-title">生命药水（当前 ×${p.consumables.hpPotion}）</div>
            <div class="sc-desc">立即恢复 40% 最大生命，探索与 Boss 战保命必备。</div>
          </div>
          <button class="parch-btn primary" id="buy-hp" ${p.gold < 40 ? 'disabled' : ''}>购买 (40G)</button>
        </div>

        <div class="shop-card">
          <div class="bag-cell" data-rarity="item" style="cursor:default;">
            <div class="item-sprite-icon" style="${iconBgStyle(CONSUMABLE_ICONS.mpPotion, 42)}"></div>
          </div>
          <div class="sc-body">
            <div class="sc-title">魔力药水（当前 ×${p.consumables.mpPotion}）</div>
            <div class="sc-desc">立即恢复 40% 最大魔力，支撑重斩打断与骨盾格挡循环。</div>
          </div>
          <button class="parch-btn primary" id="buy-mp" ${p.gold < 35 ? 'disabled' : ''}>购买 (35G)</button>
        </div>
      </div>

      <div class="wh-head" style="margin-top:12px;">💰 回收多余金装换取金币（随身行囊）</div>
      <div class="wh-list" style="max-height:175px;">
        ${
          sellables.length
            ? sellables
                .map(it => {
                  const price = it.rarity === 'legendary' ? 220 : 90 + (it.enhanceLevel || 0) * 35;
                  return `
                    <div class="town-item-row">
                      <div class="bag-cell sm" data-rarity="${it.rarity}">
                        <div class="item-sprite-icon" style="${iconBgStyle(it.iconIndex, 34)};width:34px;height:34px;"></div>
                      </div>
                      <div class="tir-info">
                        <div class="tir-name">${it.name}${it.enhanceLevel ? ` +${it.enhanceLevel}` : ''}</div>
                        <div class="tir-sub">收购价：+${price} 城镇金币</div>
                      </div>
                      <button class="parch-btn danger sm" data-sell="${it.uid}" data-price="${price}">出售</button>
                    </div>
                  `;
                })
                .join('')
            : `<div class="list-empty">随身行囊暂无可出售的多余金装</div>`
        }
      </div>
    `;

    document.getElementById('buy-hp')?.addEventListener('click', () => {
      if (p.gold < 40) return;
      p.gold -= 40;
      p.consumables.hpPotion++;
      saveGame();
      this._flashMsg('购入 1 瓶生命药水！');
    });
    document.getElementById('buy-mp')?.addEventListener('click', () => {
      if (p.gold < 35) return;
      p.gold -= 35;
      p.consumables.mpPotion++;
      saveGame();
      this._flashMsg('购入 1 瓶魔力药水！');
    });
    el.querySelectorAll('[data-sell]').forEach(btn => {
      btn.onclick = () => {
        const uid = btn.dataset.sell;
        const price = Number(btn.dataset.price);
        const idx = p.inventory.findIndex(it => it.uid === uid);
        if (idx === -1) return;
        const [removed] = p.inventory.splice(idx, 1);
        p.gold += price;
        saveGame();
        this._flashMsg(`售出【${removed.name}】，获得 ${price} 金币！`);
      };
    });
  }
}
