// ModalBee.jsx — Animated bee for modal footers
// Route recorded via modal-bee-test.html on 2026-12-08
// Catmull-Rom spline + directional frame switching, same system as garden canvas bee

import { useEffect, useRef } from 'react';
import './ModalBee.css';

// Route recorded by Rob — 7 waypoints in 320×90px space
const RAW_WAYPOINTS = [
  { x: 63,  y: 41 },
  { x: 125, y: 21 },
  { x: 175, y: 41 },
  { x: 225, y: 19 },
  { x: 259, y: 42 },
  { x: 172, y: 18 },
  { x: 114, y: 47 },
];

const SCALE     = 3;    // render at 3× then display at 1× via CSS — crisp downscale
const BEE_SIZE  = 36 * SCALE;
const SPEED     = 27 * SCALE;  // scale speed to match
const WING_FPS  = 6;

// Scale the waypoints up to match the larger canvas
const SCALED_WAYPOINTS = RAW_WAYPOINTS.map(p => ({ x: p.x * SCALE, y: p.y * SCALE }));

const FRAME_SRCS = {
  right_up:    '/creatures/bee/Bee-Up-Right.png',
  right_down:  '/creatures/bee/Bee-Down-Right.png',
  left_up:     '/creatures/bee/Bee-Up-Left.png',
  left_down:   '/creatures/bee/Bee-Down-Left.png',
  vert_up_r:   '/creatures/bee/VertBee-Up-Right.png',
  vert_down_r: '/creatures/bee/VertBee-Down-Right.png',
  vert_up_l:   '/creatures/bee/VertBee-Up-Left.png',
  vert_down_l: '/creatures/bee/VertBee-Down-Left.png',
};

// ── Catmull-Rom spline ──────────────────────────────────────────────────────
function catmullRomSmooth(pts, tension = 0.25, subdivisions = 20) {
  if (pts.length < 2) return pts;
  const result = [];
  const p = [pts[pts.length - 2], pts[pts.length - 1], ...pts, pts[0], pts[1]];
  for (let i = 2; i < p.length - 2; i++) {
    const p0 = p[i-2], p1 = p[i-1], p2 = p[i], p3 = p[i+1];
    for (let t = 0; t < subdivisions; t++) {
      const t1 = t / subdivisions, t2 = t1*t1, t3 = t2*t1;
      result.push({
        x: 0.5*((2*p1.x)+(-p0.x+p2.x)*t1+(2*p0.x-5*p1.x+4*p2.x-p3.x)*t2+(-p0.x+3*p1.x-3*p2.x+p3.x)*t3),
        y: 0.5*((2*p1.y)+(-p0.y+p2.y)*t1+(2*p0.y-5*p1.y+4*p2.y-p3.y)*t2+(-p0.y+3*p1.y-3*p2.y+p3.y)*t3),
      });
    }
  }
  return result;
}

function buildDistances(pts) {
  const d = [0];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[i-1].x, dy = pts[i].y - pts[i-1].y;
    d.push(d[i-1] + Math.sqrt(dx*dx + dy*dy));
  }
  return d;
}

function posOnPath(pts, dists, totalLen, dist) {
  dist = ((dist % totalLen) + totalLen) % totalLen;
  let lo = 0, hi = dists.length - 1;
  while (lo < hi - 1) { const mid = (lo+hi)>>1; if (dists[mid] <= dist) lo=mid; else hi=mid; }
  const t  = (dist - dists[lo]) / (dists[hi] - dists[lo] || 1);
  const p0 = pts[lo], p1 = pts[hi] || pts[0];
  return {
    x: p0.x + (p1.x - p0.x) * t,
    y: p0.y + (p1.y - p0.y) * t,
    angle: Math.atan2(p1.y - p0.y, p1.x - p0.x),
  };
}

function getFrameKey(angle, wing) {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const isVert    = Math.abs(sin) > 0.5 && Math.abs(cos) < 0.5;
  const goingRight = cos >= 0;
  const w = wing ? 'down' : 'up';
  if (isVert) return goingRight ? `vert_${w}_r` : `vert_${w}_l`;
  return goingRight ? `right_${w}` : `left_${w}`;
}

// Pre-build smoothed path once (scaled up for crisp rendering)
const SMOOTH_PATH  = catmullRomSmooth(SCALED_WAYPOINTS, 0.25, 20);
const SMOOTH_DISTS = buildDistances(SMOOTH_PATH);
const TOTAL_LEN    = SMOOTH_DISTS[SMOOTH_DISTS.length - 1];

export default function ModalBee() {
  const canvasRef  = useRef(null);
  const imgsRef    = useRef({});
  const rafRef     = useRef(null);
  const stateRef   = useRef({ dist: 0, wingPhase: false, lastWingFlip: 0, lastTime: null });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    // Load all frames
    let loaded = 0;
    const total = Object.keys(FRAME_SRCS).length;
    Object.entries(FRAME_SRCS).forEach(([key, src]) => {
      const img = new Image();
      img.onload  = () => { imgsRef.current[key] = img; loaded++; if (loaded === total) startAnim(); };
      img.onerror = () => { loaded++; if (loaded === total) startAnim(); };
      img.src = src;
    });

    function startAnim() {
      function tick(now) {
        const s = stateRef.current;
        const dt = s.lastTime === null ? 0 : Math.min((now - s.lastTime) / 1000, 0.05);
        s.lastTime = now;
        s.dist += SPEED * dt;

        const pos = posOnPath(SMOOTH_PATH, SMOOTH_DISTS, TOTAL_LEN, s.dist);

        if (now - s.lastWingFlip > 1000 / WING_FPS) {
          s.wingPhase = !s.wingPhase;
          s.lastWingFlip = now;
        }

        const frameKey = getFrameKey(pos.angle, s.wingPhase);
        const img = imgsRef.current[frameKey];

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (img) {
          ctx.drawImage(img,
            pos.x - BEE_SIZE / 2,
            pos.y - BEE_SIZE / 2,
            BEE_SIZE, BEE_SIZE
          );
        }

        rafRef.current = requestAnimationFrame(tick);
      }
      rafRef.current = requestAnimationFrame(tick);
    }

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <div className="modal-bee-wrap">
      <canvas ref={canvasRef} width={320 * SCALE} height={90 * SCALE} className="modal-bee-canvas" />
    </div>
  );
}
