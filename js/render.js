'use strict';
// ── 그리기 ───────────────────────────────────────────────
const PAL = {
  grass: ['#3c5536', '#3f5939', '#3a5134', '#425c3b'],
  redsand: ['#6e3a2a', '#73402e', '#683626', '#7a4532'],
  water: '#24566e', waterHi: '#3a7593',
  steel: '#9aa8b1', steelDark: '#5c6870', casing: '#3b454b', casingEdge: '#20272b',
  brass: '#d9a441', copper: '#cf743c', red: '#e0574b', ok: '#7cc17f', warn: '#e9b949',
  belt: '#262b2e', beltEdge: '#59646b', beltMark: '#56626a',
};
const ST_COLOR = { work: '#7cc17f', idle: '#7f8a8f', nopower: '#e0574b', nofuel: '#e9963b', full: '#e9b949' };

let terrainCanvas = null, terrainSmall = null;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ G.seed;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// 지형은 한 번만 그려 둔다
function buildTerrain() {
  const c = document.createElement('canvas');
  c.width = G.W * TS; c.height = G.H * TS;
  const x2 = c.getContext('2d');
  for (let y = 0; y < G.H; y++) for (let x = 0; x < G.W; x++) {
    const i = idx(x, y), px = x * TS, py = y * TS, h = hash(x, y);
    const red = worldId() === 'red';
    if (G.terrain[i] === 1) {
      x2.fillStyle = PAL.water; x2.fillRect(px, py, TS, TS);
      continue;
    }
    if (G.terrain[i] === 2) {
      x2.fillStyle = red ? '#3a201a' : '#4a4a46'; x2.fillRect(px, py, TS, TS);
      x2.fillStyle = red ? '#52302a' : '#62625c';
      x2.beginPath(); x2.moveTo(px + 4, py + 34); x2.lineTo(px + 10 + h * 8, py + 6); x2.lineTo(px + 26, py + 10 + h * 6); x2.lineTo(px + 36, py + 34); x2.closePath(); x2.fill();
      continue;
    }
    x2.fillStyle = (red ? PAL.redsand : PAL.grass)[Math.floor(h * 4)];
    x2.fillRect(px, py, TS, TS);
    // 풀잎 / 모래 알갱이
    x2.fillStyle = red ? 'rgba(220,140,100,0.22)' : 'rgba(120,160,90,0.25)';
    for (let k = 0; k < 3; k++) {
      const hx = hash(x * 7 + k, y * 3 - k);
      x2.fillRect(px + hx * 34 + 2, py + hash(x + k, y * 5) * 34 + 2, 2, 4);
    }
    const o = G.ore[i];
    if (o === CRYSTAL) {
      x2.fillStyle = 'rgba(30,14,50,0.45)'; x2.fillRect(px, py, TS, TS);
      for (let k = 0; k < 4; k++) {
        const ax = px + 6 + hash(x * 13 + k, y * 7) * 26, ay = py + 10 + hash(x * 3, y * 11 + k) * 24, s2 = 4 + hash(x + k, y * 2) * 5;
        x2.fillStyle = k % 2 ? '#c9a8ff' : '#8f6cf0';
        x2.beginPath(); x2.moveTo(ax, ay - s2 * 1.6); x2.lineTo(ax + s2 * 0.6, ay); x2.lineTo(ax, ay + s2 * 0.4); x2.lineTo(ax - s2 * 0.6, ay); x2.closePath(); x2.fill();
        x2.fillStyle = 'rgba(255,255,255,0.35)'; x2.fillRect(ax - 0.8, ay - s2 * 1.2, 1.6, s2 * 0.9);
      }
    } else if (o === OIL) {
      x2.fillStyle = 'rgba(10,8,6,0.55)'; x2.fillRect(px, py, TS, TS);
      x2.fillStyle = '#120d0a';
      x2.beginPath(); x2.ellipse(px + 20 + (h - 0.5) * 8, py + 20, 13, 9, h * 3, 0, Math.PI * 2); x2.fill();
      const g = x2.createLinearGradient(px + 10, py + 12, px + 30, py + 28);
      g.addColorStop(0, 'rgba(120,80,200,0.25)'); g.addColorStop(0.5, 'rgba(80,200,180,0.18)'); g.addColorStop(1, 'rgba(220,160,60,0.2)');
      x2.fillStyle = g;
      x2.beginPath(); x2.ellipse(px + 18 + (h - 0.5) * 8, py + 18, 6, 3, h * 3, 0, Math.PI * 2); x2.fill();
    } else if (o) {
      x2.fillStyle = 'rgba(30,24,20,0.35)';
      x2.fillRect(px, py, TS, TS);
      for (let k = 0; k < 6; k++) {
        const ax = px + 5 + hash(x * 13 + k, y * 17) * 28, ay = py + 5 + hash(x * 5, y * 11 + k) * 28;
        const r = 2.5 + hash(x + k * 3, y + k) * 3.5;
        x2.fillStyle = ORE_TINT[o];
        x2.beginPath(); x2.arc(ax, ay, r, 0, Math.PI * 2); x2.fill();
        x2.fillStyle = 'rgba(255,255,255,0.18)';
        x2.beginPath(); x2.arc(ax - r * 0.3, ay - r * 0.3, r * 0.4, 0, Math.PI * 2); x2.fill();
      }
    }
  }
  // 물가 테두리
  x2.strokeStyle = 'rgba(200,190,140,0.35)'; x2.lineWidth = 3;
  for (let y = 0; y < G.H; y++) for (let x = 0; x < G.W; x++) {
    if (G.terrain[idx(x, y)] !== 1) continue;
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
      if (!inMap(nx, ny) || G.terrain[idx(nx, ny)] === 1) continue;
      x2.beginPath();
      const px = x * TS, py = y * TS;
      if (d === 0) { x2.moveTo(px + TS, py); x2.lineTo(px + TS, py + TS); }
      if (d === 1) { x2.moveTo(px, py + TS); x2.lineTo(px + TS, py + TS); }
      if (d === 2) { x2.moveTo(px, py); x2.lineTo(px, py + TS); }
      if (d === 3) { x2.moveTo(px, py); x2.lineTo(px + TS, py); }
      x2.stroke();
    }
  }
  terrainCanvas = c;
}

// ── 아이템 모양 ──────────────────────────────────────────
function drawItem(ctx, item, x, y, s) {
  const it = ITEMS[item];
  if (!it) return;
  s = s || 1;
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = it.c;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.2;
  switch (it.s) {
    case 'ore':
      ctx.beginPath();
      ctx.moveTo(-7, -2); ctx.lineTo(-3, -7); ctx.lineTo(4, -6); ctx.lineTo(7, 0);
      ctx.lineTo(4, 6); ctx.lineTo(-4, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(-3, -4, 3, 2);
      break;
    case 'dust':
      for (const [a, b] of [[-4, 2], [4, 2], [0, -3]]) { ctx.beginPath(); ctx.arc(a, b, 4.2, 0, 7); ctx.fill(); ctx.stroke(); }
      break;
    case 'ingot':
      ctx.beginPath(); ctx.moveTo(-8, 5); ctx.lineTo(-5, -4); ctx.lineTo(5, -4); ctx.lineTo(8, 5); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-4, -3, 8, 2);
      break;
    case 'plate':
      ctx.fillRect(-7, -7, 14, 14); ctx.strokeRect(-7, -7, 14, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(-7, -7, 14, 3);
      break;
    case 'gear':
      gearPath(ctx, 0, 0, 7.5, 8, 0); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#4a5358'; ctx.beginPath(); ctx.arc(0, 0, 2.4, 0, 7); ctx.fill();
      break;
    case 'wire':
      ctx.strokeStyle = it.c; ctx.lineWidth = 2.5;
      for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.ellipse(k * 3, 0, 3.2, 6.5, 0, 0, 7); ctx.stroke(); }
      break;
    case 'chip':
      ctx.fillStyle = '#d8d2b8';
      for (let k = -1; k <= 1; k++) { ctx.fillRect(-9, k * 4 - 1, 3, 2); ctx.fillRect(6, k * 4 - 1, 3, 2); }
      ctx.fillStyle = it.c; ctx.fillRect(-6, -7, 12, 14); ctx.strokeRect(-6, -7, 12, 14);
      ctx.fillStyle = '#d9a441'; ctx.fillRect(-2, -2, 4, 4);
      break;
    case 'motor':
      ctx.fillStyle = '#c9ced4'; ctx.fillRect(5, -1.5, 4, 3);
      ctx.fillStyle = it.c; rr(ctx, -8, -6, 13, 12, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#cf743c'; ctx.fillRect(-5, -6, 2, 12); ctx.fillRect(-1, -6, 2, 12);
      break;
    case 'beam':
      ctx.fillRect(-8, -6, 16, 3); ctx.fillRect(-8, 3, 16, 3); ctx.fillRect(-1.5, -6, 3, 12);
      ctx.strokeRect(-8, -6, 16, 12);
      break;
    case 'cell':
      ctx.fillStyle = '#2d3236'; rr(ctx, -5, -8, 10, 16, 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = it.c; ctx.fillRect(-5, -2, 10, 10);
      ctx.fillStyle = '#c9ced4'; ctx.fillRect(-2, -10, 4, 2);
      break;
    case 'arm':
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#3a3f44'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-6, 7); ctx.lineTo(-2, -3); ctx.lineTo(6, -5); ctx.stroke();
      ctx.strokeStyle = it.c; ctx.lineWidth = 3; ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.fillStyle = '#c9ced4'; ctx.beginPath(); ctx.arc(-2, -3, 2.2, 0, 7); ctx.fill();
      ctx.fillRect(-9, 6, 7, 3);
      break;
    case 'block':
      ctx.fillRect(-7, -6, 14, 12); ctx.strokeRect(-7, -6, 14, 12);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      for (const [a, b2] of [[-4, -2], [2, 1], [-1, 3], [4, -3]]) ctx.fillRect(a, b2, 1.6, 1.6);
      break;
    case 'coin':
      ctx.beginPath(); ctx.arc(0, 0, 7.5, 0, 7); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#a67c1c'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 0, 4.2, 0.6, 5.7); ctx.stroke();
      break;
    case 'part':
      ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5, -2); ctx.lineTo(5, 7); ctx.lineTo(-5, 7); ctx.lineTo(-5, -2); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d9503f'; ctx.fillRect(-5, 4, 10, 3);
      ctx.fillStyle = '#3f7fc4'; ctx.beginPath(); ctx.arc(0, 0, 1.8, 0, 7); ctx.fill();
      break;
    case 'shard':
      ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5, -1); ctx.lineTo(2, 7); ctx.lineTo(-4, 6); ctx.lineTo(-5, -2); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-1, -5, 2, 6);
      break;
    case 'gem':
      ctx.shadowColor = it.c; ctx.shadowBlur = 6;
      ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, -2); ctx.lineTo(0, 8); ctx.lineTo(-6, -2); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-6, -2); ctx.lineTo(6, -2); ctx.moveTo(0, -8); ctx.lineTo(0, 8); ctx.stroke();
      break;
    case 'coil':
      ctx.fillStyle = '#2d3a44'; rr(ctx, -8, -6, 16, 12, 3); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = it.c; ctx.lineWidth = 2;
      for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.ellipse(k * 4.5, 0, 2.2, 5, 0, 0, 7); ctx.stroke(); }
      break;
    case 'core':
      ctx.shadowColor = '#f2c14e'; ctx.shadowBlur = 8;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; ctx.lineTo(Math.cos(a) * 8, Math.sin(a) * 8); }
      ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0; ctx.stroke();
      ctx.fillStyle = '#fff6d6'; ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, 7); ctx.fill();
      break;
  }
  ctx.restore();
}

function gearPath(ctx, cx, cy, r, teeth, ang) {
  ctx.beginPath();
  const n = teeth * 4;
  for (let i = 0; i < n; i++) {
    const a = ang + i * Math.PI * 2 / n;
    const rad = (i % 4 < 2) ? r : r * 0.76;
    ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  ctx.closePath();
}

// ── 건물 공통 부품 ───────────────────────────────────────
function casing(ctx, fill, edge) {
  rr(ctx, 3, 3, 34, 34, 6);
  ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = edge || PAL.casingEdge; ctx.stroke();
}
function rivets(ctx) {
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  for (const [a, b] of [[7, 7], [33, 7], [7, 33], [33, 33]]) { ctx.beginPath(); ctx.arc(a, b, 1.3, 0, 7); ctx.fill(); }
}
function outArrow(ctx, dir) {
  ctx.save(); ctx.translate(20, 20); ctx.rotate(dir * Math.PI / 2);
  ctx.fillStyle = PAL.brass;
  ctx.beginPath(); ctx.moveTo(19.5, 0); ctx.lineTo(13.5, -5); ctx.lineTo(13.5, 5); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function statusLight(ctx, st) {
  ctx.fillStyle = ST_COLOR[st] || ST_COLOR.idle;
  ctx.beginPath(); ctx.arc(9, 9, 2.8, 0, 7); ctx.fill();
}
function progressBar(ctx, p, color) {
  if (!p) return;
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(8, 31, 24, 3);
  ctx.fillStyle = color || PAL.brass; ctx.fillRect(8, 31, 24 * Math.min(1, p), 3);
}
function kinStubs(ctx, color) {
  ctx.fillStyle = color;
  ctx.fillRect(17, 0, 6, 4); ctx.fillRect(17, 36, 6, 4); ctx.fillRect(0, 17, 4, 6); ctx.fillRect(36, 17, 4, 6);
}

// ── 건물 그리기: ctx는 타일 왼쪽 위 기준 ─────────────────
// 벽돌 벽: 월드 좌표(wx, wy) 기준으로 줄눈을 맞춰 옆 칸과 이어지게 그린다
const BRICK_COLS = ['#9a4430', '#8c3b2a', '#a34d35', '#83372a', '#95412e', '#a8513a'];
function brickWall(ctx, x, y, w, h, wx, wy) {
  ctx.fillStyle = '#3a2420'; ctx.fillRect(x, y, w, h);   // 줄눈
  const BH = 10, BW = 20;
  const r0 = Math.floor((wy + y) / BH), r1 = Math.ceil((wy + y + h) / BH);
  for (let r = r0; r < r1; r++) {
    const top = Math.max(y, r * BH - wy), bot = Math.min(y + h, (r + 1) * BH - wy);
    const off = (r & 1) ? BW / 2 : 0;
    const c0 = Math.floor((wx + x - off) / BW), c1 = Math.ceil((wx + x + w - off) / BW);
    for (let c = c0; c < c1; c++) {
      const left = Math.max(x, c * BW + off - wx + 0.8), right = Math.min(x + w, (c + 1) * BW + off - wx - 0.8);
      const t = Math.max(top, r * BH - wy + 0.8), bb = Math.min(bot, (r + 1) * BH - wy - 0.8);
      if (right <= left || bb <= t) continue;
      ctx.fillStyle = BRICK_COLS[Math.floor(hash(c * 7 + 3, r * 13 + 5) * BRICK_COLS.length) % BRICK_COLS.length];
      ctx.fillRect(left, t, right - left, bb - t);
      ctx.fillStyle = 'rgba(255,220,190,0.16)'; ctx.fillRect(left, t, right - left, 1.4);
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(left, bb - 1.4, right - left, 1.4);
    }
  }
}

// 컨베이어는 수천 칸이라 칸마다 잘라 그리면 느리다. 방향 4 × 움직임 12장을 미리 그려 두고 찍는다.
const BELT_PH = 12, BELT_SC = 3, BELT_PX = 40 * BELT_SC, BELT_SHEETS = {};
function drawBeltRaw(ctx, type, dir, off) {
  const fast = type === 'fastbelt', ultra = type === 'ultrabelt';
  ctx.save(); ctx.translate(20, 20); ctx.rotate(dir * Math.PI / 2);
  ctx.fillStyle = PAL.belt; ctx.fillRect(-20, -15, 40, 30);
  ctx.fillStyle = ultra ? '#3f9fb8' : fast ? '#a07a2c' : PAL.beltEdge;
  ctx.fillRect(-20, -16, 40, 3); ctx.fillRect(-20, 13, 40, 3);
  ctx.beginPath(); ctx.rect(-20, -13, 40, 26); ctx.clip();
  ctx.strokeStyle = ultra ? '#2f6a7a' : fast ? '#6d5a35' : PAL.beltMark; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let k = -1; k < 3; k++) {
    const x = -20 + (k + off) * 13.4;
    ctx.moveTo(x - 4, -8); ctx.lineTo(x + 2, 0); ctx.lineTo(x - 4, 8);
  }
  ctx.stroke();
  ctx.restore();
}
function beltSheet(type) {
  let c = BELT_SHEETS[type];
  if (c) return c;
  c = BELT_SHEETS[type] = document.createElement('canvas');
  c.width = BELT_PX * BELT_PH; c.height = BELT_PX * 4;
  const g = c.getContext('2d');
  for (let d = 0; d < 4; d++) for (let p = 0; p < BELT_PH; p++) {
    g.setTransform(BELT_SC, 0, 0, BELT_SC, p * BELT_PX, d * BELT_PX);
    drawBeltRaw(g, type, d, p / BELT_PH);
  }
  return c;
}

function drawBuilding(ctx, b, icon) {
  const t = icon ? 0.6 : G.time;
  const kn = icon ? null : kinNet(b);
  const ang = icon ? 0.3 : (kn ? kn.ang : 0);
  const over = !icon && kn && !kn.ok && kn.load > 0;
  const steelC = over ? '#b86a62' : PAL.steel;
  const working = icon || b.st === 'work';

  switch (b.t) {
    case 'manifold': {
      ctx.save(); ctx.translate(20, 20); ctx.rotate(b.dir * Math.PI / 2);
      ctx.fillStyle = '#2b2a35'; ctx.fillRect(-20, -15, 40, 30);
      ctx.fillStyle = '#7d6aa8'; ctx.fillRect(-20, -16, 40, 3); ctx.fillRect(-20, 13, 40, 3);
      const off = (t * 3) % 1;
      ctx.save(); ctx.beginPath(); ctx.rect(-20, -13, 40, 26); ctx.clip();
      ctx.strokeStyle = '#4a4560'; ctx.lineWidth = 3; ctx.beginPath();
      for (let k = -1; k < 3; k++) { const x = -20 + (k + off) * 13.4; ctx.moveTo(x - 4, -7); ctx.lineTo(x + 2, 0); ctx.lineTo(x - 4, 7); }
      ctx.stroke(); ctx.restore();
      // 옆 출구 표시와 비율
      const g = b.mg;
      for (const [side, key, sy] of [[3, 'wl', -1], [1, 'wr', 1]]) {
        const real = (b.dir + side) & 3;
        const isOut = icon || (g && g.outs.some(o => o.i === b.mi && o.d === real));
        if (!isOut) continue;
        ctx.fillStyle = '#c9a8ff';
        ctx.beginPath(); ctx.moveTo(-4, sy * 14); ctx.lineTo(4, sy * 14); ctx.lineTo(0, sy * 20); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      if (!icon) {
        const labels = [];
        for (const [side, key] of [[3, 'wl'], [1, 'wr']]) {
          const real = (b.dir + side) & 3;
          if (g && g.outs.some(o => o.i === b.mi && o.d === real)) labels.push([real, mw(b[key])]);
        }
        if (g && g.outs.some(o => o.i === b.mi && o.d === b.dir)) labels.push([b.dir, mw(b.we)]);
        ctx.font = '700 9px "Chakra Petch", sans-serif'; ctx.textAlign = 'center';
        for (const [d, w] of labels) {
          if (w === 1) continue;
          const lx = 20 + DIRS[d][0] * 11, ly = 23 + DIRS[d][1] * 11;
          ctx.fillStyle = 'rgba(20,16,30,0.85)'; ctx.fillRect(lx - 5, ly - 8, 10, 10);
          ctx.fillStyle = '#e8dcff'; ctx.fillText(String(w), lx, ly);
        }
        ctx.textAlign = 'left';
      }
      if (b.sh != null) drawUnderShaft(ctx, b.sh, steelC, ang);
      break;
    }
    case 'ubelt': {
      const out = b.ro === 'out';
      ctx.save(); ctx.translate(20, 20); ctx.rotate(b.dir * Math.PI / 2);
      ctx.fillStyle = PAL.belt; ctx.fillRect(out ? -2 : -20, -15, 22, 30);
      ctx.fillStyle = PAL.beltEdge; ctx.fillRect(out ? -2 : -20, -16, 22, 3); ctx.fillRect(out ? -2 : -20, 13, 22, 3);
      ctx.fillStyle = '#5a4a36'; rr(ctx, out ? -20 : 0, -17, 20, 34, 4); ctx.fill();
      ctx.fillStyle = '#0d0f10';
      ctx.beginPath(); ctx.ellipse(out ? -2 : 2, 0, 6, 12, 0, out ? -Math.PI / 2 : Math.PI / 2, out ? Math.PI / 2 : Math.PI * 1.5); ctx.fill();
      ctx.fillStyle = PAL.brass;
      ctx.beginPath(); ctx.moveTo(out ? 18 : -6, 0); ctx.lineTo(out ? 12 : -12, -5); ctx.lineTo(out ? 12 : -12, 5); ctx.closePath(); ctx.fill();
      ctx.restore();
      break;
    }
    case 'shifter': {
      ctx.save(); ctx.translate(20, 20); ctx.rotate(b.dir * Math.PI / 2);
      ctx.fillStyle = steelC; ctx.fillRect(-20, -5, 6, 10); ctx.fillRect(14, -5, 6, 10);
      ctx.restore();
      casing(ctx, '#4a5240', '#232819');
      const ka = icon ? null : G.kin[b.ka], kb = icon ? null : G.kin[b.kb];
      ctx.fillStyle = PAL.brass; gearPath(ctx, 14, 20, 8, 8, ka ? ka.ang : 0.2); ctx.fill();
      ctx.fillStyle = '#c9ced4'; gearPath(ctx, 27, 20, 5.5, 6, kb ? -kb.ang * 1.5 : 0.5); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '700 9px "Chakra Petch", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(icon ? '×2' : ({ 0.5: '×½', 1: '×1', 2: '×2', 4: '×4' })[b.rt || 2], 20, 35); ctx.textAlign = 'left';
      outArrow(ctx, b.dir);
      break;
    }
    case 'accu': {
      casing(ctx, '#3a4a40', '#1b241f');
      ctx.fillStyle = '#1c2622'; rr(ctx, 9, 7, 22, 26, 3); ctx.fill();
      const f = icon ? 0.7 : Math.min(1, (b.chg || 0) / (BUILD.accu.bank * lvMul(b)));
      ctx.fillStyle = f > 0.2 ? '#7cc17f' : '#e9b949'; ctx.fillRect(11, 31 - 22 * f, 18, 22 * f);
      ctx.fillStyle = '#c9ced4'; ctx.fillRect(15, 4, 4, 3); ctx.fillRect(22, 4, 4, 3);
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1;
      for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(11, 9 + k * 5.5); ctx.lineTo(29, 9 + k * 5.5); ctx.stroke(); }
      if (!icon) statusLight(ctx, b.st);
      break;
    }
    case 'chaindrive': {
      kinStubs(ctx, steelC);
      casing(ctx, '#4e4436', '#261f17');
      ctx.fillStyle = '#2a241c'; ctx.beginPath(); ctx.arc(20, 20, 12, 0, 7); ctx.fill();
      ctx.fillStyle = '#9aa3aa'; gearPath(ctx, 20, 20, 10, 12, ang * 1.3); ctx.fill();
      ctx.fillStyle = '#4e4436'; ctx.beginPath(); ctx.arc(20, 20, 3.5, 0, 7); ctx.fill();
      break;
    }
    case 'pole': {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(21, 35, 7, 2.5, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#6b4a2c'; ctx.fillRect(18, 6, 4, 30);
      ctx.fillStyle = '#5a3d24'; ctx.fillRect(9, 9, 22, 3);
      ctx.fillStyle = '#c9d2da';
      for (const px of [10, 20, 29]) { ctx.beginPath(); ctx.arc(px, 8.5, 1.8, 0, 7); ctx.fill(); }
      break;
    }
    case 'crossbelt': {
      const off = (t * BUILD.crossbelt.speed) % 1;
      for (const rot of [0, 1]) {
        ctx.save(); ctx.translate(20, 20); ctx.rotate(rot * Math.PI / 2);
        ctx.fillStyle = rot ? '#30373c' : PAL.belt; ctx.fillRect(-20, -12, 40, 24);
        ctx.fillStyle = rot ? '#7a858c' : PAL.beltEdge; ctx.fillRect(-20, -13, 40, 2.5); ctx.fillRect(-20, 10.5, 40, 2.5);
        if (rot) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-20, -15, 40, 2); ctx.fillRect(-20, 13, 40, 2); }
        ctx.strokeStyle = PAL.beltMark; ctx.lineWidth = 2;
        ctx.beginPath();
        for (let k = 0; k < 4; k++) { const x = -20 + ((k + off) % 4) * 10; ctx.moveTo(x, -7); ctx.lineTo(x, 7); }
        ctx.stroke();
        ctx.restore();
      }
      if (b.sh != null) drawUnderShaft(ctx, b.sh, steelC, ang);
      break;
    }
    case 'belt': case 'fastbelt': case 'ultrabelt': {
      const off = (t * BUILD[b.t].speed) % 1;
      if (icon) drawBeltRaw(ctx, b.t, b.dir, off);
      else ctx.drawImage(beltSheet(b.t), Math.floor(off * BELT_PH) % BELT_PH * BELT_PX, (b.dir & 3) * BELT_PX, BELT_PX, BELT_PX, 0, 0, TS, TS);
      if (b.sh != null) {   // 컨베이어 아래를 지나는 축
        ctx.save(); ctx.translate(20, 20); ctx.rotate(b.sh * Math.PI / 2);
        ctx.fillStyle = 'rgba(30,36,40,0.55)'; ctx.fillRect(-20, -4, 40, 8);
        ctx.fillStyle = steelC; ctx.globalAlpha = 0.8; ctx.fillRect(-20, -3, 40, 6); ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(30,40,45,0.6)';
        const ph2 = (ang * 1.6) % 1;
        for (let k = 0; k < 3; k++) ctx.fillRect(-20, -3 + ((k / 3 + ph2) % 1) * 6, 40, 1.2);
        ctx.restore();
      }
      break;
    }
    case 'splitter': {
      casing(ctx, '#4a4436', '#2a2620');
      ctx.fillStyle = PAL.brass;
      for (let d = 0; d < 4; d++) {
        ctx.save(); ctx.translate(20, 20); ctx.rotate(d * Math.PI / 2);
        ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(9, -5); ctx.lineTo(9, 5); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#2b2720'; ctx.beginPath(); ctx.arc(20, 20, 6, 0, 7); ctx.fill();
      break;
    }
    case 'shaft': {
      ctx.save(); ctx.translate(20, 20); ctx.rotate((b.dir & 1) * Math.PI / 2);
      ctx.fillStyle = PAL.steelDark; ctx.fillRect(-20, -6, 40, 12);
      ctx.fillStyle = steelC; ctx.fillRect(-20, -5, 40, 10);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-20, -4, 40, 2);
      // 회전을 보여주는 줄무늬
      ctx.fillStyle = 'rgba(30,40,45,0.55)';
      const ph = (ang * 1.6) % 1;
      for (let k = 0; k < 4; k++) {
        const yy = -5 + ((k / 4 + ph) % 1) * 10;
        ctx.fillRect(-20, yy, 40, 1.4);
      }
      // 베어링
      ctx.fillStyle = '#6b5530'; ctx.fillRect(-3, -8, 6, 16);
      ctx.restore();
      break;
    }
    case 'gearbox': {
      kinStubs(ctx, steelC);
      casing(ctx, '#56493a', '#2c241b');
      rivets(ctx);
      ctx.fillStyle = PAL.brass;
      gearPath(ctx, 20, 20, 12, 10, ang); ctx.fill();
      ctx.strokeStyle = '#7d5f22'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = '#3a3024'; ctx.beginPath(); ctx.arc(20, 20, 4, 0, 7); ctx.fill();
      break;
    }
    case 'waterwheel': {
      const live = icon || b.water;
      ctx.fillStyle = '#5a4630'; ctx.fillRect(2, 15, 36, 10);
      ctx.save(); ctx.translate(20, 20); ctx.rotate(live ? ang : 0);
      ctx.strokeStyle = '#8b6a3e'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, 7); ctx.stroke();
      ctx.fillStyle = '#a57d48';
      for (let k = 0; k < 8; k++) {
        ctx.save(); ctx.rotate(k * Math.PI / 4);
        ctx.fillRect(-1.5, -18, 3, 13);
        ctx.fillRect(-4, -19, 8, 4);
        ctx.restore();
      }
      ctx.restore();
      ctx.fillStyle = steelC; ctx.beginPath(); ctx.arc(20, 20, 4.5, 0, 7); ctx.fill();
      if (!icon && !b.water) { ctx.fillStyle = PAL.red; ctx.font = 'bold 12px sans-serif'; ctx.fillText('!', 31, 12); }
      break;
    }
    case 'windmill': {
      ctx.fillStyle = '#6a5a45'; rr(ctx, 10, 10, 20, 20, 3); ctx.fill();
      ctx.save(); ctx.translate(20, 20); ctx.rotate(ang * 0.7);
      for (let k = 0; k < 4; k++) {
        ctx.save(); ctx.rotate(k * Math.PI / 2);
        ctx.fillStyle = '#e6dcc3'; ctx.fillRect(2, -4, 17, 7);
        ctx.strokeStyle = '#7a6a50'; ctx.lineWidth = 1; ctx.strokeRect(2, -4, 17, 7);
        ctx.fillStyle = '#7a6a50'; ctx.fillRect(0, -1, 19, 2);
        ctx.restore();
      }
      ctx.restore();
      ctx.fillStyle = PAL.brass; ctx.beginPath(); ctx.arc(20, 20, 3.5, 0, 7); ctx.fill();
      break;
    }
    case 'steam': {
      kinStubs(ctx, steelC);
      casing(ctx, '#6b3f2e', '#2f1c14');
      ctx.fillStyle = '#8c5640'; rr(ctx, 7, 8, 16, 24, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(9, 10, 3, 20);
      ctx.save(); ctx.translate(29, 20); ctx.rotate(ang * 1.4);
      ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.moveTo(0, -7); ctx.lineTo(0, 7); ctx.stroke();
      ctx.restore();
      if (!icon && b.burn > 0) {
        ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(15, 27, 2.5 + Math.sin(t * 9) * 0.8, 0, 7); ctx.fill();
        for (let k = 0; k < 3; k++) {
          const ph = (t * 0.7 + k / 3) % 1;
          ctx.fillStyle = `rgba(220,220,220,${0.45 * (1 - ph)})`;
          ctx.beginPath(); ctx.arc(15 + ph * 6, 6 - ph * 16, 3 + ph * 5, 0, 7); ctx.fill();
        }
      }
      if (!icon) statusLight(ctx, b.st);
      break;
    }
    case 'drill': {
      kinStubs(ctx, steelC);
      casing(ctx, '#5a5f4a', '#2b2e22');
      rivets(ctx);
      ctx.save(); ctx.translate(20, 20); ctx.rotate(working && !icon ? ang * 2.5 : 0.4);
      ctx.fillStyle = '#c9ced4';
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = k * Math.PI * 2 / 3;
        ctx.moveTo(0, 0); ctx.arc(0, 0, 11, a, a + 0.9); ctx.closePath();
      }
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#3a3d30'; ctx.beginPath(); ctx.arc(20, 20, 3.5, 0, 7); ctx.fill();
      outArrow(ctx, b.dir);
      if (!icon) { statusLight(ctx, b.st); progressBar(ctx, b.p); }
      break;
    }
    case 'crusher': {
      kinStubs(ctx, steelC);
      casing(ctx, '#4d5559', PAL.casingEdge);
      ctx.fillStyle = '#2a3034'; ctx.fillRect(8, 8, 24, 24);
      const a = working && !icon ? ang * 3 : 0;
      ctx.fillStyle = '#b8bec3';
      gearPath(ctx, 14.5, 20, 6.8, 7, a); ctx.fill();
      gearPath(ctx, 25.5, 20, 6.8, 7, -a + 0.2); ctx.fill();
      outArrow(ctx, b.dir);
      if (!icon) { statusLight(ctx, b.st); progressBar(ctx, b.p); }
      break;
    }
    case 'press': {
      kinStubs(ctx, steelC);
      casing(ctx, '#4b5257', PAL.casingEdge);
      ctx.fillStyle = '#2a3034'; ctx.fillRect(9, 24, 22, 6);
      const down = icon ? 0.5 : (b.st === 'work' ? Math.abs(Math.sin(b.p * Math.PI * 2)) : 0);
      ctx.fillStyle = '#7d878e'; ctx.fillRect(18, 7, 4, 6 + down * 7);
      ctx.fillStyle = PAL.brass; ctx.fillRect(11, 12 + down * 7, 18, 5);
      outArrow(ctx, b.dir);
      if (!icon) { statusLight(ctx, b.st); progressBar(ctx, b.p); }
      break;
    }
    case 'furnace': {
      casing(ctx, '#6e6a62', '#34312c');
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1;
      for (let yy = 10; yy < 36; yy += 7) { ctx.beginPath(); ctx.moveTo(4, yy); ctx.lineTo(36, yy); ctx.stroke(); }
      const hot = icon || b.burn > 0;
      ctx.fillStyle = hot ? '#ff9a3c' : '#2b2724';
      rr(ctx, 12, 15, 16, 12, 5); ctx.fill();
      if (hot) {
        ctx.fillStyle = '#ffd27a';
        ctx.beginPath(); ctx.arc(20, 22, 3 + Math.sin(t * 8) * 0.8, 0, 7); ctx.fill();
      }
      outArrow(ctx, b.dir);
      if (!icon) { statusLight(ctx, b.st); progressBar(ctx, b.p, '#ff9a3c'); }
      break;
    }
    case 'firebrick': {
      // 옆에 벽돌이 붙어 있으면 그쪽 테두리 없이 한 벽처럼 이어 그린다
      const nb = [0, 1, 2, 3].map(d => !icon && !!brickAt(b.x + DIRS[d][0], b.y + DIRS[d][1]));
      const L = nb[2] ? 0 : 2, T = nb[3] ? 0 : 2, R = nb[0] ? 40 : 38, B = nb[1] ? 40 : 38;
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; if (!nb[1]) ctx.fillRect(L + 2, B, R - L - 2, 3);
      brickWall(ctx, L, T, R - L, B - T, b.x * 40, b.y * 40);
      ctx.fillStyle = '#2a1712';
      if (!nb[3]) ctx.fillRect(L, T, R - L, 2);
      if (!nb[1]) ctx.fillRect(L, B - 2, R - L, 2);
      if (!nb[2]) ctx.fillRect(L, T, 2, B - T);
      if (!nb[0]) ctx.fillRect(R - 2, T, 2, B - T);
      // 바깥 모서리 쇠 덧판
      ctx.fillStyle = '#5d646a';
      const corner = (cx, cy, sx, sy) => { ctx.fillRect(cx, cy, 8 * sx, 3 * sy); ctx.fillRect(cx, cy, 3 * sx, 8 * sy); };
      if (!nb[2] && !nb[3]) corner(L, T, 1, 1);
      if (!nb[0] && !nb[3]) corner(R, T, -1, 1);
      if (!nb[2] && !nb[1]) corner(L, B, 1, -1);
      if (!nb[0] && !nb[1]) corner(R, B, -1, -1);
      break;
    }
    case 'blastfurnace': {
      // 아크로 느낌: 쇠 외장 + 가운데 내화 도가니(쇳물) + 위에서 내려오는 전극 3개와 전기 아크
      const S = TS * 3, hot = icon || (b.burn > 0 && b.st !== 'nopower'), cx = 60, cy = 62;
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; rr(ctx, 6, 10, S - 8, S - 8, 10); ctx.fill();
      const cg = ctx.createLinearGradient(0, 4, 0, S - 4); cg.addColorStop(0, '#59626a'); cg.addColorStop(1, '#2d3338');
      ctx.fillStyle = cg; rr(ctx, 4, 4, S - 8, S - 8, 10); ctx.fill();
      ctx.strokeStyle = '#171b1e'; ctx.lineWidth = 3; ctx.stroke();
      // 판 이음새와 리벳
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(4, 40); ctx.lineTo(S - 4, 40); ctx.moveTo(4, 84); ctx.lineTo(S - 4, 84); ctx.stroke();
      ctx.fillStyle = '#8d979e';
      for (const [rx, ry] of [[11, 11], [109, 11], [11, 109], [109, 109], [11, 46], [109, 46], [11, 78], [109, 78]]) { ctx.beginPath(); ctx.arc(rx, ry, 1.8, 0, 7); ctx.fill(); }
      // 모서리 기둥 (노란 경고 줄)
      for (const [px, py] of [[6, 6], [96, 6], [6, 96], [96, 96]]) {
        ctx.fillStyle = '#3a4146'; ctx.fillRect(px, py, 18, 18);
        ctx.save(); ctx.beginPath(); ctx.rect(px + 2, py + 2, 14, 14); ctx.clip();
        ctx.fillStyle = '#d9a441'; ctx.fillRect(px, py, 18, 18);
        ctx.strokeStyle = '#222'; ctx.lineWidth = 3; ctx.beginPath();
        for (let k = -18; k < 36; k += 7) { ctx.moveTo(px + k, py + 18); ctx.lineTo(px + k + 18, py); }
        ctx.stroke(); ctx.restore();
      }
      // 도가니: 바깥 내화 벽돌 고리
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, 36, 0, 7); ctx.clip();
      brickWall(ctx, cx - 36, cy - 36, 72, 72, (b.x || 0) * 40, (b.y || 0) * 40);
      ctx.restore();
      ctx.strokeStyle = '#1b1f22'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, 36, 0, 7); ctx.stroke();
      ctx.strokeStyle = '#6f787f'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, 38, 0, 7); ctx.stroke();
      // 쇳물
      ctx.fillStyle = '#1e1b1a'; ctx.beginPath(); ctx.arc(cx, cy, 26, 0, 7); ctx.fill();
      if (hot) {
        const mg = ctx.createRadialGradient(cx, cy, 2, cx, cy, 25);
        mg.addColorStop(0, '#fff3c0'); mg.addColorStop(0.35, '#ffc14a'); mg.addColorStop(0.8, '#e2571f'); mg.addColorStop(1, '#5a1d10');
        ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(cx, cy, 24, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,240,190,0.55)';
        for (let k = 0; k < 5; k++) {   // 끓는 거품
          const ph = (t * 0.9 + k * 0.37) % 1, a = k * 1.9 + t * 0.3;
          ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 13, cy + Math.sin(a) * 13, 1.5 + ph * 2.5, 0, 7); ctx.fill();
        }
      } else {
        ctx.fillStyle = '#3b3633'; ctx.beginPath(); ctx.arc(cx, cy, 24, 0, 7); ctx.fill();
        ctx.fillStyle = '#4a4440'; ctx.beginPath(); ctx.arc(cx - 6, cy - 5, 9, 0, 7); ctx.fill();
      }
      // 전극 3개 (삼각형), 쇠 팔이 외장에서 뻗어 나온다
      const E = [[cx, cy - 13, cx, 8], [cx - 12, cy + 8, 10, cy + 30], [cx + 12, cy + 8, 110, cy + 30]];
      for (const [ex, ey, ax, ay] of E) {
        ctx.strokeStyle = '#1b1f22'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.strokeStyle = '#7d878e'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.strokeStyle = '#c27a3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ex, ey); ctx.stroke();   // 구리 버스바
      }
      if (hot) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 3; k++) {   // 전극 사이를 튀는 아크
          const [x1, y1] = E[k], [x2, y2] = E[(k + 1) % 3];
          if (!icon && Math.sin(t * 23 + k * 2.1) < -0.3) continue;
          for (const [w, col] of [[4, 'rgba(120,170,255,0.35)'], [1.6, 'rgba(225,240,255,0.95)']]) {
            ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1);
            for (let s2 = 1; s2 < 5; s2++) {
              const f = s2 / 5, j2 = Math.sin(t * 61 + k * 7 + s2 * 3.3) * 4;
              ctx.lineTo(x1 + (x2 - x1) * f - (y2 - y1) / 24 * j2, y1 + (y2 - y1) * f + (x2 - x1) / 24 * j2);
            }
            ctx.lineTo(x2, y2); ctx.stroke();
          }
        }
        const gl = ctx.createRadialGradient(cx, cy, 0, cx, cy, 30); gl.addColorStop(0, 'rgba(180,210,255,0.35)'); gl.addColorStop(1, 'rgba(180,210,255,0)');
        ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(cx, cy, 30, 0, 7); ctx.fill();
        ctx.restore();
      }
      for (const [ex, ey] of E) {   // 흑연 전극 머리
        ctx.fillStyle = '#26292b'; ctx.beginPath(); ctx.arc(ex, ey, 6.5, 0, 7); ctx.fill();
        ctx.fillStyle = '#4e5458'; ctx.beginPath(); ctx.arc(ex - 1.5, ey - 1.5, 3, 0, 7); ctx.fill();
        if (hot) { ctx.fillStyle = 'rgba(255,200,120,0.8)'; ctx.beginPath(); ctx.arc(ex, ey, 2, 0, 7); ctx.fill(); }
      }
      // 조작판
      ctx.fillStyle = '#1d2226'; rr(ctx, 30, 96, 26, 16, 3); ctx.fill();
      ctx.fillStyle = hot ? '#7cc17f' : '#4a5258'; ctx.fillRect(34, 100, 6, 4);
      ctx.fillStyle = hot && Math.sin(t * 6) > 0 ? '#e9b949' : '#4a5258'; ctx.fillRect(43, 100, 6, 4);
      ctx.fillStyle = '#6fb3d9'; ctx.fillRect(34, 106, 15 * (icon ? 0.7 : Math.min(1, (b.fuel || 0) / (BUILD.blastfurnace.fuelCap || 24))), 2.5);
      if (!icon) {
        ctx.save(); ctx.scale(3, 3); outArrow(ctx, b.dir); ctx.restore();
        ctx.save(); ctx.translate(4, 4); ctx.scale(1.6, 1.6); statusLight(ctx, b.st); ctx.restore();
        ctx.save(); ctx.translate(0, S - 40); ctx.scale(3, 1); progressBar(ctx, b.p, '#ff9a3c'); ctx.restore();
      }
      break;
    }
    case 'efurnace': {
      casing(ctx, '#4b5560', '#232a30');
      ctx.strokeStyle = b.st === 'work' || icon ? '#ff8b4a' : '#7b5a48'; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k < 5; k++) { ctx.moveTo(11, 11 + k * 4.5); ctx.lineTo(29, 11 + k * 4.5); }
      ctx.stroke();
      outArrow(ctx, b.dir);
      if (!icon) { statusLight(ctx, b.st); progressBar(ctx, b.p, '#ff8b4a'); }
      break;
    }
    case 'assembler': {
      casing(ctx, '#3e4f5a', '#1f282e');
      rivets(ctx);
      ctx.fillStyle = '#26323a'; ctx.fillRect(8, 8, 24, 22);
      const r = recipeById('asm', b.rec);
      drawItem(ctx, Object.keys(r.out)[0], 20, 19, 1);
      // 팔
      const sw = icon ? 0 : (b.st === 'work' ? Math.sin(t * 6) * 4 : 0);
      ctx.strokeStyle = PAL.brass; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(9, 9); ctx.lineTo(16 + sw, 13); ctx.stroke();
      outArrow(ctx, b.dir);
      if (!icon) { statusLight(ctx, b.st); progressBar(ctx, b.p, '#6fb3d9'); }
      break;
    }
    case 'chest': case 'bigchest': {
      const big = b.t === 'bigchest';
      casing(ctx, big ? '#3e4f5c' : '#5b4a33', big ? '#1b242b' : '#2b2218');
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(4, 15); ctx.lineTo(36, 15); ctx.moveTo(4, 27); ctx.lineTo(36, 27); ctx.stroke();
      ctx.fillStyle = PAL.brass; ctx.fillRect(17, 12, 6, 6);
      if (big) { ctx.fillStyle = '#f2c14e'; ctx.fillRect(6, 6, 4, 4); ctx.fillRect(30, 6, 4, 4); }
      if (!icon) {
        const fill = Math.min(1, b.out.length / BUILD[b.t].store);
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(8, 31, 24, 3);
        ctx.fillStyle = '#e9b949'; ctx.fillRect(8, 31, 24 * fill, 3);
      }
      outArrow(ctx, b.dir);
      break;
    }
    case 'monument': {
      // 3×3: 받침 + 오벨리스크 + 톱니 문양
      ctx.fillStyle = '#5c5a52'; rr(ctx, 6, 82, 108, 32, 4); ctx.fill();
      ctx.fillStyle = '#77736a'; rr(ctx, 16, 70, 88, 16, 3); ctx.fill();
      ctx.fillStyle = '#d9d2bd';
      ctx.beginPath(); ctx.moveTo(46, 72); ctx.lineTo(52, 14); ctx.lineTo(60, 4); ctx.lineTo(68, 14); ctx.lineTo(74, 72); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b8b09a';
      ctx.beginPath(); ctx.moveTo(60, 4); ctx.lineTo(68, 14); ctx.lineTo(74, 72); ctx.lineTo(60, 72); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.translate(60, 40); if (!icon) ctx.rotate(G.time * 0.4);
      ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.stroke();
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 7, Math.sin(a) * 7); ctx.lineTo(Math.cos(a) * 11, Math.sin(a) * 11); ctx.stroke(); }
      ctx.restore();
      ctx.fillStyle = '#f2c14e'; ctx.font = '700 11px "Chakra Petch", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('AUTOFAC', 60, 103); ctx.textAlign = 'left';
      break;
    }
    case 'filter': {
      casing(ctx, '#3f4a3a', '#20271d');
      ctx.save(); ctx.translate(20, 20); ctx.rotate(b.dir * Math.PI / 2);
      ctx.fillStyle = '#8a9a7a';
      ctx.beginPath(); ctx.moveTo(-3, -14); ctx.lineTo(3, -14); ctx.lineTo(0, -19); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-3, 14); ctx.lineTo(3, 14); ctx.lineTo(0, 19); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#20271d'; ctx.beginPath(); ctx.arc(20, 20, 9, 0, 7); ctx.fill();
      if (!icon && b.fi) drawItem(ctx, b.fi, 20, 20, 0.8);
      else { ctx.fillStyle = '#6b7a5c'; ctx.font = '700 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('?', 20, 24); ctx.textAlign = 'left'; }
      outArrow(ctx, b.dir);
      break;
    }
    case 'edrill': {
      casing(ctx, '#465260', '#202831');
      rivets(ctx);
      ctx.save(); ctx.translate(20, 20); ctx.rotate(b.st === 'work' && !icon ? G.time * 9 : 0.4);
      ctx.fillStyle = '#e3e7ea';
      ctx.beginPath();
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; ctx.moveTo(0, 0); ctx.arc(0, 0, 11, a, a + 0.7); ctx.closePath(); }
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = PAL.copper; ctx.beginPath(); ctx.arc(20, 20, 3.5, 0, 7); ctx.fill();
      outArrow(ctx, b.dir);
      if (!icon) { statusLight(ctx, b.st); progressBar(ctx, b.p, '#6fb3d9'); }
      break;
    }
    case 'alloy': {
      casing(ctx, '#58423c', '#2a1e1b');
      ctx.fillStyle = '#2a201d'; rr(ctx, 9, 9, 22, 20, 4); ctx.fill();
      const hot = icon || b.st === 'work';
      ctx.fillStyle = hot ? '#ffb05a' : '#4a3a33';
      ctx.beginPath(); ctx.moveTo(12, 26); ctx.lineTo(16, 14); ctx.lineTo(24, 14); ctx.lineTo(28, 26); ctx.closePath(); ctx.fill();
      if (hot && !icon) { ctx.fillStyle = '#fff0c4'; ctx.beginPath(); ctx.arc(20, 22, 2 + Math.sin(t * 7), 0, 7); ctx.fill(); }
      outArrow(ctx, b.dir);
      if (!icon) { statusLight(ctx, b.st); progressBar(ctx, b.p, '#ffb05a'); }
      break;
    }
    case 'dynamo': {
      kinStubs(ctx, steelC);
      casing(ctx, '#3f4a55', '#1e252b');
      ctx.fillStyle = PAL.copper; rr(ctx, 9, 11, 22, 18, 4); ctx.fill();
      ctx.strokeStyle = '#8a4a22'; ctx.lineWidth = 1.2;
      ctx.beginPath(); for (let k = 0; k < 6; k++) { ctx.moveTo(10 + k * 3.8, 12); ctx.lineTo(10 + k * 3.8, 28); } ctx.stroke();
      ctx.save(); ctx.translate(20, 20); ctx.rotate(ang * 2);
      ctx.fillStyle = '#d7dde2'; ctx.fillRect(-6, -1.5, 12, 3); ctx.fillRect(-1.5, -6, 3, 12);
      ctx.restore();
      if (!icon) statusLight(ctx, b.st);
      break;
    }
    case 'cable': {
      ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      const sides = [];
      for (let d = 0; d < 4; d++) {
        if (icon) { if (d === 0 || d === 2) sides.push(d); continue; }
        const nb = at(b.x + DIRS[d][0], b.y + DIRS[d][1]);
        if (nb && elecCapable(nb)) sides.push(d);
      }
      for (const pass of [0, 1]) {
        ctx.strokeStyle = pass ? PAL.copper : '#2a1a10'; ctx.lineWidth = pass ? 3 : 6;
        ctx.beginPath();
        for (const d of sides) { ctx.moveTo(20, 20); ctx.lineTo(20 + DIRS[d][0] * 20, 20 + DIRS[d][1] * 20); }
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
      const n = icon ? null : elecNet(b);
      ctx.fillStyle = (icon || (n && n.gen > 0)) ? '#f3c76b' : '#6b4a33';
      ctx.beginPath(); ctx.arc(20, 20, 4.5, 0, 7); ctx.fill();
      break;
    }
    case 'coalgen': {
      casing(ctx, '#3b3f44', '#1d2023');
      ctx.fillStyle = '#25282b'; ctx.fillRect(25, 5, 8, 12);
      ctx.fillStyle = b.burn > 0 || icon ? '#ff9a3c' : '#3a3632'; rr(ctx, 8, 20, 14, 12, 3); ctx.fill();
      ctx.fillStyle = '#f3c76b';
      ctx.beginPath(); ctx.moveTo(15, 7); ctx.lineTo(10, 15); ctx.lineTo(14, 15); ctx.lineTo(12, 19); ctx.lineTo(18, 11); ctx.lineTo(14, 11); ctx.closePath(); ctx.fill();
      if (!icon && b.burn > 0) {
        const ph = (t * 0.8) % 1;
        ctx.fillStyle = `rgba(200,200,200,${0.4 * (1 - ph)})`;
        ctx.beginPath(); ctx.arc(29, 3 - ph * 10, 3 + ph * 4, 0, 7); ctx.fill();
      }
      if (!icon) statusLight(ctx, b.st);
      break;
    }
    case 'pump': {
      casing(ctx, '#3e5866', '#1d2a31');
      ctx.fillStyle = '#5e8aa0'; rr(ctx, 9, 9, 22, 22, 11); ctx.fill();
      const sp = !icon && b.st === 'work' ? G.time * 4 : 0.3;
      ctx.save(); ctx.translate(20, 20); ctx.rotate(sp);
      ctx.fillStyle = '#cfe6f0';
      for (let k = 0; k < 3; k++) { ctx.rotate(Math.PI * 2 / 3); ctx.beginPath(); ctx.ellipse(5, 0, 5, 2.4, 0, 0, 7); ctx.fill(); }
      ctx.restore();
      if (!icon) statusLight(ctx, b.st);
      break;
    }
    case 'pipe': {
      const sides = [];
      for (let d = 0; d < 4; d++) {
        if (icon) { if (d === 0 || d === 2) sides.push(d); continue; }
        const nb = at(b.x + DIRS[d][0], b.y + DIRS[d][1]);
        if (nb && BUILD[nb.t].fluid) sides.push(d);
      }
      const wet = icon || (fluidNet(b) && fluidNet(b).sup > 0);
      for (const pass of [0, 1, 2]) {
        ctx.strokeStyle = ['#1f2b31', '#6f8794', wet ? '#4fa3d1' : '#3d4a52'][pass];
        ctx.lineWidth = [12, 9, 3][pass];
        ctx.beginPath();
        for (const d of sides) { ctx.moveTo(20, 20); ctx.lineTo(20 + DIRS[d][0] * 20, 20 + DIRS[d][1] * 20); }
        if (!sides.length) { ctx.moveTo(14, 20); ctx.lineTo(26, 20); }
        ctx.stroke();
      }
      ctx.fillStyle = '#8aa1ad'; ctx.beginPath(); ctx.arc(20, 20, 6, 0, 7); ctx.fill();
      break;
    }
    case 'mixer': {
      kinStubs(ctx, steelC);
      casing(ctx, '#4b5a5e', '#22292b');
      ctx.fillStyle = '#2b3336'; ctx.beginPath(); ctx.arc(20, 20, 12, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(20, 20); ctx.rotate(!icon && b.st === 'work' ? ang * 3 : 0.5);
      ctx.strokeStyle = '#a2a29a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(9, 0); ctx.moveTo(0, -9); ctx.lineTo(0, 9); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#4fa3d1'; ctx.beginPath(); ctx.arc(32, 8, 2.5, 0, 7); ctx.fill();
      outArrow(ctx, b.dir);
      if (!icon) { statusLight(ctx, b.st); progressBar(ctx, b.p, '#a2a29a'); }
      break;
    }
    case 'rail': {
      const sides = [];
      for (let d = 0; d < 4; d++) {
        if (icon) { if (d === 0 || d === 2) sides.push(d); continue; }
        const nb = at(b.x + DIRS[d][0], b.y + DIRS[d][1]);
        if (nb && (nb.t === 'rail' || nb.t === 'station')) sides.push(d);
      }
      if (!sides.length) sides.push(0, 2);
      if (sides.length === 1) sides.push(opp(sides[0]));
      for (const d of sides) {
        ctx.save(); ctx.translate(20, 20); ctx.rotate(d * Math.PI / 2);
        ctx.fillStyle = '#6b5236';
        for (let k = 0; k < 3; k++) ctx.fillRect(2 + k * 7, -12, 4, 24);
        ctx.fillStyle = '#b8c0c8';
        ctx.fillRect(-2, -9, 22, 3); ctx.fillRect(-2, 6, 22, 3);
        ctx.restore();
      }
      ctx.fillStyle = '#b8c0c8'; ctx.fillRect(16, 11, 8, 3); ctx.fillRect(16, 26, 8, 3);
      break;
    }
    case 'station': {
      casing(ctx, b.mode === 'unload' ? '#4a3b5a' : '#3b5a4a', '#1c1f22');
      ctx.fillStyle = '#d8d2b8'; ctx.fillRect(7, 8, 26, 4);
      ctx.fillStyle = '#1f2326'; ctx.fillRect(9, 15, 22, 13);
      if (!icon) {
        const fill = Math.min(1, b.out.length / BUILD.station.store);
        ctx.fillStyle = '#e9b949'; ctx.fillRect(9, 28 - 13 * fill, 22, 13 * fill);
      }
      ctx.fillStyle = '#fff'; ctx.font = '700 9px "IBM Plex Sans KR", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(icon ? '역' : (b.mode === 'unload' ? '내림' : '실음'), 20, 25);
      ctx.textAlign = 'left';
      if (icon || b.mode === 'unload') outArrow(ctx, b.dir);
      if (!icon) statusLight(ctx, b.st);
      break;
    }
    case 'lamp': {
      ctx.fillStyle = '#2a3034'; ctx.fillRect(18, 12, 4, 24);
      ctx.fillStyle = '#3a4248'; ctx.fillRect(13, 33, 14, 4);
      const on = icon || b.st === 'work';
      ctx.fillStyle = on ? '#ffe7a3' : '#59605f';
      ctx.beginPath(); ctx.arc(20, 10, 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#2a3034'; ctx.fillRect(14, 3, 12, 3);
      break;
    }
    case 'tree': {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(21, 33, 13, 4, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#6b4a2c'; ctx.fillRect(18, 22, 5, 12);
      const sway = icon ? 0 : Math.sin(G.time * 1.3 + b.x) * (weather().k === 'wind' ? 2 : 0.6);
      ctx.fillStyle = '#2f6b3a'; ctx.beginPath(); ctx.arc(20 + sway, 16, 12, 0, 7); ctx.fill();
      ctx.fillStyle = '#3f8a4a'; ctx.beginPath(); ctx.arc(16 + sway, 13, 7, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(25 + sway, 18, 6, 0, 7); ctx.fill();
      break;
    }
    case 'flowerbed': {
      ctx.fillStyle = '#6b5a45'; rr(ctx, 5, 8, 30, 24, 6); ctx.fill();
      ctx.fillStyle = '#3f6b3a'; rr(ctx, 8, 11, 24, 18, 5); ctx.fill();
      const cols = ['#e86a7a', '#f2c14e', '#e8e3f2', '#b37fe0'];
      for (let k = 0; k < 7; k++) {
        ctx.fillStyle = cols[k % 4];
        ctx.beginPath(); ctx.arc(11 + (k * 7) % 19, 14 + ((k * 5) % 12), 2.6, 0, 7); ctx.fill();
      }
      break;
    }
    case 'gearstatue': case 'workerstatue': case 'robotstatue': case 'rocketstatue': {
      // 공통 받침
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(20, 35, 15, 4, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#6b675e'; rr(ctx, 8, 28, 24, 8, 2); ctx.fill();
      ctx.fillStyle = '#88837a'; ctx.fillRect(10, 28, 20, 2);
      const tt = icon ? 0 : G.time;
      if (b.t === 'gearstatue') {
        ctx.save(); ctx.translate(20, 17); ctx.rotate(tt * 0.6);
        ctx.fillStyle = PAL.brass;
        for (let k = 0; k < 8; k++) { ctx.save(); ctx.rotate(k * Math.PI / 4); ctx.fillRect(-2.5, -12, 5, 5); ctx.restore(); }
        ctx.beginPath(); ctx.arc(0, 0, 8.5, 0, 7); ctx.fill();
        ctx.fillStyle = '#6b675e'; ctx.beginPath(); ctx.arc(0, 0, 3, 0, 7); ctx.fill();
        ctx.restore();
      } else if (b.t === 'workerstatue') {
        ctx.fillStyle = '#9aa3a6';
        ctx.beginPath(); ctx.arc(20, 8, 4, 0, 7); ctx.fill();                 // 머리
        ctx.fillStyle = PAL.brass; ctx.fillRect(15.5, 3.5, 9, 2.5);           // 안전모 챙
        ctx.fillStyle = '#9aa3a6'; rr(ctx, 15, 12, 10, 10, 2); ctx.fill();     // 몸
        ctx.fillRect(16, 22, 3, 6); ctx.fillRect(21, 22, 3, 6);               // 다리
        ctx.strokeStyle = '#9aa3a6'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(15, 14); ctx.lineTo(11, 20); ctx.moveTo(25, 14); ctx.lineTo(29, 7); ctx.stroke();
        ctx.strokeStyle = '#c9c4b5'; ctx.lineWidth = 2;                        // 렌치
        ctx.beginPath(); ctx.moveTo(29, 7); ctx.lineTo(31, 2); ctx.stroke(); ctx.lineCap = 'butt';
      } else if (b.t === 'robotstatue') {
        ctx.fillStyle = '#7f8b91'; rr(ctx, 12, 12, 16, 15, 2); ctx.fill();    // 몸
        ctx.fillStyle = '#95a2a8'; rr(ctx, 13, 2, 14, 10, 2); ctx.fill();     // 머리
        ctx.fillStyle = '#5c676c'; ctx.fillRect(19.2, 0, 1.6, 3);
        const blink = !icon && (G.time % 3) < 0.15;
        ctx.fillStyle = '#6fd6ff'; if (!blink) { ctx.fillRect(16, 5.5, 3, 3); ctx.fillRect(21, 5.5, 3, 3); }
        ctx.fillStyle = '#5c676c'; ctx.fillRect(9, 14, 3, 9); ctx.fillRect(28, 14, 3, 9);
        ctx.fillStyle = PAL.brass; ctx.beginPath(); ctx.arc(20, 19, 2.5, 0, 7); ctx.fill();
      } else {
        ctx.fillStyle = '#d6d9dc';
        ctx.beginPath(); ctx.moveTo(20, 1); ctx.quadraticCurveTo(27, 9, 25, 24); ctx.lineTo(15, 24); ctx.quadraticCurveTo(13, 9, 20, 1); ctx.fill();
        ctx.fillStyle = '#d9503f';
        ctx.beginPath(); ctx.moveTo(15, 17); ctx.lineTo(10, 27); ctx.lineTo(15, 24); ctx.fill();
        ctx.beginPath(); ctx.moveTo(25, 17); ctx.lineTo(30, 27); ctx.lineTo(25, 24); ctx.fill();
        ctx.fillStyle = '#4a7fa8'; ctx.beginPath(); ctx.arc(20, 11, 2.6, 0, 7); ctx.fill();
        if (!icon) { ctx.fillStyle = `rgba(242,193,78,${0.5 + 0.3 * Math.sin(G.time * 8)})`; ctx.beginPath(); ctx.moveTo(17, 24); ctx.lineTo(20, 28 + Math.sin(G.time * 11)); ctx.lineTo(23, 24); ctx.fill(); }
      }
      break;
    }
    case 'fountain': {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(20, 33, 17, 5, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#7a756b'; ctx.beginPath(); ctx.ellipse(20, 26, 17, 9, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#3f86ad'; ctx.beginPath(); ctx.ellipse(20, 25, 14, 6.5, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#7a756b'; ctx.fillRect(18, 13, 4, 12);
      const tt = icon ? 0.3 : G.time;
      ctx.strokeStyle = 'rgba(190,230,245,0.85)'; ctx.lineWidth = 1.6;
      for (let k = 0; k < 4; k++) {
        const s = (k % 2 ? 1 : -1) * (4 + k * 2), h = 9 + 2 * Math.sin(tt * 4 + k);
        ctx.beginPath(); ctx.moveTo(20, 12); ctx.quadraticCurveTo(20 + s * 0.5, 12 - h, 20 + s, 24); ctx.stroke();
      }
      if (!icon) { ctx.strokeStyle = 'rgba(190,230,245,0.5)'; const r = (G.time * 6) % 10; ctx.beginPath(); ctx.ellipse(20, 25, 3 + r, 1.5 + r * 0.45, 0, 0, 7); ctx.stroke(); }
      break;
    }
    case 'colossus': {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(60, 108, 52, 9, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#5c5a52'; rr(ctx, 10, 88, 100, 22, 4); ctx.fill();
      ctx.fillStyle = '#77736a'; rr(ctx, 22, 78, 76, 14, 3); ctx.fill();
      ctx.fillStyle = '#f2c14e'; ctx.font = '700 11px "Chakra Petch", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('AUTOFAC', 60, 104); ctx.textAlign = 'left';
      ctx.save(); ctx.translate(60, 44); if (!icon) ctx.rotate(G.time * 0.25);
      const gold = ctx.createRadialGradient(-8, -8, 4, 0, 0, 40); gold.addColorStop(0, '#ffe39a'); gold.addColorStop(1, '#c8962c');
      ctx.fillStyle = gold;
      for (let k = 0; k < 12; k++) { ctx.save(); ctx.rotate(k * Math.PI / 6); ctx.fillRect(-6, -38, 12, 12); ctx.restore(); }
      ctx.beginPath(); ctx.arc(0, 0, 29, 0, 7); ctx.fill();
      ctx.fillStyle = '#5c5a52'; ctx.beginPath(); ctx.arc(0, 0, 11, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,240,200,0.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 21, 0, 7); ctx.stroke();
      ctx.restore();
      break;
    }
    case 'flag': {
      ctx.fillStyle = '#3a4248'; ctx.fillRect(10, 4, 3, 33);
      ctx.fillStyle = '#2a3034'; ctx.fillRect(6, 35, 11, 3);
      const strong = !icon && weather().k === 'wind';
      const tt = icon ? 0 : G.time * (strong ? 9 : 3);
      ctx.fillStyle = PAL.brass;
      ctx.beginPath(); ctx.moveTo(13, 5);
      for (let k = 0; k <= 6; k++) ctx.lineTo(13 + k * 4, 5 + Math.sin(tt + k * 0.9) * (strong ? 2.5 : 1.2));
      for (let k = 6; k >= 0; k--) ctx.lineTo(13 + k * 4, 17 + Math.sin(tt + k * 0.9) * (strong ? 2.5 : 1.2));
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1b1408'; ctx.beginPath(); ctx.arc(22, 11, 2.6, 0, 7); ctx.fill();
      break;
    }
    case 'droneport': {
      const col = { send: '#3b5566', recv: '#4a3b5a', fuel: '#5a4433' }[b.mode] || '#3b5566';
      casing(ctx, col, b.ad ? '#f2c14e' : '#1a1f22');
      ctx.strokeStyle = '#e8e2cc'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(20, 20, 11, 0, 7); ctx.stroke();
      ctx.fillStyle = '#e8e2cc'; ctx.font = '700 12px "Chakra Petch", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('H', 20, 24.5); ctx.textAlign = 'left';
      if (!icon) {
        const home = (b.drones || []).filter(d => d.st === 'home').length;
        ctx.fillStyle = '#6fb3d9';
        for (let k = 0; k < home; k++) { ctx.beginPath(); ctx.arc(9 + k * 5, 33, 1.8, 0, 7); ctx.fill(); }
        const fill = Math.min(1, b.out.length / (b.mode === 'recv' ? DRONE.recvBuffer : DRONE.buffer));
        if (fill) { ctx.fillStyle = '#e9b949'; ctx.fillRect(25, 32, 9 * fill, 2.5); }
      }
      if (icon || b.mode === 'recv') outArrow(ctx, b.dir);
      if (!icon) statusLight(ctx, b.st);
      break;
    }
    case 'pumpjack': {
      kinStubs(ctx, steelC);
      ctx.fillStyle = '#2b2622'; rr(ctx, 4, 26, 32, 10, 3); ctx.fill();
      ctx.fillStyle = '#4a4038'; ctx.fillRect(17, 12, 6, 16);
      const nod = icon ? 0.2 : (b.st === 'work' ? Math.sin(G.time * 2.2) * 0.35 : 0);
      ctx.save(); ctx.translate(20, 13); ctx.rotate(nod);
      ctx.fillStyle = '#d9a441'; ctx.fillRect(-16, -3, 30, 5);
      ctx.fillStyle = '#3a3330'; ctx.beginPath(); ctx.moveTo(-16, -5); ctx.lineTo(-20, 2); ctx.lineTo(-12, 3); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#1b1715'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(4 + 0, 13 + Math.sin(nod) * -16); ctx.lineTo(5, 30); ctx.stroke();
      ctx.fillStyle = '#d9a441'; ctx.beginPath(); ctx.arc(20, 13, 2.5, 0, 7); ctx.fill();
      if (!icon) statusLight(ctx, b.st);
      break;
    }
    case 'oilpipe': {
      const sides = [];
      for (let d = 0; d < 4; d++) {
        if (icon) { if (d === 0 || d === 2) sides.push(d); continue; }
        const nb = at(b.x + DIRS[d][0], b.y + DIRS[d][1]);
        if (nb && BUILD[nb.t].oil) sides.push(d);
      }
      if (!sides.length) sides.push(0, 2);
      for (const pass of [0, 1, 2]) {
        ctx.strokeStyle = ['#120f0d', '#3a3430', '#d9a441'][pass];
        ctx.lineWidth = [12, 9, 2][pass];
        if (pass === 2) ctx.setLineDash([3, 5]);
        ctx.beginPath();
        for (const d of sides) { ctx.moveTo(20, 20); ctx.lineTo(20 + DIRS[d][0] * 20, 20 + DIRS[d][1] * 20); }
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.fillStyle = '#4a433e'; ctx.beginPath(); ctx.arc(20, 20, 6, 0, 7); ctx.fill();
      break;
    }
    case 'refinery': {
      casing(ctx, '#4a4f55', '#1f2226');
      ctx.fillStyle = '#c9ced4'; rr(ctx, 7, 6, 9, 26, 4); ctx.fill(); rr(ctx, 19, 11, 8, 21, 4); ctx.fill();
      ctx.fillStyle = '#8b939a'; ctx.fillRect(28, 6, 4, 26);
      ctx.fillStyle = '#d9a441'; ctx.fillRect(7, 14, 9, 2); ctx.fillRect(19, 18, 8, 2);
      if (!icon && b.st === 'work') {
        ctx.fillStyle = '#ffb05a'; ctx.beginPath(); ctx.arc(30, 4 + Math.sin(G.time * 10) * 0.6, 2.5, 0, 7); ctx.fill();
      }
      drawItem(ctx, Object.keys(recipeById('refine', b.rec).out)[0], 23, 30, 0.55);
      outArrow(ctx, b.dir);
      if (!icon) { statusLight(ctx, b.st); progressBar(ctx, b.p, '#d9a441'); }
      break;
    }
    case 'laser': {
      casing(ctx, '#3a3550', '#1a1726');
      rivets(ctx);
      ctx.fillStyle = '#1a1726'; ctx.beginPath(); ctx.arc(20, 20, 9, 0, 7); ctx.fill();
      const on = icon || b.st === 'work';
      if (on) {
        const pulse = icon ? 0.7 : 0.6 + 0.4 * Math.sin(G.time * 14);
        ctx.fillStyle = `rgba(200,140,255,${pulse})`; ctx.beginPath(); ctx.arc(20, 20, 6, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(20, 20, 2.5, 0, 7); ctx.fill();
      }
      ctx.strokeStyle = '#8f6cf0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(20, 20, 11, 0, 7); ctx.stroke();
      outArrow(ctx, b.dir);
      if (!icon) { statusLight(ctx, b.st); progressBar(ctx, b.p, '#c9a8ff'); }
      break;
    }
    case 'resonator': {
      casing(ctx, '#3b3450', '#1b1726');
      ctx.fillStyle = '#26203a'; rr(ctx, 9, 9, 22, 22, 11); ctx.fill();
      const bob = icon ? 0 : Math.sin(G.time * 3) * 1.5;
      ctx.save(); ctx.translate(20, 20 + bob); ctx.rotate(icon ? 0 : G.time * (b.st === 'work' ? 2 : 0.3));
      drawItem(ctx, 'ether_crystal', 0, 0, 0.9);
      ctx.restore();
      ctx.strokeStyle = 'rgba(201,168,255,0.6)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(20, 20, 12 + (icon ? 0 : Math.sin(G.time * 5) * 1.2), 0, 7); ctx.stroke();
      outArrow(ctx, b.dir);
      if (!icon) { statusLight(ctx, b.st); progressBar(ctx, b.p, '#c9a8ff'); }
      break;
    }
    case 'charger': {
      casing(ctx, '#2f4448', '#152224');
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = '#16262a'; rr(ctx, 8 + k * 8.5, 9, 6.5, 20, 2); ctx.fill();
        const f = icon ? 0.8 : (b.st === 'work' ? ((G.time * 0.8 + k * 0.3) % 1) : 0.15);
        ctx.fillStyle = '#5fe0d0'; ctx.fillRect(9 + k * 8.5, 28 - 18 * f, 4.5, 18 * f);
      }
      outArrow(ctx, b.dir);
      if (!icon) { statusLight(ctx, b.st); progressBar(ctx, b.p, '#5fe0d0'); }
      break;
    }
    case 'fusion': {
      casing(ctx, '#2b3040', '#13161f');
      const on = icon || b.burn > 0;
      ctx.strokeStyle = '#59627a'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(20, 20, 11, 0, 7); ctx.stroke();
      if (on) {
        ctx.save();
        ctx.shadowColor = '#7fe8ff'; ctx.shadowBlur = 10;
        ctx.strokeStyle = '#9ff0ff'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(20, 20, 11, (icon ? 0 : G.time * 4), (icon ? 0 : G.time * 4) + 4.5); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#e8fbff'; ctx.beginPath(); ctx.arc(20, 20, 3.5 + (icon ? 0 : Math.sin(G.time * 9) * 0.6), 0, 7); ctx.fill();
      }
      if (!icon) statusLight(ctx, b.st);
      break;
    }
    case 'qasm': {
      casing(ctx, '#33304a', '#16142a');
      ctx.fillStyle = '#1d1a33'; ctx.fillRect(8, 8, 24, 22);
      const r = recipeById('asm', b.rec);
      ctx.globalAlpha = icon ? 1 : 0.85 + 0.15 * Math.sin(G.time * 6);
      drawItem(ctx, Object.keys(r.out)[0], 20, 19, 1);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(143,108,240,0.8)'; ctx.lineWidth = 1;
      for (let k = 0; k < 3; k++) { const yy = 10 + ((G.time * 12 + k * 7) % 18); ctx.beginPath(); ctx.moveTo(9, yy); ctx.lineTo(31, yy); ctx.stroke(); }
      outArrow(ctx, b.dir);
      if (!icon) { statusLight(ctx, b.st); progressBar(ctx, b.p, '#8f6cf0'); }
      break;
    }
    case 'telepad': {
      const recv = !icon && b.mode === 'recv';
      ctx.fillStyle = '#20243a'; rr(ctx, 3, 3, 34, 34, 8); ctx.fill();
      ctx.strokeStyle = recv ? '#e9b949' : '#6fd6ff'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(20, 20, 13, 0, 7); ctx.stroke();
      const ph = icon ? 0.5 : (G.time * 1.5) % 1;
      ctx.strokeStyle = recv ? `rgba(233,185,73,${1 - ph})` : `rgba(111,214,255,${1 - ph})`; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(20, 20, 4 + ph * 9, 0, 7); ctx.stroke();
      if (icon || recv) outArrow(ctx, b.dir);
      if (!icon) statusLight(ctx, b.st);
      break;
    }
    case 'terminal': {
      casing(ctx, b.mode === 'out' ? '#3a4a5a' : '#3a5a48', b.ad ? '#f2c14e' : '#172029');
      ctx.fillStyle = '#0f1a20'; rr(ctx, 8, 8, 24, 18, 3); ctx.fill();
      const on = icon || b.st !== 'nopower';
      ctx.fillStyle = on ? (b.mode === 'out' ? '#6fb3d9' : '#7cc17f') : '#3a4448';
      ctx.fillRect(10, 10, 20, 2); ctx.fillRect(10, 14, 14, 2); ctx.fillRect(10, 18, 17, 2);
      if (!icon && b.mode === 'out' && b.fi) drawItem(ctx, b.fi, 20, 31, 0.55);
      else { ctx.fillStyle = PAL.brass; ctx.font = '700 8px "IBM Plex Sans KR", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(b.mode === 'out' ? '꺼냄' : '납품', 20, 34); ctx.textAlign = 'left'; }
      if (!icon && b.mode === 'out') outArrow(ctx, b.dir);
      if (!icon) statusLight(ctx, b.st);
      break;
    }
    case 'hubout': {
      casing(ctx, '#4a4128', '#221d10');
      ctx.strokeStyle = PAL.brass; ctx.lineWidth = 2; rr(ctx, 6, 6, 28, 28, 5); ctx.stroke();
      if (!icon && b.fi) drawItem(ctx, b.fi, 20, 20, 0.85);
      else { ctx.fillStyle = PAL.brass; ctx.font = '700 9px "IBM Plex Sans KR", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('창고', 20, 24); ctx.textAlign = 'left'; }
      outArrow(ctx, b.dir);
      if (!icon) statusLight(ctx, b.st);
      break;
    }
    case 'excavator': {
      const S = TS * 3;
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; rr(ctx, 6, 10, S - 8, S - 8, 10); ctx.fill();
      ctx.fillStyle = '#5a5240'; rr(ctx, 4, 4, S - 8, S - 8, 10); ctx.fill();
      ctx.strokeStyle = '#2a2418'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#e0b84a'; for (let k = 0; k < 6; k++) { ctx.save(); ctx.translate(10 + k * 18, 8); ctx.rotate(0.6); ctx.fillRect(0, 0, 10, 4); ctx.restore(); }
      // 회전 버킷 휠
      const spin = icon ? 0.3 : (b.st === 'work' ? G.time * 1.4 : 0);
      ctx.save(); ctx.translate(S / 2, S / 2 + 4); ctx.rotate(spin);
      ctx.strokeStyle = '#3a3428'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(0, 0, 36, 0, 7); ctx.stroke();
      ctx.strokeStyle = '#8a8270'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 36, 0, 7); ctx.stroke();
      for (let k = 0; k < 8; k++) {
        ctx.save(); ctx.rotate(k * Math.PI / 4);
        ctx.fillStyle = '#b9b2a0'; ctx.fillRect(-2, -34, 4, 34);
        ctx.fillStyle = '#d9a441'; rr(ctx, -9, -48, 18, 14, 3); ctx.fill();
        ctx.fillStyle = '#2a2418'; ctx.fillRect(-6, -46, 12, 5);
        ctx.restore();
      }
      ctx.fillStyle = '#4a4436'; ctx.beginPath(); ctx.arc(0, 0, 12, 0, 7); ctx.fill();
      ctx.restore();
      if (!icon) {
        ctx.save(); ctx.scale(3, 3); outArrow(ctx, b.dir); ctx.restore();
        ctx.save(); ctx.translate(4, 4); ctx.scale(1.6, 1.6); statusLight(ctx, b.st); ctx.restore();
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(14, S - 14, S - 28, 5);
        ctx.fillStyle = PAL.brass; ctx.fillRect(14, S - 14, (S - 28) * Math.min(1, b.p), 5);
      }
      break;
    }
    case 'turbine': {
      const S = TS * 3;
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; rr(ctx, 6, 10, S - 8, S - 8, 12); ctx.fill();
      ctx.fillStyle = '#4a525a'; rr(ctx, 4, 4, S - 8, S - 8, 12); ctx.fill();
      ctx.strokeStyle = '#1e2328'; ctx.lineWidth = 3; ctx.stroke();
      // 보일러 통
      ctx.fillStyle = '#7a4a36'; rr(ctx, 12, 14, 34, S - 28, 14); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(16, 18, 6, S - 36);
      const burning = icon || b.burn > 0;
      ctx.fillStyle = burning ? '#ff9a3c' : '#3a3230'; rr(ctx, 18, S - 34, 22, 14, 4); ctx.fill();
      // 터빈 하우징과 회전자
      ctx.fillStyle = '#8a949c'; rr(ctx, 54, 30, 56, 60, 26); ctx.fill();
      ctx.save(); ctx.translate(82, 60); ctx.rotate(icon ? 0.4 : (b.st === 'work' ? G.time * 8 : 0));
      ctx.fillStyle = '#d7dde2';
      for (let k = 0; k < 6; k++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.ellipse(12, 0, 13, 4, 0, 0, 7); ctx.fill(); }
      ctx.fillStyle = PAL.brass; ctx.beginPath(); ctx.arc(0, 0, 6, 0, 7); ctx.fill();
      ctx.restore();
      ctx.fillStyle = PAL.copper; ctx.fillRect(56, 96, 52, 10);
      ctx.fillStyle = '#4fa3d1'; ctx.beginPath(); ctx.arc(S - 14, 14, 5, 0, 7); ctx.fill();
      if (!icon && b.burn > 0) {
        for (let k = 0; k < 4; k++) {
          const ph = (G.time * 0.6 + k / 4) % 1;
          ctx.fillStyle = `rgba(225,225,225,${0.45 * (1 - ph)})`;
          ctx.beginPath(); ctx.arc(29 + ph * 8, 12 - ph * 30, 6 + ph * 10, 0, 7); ctx.fill();
        }
      }
      if (!icon) { ctx.save(); ctx.translate(4, 4); ctx.scale(1.6, 1.6); statusLight(ctx, b.st); ctx.restore(); }
      break;
    }
    case 'launchpad': {
      ctx.fillStyle = '#3a3e42'; rr(ctx, 1, 1, 38, 38, 4); ctx.fill();
      ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]); ctx.strokeRect(4, 4, 32, 32); ctx.setLineDash([]);
      const parts = icon ? 1 : Math.min(1, (b.inv.rocket_part || 0) / ROCKET.rocket_part);
      const lift = icon ? 0 : (b.launch ? Math.max(0, b.launch - 1.5) ** 2 * 18 : 0);
      if (parts > 0 || b.launch) {
        ctx.save(); ctx.translate(20, 20 - lift);
        const hgt = 28 * (b.launch ? 1 : parts);
        ctx.fillStyle = '#e6e9ec';
        ctx.beginPath(); ctx.moveTo(0, 14 - hgt); ctx.lineTo(5, 18 - hgt); ctx.lineTo(5, 14); ctx.lineTo(-5, 14); ctx.lineTo(-5, 18 - hgt); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#d9503f'; ctx.fillRect(-5, 10, 10, 4);
        ctx.beginPath(); ctx.moveTo(-5, 14); ctx.lineTo(-9, 18); ctx.lineTo(-5, 9); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(5, 14); ctx.lineTo(9, 18); ctx.lineTo(5, 9); ctx.closePath(); ctx.fill();
        if (b.launch && b.launch > 0.8) {
          const f = 10 + Math.random() * 8;
          ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.moveTo(-4, 15); ctx.lineTo(0, 15 + f); ctx.lineTo(4, 15); ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(200,200,200,0.35)';
          for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc((k - 1.5) * 8, 22 + lift, 6 + k, 0, 7); ctx.fill(); }
        }
        ctx.restore();
      }
      if (!icon) statusLight(ctx, b.st);
      break;
    }
    case 'floor_brick': case 'floor_metal': case 'floor_concrete':
      drawFloor(ctx, BUILD[b.t].floor, 0, 0);
      break;
    case 'hub': {
      const S = TS * 3;
      ctx.fillStyle = '#2a2f2c'; rr(ctx, 2, 2, S - 4, S - 4, 10); ctx.fill();
      ctx.strokeStyle = PAL.brass; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#353b37'; rr(ctx, 14, 14, S - 28, S - 28, 8); ctx.fill();
      // 입구 표시
      ctx.fillStyle = '#1b1f1d';
      for (let k = 0; k < 3; k++) {
        ctx.fillRect(12 + k * TS, 0, 16, 5); ctx.fillRect(12 + k * TS, S - 5, 16, 5);
        ctx.fillRect(0, 12 + k * TS, 5, 16); ctx.fillRect(S - 5, 12 + k * TS, 5, 16);
      }
      ctx.save(); ctx.translate(S / 2, S / 2 - 8); ctx.rotate(G.time * 0.4);
      ctx.fillStyle = 'rgba(217,164,65,0.3)'; gearPath(ctx, 0, 0, 30, 12, 0); ctx.fill();
      ctx.restore();
      ctx.fillStyle = PAL.brass;
      ctx.font = '700 17px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center'; ctx.fillText('AUTOFAC', S / 2, S / 2 - 2);
      ctx.fillStyle = '#c9c2ae'; ctx.font = '500 11px "IBM Plex Sans KR", sans-serif';
      ctx.fillText(`${WORLDS[worldId()].hub} · 납품`, S / 2, S / 2 + 16);
      ctx.textAlign = 'left';
      break;
    }
  }
}

function drawFloor(ctx, v, px, py) {
  if (v === 1) {
    ctx.fillStyle = '#8a5a44'; ctx.fillRect(px, py, TS, TS);
    ctx.fillStyle = '#6e4636';
    for (let r = 0; r < 4; r++) { ctx.fillRect(px, py + r * 10, TS, 1.5); ctx.fillRect(px + (r % 2 ? 0 : 10) + 0, py + r * 10, 1.5, 10); ctx.fillRect(px + (r % 2 ? 20 : 30), py + r * 10, 1.5, 10); }
  } else if (v === 2) {
    ctx.fillStyle = '#7d8790'; ctx.fillRect(px, py, TS, TS);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) ctx.fillRect(px + 4 + k * 10 + (j % 2) * 4, py + 4 + j * 10, 4, 1.5);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.strokeRect(px + 0.5, py + 0.5, TS - 1, TS - 1);
  } else if (v === 3) {
    ctx.fillStyle = '#9a9a92'; ctx.fillRect(px, py, TS, TS);
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1; ctx.strokeRect(px + 0.5, py + 0.5, TS - 1, TS - 1);
  }
}

// ── 멀리서 볼 때 간단히 그리기 (LOD) ───────────────────
// 축소하면 건물을 색 네모로, 컨베이어·축·전선을 선으로만 그린다. 색별로 모아 한 번에 칠한다.
const LOD_Z = 0.6;
const LOD_CAT = { logi: '#7a6a48', kin: '#8c7d5c', prod: '#5d7184', elec: '#4f6f8f', fluid: '#3f7184', rail: '#6a5a4a',
  drone: '#3f6070', oil: '#5a4a3a', sf: '#6a55a0', space: '#7a7f86', deco: '#4f7a45' };
const LOD_LINE = { belt: '#5e6a72', fastbelt: '#a07a2c', ultrabelt: '#3f9fb8', crossbelt: '#5e6a72', ubelt: '#5e6a72', manifold: '#7d6aa8',
  shaft: '#9aa8b1', cable: '#cf743c', pipe: '#4f8fb0', oilpipe: '#8a6a30', rail: '#9a8a7a' };
function lodColor(b) {
  if (b.t === 'hub') return '#d9a441';
  const def = BUILD[b.t];
  return LOD_CAT[def.cat] || '#6a7378';
}
// 건물 배치가 바뀔 때만 다시 그리는 지도 크기 그림(칸당 LOD_PX)
const LOD_PX = 16, LODC = { c: null, stale: true, n: -1, list: null, w: 0 };
function lodStatic(add, b) {
  const px = b.x * TS, py = b.y * TS;
  const line = LOD_LINE[b.t];
  if (line) {
    const thin = b.t === 'shaft' || b.t === 'cable' || b.t === 'pipe' || b.t === 'oilpipe' ? 10 : 26;
    const horiz = b.t === 'crossbelt' || b.t === 'cable' || b.t === 'pipe' || b.t === 'oilpipe' ? null : (b.dir & 1) === 0;
    if (horiz === null) { add(line, px + 20 - thin / 2, py, thin, TS); add(line, px, py + 20 - thin / 2, TS, thin); }
    else if (horiz) add(line, px, py + 20 - thin / 2, TS, thin);
    else add(line, px + 20 - thin / 2, py, thin, TS);
    return true;
  }
  const sz = (b.w || 1) * TS;
  add(lodColor(b), px + 3, py + 3, sz - 6, sz - 6);
  return false;
}
function fillBatches(ctx, fills) {
  for (const [col, a] of fills) {
    ctx.fillStyle = col;
    ctx.beginPath();
    for (let i = 0; i < a.length; i += 4) ctx.rect(a[i], a[i + 1], a[i + 2], a[i + 3]);
    ctx.fill();
  }
}
function batcher() {
  const fills = new Map();
  return [fills, (col, x, y, w, h) => { let a = fills.get(col); if (!a) fills.set(col, a = []); a.push(x, y, w, h); }];
}
function rebuildLODCache() {
  if (!LODC.c) LODC.c = document.createElement('canvas');
  const c = LODC.c;
  if (c.width !== G.W * LOD_PX || c.height !== G.H * LOD_PX) { c.width = G.W * LOD_PX; c.height = G.H * LOD_PX; }
  const g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
  g.setTransform(LOD_PX / TS, 0, 0, LOD_PX / TS, 0, 0);
  const [fills, add] = batcher();
  for (const b of G.list) lodStatic(add, b);
  fillBatches(g, fills);
  LODC.stale = false; LODC.n = G.list.length; LODC.list = G.list; LODC.w = G.W;
}
function drawLOD(ctx, vis, z, x0, y0, x1, y1) {
  if (LODC.stale || !LODC.c || LODC.n !== G.list.length || LODC.list !== G.list || LODC.w !== G.W) rebuildLODCache();
  const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
  if (x1 > x0 && y1 > y0) ctx.drawImage(LODC.c, x0 * LOD_PX, y0 * LOD_PX, (x1 - x0) * LOD_PX, (y1 - y0) * LOD_PX, x0 * TS, y0 * TS, (x1 - x0) * TS, (y1 - y0) * TS);
  ctx.imageSmoothingEnabled = sm;
  const [fills, add] = batcher();
  const items = [];
  for (const b of G.list) {
    if (!vis(b)) continue;
    if (LOD_LINE[b.t]) { if (b.item && z >= 0.35) items.push(b); continue; }
    const px = b.x * TS, py = b.y * TS;
    if (b._bad >= 5) add('#e0574b', px + 4, py + 4, 12, 12);
    else if (b.st === 'work') add('#7cc17f', px + 4, py + 4, 9, 9);
  }
  fillBatches(ctx, fills);
  if (items.length) {
    const byCol = new Map();
    for (const b of items) {
      const c = (ITEMS[b.item] || {}).c || '#ccc';
      let a = byCol.get(c); if (!a) byCol.set(c, a = []);
      const [ix, iy] = itemPos(b); a.push(ix, iy);
    }
    for (const [c, a] of byCol) {
      ctx.fillStyle = c; ctx.beginPath();
      for (let i = 0; i < a.length; i += 2) ctx.rect(a[i] - 6, a[i + 1] - 6, 12, 12);
      ctx.fill();
    }
  }
}

function drawRuin(ctx, r) {
  ctx.save(); ctx.translate(r.x * TS, r.y * TS);
  if (r.done) {
    ctx.fillStyle = '#4a5a4a'; rr(ctx, 4, 4, 32, 32, 6); ctx.fill();
    ctx.strokeStyle = PAL.brass; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = PAL.brass; gearPath(ctx, 20, 20, 10, 8, G.time * 0.5); ctx.fill();
    ctx.fillStyle = '#4a5a4a'; ctx.beginPath(); ctx.arc(20, 20, 4, 0, 7); ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(20, 32, 16, 5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#5a5249';
    ctx.beginPath(); ctx.moveTo(5, 34); ctx.lineTo(8, 14); ctx.lineTo(15, 18); ctx.lineTo(19, 6); ctx.lineTo(26, 12); ctx.lineTo(33, 9); ctx.lineTo(36, 34); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7a4a2e'; ctx.fillRect(12, 22, 6, 9); ctx.fillRect(24, 18, 5, 13);
    ctx.strokeStyle = '#3a342e'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(10, 27); ctx.lineTo(30, 24); ctx.stroke();
    // 수리 표시
    const pulse = 0.5 + 0.5 * Math.sin(G.time * 3);
    ctx.fillStyle = `rgba(242,193,78,${0.5 + 0.4 * pulse})`;
    ctx.beginPath(); ctx.arc(32, 7, 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#1b1408'; ctx.font = '700 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', 32, 10); ctx.textAlign = 'left';
  }
  ctx.restore();
}

function lvPips(ctx, b) {
  if (!b.lv || b.lv < 2) return;
  ctx.fillStyle = '#f2c14e';
  for (let k = 0; k < b.lv - 1; k++) { ctx.beginPath(); ctx.arc(31 - k * 5, 9, 2, 0, 7); ctx.fill(); }
}

// 메가 프로젝트: 본부 주변에 단계만큼 지어진 모습
function drawMega(ctx) {
  if (!G.hub || !megaActive() || worldId() !== 'home') return;
  const cx = (G.hub.x + 1.5) * TS, cy = (G.hub.y + 1.5) * TS, t = G.time;
  const el = megaDoneOf('elevator'), ring = megaDoneOf('ring'), dy = megaDoneOf('dyson');
  if (ring) {
    ctx.save(); ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(160,190,220,0.55)'; ctx.lineWidth = 10;
    const segs = Math.round(ring / 5 * 24);
    for (let k = 0; k < segs; k++) {
      const a0 = k / 24 * Math.PI * 2 + t * 0.05;
      ctx.beginPath(); ctx.ellipse(0, 0, 260, 110, 0, a0, a0 + Math.PI * 2 / 24 * 0.8); ctx.stroke();
    }
    ctx.restore();
  }
  if (el) {
    const h = 140 * el;
    const g = ctx.createLinearGradient(cx, cy - h, cx, cy);
    g.addColorStop(0, 'rgba(242,193,78,0)'); g.addColorStop(1, 'rgba(242,193,78,0.85)');
    ctx.fillStyle = g; ctx.fillRect(cx - 6, cy - h, 12, h);
    ctx.fillStyle = '#c9d2da';
    for (let k = 1; k <= el; k++) { ctx.fillRect(cx - 16, cy - k * 140 + 10, 32, 6); }
    const car = (t * 0.25) % 1;
    ctx.fillStyle = '#f2c14e'; ctx.fillRect(cx - 9, cy - h * car - 10, 18, 10);
  }
  if (dy) {
    const n = Math.min(80, dy * 6);
    for (let k = 0; k < n; k++) {
      const r = 300 + (k % 5) * 40, a = k * 2.399 + t * (0.15 + (k % 3) * 0.05);
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.45;
      ctx.fillStyle = k % 2 ? '#f2c14e' : '#9fe0ff';
      ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill();
    }
  }
}

// 밤 조명 · 날씨 효과 (화면 좌표)
let lightCanvas = null;
// 불빛: 그라데이션을 불빛마다 새로 만들지 않고 미리 그린 동그라미 하나를 늘려 찍는다
let glowCanvas = null;
function glowSprite() {
  if (glowCanvas) return glowCanvas;
  glowCanvas = document.createElement('canvas'); glowCanvas.width = glowCanvas.height = 128;
  const g = glowCanvas.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return glowCanvas;
}
const LIGHT = { turbine: 3, excavator: 3, fusion: 4, laser: 1.5, resonator: 1.8, charger: 1.4, qasm: 1.5, telepad: 2, refinery: 1.8, launchpad: 2.5, droneport: 1.6, lamp: 5, hub: 4, furnace: 1.8, alloy: 1.8, efurnace: 1.5, coalgen: 1.6, steam: 1.6, station: 1.5 };
function lightOf(b) {
  const r = LIGHT[b.t];
  if (!r) return 0;
  if (b.t === 'hub' || b.t === 'station' || b.t === 'droneport' || b.t === 'launchpad') return r;
  if (b.t === 'lamp') return b.st === 'work' ? r : 0;
  if (b.t === 'furnace' || b.t === 'blastfurnace' || b.t === 'steam' || b.t === 'coalgen' || b.t === 'fusion' || b.t === 'turbine') return b.burn > 0 ? r : 0;
  if (b.t === 'telepad') return r;
  return b.st === 'work' ? r : 0;
}
function drawAtmosphere(ctx, view, cam, vis) {
  const { w, h, dpr } = view;
  const dark = (G.settings && G.settings.noNight) ? 0 : darkness();
  const wx = weather().k;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (dark > 0.01) {
    if (!lightCanvas) lightCanvas = document.createElement('canvas');
    if (lightCanvas.width !== Math.round(w) || lightCanvas.height !== Math.round(h)) { lightCanvas.width = Math.round(w); lightCanvas.height = Math.round(h); }
    const l = lightCanvas.getContext('2d');
    l.globalCompositeOperation = 'source-over';
    l.clearRect(0, 0, w, h);
    l.fillStyle = `rgba(10,16,40,${0.62 * dark})`;
    l.fillRect(0, 0, w, h);
    l.globalCompositeOperation = 'destination-out';
    const z = cam.z, ox = w / 2 - cam.x * z, oy = h / 2 - cam.y * z;
    for (const b of G.list) {
      if (!vis(b)) continue;
      const r = lightOf(b);
      if (!r) continue;
      const sz = (b.w || 1) * TS;
      const cx = (b.x * TS + sz / 2) * z + ox, cy = (b.y * TS + sz / 2) * z + oy, rad = r * TS * z;
      l.drawImage(glowSprite(), cx - rad, cy - rad, rad * 2, rad * 2);
    }
    // 에테르 결정 광맥은 밤에 은은하게 빛난다
    const tx0 = Math.max(0, Math.floor(-ox / z / TS)), ty0 = Math.max(0, Math.floor(-oy / z / TS));
    const tx1 = Math.min(G.W, Math.ceil((w - ox) / z / TS)), ty1 = Math.min(G.H, Math.ceil((h - oy) / z / TS));
    l.fillStyle = 'rgba(0,0,0,0.55)';
    for (let y = ty0; y < ty1; y++) for (let x = tx0; x < tx1; x++) {
      if (G.ore[idx(x, y)] !== CRYSTAL) continue;
      const cx = (x * TS + 20) * z + ox, cy = (y * TS + 20) * z + oy, rad = 0.9 * TS * z;
      l.globalAlpha = 0.75; l.drawImage(glowSprite(), cx - rad, cy - rad, rad * 2, rad * 2); l.globalAlpha = 1;
    }
    ctx.drawImage(lightCanvas, 0, 0, w, h);
  }
  if (wx === 'rain') {
    ctx.strokeStyle = 'rgba(180,210,235,0.35)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    const n = Math.round(w * h / 9000);
    for (let i = 0; i < n; i++) {
      const sx = (hash(i, 7) * w + G.time * 60) % w, sy = (hash(3, i) * h + G.time * 520 * (0.8 + hash(i, i) * 0.4)) % h;
      ctx.moveTo(sx, sy); ctx.lineTo(sx - 3, sy + 12);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(40,60,80,0.10)'; ctx.fillRect(0, 0, w, h);
  } else if (wx === 'wind') {
    ctx.strokeStyle = 'rgba(230,235,225,0.22)'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    const n = Math.round(w * h / 30000);
    for (let i = 0; i < n; i++) {
      const sx = (hash(i, 11) * w * 1.3 + G.time * 420 * (0.7 + hash(i, 2) * 0.6)) % (w * 1.3) - w * 0.15;
      const sy = hash(5, i) * h + Math.sin(G.time * 2 + i) * 6;
      ctx.moveTo(sx, sy); ctx.lineTo(sx + 26, sy);
    }
    ctx.stroke();
  } else if (wx === 'drought') {
    ctx.fillStyle = 'rgba(230,170,70,0.10)'; ctx.fillRect(0, 0, w, h);
  }
}

// 컨베이어 아래를 지나는 축 (얇게 겹쳐 그림)
function drawUnderShaft(ctx, axis, col, ang) {
  ctx.save(); ctx.translate(20, 20); ctx.rotate(axis * Math.PI / 2);
  ctx.fillStyle = 'rgba(30,36,40,0.55)'; ctx.fillRect(-20, -4, 40, 8);
  ctx.fillStyle = col; ctx.globalAlpha = 0.8; ctx.fillRect(-20, -3, 40, 6); ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(30,40,45,0.6)';
  const ph = (ang * 1.6) % 1;
  for (let k = 0; k < 3; k++) ctx.fillRect(-20, -3 + ((k / 3 + ph) % 1) * 6, 40, 1.2);
  ctx.restore();
}

// 컨베이어·분배기 위의 아이템 위치
function itemPos(b) {
  const cx = b.x * TS + 20, cy = b.y * TS + 20;
  if (ROUTERS.has(b.t)) return [cx, cy];
  const p = b.p;
  if (p < 0.5) {
    const f = DIRS[b.from], k = (0.5 - p) * 2;
    return [cx - f[0] * 20 * k, cy - f[1] * 20 * k];
  }
  const o = DIRS[b.dir], k = (p - 0.5) * 2;
  return [cx + o[0] * 20 * k, cy + o[1] * 20 * k];
}

const ROUTERS = new Set(['splitter', 'filter']);
const GROUND_TYPES = new Set(['belt', 'fastbelt', 'ultrabelt', 'crossbelt', 'ubelt', 'manifold', 'shaft', 'cable', 'pipe', 'rail']);

function render(ctx, cam, view, ui) {
  const { w, h, dpr } = view;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#141a1d'; ctx.fillRect(0, 0, w, h);
  const z = cam.z;
  const ox = w / 2 - cam.x * z, oy = h / 2 - cam.y * z;
  ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * ox, dpr * oy);
  ctx.imageSmoothingEnabled = z < 1;

  const x0 = Math.max(0, Math.floor(-ox / z / TS) - 1), y0 = Math.max(0, Math.floor(-oy / z / TS) - 1);
  const x1 = Math.min(G.W, Math.ceil((w - ox) / z / TS) + 1), y1 = Math.min(G.H, Math.ceil((h - oy) / z / TS) + 1);

  if (!terrainCanvas) { buildTerrain(); terrainSmall = null; }
  const sx = x0 * TS, sy = y0 * TS, sw = (x1 - x0) * TS, sh = (y1 - y0) * TS;
  if (z < 0.5) {   // 멀리서는 1/4 크기 지형 그림을 늘려 그린다
    if (!terrainSmall) {
      terrainSmall = document.createElement('canvas');
      terrainSmall.width = G.W * 10; terrainSmall.height = G.H * 10;
      const t2 = terrainSmall.getContext('2d'); t2.imageSmoothingEnabled = true;
      t2.drawImage(terrainCanvas, 0, 0, terrainSmall.width, terrainSmall.height);
    }
    if (sw > 0 && sh > 0) ctx.drawImage(terrainSmall, x0 * 10, y0 * 10, (x1 - x0) * 10, (y1 - y0) * 10, sx, sy, sw, sh);
  } else if (sw > 0 && sh > 0) ctx.drawImage(terrainCanvas, sx, sy, sw, sh, sx, sy, sw, sh);

  // 물결 (가까이 볼 때만)
  ctx.strokeStyle = 'rgba(160,210,230,0.18)'; ctx.lineWidth = 2;
  ctx.beginPath();
  if (z >= 0.5) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    if (G.terrain[idx(x, y)] !== 1) continue;
    const ph = (G.time * 0.5 + hash(x, y)) % 1;
    const px = x * TS + 6 + hash(y, x) * 20, py = y * TS + ph * TS;
    ctx.moveTo(px, py); ctx.lineTo(px + 10, py);
  }
  ctx.stroke();

  // 지도 테두리
  // 지도 테두리: 화면에 보이는 변만 채워 그린다 (큰 사각형 stroke는 아이패드에서 아주 느림)
  ctx.fillStyle = '#0c1012';
  { const MW = G.W * TS, MH = G.H * TS;
    if (y0 <= 0) ctx.fillRect(-6, -6, MW + 12, 6);
    if (y1 >= G.H) ctx.fillRect(-6, MH, MW + 12, 6);
    if (x0 <= 0) ctx.fillRect(-6, sy - 6, 6, sh + 12);
    if (x1 >= G.W) ctx.fillRect(MW, sy - 6, 6, sh + 12); }

  // 바닥
  if (G.floor) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const v = G.floor[idx(x, y)];
    if (v) drawFloor(ctx, v, x * TS, y * TS);
  }
  const vis = b => b.x + 3 >= x0 && b.x <= x1 && b.y + 3 >= y0 && b.y <= y1;
  for (const r of ruins()) if (vis(r)) drawRuin(ctx, r);
  if (z < LOD_Z) drawLOD(ctx, vis, z, x0, y0, x1, y1);
  else for (const pass of [0, 1, 2]) {
    for (const b of G.list) {
      if (!vis(b)) continue;
      const ground = GROUND_TYPES.has(b.t);
      if (pass === 0 && ground) {
        ctx.save(); ctx.translate(b.x * TS, b.y * TS); drawBuilding(ctx, b, false); ctx.restore();
      } else if (pass === 1 && b.t === 'manifold' && b.item) {
        const [ix, iy] = itemPos(b); drawItem(ctx, b.item, ix, iy, 1);
      } else if (pass === 1 && b.t === 'ubelt' && b.item) {
        if (b.ro === 'out' ? b.p > 0.45 : b.p < 0.55) { const [ix, iy] = itemPos(b); drawItem(ctx, b.item, ix, iy, 1); }
      } else if (pass === 1 && b.t === 'crossbelt') {
        for (const l of [b.xh, b.xv]) if (l) drawItem(ctx, l.it, b.x * TS + 20 + DIRS[l.d][0] * (l.p - 0.5) * 40, b.y * TS + 20 + DIRS[l.d][1] * (l.p - 0.5) * 40, 0.9);
      } else if (pass === 1 && isBeltT(b.t) && b.item) {
        const [ix, iy] = itemPos(b); drawItem(ctx, b.item, ix, iy, 1);
      } else if (pass === 2 && !ground) {
        ctx.save(); ctx.translate(b.x * TS, b.y * TS); drawBuilding(ctx, b, false); lvPips(ctx, b); ctx.restore();
        if (b.t === 'splitter' && b.item) drawItem(ctx, b.item, b.x * TS + 20, b.y * TS + 20, 0.8);
      }
    }
  }

  // 화차
  for (const b of G.list) {
    if (b.t !== 'station' || !b.path || !b.cart) continue;
    const c = b.cart, i0 = Math.max(0, Math.min(b.path.length - 1, Math.floor(c.s))), i1 = Math.min(b.path.length - 1, i0 + 1);
    const f = c.s - i0, p0 = b.path[i0], p1 = b.path[i1];
    const cx = (p0[0] + (p1[0] - p0[0]) * f) * TS + 20, cy = (p0[1] + (p1[1] - p0[1]) * f) * TS + 20;
    const horiz = p1[0] !== p0[0];
    ctx.save(); ctx.translate(cx, cy); if (!horiz) ctx.rotate(Math.PI / 2);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(-15, -9, 32, 20);
    ctx.fillStyle = '#7a3e2a'; rr(ctx, -16, -10, 32, 20, 3); ctx.fill();
    ctx.strokeStyle = '#2a1a12'; ctx.lineWidth = 1.5; ctx.stroke();
    if (c.items.length) { ctx.fillStyle = '#e9b949'; ctx.fillRect(-12, -6, 24 * Math.min(1, c.items.length / 40), 12); }
    ctx.restore();
  }

  // 건물 아래로 지나가는 전선 (건물 위에 얇게 표시)
  ctx.lineCap = 'round';
  for (const b of G.list) {
    if (!b.cb || !vis(b)) continue;
    const cx = b.x * TS + 20, cy = b.y * TS + 20;
    for (const pass of [0, 1]) {
      ctx.strokeStyle = pass ? 'rgba(207,116,60,0.95)' : 'rgba(30,18,10,0.7)'; ctx.lineWidth = pass ? 2 : 4;
      ctx.beginPath();
      let any = false;
      for (let d = 0; d < 4; d++) {
        const nb = at(b.x + DIRS[d][0], b.y + DIRS[d][1]);
        if (nb && elecCapable(nb)) { ctx.moveTo(cx, cy); ctx.lineTo(cx + DIRS[d][0] * 20, cy + DIRS[d][1] * 20); any = true; }
      }
      if (!any) { ctx.moveTo(cx - 8, cy); ctx.lineTo(cx + 8, cy); }
      ctx.stroke();
    }
    ctx.fillStyle = elecNet(b) && elecNet(b).gen > 0 ? '#f3c76b' : '#6b4a33';
    ctx.beginPath(); ctx.arc(cx, cy, 3, 0, 7); ctx.fill();
  }

  // 체인과 전선
  ctx.lineCap = 'round';
  for (const [a, list] of CHAIN_LINKS) for (const o of list) {
    if (a.x > o.x || (a.x === o.x && a.y >= o.y) || (!vis(a) && !vis(o))) continue;
    const ax = a.x * TS + 20, ay = a.y * TS + 20, bx = o.x * TS + 20, by = o.y * TS + 20;
    const n = kinNet(a), moving = n && n.ok;
    for (const off of [-6, 6]) {
      const len = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / len * off, ny = (bx - ax) / len * off;
      ctx.strokeStyle = '#1c1a17'; ctx.lineWidth = 4; ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(ax + nx, ay + ny); ctx.lineTo(bx + nx, by + ny); ctx.stroke();
      ctx.strokeStyle = '#8f979d'; ctx.lineWidth = 2.2; ctx.setLineDash([4, 3]);
      ctx.lineDashOffset = moving ? -G.time * 30 * (off > 0 ? 1 : -1) : 0;
      ctx.beginPath(); ctx.moveTo(ax + nx, ay + ny); ctx.lineTo(bx + nx, by + ny); ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  for (const [a, list] of POLE_LINKS) {
    if (a.t !== 'pole') continue;
    for (const o of list) {
      if (o.t === 'pole' && (a.x > o.x || (a.x === o.x && a.y >= o.y))) continue;
      if (o.t === 'cable' || (o.t !== 'pole' && o.cb && !BUILD[o.t].elec)) continue;   // 전선 칸에는 선을 그리지 않는다
      if (!vis(a) && !vis(o)) continue;
      const ax = a.x * TS + 20, ay = a.y * TS + 9, bx = o.x * TS + (o.w ? 60 : 20), by = o.y * TS + (o.t === 'pole' ? 9 : 20);
      const live = elecNet(a) && elecNet(a).gen > 0;
      ctx.strokeStyle = o.t === 'pole' ? (live ? 'rgba(207,116,60,0.9)' : 'rgba(90,70,55,0.9)') : 'rgba(207,116,60,0.35)';
      ctx.lineWidth = o.t === 'pole' ? 1.6 : 1;
      ctx.beginPath(); ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + Math.min(18, Math.hypot(bx - ax, by - ay) * 0.12), bx, by);
      ctx.stroke();
    }
  }
  ctx.lineCap = 'butt';

  // 선택한 건물이 속한 네트워크 강조
  if (ui.sel && !ui.sel.ruin && G.list.includes(ui.sel)) {
    const s = ui.sel;
    let net = null, col = '';
    if (s.kn >= 0 && kinNet(s)) { net = kinNet(s); col = net.ok ? '124,193,127' : '224,87,75'; }
    else if (s.en >= 0 && elecNet(s)) { net = elecNet(s); col = '111,179,217'; }
    else if (s.fn >= 0 && fluidNet(s)) { net = fluidNet(s); col = '79,163,209'; }
    else if (s.on >= 0 && oilNet(s)) { net = oilNet(s); col = '217,164,65'; }
    if (net && net.m.length > 1) {
      const pulse = 0.18 + 0.08 * Math.sin(G.time * 4);
      for (const m of net.m) {
        if (!vis(m)) continue;
        const sz = (m.w || 1) * TS;
        ctx.fillStyle = `rgba(${col},${pulse})`; ctx.fillRect(m.x * TS, m.y * TS, sz, sz);
        ctx.strokeStyle = `rgba(${col},0.8)`; ctx.lineWidth = 1.5; ctx.strokeRect(m.x * TS + 1, m.y * TS + 1, sz - 2, sz - 2);
      }
    }
  }

  drawMega(ctx);
  drawDrones(ctx, vis);

  // 전선 잇기: 시작 전신주의 범위
  if (ui.wireFrom && G.list.includes(ui.wireFrom)) {
    const p = ui.wireFrom;
    ctx.strokeStyle = 'rgba(207,116,60,0.8)'; ctx.lineWidth = 2 / Math.max(0.6, z); ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(p.x * TS + 20, p.y * TS + 20, WIRE_RANGE * TS, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    for (const o of G.list) if (o.t === 'pole' && o !== p && Math.hypot(o.x - p.x, o.y - p.y) <= WIRE_RANGE) {
      ctx.strokeStyle = hasWire(p, o) ? 'rgba(224,87,75,0.9)' : 'rgba(242,210,122,0.9)'; ctx.lineWidth = 2.5;
      ctx.strokeRect(o.x * TS + 2, o.y * TS + 2, TS - 4, TS - 4);
    }
  }

  // 끌기 미리보기 (L자 길)
  if (ui.ghost) {
    const { tool, path } = ui.ghost;
    ctx.globalAlpha = 0.55;
    path.forEach(([x, y, d], i) => {
      const prev = i > 0 ? path[i - 1][2] : d;
      const t = tool === 'shaft' && i > 0 && i < path.length - 1 && (prev & 1) !== (d & 1) ? 'gearbox' : tool;
      const ex = at(x, y);
      ctx.save(); ctx.translate(x * TS, y * TS);
      if (!ex || canStack(tool, ex) || canReplace(tool, ex)) drawBuilding(ctx, { t, x, y, dir: d, inv: {}, out: [], st: 'idle', p: 0, rec: 0 }, true);
      ctx.restore();
    });
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(242,210,122,0.9)'; ctx.lineWidth = 2 / Math.max(0.6, z);
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    path.forEach(([x, y], i) => { const px = x * TS + 20, py = y * TS + 20; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
    ctx.stroke(); ctx.setLineDash([]);
  }

  // 구역 철거 네모
  if (ui.rect) {
    const r = ui.rect, x0 = Math.min(r.x0, r.x1), y0 = Math.min(r.y0, r.y1);
    const w = Math.abs(r.x1 - r.x0) + 1, h = Math.abs(r.y1 - r.y0) + 1;
    ctx.fillStyle = 'rgba(224,87,75,0.18)'; ctx.fillRect(x0 * TS, y0 * TS, w * TS, h * TS);
    ctx.strokeStyle = '#e0574b'; ctx.lineWidth = 2.5 / Math.max(0.6, z);
    ctx.setLineDash([8, 5]); ctx.strokeRect(x0 * TS, y0 * TS, w * TS, h * TS); ctx.setLineDash([]);
  }

  // 통째로 옮기기: 고르는 네모 · 고른 구역 · 옮길 자리 미리보기
  if (ui.mrect) {
    const r = ui.mrect, x0 = Math.min(r.x0, r.x1), y0 = Math.min(r.y0, r.y1);
    const w = Math.abs(r.x1 - r.x0) + 1, h = Math.abs(r.y1 - r.y0) + 1;
    ctx.fillStyle = 'rgba(111,179,217,0.16)'; ctx.fillRect(x0 * TS, y0 * TS, w * TS, h * TS);
    ctx.strokeStyle = '#6fb3d9'; ctx.lineWidth = 2.5 / Math.max(0.6, z);
    ctx.setLineDash([8, 5]); ctx.strokeRect(x0 * TS, y0 * TS, w * TS, h * TS); ctx.setLineDash([]);
  }
  if (ui.msel) {
    const m = ui.msel, off = ui.moveOff;
    const w = (m.x1 - m.x0 + 1) * TS, h = (m.y1 - m.y0 + 1) * TS;
    let bx = m.x0, by = m.y0, bw = w, bh = h;
    if (off && off.tg) {
      if (ui.tool !== 'copy') { ctx.fillStyle = 'rgba(20,26,29,0.35)'; ctx.fillRect(m.x0 * TS, m.y0 * TS, w, h); }   // 옮길 때는 원래 자리를 어둡게
      ctx.globalAlpha = 0.7;
      m.list.forEach((b, i) => {
        const t = off.tg[i], g = Object.assign({}, b, { x: t.x, y: t.y, dir: t.dir });
        if (b.sh != null && (off.r & 1)) g.sh = b.sh ^ 1;
        ctx.save(); ctx.translate(t.x * TS, t.y * TS); drawBuilding(ctx, g, true); ctx.restore();
      });
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(224,87,75,0.45)';
      for (const i of off.bad) { const b = m.list[i], t = off.tg[i], s = (b.w || 1) * TS; ctx.fillRect(t.x * TS, t.y * TS, s, s); }
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      m.list.forEach((b, i) => { const t = off.tg[i], s = b.w || 1; x0 = Math.min(x0, t.x); y0 = Math.min(y0, t.y); x1 = Math.max(x1, t.x + s); y1 = Math.max(y1, t.y + s); });
      bx = x0; by = y0; bw = (x1 - x0) * TS; bh = (y1 - y0) * TS;
    }
    ctx.fillStyle = 'rgba(111,179,217,0.12)'; ctx.fillRect(bx * TS, by * TS, bw, bh);
    ctx.strokeStyle = off && off.err ? '#e0574b' : '#6fb3d9'; ctx.lineWidth = 2.5 / Math.max(0.6, z);
    ctx.setLineDash([8, 5]); ctx.lineDashOffset = -G.time * 12;
    ctx.strokeRect(bx * TS, by * TS, bw, bh); ctx.setLineDash([]); ctx.lineDashOffset = 0;
  }

  // 선택 표시
  if (ui.sel) {
    const s = ui.sel, sz = (s.w || 1) * TS;
    ctx.strokeStyle = '#f2d27a'; ctx.lineWidth = 2.5 / Math.max(0.6, z);
    ctx.setLineDash([6, 4]); ctx.lineDashOffset = -G.time * 12;
    ctx.strokeRect(s.x * TS + 1, s.y * TS + 1, sz - 2, sz - 2);
    ctx.setLineDash([]);
  }

  // 미리보기 (마우스 사용 시)
  if (ui.hover && ui.tool && BUILD[ui.tool]) {
    const err = canPlace(ui.tool, ui.hover.x, ui.hover.y);
    const [x, y] = origin(ui.tool, ui.hover.x, ui.hover.y), bs = bsize(ui.tool);
    ctx.save(); ctx.translate(x * TS, y * TS); ctx.globalAlpha = 0.55;
    drawBuilding(ctx, { t: ui.tool, x, y, dir: ui.dir, inv: {}, out: [], st: 'idle', p: 0, rec: 0 }, true);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = err ? PAL.red : PAL.ok; ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, TS * bs - 2, TS * bs - 2);
    ctx.restore();
  }
  if (ui.hover && ui.tool === 'del') {
    ctx.strokeStyle = PAL.red; ctx.lineWidth = 2;
    ctx.strokeRect(ui.hover.x * TS + 1, ui.hover.y * TS + 1, TS - 2, TS - 2);
  }

  // 떠오르는 글자
  ctx.textAlign = 'center';
  ctx.font = '600 12px "IBM Plex Sans KR", sans-serif';
  for (const f of G.fx) {
    ctx.fillStyle = `rgba(255,236,190,${1 - f.t / 1.2})`;
    ctx.fillText(f.txt, f.x, f.y - f.t * 26);
  }
  ctx.textAlign = 'left';

  drawAtmosphere(ctx, view, cam, vis);
}

// 툴바 아이콘
function drawIcon(canvas, type) {
  const dpr = window.devicePixelRatio || 1, S = 44, big = (BUILD[type] && BUILD[type].size) || 1;
  canvas.width = S * dpr; canvas.height = S * dpr;
  const c = canvas.getContext('2d');
  c.setTransform(dpr * S / (TS * big), 0, 0, dpr * S / (TS * big), 0, 0);
  drawBuilding(c, { t: type, x: 0, y: 0, dir: 0, inv: {}, out: [], st: 'work', p: 0, rec: 0, water: true }, true);
}

function drawItemIcon(canvas, item, size) {
  const dpr = window.devicePixelRatio || 1, S = size || 22;
  canvas.width = S * dpr; canvas.height = S * dpr;
  const c = canvas.getContext('2d');
  c.setTransform(dpr * S / 22, 0, 0, dpr * S / 22, 0, 0);
  drawItem(c, item, 11, 11, 1);
}

// 배치가 바뀌면(망 다시 계산) 축소 화면 그림도 다시 그린다
{ const _rbn = rebuildNets; rebuildNets = function () { LODC.stale = true; return _rbn.apply(this, arguments); }; }
