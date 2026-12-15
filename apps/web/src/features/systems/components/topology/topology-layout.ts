// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Topology coordinates in a design box of 992 × 312 px inside the card. Nodes are placed in % so links (SVG, same box) line up.
 */
export const BOX = { w: 992, h: 312 };

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const LAYOUT = {
  providers: { x: 17, y: 44, w: 173, h: 238 } as Rect,
  provider: (i: number): Rect => ({ x: 20, y: 70 + i * 53, w: 167, h: 48 }),
  agentRuntime: { x: 247, y: 139, w: 146, h: 89 } as Rect,
  /** Centred above the control plane, which it calls. */
  frontend: { x: 442, y: 28, w: 137, h: 60 } as Rect,
  controlPlane: { x: 428, y: 133, w: 165, h: 124 } as Rect,
  postgres: { x: 628, y: 113, w: 140, h: 63 } as Rect,
  redis: { x: 628, y: 200, w: 140, h: 63 } as Rect,
  /** Worker · Host Agent. */
  right: (i: number): Rect => ({ x: 819, y: 62 + i * 76, w: 160, h: 59 }),
};

export const pct = (r: Rect) => ({
  left: `${(r.x / BOX.w) * 100}%`,
  top: `${(r.y / BOX.h) * 100}%`,
  width: `${(r.w / BOX.w) * 100}%`,
  height: `${(r.h / BOX.h) * 100}%`,
});

const midY = (r: Rect) => r.y + r.h / 2;
const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const mx = (x1 + x2) / 2;
  return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
};

/** Every link as an SVG path; `to` marks an arrowhead at the end. */
export function links(): { d: string; arrow: boolean }[] {
  const L = LAYOUT;
  const ar = L.agentRuntime;
  const cp = L.controlPlane;
  const cpTop = { x: cp.x + cp.w / 2, y: cp.y };
  const out: { d: string; arrow: boolean }[] = [];
  for (let i = 0; i < 4; i++) {
    const p = L.provider(i);
    out.push({ d: curve(p.x + p.w, midY(p), ar.x, midY(ar)), arrow: i === 1 });
  }
  out.push({ d: `M${ar.x + ar.w},${midY(ar)} L${cp.x},${midY(ar)}`, arrow: true });
  const fe = L.frontend;
  out.push({ d: `M${fe.x + fe.w / 2},${fe.y + fe.h} L${cpTop.x},${cpTop.y}`, arrow: true });
  out.push({ d: curve(cp.x + cp.w, cp.y + 40, L.postgres.x, midY(L.postgres)), arrow: true });
  out.push({ d: curve(cp.x + cp.w, cp.y + cp.h - 34, L.redis.x, midY(L.redis)), arrow: true });
  const pgX = L.postgres.x + L.postgres.w / 2;
  out.push({ d: `M${pgX},${L.postgres.y + L.postgres.h} L${pgX},${L.redis.y}`, arrow: true });
  // The worker reads the database and takes its jobs from Redis.
  const worker = L.right(0);
  out.push({ d: curve(L.postgres.x + L.postgres.w, midY(L.postgres), worker.x, midY(worker)), arrow: true });
  out.push({ d: curve(L.redis.x + L.redis.w, midY(L.redis), worker.x, midY(worker) + 10), arrow: false });
  // The control plane calls the host agent itself: a line out between the two stores.
  const gapY = (L.postgres.y + L.postgres.h + L.redis.y) / 2;
  const fanX = L.postgres.x + L.postgres.w + 8;
  out.push({ d: `M${cp.x + cp.w},${gapY} L${fanX},${gapY}`, arrow: false });
  for (const i of [1]) {
    const r = L.right(i);
    out.push({ d: curve(fanX, gapY, r.x, midY(r)), arrow: true });
  }
  return out;
}
