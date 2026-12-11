// 图集加载器 + 《贪婪洞窟 / 饥荒》哥特手绘矢量降级渲染引擎
// 当 assets/tileset.png, entities.png, icons.png 就位时自动无缝切换为真实贴图

export class SpriteManager {
  constructor() {
    this.atlas = null;
    this.images = {
      tileset: null,
      hero: null,
      monsters: null,
      entities: null,
      icons: null
    };
    this.ready = {
      tileset: false,
      hero: false,
      monsters: false,
      entities: false,
      icons: false
    };

    // 复用离屏画布，为每个纸片人实时生成《贪婪洞窟》同款白色剪纸贴纸描边
    this.stickerSrc = document.createElement('canvas');
    this.stickerSrc.width = 128;
    this.stickerSrc.height = 128;
    this.stickerSrcCtx = this.stickerSrc.getContext('2d');

    this.stickerMask = document.createElement('canvas');
    this.stickerMask.width = 128;
    this.stickerMask.height = 128;
    this.stickerMaskCtx = this.stickerMask.getContext('2d');

    this.boilTick = 0;
  }

  async init() {
    try {
      const res = await fetch('assets/atlas.json');
      if (res.ok) {
        this.atlas = await res.json();
        await Promise.all([
          this._loadSheet('tileset'),
          this._loadSheet('hero'),
          this._loadSheet('monsters'),
          this._loadSheet('entities'),
          this._loadSheet('icons')
        ]);
      }
    } catch {
      // 无外部图集或 file:// 协议时静默使用矢量降级
    }
  }

  _loadSheet(name) {
    return new Promise(resolve => {
      const cfg = this.atlas?.sheets?.[name];
      if (!cfg?.src) return resolve();
      const img = new Image();
      img.onload = () => {
        this.images[name] = img;
        this.ready[name] = true;
        resolve();
      };
      img.onerror = () => resolve();
      img.src = cfg.src;
    });
  }

  setBoilTick(tick) {
    this.boilTick = tick;
  }

  _hash(n) {
    const x = Math.sin(n * 127.1 + this.boilTick * 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  _j(seed, amp = 0.7) {
    return (this._hash(seed) - 0.5) * 2 * amp;
  }

  _poly(ctx, pts, fill, stroke = '#15100e', lw = 2.2, seed = 1, jitter = 0.5) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const x = pts[i][0] + (jitter ? this._j(seed + i * 3.1, jitter) : 0);
      const y = pts[i][1] + (jitter ? this._j(seed + i * 3.1 + 1.3, jitter) : 0);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  // ==================== 地形绘制（Sheet A） ====================

  drawFloor(ctx, x, y, size, variant = 0.5, smudge = 0) {
    if (this.ready.tileset) {
      const frameKey = variant > 0.5 ? 'floor_a' : 'floor_b';
      if (this._drawAtlasTile(ctx, frameKey, x, y, size)) return;
    }

    // 《贪婪洞窟》标志性青灰冷色调石板地砖
    const base = variant > 0.5 ? '#354d52' : '#2f454a';
    ctx.fillStyle = base;
    ctx.fillRect(x, y, size, size);

    // 微妙斜菱形石板拼接线与暗角
    ctx.strokeStyle = 'rgba(18, 28, 32, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x + 0.7, y + 0.7, size - 1.4, size - 1.4);

    // 地砖内浅色石纹微光
    ctx.strokeStyle = 'rgba(130, 165, 170, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 3, y + size - 3);
    ctx.lineTo(x + 3, y + 3);
    ctx.lineTo(x + size - 3, y + 3);
    ctx.stroke();

    // 细碎石纹刻痕
    if (variant > 0.74) {
      ctx.strokeStyle = 'rgba(15, 22, 26, 0.42)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x + size * 0.22, y + size * 0.28);
      ctx.lineTo(x + size * 0.36, y + size * 0.46);
      ctx.lineTo(x + size * 0.29, y + size * 0.62);
      ctx.stroke();
    }

    // 参考图同款手绘深墨旋涡污渍
    if (smudge > 0.01) {
      ctx.save();
      ctx.translate(x + size * 0.5, y + size * 0.5);
      ctx.strokeStyle = 'rgba(14, 11, 18, 0.55)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        const r = size * (0.14 + i * 0.08);
        ctx.arc((smudge - 0.5) * 8, (i - 1.5) * 3, r, 0.3 + i, 2.5 + i);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 2.5D 暖黄砂岩叠砖墙（带南向立面柱体，还原参考图立体感！）
  drawWall(ctx, x, y, size, southIsFloor = false, isSecret = false, time = 0) {
    if (this.ready.tileset && !isSecret) {
      if (this._drawAtlasTile(ctx, 'wall', x, y, size)) return;
    }

    const s = size;
    const faceH = southIsFloor ? s * 0.36 : 0;
    const topH = s - faceH;

    // 顶部暖砂岩砌块
    ctx.fillStyle = '#9e8558';
    ctx.fillRect(x, y, s, topH);

    // 顶部石块分缝（交错砌筑）
    ctx.fillStyle = '#ae9565';
    ctx.fillRect(x + 2, y + 2, s * 0.48 - 3, topH * 0.52 - 3);
    ctx.fillStyle = '#957c50';
    ctx.fillRect(x + s * 0.5, y + 2, s * 0.5 - 2, topH * 0.52 - 3);
    ctx.fillStyle = '#a48a5b';
    ctx.fillRect(x + 2, y + topH * 0.52, s - 4, topH * 0.48 - 2);

    // 顶部暗缝与手绘厚黑墨描边
    ctx.strokeStyle = '#1b140f';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, s - 2, topH - 2);
    ctx.beginPath();
    ctx.moveTo(x + 1, y + topH * 0.52);
    ctx.lineTo(x + s - 1, y + topH * 0.52);
    ctx.moveTo(x + s * 0.5, y + 1);
    ctx.lineTo(x + s * 0.5, y + topH * 0.52);
    ctx.stroke();

    // 顶部高光倒角
    ctx.strokeStyle = 'rgba(248, 228, 178, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + 3, y + 3);
    ctx.lineTo(x + s - 3, y + 3);
    ctx.stroke();

    // 若南侧是地板，绘出 2.5D 立面砂岩雕柱与阴影压边（核心立体感来源！）
    if (southIsFloor) {
      const fy = y + topH;
      const grad = ctx.createLinearGradient(0, fy, 0, fy + faceH);
      grad.addColorStop(0, '#7c6540');
      grad.addColorStop(1, '#58452a');
      ctx.fillStyle = grad;
      ctx.fillRect(x, fy, s, faceH);

      // 左右两侧凸起柱脚（参考图标志性样式）
      ctx.fillStyle = '#90774c';
      ctx.fillRect(x + 2, fy + 1, s * 0.22, faceH - 2);
      ctx.fillRect(x + s * 0.76, fy + 1, s * 0.22, faceH - 2);

      // 中间拱凹阴影
      ctx.fillStyle = '#483721';
      ctx.fillRect(x + s * 0.28, fy + 3, s * 0.44, faceH - 6);

      // 粗墨轮廓
      ctx.strokeStyle = '#17110d';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, fy, s - 2, faceH - 1);

      // 墙根落在地砖上的投影
      ctx.fillStyle = 'rgba(8, 10, 14, 0.38)';
      ctx.fillRect(x, y + s, s, 6);
    }

    // 微光密室墙：墙面镶嵌微光蓝金秘石 + 星光粒子（参考图正下方石墙那颗发光蓝宝石！）
    if (isSecret) {
      const pulse = 0.55 + 0.45 * Math.sin(time * 4.5);
      const gx = x + s * 0.5;
      const gy = southIsFloor ? y + topH + faceH * 0.5 : y + s * 0.5;

      // 柔和青金微光晕
      const rad = ctx.createRadialGradient(gx, gy, 2, gx, gy, s * 0.42);
      rad.addColorStop(0, `rgba(110, 240, 255, ${0.42 * pulse})`);
      rad.addColorStop(0.6, `rgba(255, 224, 130, ${0.18 * pulse})`);
      rad.addColorStop(1, 'rgba(110, 240, 255, 0)');
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(gx, gy, s * 0.42, 0, Math.PI * 2);
      ctx.fill();

      // 镶嵌秘石
      this._poly(ctx, [
        [gx, gy - 7], [gx + 7, gy], [gx, gy + 7], [gx - 7, gy]
      ], '#4ad9e8', '#15100e', 1.8, 90, 0);
      ctx.fillStyle = '#dffbff';
      ctx.beginPath();
      ctx.arc(gx - 1.5, gy - 1.5, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // 闪烁星光十字
      ctx.strokeStyle = `rgba(255, 245, 190, ${0.75 * pulse})`;
      ctx.lineWidth = 1.4;
      const spX = gx + Math.cos(time * 2.2) * 14;
      const spY = gy - 10 + Math.sin(time * 3.1) * 6;
      ctx.beginPath();
      ctx.moveTo(spX - 4, spY); ctx.lineTo(spX + 4, spY);
      ctx.moveTo(spX, spY - 4); ctx.lineTo(spX, spY + 4);
      ctx.stroke();
    }
  }

  // ==================== 互动件绘制 ====================

  drawProp(ctx, prop, x, y, size, time = 0) {
    const cx = x + size * 0.5;
    const cy = y + size * 0.5;

    switch (prop.type) {
      case 'stairs':
        this._drawStairs(ctx, x, y, size, time);
        break;
      case 'chest':
        this._drawChest(ctx, cx, cy, size, false, prop.opened, time);
        break;
      case 'gold_chest':
        this._drawChest(ctx, cx, cy, size, true, prop.opened, time);
        break;
      case 'alchemy':
        this._drawAlchemy(ctx, cx, cy, size, prop.used, time);
        break;
      case 'pot':
        this._drawPot(ctx, cx, cy, size, prop.broken, prop.dropScroll, time);
        break;
      case 'trap':
        this._drawTrap(ctx, cx, cy, size, prop.triggered);
        break;
    }
  }

  _drawStairs(ctx, x, y, s, time) {
    // 向下幽暗石阶
    this._poly(ctx, [
      [x + 8, y + 8], [x + s - 8, y + 8],
      [x + s - 8, y + s - 8], [x + 8, y + s - 8]
    ], '#120e15', '#17110d', 2.4, 11, 0);

    for (let i = 0; i < 4; i++) {
      const inset = 10 + i * 4.5;
      const stepY = y + 11 + i * 10;
      const shade = ['#8d754c', '#745e3b', '#57462c', '#382c1d'][i];
      ctx.fillStyle = shade;
      ctx.fillRect(x + inset, stepY, s - inset * 2, 8);
      ctx.strokeStyle = '#15100d';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x + inset, stepY, s - inset * 2, 8);
    }

    // 轻微跳动的下行金色箭头提示
    const bob = Math.sin(time * 4) * 2.5;
    ctx.fillStyle = '#ffd452';
    ctx.strokeStyle = '#15100d';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + s * 0.5, y + s - 10 + bob);
    ctx.lineTo(x + s * 0.5 - 7, y + s - 20 + bob);
    ctx.lineTo(x + s * 0.5 + 7, y + s - 20 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  _drawChest(ctx, cx, cy, s, isGold, opened, time) {
    // 阴影
    ctx.fillStyle = 'rgba(8, 6, 12, 0.5)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 16, 20, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // 金箱专属微光
    if (isGold && !opened) {
      const p = 0.5 + 0.5 * Math.sin(time * 4.2);
      const rad = ctx.createRadialGradient(cx, cy, 3, cx, cy, s * 0.55);
      rad.addColorStop(0, `rgba(255, 215, 70, ${0.32 + p * 0.16})`);
      rad.addColorStop(1, 'rgba(255, 215, 70, 0)');
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    const bodyCol = isGold ? '#d49a28' : '#6c4932';
    const lidCol = isGold ? '#f0be46' : '#855b3e';
    const trimCol = isGold ? '#fff0a8' : '#43464f';

    // 箱体
    this._poly(ctx, [
      [cx - 17, cy - 2], [cx + 17, cy - 2],
      [cx + 15, cy + 15], [cx - 15, cy + 15]
    ], bodyCol, '#140e0c', 2.2, 21, 0.4);

    if (opened) {
      // 打开的黑洞与翻盖
      ctx.fillStyle = '#1b1416';
      ctx.fillRect(cx - 14, cy - 4, 28, 7);
      this._poly(ctx, [
        [cx - 17, cy - 16], [cx + 17, cy - 16],
        [cx + 15, cy - 4], [cx - 15, cy - 4]
      ], lidCol, '#140e0c', 2.1, 24, 0.4);
    } else {
      // 闭合弧形盖子
      this._poly(ctx, [
        [cx - 18, cy - 2], [cx - 15, cy - 14],
        [cx + 15, cy - 14], [cx + 18, cy - 2]
      ], lidCol, '#140e0c', 2.2, 26, 0.4);
      // 金属包边与锁扣
      ctx.fillStyle = trimCol;
      ctx.fillRect(cx - 12, cy - 13, 4, 27);
      ctx.fillRect(cx + 8, cy - 13, 4, 27);
      this._poly(ctx, [
        [cx - 4, cy - 5], [cx + 4, cy - 5], [cx + 3, cy + 4], [cx - 3, cy + 4]
      ], isGold ? '#fff2b0' : '#d8b048', '#140e0c', 1.6, 29, 0);
    }
  }

  // 参考图主角右上方那个发光青蓝色点金秘坛！
  _drawAlchemy(ctx, cx, cy, s, used, time) {
    ctx.fillStyle = 'rgba(8, 6, 12, 0.52)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 15, 22, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // 发光秘光
    if (!used) {
      const p = 0.65 + 0.35 * Math.sin(time * 3.8);
      const rad = ctx.createRadialGradient(cx, cy - 2, 4, cx, cy - 2, s * 0.56);
      rad.addColorStop(0, `rgba(92, 232, 255, ${0.42 * p})`);
      rad.addColorStop(0.6, `rgba(255, 208, 92, ${0.15 * p})`);
      rad.addColorStop(1, 'rgba(92, 232, 255, 0)');
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(cx, cy - 2, s * 0.56, 0, Math.PI * 2);
      ctx.fill();
    }

    // 八角金边石座
    this._poly(ctx, [
      [cx - 14, cy - 12], [cx + 14, cy - 12],
      [cx + 21, cy], [cx + 15, cy + 14],
      [cx - 15, cy + 14], [cx - 21, cy]
    ], used ? '#635948' : '#c9a64c', '#15100d', 2.3, 40, 0.45);

    // 秘坛内池
    ctx.fillStyle = used ? '#2a2d33' : '#3ad5f0';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, 13, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#15100d';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (!used) {
      ctx.fillStyle = '#c8fbff';
      ctx.beginPath();
      ctx.ellipse(cx - 2, cy - 3.5, 6.5, 3.5, -0.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawPot(ctx, cx, cy, s, broken, dropScroll, time) {
    if (broken) {
      // 碎陶片残渣
      this._poly(ctx, [[cx - 13, cy + 6], [cx - 3, cy + 3], [cx - 6, cy + 13]], '#7e5a40', '#16100d', 1.6, 51, 0);
      this._poly(ctx, [[cx + 2, cy + 5], [cx + 14, cy + 8], [cx + 8, cy + 14]], '#694933', '#16100d', 1.6, 52, 0);
      this._poly(ctx, [[cx - 4, cy + 10], [cx + 6, cy + 9], [cx + 1, cy + 15]], '#8c664a', '#16100d', 1.5, 53, 0);

      // 若打出了逃脱卷轴，短暂呈现参考图里那张悬浮发光小卷轴！
      if (dropScroll) {
        const bob = Math.sin(time * 5) * 3;
        const rad = ctx.createRadialGradient(cx, cy - 6 + bob, 2, cx, cy - 6 + bob, 24);
        rad.addColorStop(0, 'rgba(255, 224, 110, 0.65)');
        rad.addColorStop(1, 'rgba(255, 200, 60, 0)');
        ctx.fillStyle = rad;
        ctx.beginPath(); ctx.arc(cx, cy - 6 + bob, 24, 0, Math.PI * 2); ctx.fill();
        this._poly(ctx, [
          [cx - 8, cy - 14 + bob], [cx + 8, cy - 14 + bob],
          [cx + 6, cy + 2 + bob], [cx - 10, cy + 2 + bob]
        ], '#f2e0ae', '#19120e', 1.8, 56, 0);
      }
      return;
    }

    ctx.fillStyle = 'rgba(8, 6, 12, 0.45)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 14, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 神秘陶罐
    this._poly(ctx, [
      [cx - 8, cy - 13], [cx + 8, cy - 13],
      [cx + 6, cy - 7], [cx + 13, cy + 2],
      [cx + 10, cy + 13], [cx - 10, cy + 13],
      [cx - 13, cy + 2], [cx - 6, cy - 7]
    ], '#855f43', '#15100d', 2.2, 58, 0.5);
    // 罐口暗洞与裂纹
    ctx.fillStyle = '#231710';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 12, 6, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1a120e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - 2, cy - 4); ctx.lineTo(cx + 3, cy + 3); ctx.lineTo(cx, cy + 8);
    ctx.stroke();
  }

  _drawTrap(ctx, cx, cy, s, triggered) {
    // 地面铁栅陷阱
    this._poly(ctx, [
      [cx - 15, cy - 10], [cx + 15, cy - 10],
      [cx + 15, cy + 10], [cx - 15, cy + 10]
    ], '#20262a', '#111316', 1.8, 65, 0);

    const holes = [[-8, -4], [0, -4], [8, -4], [-8, 4], [0, 4], [8, 4]];
    for (const [hx, hy] of holes) {
      ctx.fillStyle = '#0c0e11';
      ctx.beginPath();
      ctx.arc(cx + hx, cy + hy, 2.6, 0, Math.PI * 2);
      ctx.fill();
      if (triggered) {
        // 弹出的血迹钢刺
        this._poly(ctx, [
          [cx + hx - 2.6, cy + hy + 1],
          [cx + hx, cy + hy - 11],
          [cx + hx + 2.6, cy + hy + 1]
        ], '#a8b0b8', '#141013', 1.4, 68, 0);
        ctx.fillStyle = '#b92632';
        ctx.beginPath();
        ctx.moveTo(cx + hx - 1.3, cy + hy - 5);
        ctx.lineTo(cx + hx, cy + hy - 11);
        ctx.lineTo(cx + hx + 1.3, cy + hy - 5);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // ==================== 纸片人白边贴纸渲染管线（Sheet B） ====================

  _renderWithStickerRim(ctx, cx, cy, drawLocalFn, rimColor = '#efe7d6', scaleX = 1, scaleY = 1, rot = 0, flash = false) {
    const sc = this.stickerSrcCtx;
    const mc = this.stickerMaskCtx;
    const W = 128, H = 128;

    sc.clearRect(0, 0, W, H);
    sc.save();
    sc.translate(W * 0.5, H * 0.78);
    drawLocalFn(sc);
    sc.restore();

    // 生成实色白色剪纸外轮廓遮罩
    mc.clearRect(0, 0, W, H);
    mc.globalCompositeOperation = 'source-over';
    mc.drawImage(this.stickerSrc, 0, 0);
    mc.globalCompositeOperation = 'source-in';
    mc.fillStyle = flash ? '#ffffff' : rimColor;
    mc.fillRect(0, 0, W, H);
    mc.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(scaleX, scaleY);

    // 8 方向轻微外扩绘出《贪婪洞窟》同款干脆白边剪纸贴纸感！
    const r = 2.1;
    const offsets = [
      [-r, 0], [r, 0], [0, -r], [0, r],
      [-r * 0.72, -r * 0.72], [r * 0.72, -r * 0.72],
      [-r * 0.72, r * 0.72], [r * 0.72, r * 0.72]
    ];
    for (const [ox, oy] of offsets) {
      ctx.drawImage(this.stickerMask, -W * 0.5 + ox, -H * 0.78 + oy);
    }

    if (flash) {
      ctx.drawImage(this.stickerMask, -W * 0.5, -H * 0.78);
    } else {
      ctx.drawImage(this.stickerSrc, -W * 0.5, -H * 0.78);
    }
    ctx.restore();
  }

  // 主角纸片人（1:1 伯顿大头比例 + 白边剪纸 + 实时手持火把与短剑 + 走动弹跳摇摆）
  drawHero(ctx, cx, cy, opts = {}) {
    const {
      facing = 1,
      isMoving = false,
      walkPhase = 0,
      time = 0,
      flash = false,
      attacking = false,
      greed = 0,
      hasHelm = true
    } = opts;

    // 脚底投影
    const bounce = isMoving ? Math.abs(Math.sin(walkPhase)) : 0;
    ctx.fillStyle = 'rgba(8, 6, 12, 0.55)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, 17 - bounce * 3, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // GDD 3.2: 移动时 scaleY 0.9~1.1 弹性缩放 + ±5° 倾斜摇摆
    const scaleY = isMoving ? 0.92 + bounce * 0.16 : 1 + Math.sin(time * 2.8) * 0.025;
    const scaleX = (1 / Math.sqrt(scaleY)) * facing;
    const tilt = isMoving ? Math.sin(walkPhase) * 0.088 : Math.sin(time * 2.2) * 0.02;
    const bobY = isMoving ? -bounce * 6.5 : Math.sin(time * 2.8) * 1.4;
    const stride = isMoving ? Math.sin(walkPhase) : 0;

    // 优先使用真实透明底主角精灵表 (assets/hero_sheet.png: 0=待机, 1=迈步, 2=重斩, 3=受击)
    if (this.ready.hero) {
      let frameIdx = 0;
      if (flash) frameIdx = 3;
      else if (attacking) frameIdx = 2;
      else if (isMoving) frameIdx = Math.floor(walkPhase / Math.PI) % 2;
      this._drawHeroSheetFrame(ctx, frameIdx, cx, cy + bobY, scaleX, scaleY, tilt, flash);
      return;
    }

    if (this.ready.entities) {
      this._drawAtlasEntity(ctx, 'player', isMoving ? (Math.floor(walkPhase / 2) % 2) : 0, cx, cy + bobY, scaleX, scaleY, tilt);
      return;
    }

    this._renderWithStickerRim(ctx, cx, cy + bobY, sc => {
      // 1. 暗红破围巾尾
      const sw = Math.sin(time * (isMoving ? 10 : 3.2)) * (isMoving ? 4 : 1.5);
      this._poly(sc, [
        [-6, -24], [-18, -21 + sw], [-22, -14 + sw], [-11, -17]
      ], '#73232c', '#140e0e', 2.0, 101, 0.4);

      // 2. 细短小腿（交替迈步）
      const l1 = stride * 5;
      const l2 = -stride * 5;
      // 后腿
      this._poly(sc, [[-4 + l2 * 0.3, -14], [0 + l2 * 0.3, -14], [1 + l2, -1], [-4 + l2, -1]], '#2b2229', '#120d0e', 1.8, 105, 0.2);
      this._poly(sc, [[-5 + l2, -3], [4 + l2, -2], [6 + l2, 1], [-5 + l2, 1]], '#4a3225', '#120d0e', 1.8, 106, 0.2);
      // 前腿
      this._poly(sc, [[1 + l1 * 0.3, -14], [5 + l1 * 0.3, -14], [6 + l1, -1], [1 + l1, -1]], '#382c36', '#120d0e', 1.8, 108, 0.2);
      this._poly(sc, [[0 + l1, -3], [9 + l1, -2], [11 + l1, 1], [0 + l1, 1]], '#5c3f2e', '#120d0e', 1.8, 109, 0.2);

      // 3. 探险皮甲小躯干
      this._poly(sc, [
        [-9, -27], [9, -27], [11, -12], [5, -14], [0, -11], [-6, -14], [-11, -12]
      ], '#3f323b', '#120d0e', 2.2, 112, 0.35);
      // 斜挎皮带与金扣
      sc.strokeStyle = '#6c4932';
      sc.lineWidth = 3;
      sc.beginPath(); sc.moveTo(-7, -25); sc.lineTo(7, -14); sc.stroke();
      sc.fillStyle = '#e5b842';
      sc.fillRect(-1, -21, 4, 4);

      // 4. 后手短剑
      sc.save();
      sc.translate(-10, -21);
      sc.rotate(attacking ? -1.4 : -0.35 - stride * 0.25);
      this._poly(sc, [[-1.5, -2], [1.5, -2], [1.5, 8], [-1.5, 8]], '#523424', '#120d0e', 1.5, 115, 0);
      this._poly(sc, [[-6, -3], [6, -3], [5, -6], [-5, -6]], '#c99b3a', '#120d0e', 1.5, 116, 0);
      this._poly(sc, [[-3, -6], [3, -6], [3.5, -21], [0, -27], [-3.5, -20]], '#b4bcc6', '#120d0e', 1.8, 117, 0.2);
      sc.restore();

      // 5. 1:1 大头（参考图厌世伯顿脸！）
      sc.save();
      sc.translate(0, -34);
      // 苍白脸庞
      this._poly(sc, [
        [-13, -12], [13, -12], [14, 1], [6, 9], [-6, 9], [-14, 1]
      ], '#e5d8c2', '#120d0e', 2.3, 120, 0.35);

      // 疲惫黑眼圈 + 标志性厌世半眯伯顿眼
      sc.fillStyle = 'rgba(72, 56, 70, 0.38)';
      sc.beginPath(); sc.ellipse(-4, -1, 5.2, 4, 0, 0, Math.PI * 2); sc.fill();
      sc.beginPath(); sc.ellipse(6.5, -1, 4.8, 3.8, 0, 0, Math.PI * 2); sc.fill();

      const eyeFill = greed > 60 ? '#fff0b8' : '#faf6ec';
      sc.fillStyle = eyeFill;
      sc.strokeStyle = '#120d0e';
      sc.lineWidth = 1.8;
      // 左眼
      sc.beginPath(); sc.ellipse(-4, -2, 4.4, 4.2, 0, 0, Math.PI * 2); sc.fill(); sc.stroke();
      // 右眼
      sc.beginPath(); sc.ellipse(6.5, -2, 3.9, 3.8, 0, 0, Math.PI * 2); sc.fill(); sc.stroke();
      // 瞳孔
      sc.fillStyle = greed > 70 ? '#d96b00' : '#120d0e';
      sc.beginPath(); sc.arc(-3, -1.5, 1.5, 0, Math.PI * 2); sc.fill();
      sc.beginPath(); sc.arc(7.3, -1.5, 1.4, 0, Math.PI * 2); sc.fill();
      // 厌世平眼皮
      sc.strokeStyle = '#120d0e';
      sc.lineWidth = 2;
      sc.beginPath();
      sc.moveTo(-8.5, -4.5); sc.lineTo(0.5, -3.8);
      sc.moveTo(2.5, -3.8); sc.lineTo(10.8, -4.5);
      sc.stroke();
      // 微微下撇小嘴
      sc.beginPath();
      sc.moveTo(-2, 5.2); sc.quadraticCurveTo(1.5, 3.6, 5, 5.2);
      sc.stroke();

      // 探险铁盔/月牙兜帽（呼应两张参考图的铁盔+弯月感！）
      if (hasHelm) {
        this._poly(sc, [
          [-16, -6], [-15, -17], [-6, -24], [6, -24], [15, -17], [17, -6],
          [8, -9], [-8, -9]
        ], '#43464f', '#120d0e', 2.3, 125, 0.35);
        // 盔顶竖棱与细金饰
        sc.strokeStyle = '#120d0e';
        sc.lineWidth = 1.6;
        sc.beginPath();
        sc.moveTo(0, -24); sc.lineTo(0, -9);
        sc.moveTo(-9, -20); sc.lineTo(-9, -9);
        sc.moveTo(9, -20); sc.lineTo(9, -9);
        sc.stroke();
        // 盔顶小弯月/尖饰
        this._poly(sc, [[-3, -24], [0, -30], [3, -24]], '#d8b45c', '#120d0e', 1.5, 128, 0);
      }
      sc.restore();

      // 6. 前手持燃烧火把
      sc.save();
      sc.translate(12, -21);
      sc.rotate(0.18 + stride * 0.14);
      // 木柄
      this._poly(sc, [[-2, 7], [2, 7], [2.5, -10], [-2.5, -10]], '#5c3a23', '#120d0e', 1.8, 132, 0.2);
      // 铁火盆
      this._poly(sc, [[-4.5, -9], [4.5, -9], [5.5, -15], [-5.5, -15]], '#2d2a33', '#120d0e', 1.6, 134, 0);
      // 跳动火苗
      const fl = Math.sin(time * 20) * 1.8;
      this._poly(sc, [
        [-5, -14], [-6, -22], [fl * 0.4, -31 - fl], [6, -22], [5, -14]
      ], '#ff6b1f', '#1a0c0a', 1.5, 136, 0.5);
      this._poly(sc, [
        [-3, -15], [fl * 0.2, -25 - fl * 0.5], [3, -15]
      ], '#ffe680', null, 0, 138, 0.2);
      sc.restore();
    }, '#f3ead6', scaleX, scaleY, tilt, flash);
  }

  // 各类哥特纸片人怪物（全带白边剪纸轮廓 + 待机呼吸弹跳）
  drawMonster(ctx, monster, cx, cy, time = 0) {
    const phase = time * 3.4 + (monster.bobOffset || 0);
    const bob = Math.sin(phase) * 2.5;
    const scaleY = 1 + Math.sin(phase) * 0.045;
    const scaleX = (1 / Math.sqrt(scaleY)) * (monster.facing || 1) * (monster.isBoss ? 1.25 : 1);

    // 投影
    ctx.fillStyle = 'rgba(8, 6, 12, 0.52)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, monster.isBoss ? 24 : 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // 优先使用 6 只透明底哥特手绘怪物精灵表 (assets/monsters_sheet.png)
    if (this.ready.monsters) {
      const mCfg = this.atlas?.sheets?.monsters;
      const frame = mCfg?.frames?.[monster.spriteKey];
      if (frame) {
        const cw = mCfg.cellWidth || 256;
        const ch = mCfg.cellHeight || 256;
        const drawSize = monster.isBoss ? 104 : 74;
        const hoverExtra = monster.spriteKey === 'bat' || monster.spriteKey === 'reaper' ? Math.sin(phase * 1.4) * 3.5 : 0;
        ctx.save();
        ctx.translate(cx, cy + bob + hoverExtra + 4);
        ctx.scale(scaleX / (monster.isBoss ? 1.25 : 1), scaleY);
        ctx.drawImage(
          this.images.monsters,
          frame.col * cw, frame.row * ch, cw, ch,
          -drawSize * 0.5, -drawSize + 8, drawSize, drawSize
        );
        ctx.restore();
        return;
      }
    }

    if (this.ready.entities) {
      this._drawAtlasEntity(ctx, monster.spriteKey, Math.floor(time * 2) % 2, cx, cy + bob, scaleX, scaleY, 0);
      return;
    }

    this._renderWithStickerRim(ctx, cx, cy + bob, sc => {
      switch (monster.spriteKey) {
        case 'slime':
          this._drawSlime(sc, time);
          break;
        case 'bat':
          this._drawBat(sc, time);
          break;
        case 'skeleton':
          this._drawSkeleton(sc);
          break;
        case 'spider':
          this._drawSpider(sc, time);
          break;
        case 'reaper':
          this._drawReaper(sc, time);
          break;
        case 'boss_warden':
          this._drawBossWarden(sc, time);
          break;
        default:
          this._drawSlime(sc, time);
      }
    }, monster.isElite || monster.isBoss ? '#ffd98a' : '#efe7d6', scaleX, scaleY * (monster.isBoss ? 1.25 : 1), 0, false);
  }

  _drawSlime(sc, time) {
    const w = Math.sin(time * 5) * 2;
    this._poly(sc, [
      [-17 - w, 0], [-18, -12], [-10, -26], [0, -30], [12, -24], [18, -11], [16 + w, 0]
    ], '#5f7d43', '#130e0f', 2.4, 201, 0.6);
    // 内部漂浮小骨头与气泡
    sc.fillStyle = '#85a85f';
    sc.beginPath(); sc.arc(-5, -18, 4, 0, Math.PI * 2); sc.fill();
    // 伯顿诡异大小眼
    sc.fillStyle = '#f5f0dc'; sc.strokeStyle = '#130e0f'; sc.lineWidth = 1.8;
    sc.beginPath(); sc.arc(-5, -13, 5, 0, Math.PI * 2); sc.fill(); sc.stroke();
    sc.beginPath(); sc.arc(6, -12, 3.8, 0, Math.PI * 2); sc.fill(); sc.stroke();
    sc.fillStyle = '#130e0f';
    sc.beginPath(); sc.arc(-4.5, -13, 1.7, 0, Math.PI * 2); sc.fill();
    sc.beginPath(); sc.arc(6.5, -12, 1.4, 0, Math.PI * 2); sc.fill();
    // 缝合锯齿嘴
    sc.beginPath(); sc.moveTo(-6, -5); sc.lineTo(-2, -3); sc.lineTo(2, -6); sc.lineTo(7, -4); sc.stroke();
  }

  _drawBat(sc, time) {
    const flap = Math.sin(time * 11) * 9;
    // 左翼与右翼
    this._poly(sc, [[-4, -22], [-26, -34 + flap], [-22, -16 + flap * 0.5], [-14, -20], [-6, -14]], '#4d3a59', '#120d11', 2.1, 210, 0.4);
    this._poly(sc, [[4, -22], [26, -34 + flap], [22, -16 + flap * 0.5], [14, -20], [6, -14]], '#4d3a59', '#120d11', 2.1, 215, 0.4);
    // 毛球躯干与尖耳
    this._poly(sc, [[-9, -28], [-11, -39], [-3, -31], [3, -31], [11, -39], [9, -28], [10, -14], [0, -10], [-10, -14]], '#685075', '#120d11', 2.2, 220, 0.4);
    // 红亮圆眼与獠牙
    sc.fillStyle = '#ffcb47'; sc.strokeStyle = '#120d11'; sc.lineWidth = 1.6;
    sc.beginPath(); sc.arc(-4, -23, 3.2, 0, Math.PI * 2); sc.fill(); sc.stroke();
    sc.beginPath(); sc.arc(4, -23, 3.2, 0, Math.PI * 2); sc.fill(); sc.stroke();
    sc.fillStyle = '#fff';
    sc.fillRect(-3.5, -17, 2.2, 3.5);
    sc.fillRect(1.5, -17, 2.2, 3.5);
  }

  _drawSkeleton(sc) {
    // 细骨腿与肋骨躯干
    this._poly(sc, [[-6, -15], [-2, -15], [-3, 0], [-7, 0]], '#d6cbb5', '#130e0f', 1.8, 230, 0.2);
    this._poly(sc, [[2, -15], [6, -15], [7, 0], [3, 0]], '#d6cbb5', '#130e0f', 1.8, 231, 0.2);
    this._poly(sc, [[-9, -29], [9, -29], [7, -14], [-7, -14]], '#383033', '#130e0f', 2.1, 232, 0.3);
    // 破盾牌
    this._poly(sc, [[8, -28], [20, -26], [19, -11], [13, -6], [7, -13]], '#6a533c', '#130e0f', 2.1, 235, 0.3);
    // 大骷髅头
    this._poly(sc, [[-12, -46], [12, -46], [13, -34], [7, -28], [-7, -28], [-13, -34]], '#e5dac3', '#130e0f', 2.3, 238, 0.4);
    sc.fillStyle = '#140e12';
    sc.beginPath(); sc.ellipse(-4.5, -38, 3.8, 4.4, 0, 0, Math.PI * 2); sc.fill();
    sc.beginPath(); sc.ellipse(4.5, -38, 3.4, 4.0, 0, 0, Math.PI * 2); sc.fill();
    sc.fillStyle = '#ff6b35';
    sc.beginPath(); sc.arc(-4.5, -38, 1.3, 0, Math.PI * 2); sc.fill();
    sc.beginPath(); sc.arc(4.5, -38, 1.3, 0, Math.PI * 2); sc.fill();
  }

  _drawSpider(sc, time) {
    const leg = Math.sin(time * 8) * 2.5;
    sc.strokeStyle = '#120d11';
    sc.lineWidth = 2.6;
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        sc.beginPath();
        sc.moveTo(dir * 7, -14 + i * 3);
        sc.lineTo(dir * 18, -21 + i * 6 + (i % 2 ? leg : -leg));
        sc.lineTo(dir * 23, -3 + i * 2);
        sc.stroke();
      }
    }
    this._poly(sc, [[-13, -24], [13, -24], [15, -10], [0, -5], [-15, -10]], '#3c2d45', '#120d11', 2.2, 245, 0.4);
    // 多颗毒绿复眼
    sc.fillStyle = '#8ef054';
    for (const [ex, ey, r] of [[-5, -15, 2.6], [5, -15, 2.6], [0, -17, 2.0], [-2, -12, 1.5], [2, -12, 1.5]]) {
      sc.beginPath(); sc.arc(ex, ey, r, 0, Math.PI * 2); sc.fill();
    }
  }

  _drawReaper(sc, time) {
    const fl = Math.sin(time * 5) * 3;
    this._poly(sc, [
      [-12, -38], [12, -38], [17, -6 + fl], [8, -11], [0, -3], [-8, -11], [-17, -6 - fl]
    ], '#291f2e', '#100b10', 2.4, 260, 0.5);
    // 兜帽暗面与发光猩红双眼
    this._poly(sc, [[-11, -48], [0, -56], [11, -48], [13, -35], [-13, -35]], '#382a40', '#100b10', 2.2, 264, 0.4);
    sc.fillStyle = '#0e090f';
    sc.beginPath(); sc.ellipse(0, -40, 8, 6, 0, 0, Math.PI * 2); sc.fill();
    sc.fillStyle = '#ff3b4d';
    sc.beginPath(); sc.arc(-3, -40, 1.8, 0, Math.PI * 2); sc.fill();
    sc.beginPath(); sc.arc(3, -40, 1.8, 0, Math.PI * 2); sc.fill();
    // 镰刀
    sc.strokeStyle = '#5c412c'; sc.lineWidth = 2.6;
    sc.beginPath(); sc.moveTo(12, -4); sc.lineTo(18, -46); sc.stroke();
    this._poly(sc, [[18, -46], [4, -44], [10, -38], [19, -41]], '#b6bec9', '#100b10', 1.8, 269, 0.2);
  }

  _drawBossWarden(sc, time) {
    // 第 10 层 Boss 【畸变看守者】
    const pulse = Math.sin(time * 4) * 2;
    // 巨型铠甲躯干与锁链披风
    this._poly(sc, [
      [-18, -42], [18, -42], [22, -10], [12, -2], [-12, -2], [-22, -10]
    ], '#4a262c', '#120b0d', 2.6, 280, 0.5);
    // 巨型带角铁笼头盔
    this._poly(sc, [
      [-15, -58], [-22, -68], [-11, -60], [11, -60], [22, -68], [15, -58],
      [15, -40], [-15, -40]
    ], '#352e38', '#120b0d', 2.6, 285, 0.5);
    // 猩红独眼裂缝
    sc.fillStyle = '#ff3b30';
    sc.beginPath(); sc.ellipse(0, -49, 7, 3.2 + pulse * 0.3, 0, 0, Math.PI * 2); sc.fill();
    // 巨型铁锤
    sc.strokeStyle = '#473022'; sc.lineWidth = 4;
    sc.beginPath(); sc.moveTo(16, -24); sc.lineTo(25, -55); sc.stroke();
    this._poly(sc, [[15, -62], [35, -62], [35, -48], [15, -48]], '#6b6f78', '#120b0d', 2.2, 290, 0.3);
  }

  // ==================== 真实图集裁切（放图即生效） ====================

  _drawAtlasTile(ctx, frameKey, x, y, size) {
    const sheet = this.atlas?.sheets?.tileset;
    const frame = sheet?.frames?.[frameKey];
    const img = this.images.tileset;
    if (!sheet || !frame || !img) return false;
    ctx.drawImage(
      img,
      frame.col * sheet.cellWidth,
      frame.row * sheet.cellHeight,
      sheet.cellWidth,
      sheet.cellHeight,
      x, y, size, size
    );
    return true;
  }

  _drawHeroSheetFrame(ctx, frameIdx, cx, cy, scaleX, scaleY, rot, flash) {
    const sheet = this.atlas?.sheets?.hero;
    const img = this.images.hero;
    if (!sheet || !img) return;
    const cw = sheet.cellWidth || 256;
    const ch = sheet.cellHeight || 256;
    const drawW = 86;
    const drawH = 86;

    ctx.save();
    ctx.translate(cx, cy + 4);
    ctx.rotate(rot);
    ctx.scale(scaleX, scaleY);
    ctx.drawImage(img, frameIdx * cw, 0, cw, ch, -drawW * 0.5, -drawH + 6, drawW, drawH);
    if (flash) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.55;
      ctx.drawImage(img, frameIdx * cw, 0, cw, ch, -drawW * 0.5, -drawH + 6, drawW, drawH);
    }
    ctx.restore();
  }

  _drawAtlasEntity(ctx, key, frameIdx, cx, cy, scaleX, scaleY, rot) {
    const sheet = this.atlas?.sheets?.entities;
    const row = sheet?.rowsMap?.[key];
    const img = this.images.entities;
    if (!sheet || row === undefined || !img) return false;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(scaleX, scaleY);
    ctx.drawImage(
      img,
      frameIdx * sheet.cellWidth,
      row * sheet.cellHeight,
      sheet.cellWidth,
      sheet.cellHeight,
      -36, -64, 72, 72
    );
    ctx.restore();
    return true;
  }
}
