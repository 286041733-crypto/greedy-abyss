import { FOG, TILE, keyOf } from './dungeonGen.js';
import { getPlayerDerivedStats } from '../state.js';

export const TILE_SIZE = 64;

export class DungeonRenderer {
  constructor(canvas, spriteManager) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sprites = spriteManager;
    this.width = 960;
    this.height = 640;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.camX = 0;
    this.camY = 0;
    this.hoverCell = null;
    this.resize();
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = Math.max(320, Math.floor(rect.width));
    this.height = Math.max(320, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  screenToGrid(screenX, screenY) {
    const worldX = screenX + this.camX;
    const worldY = screenY + this.camY;
    return {
      x: Math.floor(worldX / TILE_SIZE),
      y: Math.floor(worldY / TILE_SIZE)
    };
  }

  render(state, time) {
    const { dungeon } = state;
    if (!dungeon) return;

    const ctx = this.ctx;
    const stats = getPlayerDerivedStats();

    // 摄像机平滑跟随主角
    const targetCamX = (state.heroRender.x + 0.5) * TILE_SIZE - this.width * 0.5;
    const targetCamY = (state.heroRender.y + 0.5) * TILE_SIZE - this.height * 0.5;
    this.camX += (targetCamX - this.camX) * 0.16;
    this.camY += (targetCamY - this.camY) * 0.16;

    // 受击震屏
    let shakeX = 0;
    let shakeY = 0;
    if (state.shakeTimer > 0) {
      const mag = state.shakeIntensity * (state.shakeTimer / 0.25);
      shakeX = (Math.random() - 0.5) * mag * 2;
      shakeY = (Math.random() - 0.5) * mag * 2;
    }

    // 清空背景为深渊纯黑
    ctx.fillStyle = '#09070b';
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.save();
    ctx.translate(Math.round(-this.camX + shakeX), Math.round(-this.camY + shakeY));

    // 1. 先绘制已探索/可见地板
    for (let y = 0; y < dungeon.size; y++) {
      for (let x = 0; x < dungeon.size; x++) {
        const fogState = dungeon.fog[y][x];
        if (fogState === FOG.UNEXPLORED) continue;
        if (dungeon.tiles[y][x] === TILE.FLOOR) {
          this.sprites.drawFloor(
            ctx,
            x * TILE_SIZE,
            y * TILE_SIZE,
            TILE_SIZE,
            dungeon.floorVariant[y][x],
            dungeon.smudgeMap[y][x]
          );
        }
      }
    }

    // 2. 绘制寻路目标指示点与路径虚线
    if (state.movePath.length > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 224, 130, 0.45)';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo((state.heroRender.x + 0.5) * TILE_SIZE, (state.heroRender.y + 0.5) * TILE_SIZE);
      for (const node of state.movePath) {
        ctx.lineTo((node.x + 0.5) * TILE_SIZE, (node.y + 0.5) * TILE_SIZE);
      }
      ctx.stroke();
      const dest = state.movePath[state.movePath.length - 1];
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255, 224, 130, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc((dest.x + 0.5) * TILE_SIZE, (dest.y + 0.5) * TILE_SIZE, 10 + Math.sin(time * 8) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 鼠标悬停可交互格微光框
    if (this.hoverCell) {
      const { x, y } = this.hoverCell;
      if (x >= 0 && y >= 0 && x < dungeon.size && y < dungeon.size && dungeon.fog[y][x] !== FOG.UNEXPLORED) {
        if (dungeon.tiles[y][x] === TILE.FLOOR || dungeon.tiles[y][x] === TILE.SECRET_WALL) {
          ctx.strokeStyle = dungeon.tiles[y][x] === TILE.SECRET_WALL
            ? 'rgba(105, 240, 255, 0.75)'
            : 'rgba(246, 224, 160, 0.35)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x * TILE_SIZE + 3, y * TILE_SIZE + 3, TILE_SIZE - 6, TILE_SIZE - 6);
        }
      }
    }

    // 3. 按 Y 轴深度逐行绘制墙体、互动件、怪物与主角（保证 2.5D 遮挡关系正确！）
    const heroRow = Math.round(state.heroRender.y);

    for (let y = 0; y < dungeon.size; y++) {
      // 该行墙体
      for (let x = 0; x < dungeon.size; x++) {
        const fogState = dungeon.fog[y][x];
        if (fogState === FOG.UNEXPLORED) continue;
        const tile = dungeon.tiles[y][x];
        if (tile === TILE.WALL || tile === TILE.SECRET_WALL) {
          const southIsFloor = y + 1 < dungeon.size && dungeon.tiles[y + 1][x] === TILE.FLOOR;
          this.sprites.drawWall(ctx, x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, southIsFloor, tile === TILE.SECRET_WALL, time);
        }
      }

      // 该行地面互动件
      for (let x = 0; x < dungeon.size; x++) {
        if (dungeon.fog[y][x] === FOG.UNEXPLORED) continue;
        const prop = dungeon.props.get(keyOf(x, y));
        if (prop) {
          this.sprites.drawProp(ctx, prop, x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, time);
        }
      }

      // 该行可见怪物（迷雾 EXPLORED 状态下按 GDD 隐藏怪物！）
      for (const m of dungeon.monsters) {
        if (m.y !== y) continue;
        if (dungeon.fog[m.y][m.x] !== FOG.VISIBLE) continue;
        const mx = (m.x + 0.5) * TILE_SIZE;
        const my = (m.y + 0.68) * TILE_SIZE;
        this.sprites.drawMonster(ctx, m, mx, my, time);

        // 怪物微缩血条与名称标签
        this._drawMonsterTag(ctx, m, mx, my - (m.isBoss ? 68 : 48));
      }

      // 主角在对应行绘制
      if (y === heroRow) {
        const hx = (state.heroRender.x + 0.5) * TILE_SIZE;
        const hy = (state.heroRender.y + 0.72) * TILE_SIZE;
        this.sprites.drawHero(ctx, hx, hy, {
          facing: state.heroFacing,
          isMoving: state.isMoving,
          walkPhase: state.walkAnimTimer,
          time,
          flash: state.hitFlashTimer > 0,
          attacking: state.attackAnimTimer > 0,
          greed: state.player.greed
        });
      }
    }

    // 4. 战争迷雾压暗层：EXPLORED 压暗 60%（严格按 GDD 3.3）
    for (let y = 0; y < dungeon.size; y++) {
      for (let x = 0; x < dungeon.size; x++) {
        const f = dungeon.fog[y][x];
        if (f === FOG.EXPLORED) {
          ctx.fillStyle = 'rgba(7, 6, 11, 0.60)';
          ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        } else if (f === FOG.UNEXPLORED) {
          ctx.fillStyle = '#09070b';
          ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        }
      }
    }

    // 5. 粒子（扬尘、火星、碎墙碎罐）
    for (const p of state.particles) {
      const k = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = k;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.5 + 0.5 * k), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 6. 飘字伤害/拾取提示
    for (const ft of state.floatingTexts) {
      const k = Math.max(0, ft.life / ft.maxLife);
      const px = (ft.x + 0.5) * TILE_SIZE;
      const py = (ft.y + 0.3) * TILE_SIZE - (1 - k) * 28;
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 1.4);
      ctx.font = `bold ${ft.size}px "Microsoft YaHei", serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#120d0e';
      ctx.strokeText(ft.text, px, py);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, px, py);
      ctx.restore();
    }

    ctx.restore();

    // 7. 屏幕空间：火把暖色脉动光圈 + 贪婪值缩圈暗影 + 血红危机暗角（参考图氛围核心！）
    const heroScreenX = (state.heroRender.x + 0.5) * TILE_SIZE - this.camX + shakeX + state.heroFacing * 14;
    const heroScreenY = (state.heroRender.y + 0.48) * TILE_SIZE - this.camY + shakeY;
    this._drawTorchAndVignette(ctx, heroScreenX, heroScreenY, stats.torchScale, state.player.greed, state.player.hp / state.player.maxHp, time);
  }

  _drawMonsterTag(ctx, m, x, y) {
    const w = m.isBoss ? 56 : 38;
    const ratio = Math.max(0, m.hp / m.maxHp);
    ctx.fillStyle = 'rgba(12, 9, 14, 0.78)';
    ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 7);
    ctx.fillStyle = m.isBoss ? '#ff3b30' : '#c93b3b';
    ctx.fillRect(x - w / 2, y, w * ratio, 5);

    if (m.isBoss || m.isElite) {
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#120d0e';
      ctx.lineWidth = 3;
      ctx.strokeText(m.name, x, y - 4);
      ctx.fillStyle = m.isBoss ? '#ff7950' : '#ffd86b';
      ctx.fillText(m.name, x, y - 4);
    }
  }

  _drawTorchAndVignette(ctx, tx, ty, torchScale, greed, hpRatio, time) {
    const flicker = Math.sin(time * 7.2) * 8 + Math.cos(time * 14.5) * 3.5;
    const baseRadius = Math.min(this.width, this.height) * 0.54;
    const radius = baseRadius * torchScale + flicker;

    // 暖橘火把光晕
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const warm = ctx.createRadialGradient(tx, ty, 6, tx, ty, radius * 0.72);
    warm.addColorStop(0, 'rgba(255, 198, 96, 0.34)');
    warm.addColorStop(0.38, 'rgba(255, 128, 40, 0.14)');
    warm.addColorStop(1, 'rgba(255, 90, 20, 0)');
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.restore();

    // 视野外压暗
    const dark = ctx.createRadialGradient(tx, ty, radius * 0.34, tx, ty, radius * 1.18);
    dark.addColorStop(0, 'rgba(8, 6, 12, 0)');
    dark.addColorStop(0.7, `rgba(9, 7, 13, ${0.38 + (greed / 100) * 0.25})`);
    dark.addColorStop(1, `rgba(6, 4, 10, ${0.76 + (greed / 100) * 0.18})`);
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, this.width, this.height);

    // 高贪婪值或低血量触发血红脉动暗角（参考图边缘那种压迫感！）
    const danger = Math.max(greed / 100, hpRatio < 0.35 ? (0.35 - hpRatio) * 2.5 : 0);
    if (danger > 0.04) {
      const pulse = 0.5 + 0.5 * Math.sin(time * (2.6 + danger * 4.5));
      const a = Math.min(0.65, danger * (0.24 + pulse * 0.28));
      const vig = ctx.createRadialGradient(
        this.width * 0.5, this.height * 0.5, Math.min(this.width, this.height) * 0.28,
        this.width * 0.5, this.height * 0.5, Math.max(this.width, this.height) * 0.72
      );
      vig.addColorStop(0, 'rgba(130, 0, 18, 0)');
      vig.addColorStop(0.68, `rgba(110, 6, 20, ${a * 0.4})`);
      vig.addColorStop(1, `rgba(150, 8, 22, ${a})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, this.width, this.height);
    }
  }
}
