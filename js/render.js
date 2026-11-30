'use strict';
// ── 그리기 ───────────────────────────────────────────────
const PAL = {
  grass: ['#3c5536', '#3f5939', '#3a5134', '#425c3b'],
  water: '#24566e', waterHi: '#3a7593',
  steel: '#9aa8b1', steelDark: '#5c6870', casing: '#3b454b', casingEdge: '#20272b',
  brass: '#d9a441', copper: '#cf743c', red: '#e0574b', ok: '#7cc17f', warn: '#e9b949',
  belt: '#262b2e', beltEdge: '#59646b', beltMark: '#56626a',
};
const ST_COLOR = { work: '#7cc17f', idle: '#7f8a8f', nopower: '#e0574b', nofuel: '#e9963b', full: '#e9b949' };

let terrainCanvas = null;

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
    if (G.terrain[i] === 1) {
      x2.fillStyle = PAL.water; x2.fillRect(px, py, TS, TS);
      continue;
    }
    x2.fillStyle = PAL.grass[Math.floor(h * 4)];
    x2.fillRect(px, py, TS, TS);
    // 풀잎
    x2.fillStyle = 'rgba(120,160,90,0.25)';
    for (let k = 0; k < 3; k++) {
      const hx = hash(x * 7 + k, y * 3 - k);
      x2.fillRect(px + hx * 34 + 2, py + hash(x + k, y * 5) * 34 + 2, 2, 4);
    }
    const o = G.ore[i];
    if (o) {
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
function drawBuilding(ctx, b, icon) {
  const t = icon ? 0.6 : G.time;
  const kn = icon ? null : kinNet(b);
  const ang = icon ? 0.3 : (kn ? kn.ang : 0);
  const over = !icon && kn && !kn.ok && kn.load > 0;
  const steelC = over ? '#b86a62' : PAL.steel;
  const working = icon || b.st === 'work';

  switch (b.t) {
    case 'belt': case 'fastbelt': {
      const fast = b.t === 'fastbelt';
      ctx.save(); ctx.translate(20, 20); ctx.rotate(b.dir * Math.PI / 2);
      ctx.fillStyle = PAL.belt; ctx.fillRect(-20, -15, 40, 30);
      ctx.fillStyle = fast ? '#a07a2c' : PAL.beltEdge;
      ctx.fillRect(-20, -16, 40, 3); ctx.fillRect(-20, 13, 40, 3);
      const off = (t * BUILD[b.t].speed) % 1;
      ctx.beginPath(); ctx.rect(-20, -13, 40, 26); ctx.clip();
      ctx.strokeStyle = fast ? '#6d5a35' : PAL.beltMark; ctx.lineWidth = 3;
      ctx.beginPath();
      for (let k = -1; k < 3; k++) {
        const x = -20 + (k + off) * 13.4;
        ctx.moveTo(x - 4, -8); ctx.lineTo(x + 2, 0); ctx.lineTo(x - 4, 8);
      }
      ctx.stroke();
      ctx.restore();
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
    case 'chest': {
      casing(ctx, '#5b4a33', '#2b2218');
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(4, 15); ctx.lineTo(36, 15); ctx.moveTo(4, 27); ctx.lineTo(36, 27); ctx.stroke();
      ctx.fillStyle = PAL.brass; ctx.fillRect(17, 12, 6, 6);
      if (!icon) {
        const fill = Math.min(1, b.out.length / BUILD.chest.store);
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(8, 31, 24, 3);
        ctx.fillStyle = '#e9b949'; ctx.fillRect(8, 31, 24 * fill, 3);
      }
      outArrow(ctx, b.dir);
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
        if (nb && BUILD[nb.t].elec) sides.push(d);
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
      ctx.fillText('본부 · 납품', S / 2, S / 2 + 16);
      ctx.textAlign = 'left';
      break;
    }
  }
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
const GROUND_TYPES = new Set(['belt', 'fastbelt', 'shaft', 'cable']);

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

  if (!terrainCanvas) buildTerrain();
  const sx = x0 * TS, sy = y0 * TS, sw = (x1 - x0) * TS, sh = (y1 - y0) * TS;
  if (sw > 0 && sh > 0) ctx.drawImage(terrainCanvas, sx, sy, sw, sh, sx, sy, sw, sh);

  // 물결
  ctx.strokeStyle = 'rgba(160,210,230,0.18)'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    if (G.terrain[idx(x, y)] !== 1) continue;
    const ph = (G.time * 0.5 + hash(x, y)) % 1;
    const px = x * TS + 6 + hash(y, x) * 20, py = y * TS + ph * TS;
    ctx.moveTo(px, py); ctx.lineTo(px + 10, py);
  }
  ctx.stroke();

  // 지도 테두리
  ctx.strokeStyle = '#0c1012'; ctx.lineWidth = 6;
  ctx.strokeRect(-3, -3, G.W * TS + 6, G.H * TS + 6);

  const vis = b => b.x + 3 >= x0 && b.x <= x1 && b.y + 3 >= y0 && b.y <= y1;
  for (const pass of [0, 1, 2]) {
    for (const b of G.list) {
      if (!vis(b)) continue;
      const ground = GROUND_TYPES.has(b.t);
      if (pass === 0 && ground) {
        ctx.save(); ctx.translate(b.x * TS, b.y * TS); drawBuilding(ctx, b, false); ctx.restore();
      } else if (pass === 1 && (b.t === 'belt' || b.t === 'fastbelt') && b.item) {
        const [ix, iy] = itemPos(b); drawItem(ctx, b.item, ix, iy, 1);
      } else if (pass === 2 && !ground) {
        ctx.save(); ctx.translate(b.x * TS, b.y * TS); drawBuilding(ctx, b, false); ctx.restore();
        if (b.t === 'splitter' && b.item) drawItem(ctx, b.item, b.x * TS + 20, b.y * TS + 20, 0.8);
      }
    }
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
    const { x, y } = ui.hover;
    const err = canPlace(ui.tool, x, y);
    ctx.save(); ctx.translate(x * TS, y * TS); ctx.globalAlpha = 0.55;
    drawBuilding(ctx, { t: ui.tool, x, y, dir: ui.dir, inv: {}, out: [], st: 'idle', p: 0, rec: 0 }, true);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = err ? PAL.red : PAL.ok; ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, TS - 2, TS - 2);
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
}

// 툴바 아이콘
function drawIcon(canvas, type) {
  const dpr = window.devicePixelRatio || 1, S = 44;
  canvas.width = S * dpr; canvas.height = S * dpr;
  const c = canvas.getContext('2d');
  c.setTransform(dpr * S / TS, 0, 0, dpr * S / TS, 0, 0);
  drawBuilding(c, { t: type, x: 0, y: 0, dir: 0, inv: {}, out: [], st: 'work', p: 0, rec: 0, water: true }, true);
}

function drawItemIcon(canvas, item, size) {
  const dpr = window.devicePixelRatio || 1, S = size || 22;
  canvas.width = S * dpr; canvas.height = S * dpr;
  const c = canvas.getContext('2d');
  c.setTransform(dpr * S / 22, 0, 0, dpr * S / 22, 0, 0);
  drawItem(c, item, 11, 11, 1);
}
