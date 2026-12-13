import { planner } from "../frontend/src/lib/containerFill.js"; globalThis.__plan = planner;
// Independent exact floor solver (branch and bound on normal-pattern points) to cross-check the planner on small cases.
function exact(X, Y, l, w, limitMs = 4000) {
  const norm = (D) => { const s = new Set(); for (let i = 0; i * l <= D + 1e-9; i++) for (let j = 0; i * l + j * w <= D + 1e-9; j++) s.add(Math.round((i * l + j * w) * 1e4)); return [...s].sort((a, b) => a - b).map((v) => v / 1e4); };
  const xs = norm(X), zs = norm(Y), pts = []; for (const x of xs) for (const z of zs) pts.push([x, z]);
  let best = 0; const placed = [], t0 = Date.now(); let timedOut = false;
  const free = (x, z, a, b) => x + a <= X + 1e-9 && z + b <= Y + 1e-9 && !placed.some((p) => x < p[0] + p[2] - 1e-9 && p[0] < x + a - 1e-9 && z < p[1] + p[3] - 1e-9 && p[1] < z + b - 1e-9);
  const covered = (x, z) => placed.some((p) => x >= p[0] - 1e-9 && x < p[0] + p[2] - 1e-9 && z >= p[1] - 1e-9 && z < p[1] + p[3] - 1e-9);
  const rec = (i, areaLeft) => {
    if (Date.now() - t0 > limitMs) { timedOut = true; return; }
    if (placed.length > best) best = placed.length;
    if (placed.length + Math.floor(areaLeft / (l * w) + 1e-9) <= best) return;
    for (; i < pts.length; i++) if (!covered(pts[i][0], pts[i][1])) break;
    if (i >= pts.length) return;
    const [x, z] = pts[i];
    for (const [a, b] of l === w ? [[l, w]] : [[l, w], [w, l]]) if (free(x, z, a, b)) { placed.push([x, z, a, b]); rec(i + 1, areaLeft - l * w); placed.pop(); }
    // skip this point: the strip cell up to the next normal z is wasted
    rec(i + 1, areaLeft - 0);
  };
  rec(0, X * Y);
  return { best, timedOut };
}
const rnd = (a, b) => Math.round(a + Math.random() * (b - a));
let n = 0, same = 0, miss = 0, to = 0, worst = 0;
const custom = { id: "t" };
for (let t = 0; t < 160; t++) {
  const l = rnd(45, 130) / 100, w = rnd(45, 130) / 100, X = rnd(200, 420) / 100, Y = 2.35;
  const e = exact(X, Y, l, w, 600); if (e.timedOut) { to++; continue; }
  // planner through fill(): use a 20ft container shortened by a filler product is awkward; call planner via a 1-layer product in custom length
  const r = globalThis.__plan(l, w).count(X, Y);
  n++; if (r === e.best) same++; else { miss++; worst = Math.max(worst, (e.best - r) / e.best); if (miss <= 5) console.log("diff", { X, l, w, planner: r, exact: e.best }); }
}
console.log({ compared: n, identical: same, plannerLower: miss, worstShortfall: (worst * 100).toFixed(1) + "%", exactTimedOut: to });
