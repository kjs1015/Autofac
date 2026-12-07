'use strict';
// ── 드론 ─────────────────────────────────────────────────
// 드론 기지 하나에 드론이 레벨 수만큼(최대 3대) 있다. 건설은 하지 않는다.
//  send : 컨베이어로 받은 물건을 받는 기지(recv)까지 10개씩 날라 준다
//  recv : 드론이 내려놓은 물건을 화살표 쪽으로 내보낸다
//  fuel : 주변 용광로·증기 엔진·화력 발전기에 석탄을 채운다(기지 안 석탄 → 없으면 창고 석탄)
// 드론은 기지에서 전기로 충전하고, 날아가는 동안 배터리를 쓴다.

const DRONE = {
  range: 40,        // 보내기 최대 거리(칸)
  fuelRange: 10,    // 연료 보급 반경(칸)
  speed: 6,         // 칸/초
  load: 10,         // 한 번에 나르는 물건 수
  fuelLoad: 4,      // 한 번에 나르는 석탄 수
  charge: 12,       // 충전 속도(%/초, 전력 100%일 때)
  drain: 1.2,       // 한 칸 날 때 쓰는 배터리(%)
  buffer: 40,       // 보내기·연료 기지가 모아 두는 양
  recvBuffer: 80,
};
const BURNERS = new Set(['furnace', 'blastfurnace', 'steam', 'coalgen', 'turbine']);
const tileDist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function droneCount(b) { return 1 + resLevel('drone'); }
const droneRange = b => (b.ad ? 100 : DRONE.range);
const droneLoad = b => (b.ad ? 20 : DRONE.load);
const fuelRange = b => (b.ad ? 20 : DRONE.fuelRange);

function ensureDrones(b) {
  if (!Array.isArray(b.drones)) b.drones = [];
  while (b.drones.length < droneCount(b)) b.drones.push({ x: b.x, y: b.y, st: 'home', items: [], charge: 100, tx: null, ty: null });
  while (b.drones.length > droneCount(b)) {
    const d = b.drones.pop();
    d.items.forEach(it => refund(it, 1));
  }
}

function recvPorts(b) {
  return G.list.filter(o => o.t === 'droneport' && o.mode === 'recv' && o !== b && tileDist(o, b) <= droneRange(b))
    .sort((p, q) => tileDist(p, b) - tileDist(q, b));
}
function droneTarget(b) {
  if (b.tgt) {
    const [x, y] = b.tgt.split(',').map(Number);
    const t = at(x, y);
    if (t && t.t === 'droneport' && t.mode === 'recv' && tileDist(t, b) <= droneRange(b)) return t;
  }
  const near = recvPorts(b)[0];
  return near || null;
}

// 드론이 x,y 쪽으로 날아간다. 도착하면 true
function flyTo(d, tx, ty, dt) {
  const dx = tx - d.x, dy = ty - d.y, dist = Math.hypot(dx, dy);
  const step = DRONE.speed * (1 + 0.2 * resLevel('drone')) * dt;
  const move = Math.min(step, dist);
  d.charge = Math.max(0, d.charge - move * DRONE.drain);
  if (dist <= step) { d.x = tx; d.y = ty; return true; }
  d.x += dx / dist * step; d.y += dy / dist * step;
  return false;
}

function dronePortTick(b, dt) {
  ensureDrones(b);
  if (b.mode === 'recv') {
    if (b.out.length && pushOut(b, b.out[0])) b.out.shift();
    b.st = b.out.length ? 'work' : 'idle';
    return;
  }
  const power = elecRatio(b);
  const target = b.mode === 'send' ? droneTarget(b) : null;
  let busy = false, noPower = power <= 0;

  for (const d of b.drones) {
    if (d.st === 'home') {
      d.x = b.x; d.y = b.y;
      if (d.charge < 100) d.charge = Math.min(100, d.charge + DRONE.charge * power * dt);
      if (b.mode === 'send') {
        if (!target || !b.out.length) continue;
        const need = tileDist(b, target) * 2 * DRONE.drain + 5;
        if (d.charge < need) continue;
        if (target.out.length >= DRONE.recvBuffer) continue;
        d.items = b.out.splice(0, droneLoad(b));
        d.tx = target.x; d.ty = target.y; d.st = 'go';
      } else if (b.mode === 'fuel') {
        const job = findFuelJob(b);
        if (!job) continue;
        const need = tileDist(b, job) * 2 * DRONE.drain + 5;
        if (d.charge < need) continue;
        const fit = BUILD[job.t].fuelItem || 'coal';   // 아크로는 창고의 흑연 전극
        const n = Math.min(DRONE.fuelLoad, (BUILD[job.t].fuelCap || 8) - job.fuel);
        const fromBuf = fit === 'coal' ? Math.min(n, b.out.filter(i => i === 'coal').length) : 0;
        for (let i = 0; i < fromBuf; i++) b.out.splice(b.out.indexOf('coal'), 1);
        const fromStock = Math.min(n - fromBuf, G.stock[fit] || 0);
        if (fromStock > 0) G.stock[fit] -= fromStock;
        if (fromBuf + fromStock <= 0) continue;
        d.items = new Array(fromBuf + fromStock).fill(fit);
        d.tx = job.x; d.ty = job.y; d.st = 'go';
        job._claimed = G.time;
      }
    } else if (d.st === 'go') {
      busy = true;
      if (flyTo(d, d.tx, d.ty, dt)) {
        const t = at(d.tx, d.ty);
        if (b.mode === 'send' && t && t.t === 'droneport' && t.mode === 'recv') {
          while (d.items.length && t.out.length < DRONE.recvBuffer) t.out.push(d.items.shift());
          if (!d.items.length) { d.st = 'back'; stat('droneTrips'); }
        } else if (b.mode === 'fuel' && t && BURNERS.has(t.t)) {
          while (d.items.length && t.fuel < (BUILD[t.t].fuelCap || 8)) { t.fuel++; d.items.shift(); }
          d.st = 'back'; stat('droneTrips');
        } else {
          d.st = 'back';   // 목적지가 사라졌으면 그대로 돌아온다
        }
      }
    } else if (d.st === 'back') {
      busy = true;
      if (flyTo(d, b.x, b.y, dt)) {
        for (const it of d.items) { if (it === 'coal' && b.out.length < DRONE.buffer) b.out.push(it); else refund(it, 1); }
        d.items = []; d.st = 'home';
      }
    }
  }
  if (b.mode === 'send' && !target) b.st = 'nopower';
  else b.st = busy ? 'work' : (noPower && b.drones.some(d => d.charge < 100) ? 'nopower' : 'idle');
}

function findFuelJob(b) {
  let best = null, bd = 1e9;
  for (const o of G.list) {
    if (!BURNERS.has(o.t) || o.fuel >= (o.t === 'turbine' ? 16 : o.t === 'blastfurnace' ? 1 : 4)) continue;
    if (BUILD[o.t].fuelItem && !(G.stock[BUILD[o.t].fuelItem] >= 1)) continue;
    if (o._claimed && G.time - o._claimed < 6) continue;
    const dist = tileDist(o, b);
    if (dist > fuelRange(b) || dist >= bd) continue;
    best = o; bd = dist;
  }
  return best;
}

function droneAccepts(b, item) {
  if (b.mode === 'send') return b.out.length < DRONE.buffer;
  if (b.mode === 'fuel') return item === 'coal' && b.out.length < DRONE.buffer;
  return false;
}

function droneRefund(b) {
  for (const d of b.drones || []) d.items.forEach(it => refund(it, 1));
}

function setDroneMode(b, mode) {
  if (b.mode === mode) return;
  for (const d of b.drones || []) {
    for (const it of d.items) { if (b.out.length < DRONE.buffer) b.out.push(it); else refund(it, 1); }
    d.items = []; d.st = 'home'; d.x = b.x; d.y = b.y;
  }
  if (mode === 'fuel') { b.out.filter(i => i !== 'coal').forEach(it => refund(it, 1)); b.out = b.out.filter(i => i === 'coal'); }
  b.mode = mode;
  b.tgt = null;
}

// 화면: 기지 위를 나는 드론
function drawDrones(ctx, vis) {
  for (const b of G.list) {
    if (b.t !== 'droneport' || !b.drones) continue;
    b.drones.forEach((d, i) => {
      if (d.st === 'home') return;
      const px = d.x * TS + 20, py = d.y * TS + 20 - 10;
      ctx.save(); ctx.translate(px, py);
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(0, 16, 9, 3.5, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#2a3238'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(8, 8); ctx.moveTo(8, -8); ctx.lineTo(-8, 8); ctx.stroke();
      ctx.fillStyle = b.mode === 'fuel' ? '#cf743c' : '#6fb3d9';
      rr(ctx, -5, -4, 10, 8, 2.5); ctx.fill();
      const spin = G.time * 40 + i;
      ctx.strokeStyle = 'rgba(220,230,235,0.75)'; ctx.lineWidth = 1.4;
      for (const [rx, ry] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) {
        ctx.beginPath(); ctx.moveTo(rx - Math.cos(spin) * 5, ry - Math.sin(spin) * 2); ctx.lineTo(rx + Math.cos(spin) * 5, ry + Math.sin(spin) * 2); ctx.stroke();
      }
      if (d.items.length) drawItem(ctx, d.items[0], 0, 9, 0.55);
      ctx.fillStyle = d.charge < 25 ? '#e0574b' : '#7cc17f';
      ctx.beginPath(); ctx.arc(0, -1, 1.6, 0, 7); ctx.fill();
      ctx.restore();
    });
  }
}
