import { FOG, TILE, keyOf } from '../engine/dungeonGen.js';

export class HudUI {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.els = {
      hpFill: document.getElementById('hud-hp-fill'),
      hpText: document.getElementById('hud-hp-text'),
      mpFill: document.getElementById('hud-mp-fill'),
      mpText: document.getElementById('hud-mp-text'),
      expFill: document.getElementById('hud-exp-fill'),
      lvText: document.getElementById('hud-lv-text'),
      goldText: document.getElementById('hud-gold-text'),
      greedFill: document.getElementById('hud-greed-fill'),
      greedText: document.getElementById('hud-greed-text'),
      floorLabel: document.getElementById('hud-floor-label'),
      minimap: document.getElementById('minimap-canvas'),
      toast: document.getElementById('loot-toast'),
      toastStars: document.getElementById('toast-stars'),
      toastIcon: document.getElementById('toast-icon'),
      toastTitle: document.getElementById('toast-title'),
      toastSub: document.getElementById('toast-sub'),
      hpPotCount: document.getElementById('q-hp-count'),
      mpPotCount: document.getElementById('q-mp-count'),
      scrollCount: document.getElementById('q-scroll-count'),
      bagCount: document.getElementById('q-bag-count'),
      logBox: document.getElementById('hud-log')
    };

    this.mmCtx = this.els.minimap.getContext('2d');

    document.getElementById('btn-hp-pot')?.addEventListener('click', () => this.cb.onUseHpPotion?.());
    document.getElementById('btn-mp-pot')?.addEventListener('click', () => this.cb.onUseMpPotion?.());
    document.getElementById('btn-scroll')?.addEventListener('click', () => this.cb.onUseScroll?.());
    document.getElementById('btn-regen')?.addEventListener('click', () => this.cb.onRegenFloor?.());
    document.getElementById('btn-next-floor')?.addEventListener('click', () => this.cb.onNextFloor?.());
  }

  update(state, time) {
    const p = state.player;
    const hpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
    const mpPct = Math.max(0, Math.min(100, (p.mp / p.maxMp) * 100));
    const expPct = Math.max(0, Math.min(100, (p.exp / p.maxExp) * 100));

    this.els.hpFill.style.width = `${hpPct}%`;
    this.els.hpText.textContent = `${Math.ceil(p.hp)}/${p.maxHp}`;
    this.els.mpFill.style.width = `${mpPct}%`;
    this.els.mpText.textContent = `${Math.ceil(p.mp)}/${p.maxMp}`;
    this.els.expFill.style.width = `${expPct}%`;
    this.els.lvText.textContent = `Lv.${p.level}`;
    this.els.goldText.textContent = `${p.gold + p.runGold}`;

    this.els.greedFill.style.width = `${p.greed}%`;
    this.els.greedText.textContent = `贪婪 ${p.greed}%`;
    this.els.floorLabel.textContent = `第 ${state.floor} 层`;

    this.els.hpPotCount.textContent = p.consumables.hpPotion;
    this.els.mpPotCount.textContent = p.consumables.mpPotion;
    this.els.scrollCount.textContent = p.consumables.escapeScroll;
    this.els.bagCount.textContent = `${p.inventory.length}/20`;

    this._renderToast(state.activeToast);
    this._renderMinimap(state, time);
    this._renderLogs(state.logs);
  }

  _renderToast(toast) {
    if (!toast || toast.timer <= 0) {
      this.els.toast.classList.add('hidden');
      return;
    }
    this.els.toast.classList.remove('hidden');
    this.els.toast.dataset.rarity = toast.rarity || 'gold';
    this.els.toastStars.textContent = '★ ' + (toast.stars || 1);
    this.els.toastTitle.textContent = toast.title;
    this.els.toastSub.textContent = toast.subtitle || '';

    const iconMap = {
      scroll: '📜',
      gold_chest: '🧰',
      chest: '📦',
      alchemy: '⚗️',
      secret: '💎',
      potion: '🧪',
      sword: '⚔️'
    };
    this.els.toastIcon.textContent = iconMap[toast.icon] || '✦';
  }

  // 右上角《贪婪洞窟》同款做旧羊皮纸小地图
  _renderMinimap(state, time) {
    const d = state.dungeon;
    if (!d) return;
    const ctx = this.mmCtx;
    const canvas = this.els.minimap;
    const w = canvas.width;
    const h = canvas.height;
    const cell = w / d.size;

    // 暗沉羊皮纸底色
    ctx.fillStyle = '#3d3124';
    ctx.fillRect(0, 0, w, h);

    for (let y = 0; y < d.size; y++) {
      for (let x = 0; x < d.size; x++) {
        const f = d.fog[y][x];
        if (f === FOG.UNEXPLORED) continue;
        const tile = d.tiles[y][x];
        const px = x * cell;
        const py = y * cell;

        if (tile === TILE.FLOOR) {
          ctx.fillStyle = f === FOG.VISIBLE ? '#b89d72' : '#7b674b';
          ctx.fillRect(px, py, cell, cell);
        } else if (tile === TILE.SECRET_WALL) {
          ctx.fillStyle = '#4ad9e8';
          ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
        } else {
          ctx.fillStyle = '#53402d';
          ctx.fillRect(px, py, cell, cell);
        }

        const prop = d.props.get(keyOf(x, y));
        if (prop) {
          if (prop.type === 'stairs') {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(px + 1.5, py + 1.5, cell - 3, cell - 3);
          } else if ((prop.type === 'chest' || prop.type === 'gold_chest') && !prop.opened) {
            ctx.fillStyle = prop.type === 'gold_chest' ? '#ffd700' : '#d69c56';
            ctx.fillRect(px + 2, py + 2, cell - 4, cell - 4);
          } else if (prop.type === 'alchemy' && !prop.used) {
            ctx.fillStyle = '#4ee8ff';
            ctx.fillRect(px + 2, py + 2, cell - 4, cell - 4);
          }
        }
      }
    }

    // 小地图红点怪物（仅可见或已探知格）
    for (const m of d.monsters) {
      if (d.fog[m.y][m.x] !== FOG.VISIBLE) continue;
      ctx.fillStyle = m.isBoss ? '#ff3b30' : '#d93838';
      ctx.beginPath();
      ctx.arc((m.x + 0.5) * cell, (m.y + 0.5) * cell, m.isBoss ? 3.5 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 主角脉动白金点
    const pulse = 2.6 + Math.sin(time * 7) * 0.7;
    ctx.fillStyle = '#fff9d6';
    ctx.strokeStyle = '#15100d';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc((state.heroRender.x + 0.5) * cell, (state.heroRender.y + 0.5) * cell, pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  _renderLogs(logs) {
    if (this._lastLogTime === logs[0]?.time && this._lastLogLen === logs.length) return;
    this._lastLogTime = logs[0]?.time;
    this._lastLogLen = logs.length;
    this.els.logBox.innerHTML = logs
      .slice(0, 4)
      .map(l => `<div class="log-line tone-${l.tone}">${l.text}</div>`)
      .join('');
  }
}
