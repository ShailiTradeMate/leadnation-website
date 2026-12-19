// Container sizes (typical internal metres / payload kg) and the loading maths for Fill My Container.
export const CONTAINERS = [
  { id: "20std", label: "20ft Standard", L: 5.9, W: 2.35, H: 2.39, payload: 28200, kind: "box" },
  { id: "40std", label: "40ft Standard", L: 12.03, W: 2.35, H: 2.39, payload: 26700, kind: "box" },
  { id: "40hc", label: "40ft High Cube", L: 12.03, W: 2.35, H: 2.69, payload: 26500, kind: "box" },
  { id: "20rf", label: "20ft Reefer (refrigerated)", L: 5.44, W: 2.29, H: 2.27, payload: 27400, kind: "reefer" },
  { id: "40rf", label: "40ft Reefer (refrigerated)", L: 11.58, W: 2.29, H: 2.4, payload: 29500, kind: "reefer" },
  { id: "20ot", label: "20ft Open Top", L: 5.89, W: 2.35, H: 2.35, payload: 28100, kind: "opentop" },
  { id: "40ot", label: "40ft Open Top", L: 12.03, W: 2.35, H: 2.35, payload: 26600, kind: "opentop" },
  { id: "20fr", label: "20ft Flat Rack", L: 5.62, W: 2.23, H: 2.23, payload: 27900, kind: "flat" },
  { id: "40fr", label: "40ft Flat Rack", L: 11.65, W: 2.23, H: 1.96, payload: 39000, kind: "flat" },
  { id: "20tk", label: "20ft Tank (liquids)", L: 6.06, W: 2.44, H: 2.59, payload: 26000, kind: "tank", litres: 24000 },
];
export const containerById = (id) => CONTAINERS.find((c) => c.id === id) || CONTAINERS[0];

// Packing types with a typical size in cm (the user can change it).
export const PACKS = [
  { id: "carton", label: "Carton", plural: "cartons", size: [60, 40, 40], shape: "box" },
  { id: "box", label: "Box", plural: "boxes", size: [50, 30, 30], shape: "box" },
  { id: "bag", label: "Bag / Sack", plural: "bags", size: [90, 60, 20], shape: "bag" },
  { id: "pallet", label: "Pallet", plural: "pallets", size: [120, 100, 150], shape: "box" },
  { id: "drum", label: "Drum / Barrel", plural: "drums", size: [58, 58, 88], shape: "drum" },
  { id: "crate", label: "Crate", plural: "crates", size: [100, 80, 80], shape: "box" },
];
export const packById = (id) => PACKS.find((p) => p.id === id) || PACKS[0];

export const MEASURES = [["cm", "cm", 0.01], ["mm", "mm", 0.001], ["in", "inch", 0.0254], ["m", "metre", 1], ["ft", "feet", 0.3048]];
const toM = (mu) => (MEASURES.find((m) => m[0] === mu) || MEASURES[0])[2];
export const convert = (v, from, to) => {
  const n = parseFloat(v);
  if (!(n > 0)) return v;
  return String(+((n * toM(from)) / toM(to)).toFixed(to === "mm" ? 0 : 2));
};

export const COLORS = ["#22d3ee", "#f59e0b", "#34d399", "#f472b6", "#93c5fd"];
export const MAX_PRODUCTS = 5;
const num = (v) => { const n = parseFloat(v); return n > 0 ? n : 0; };

export const newProduct = (pack = "carton", name = "") => {
  const [l, w, h] = packById(pack).size;
  return { name, pack, mu: "cm", l: String(l), w: String(w), h: String(h), weight: "", qty: "" };
};
export const newState = (name = "") => ({ container: "20std", active: 0, products: [newProduct("carton", name)] });

export const DOOR_GAP = 0.05; // metres kept free at the doors so they can close
const EPS = 1e-9, fl = (v) => Math.floor(v + EPS);

// Best floor layout of l x w packages (upright, may be turned 90 degrees) in an X x Y rectangle, built from straight cuts.
export function planner(l, w) {
  const memo = new Map(), small = Math.min(l, w);
  const cuts = (X, a, b) => { const out = []; for (let c = a; c < X - small + EPS; c += a) out.push(c); if (Math.abs(a - b) > EPS) for (let c = b; c < X - small + EPS; c += b) out.push(c); return out; };
  const norms = new Map();
  const normal = (D) => { // lengths that can be made from whole packages, strictly inside D
    const key = Math.round(D * 1e5); let v = norms.get(key); if (v) return v;
    const set = new Set();
    for (let i = 0; i * l < D - EPS && set.size < 400; i++) for (let j = 0; i * l + j * w < D - EPS; j++) if (i + j) set.add(Math.round((i * l + j * w) * 1e5));
    v = [...set].sort((p, q) => p - q).map((t) => t / 1e5); norms.set(key, v); return v;
  };
  const best = (X, Y, d) => {
    if (X + EPS < small || Y + EPS < small) return { n: 0 };
    const key = `${d},${Math.round(X * 1e5)},${Math.round(Y * 1e5)}`;
    let r = memo.get(key); if (r) return r;
    const A = fl(X / l) * fl(Y / w), B = fl(X / w) * fl(Y / l);
    r = A >= B ? { n: A, turn: false } : { n: B, turn: true };
    if (d > 0) {
      const xs = normal(X), ys = normal(Y);
      if (xs.length * ys.length <= 70) { // pinwheel: four blocks around a centre block
        const f = (x, y) => (x + EPS < small || y + EPS < small ? 0 : Math.max(fl(x / l) * fl(y / w), fl(x / w) * fl(y / l)));
        for (const x1 of xs) for (const x2 of xs) { if (x2 <= x1 + EPS) continue; for (const y1 of ys) for (const y2 of ys) { if (y1 <= y2 + EPS) continue;
          const n = f(x1, y1) + f(X - x1, y2) + f(X - x2, Y - y2) + f(x2, Y - y1) + f(x2 - x1, y1 - y2);
          if (n > r.n) r = { n, pin: [x1, x2, y1, y2] }; } }
      }
      cuts(X, l, w).forEach((c) => { const n = best(c, Y, d - 1).n + best(X - c, Y, d - 1).n; if (n > r.n) r = { n, axis: "x", c, d }; });
      cuts(Y, l, w).forEach((c) => { const n = best(X, c, d - 1).n + best(X, Y - c, d - 1).n; if (n > r.n) r = { n, axis: "y", c, d }; });
    }
    memo.set(key, r); return r;
  };
  const emit = (X, Y, d, x, z, out) => {
    const r = best(X, Y, d);
    if (!r.n) return;
    if (r.pin) { const [x1, x2, y1, y2] = r.pin;
      [[x1, y1, 0, 0], [X - x1, y2, x1, 0], [X - x2, Y - y2, x2, y2], [x2, Y - y1, 0, y1], [x2 - x1, y1 - y2, x1, y2]].forEach(([bx, by, ox, oz]) => emit(bx, by, 0, x + ox, z + oz, out)); return; }
    if (r.axis === "x") { emit(r.c, Y, d - 1, x, z, out); emit(X - r.c, Y, d - 1, x + r.c, z, out); return; }
    if (r.axis === "y") { emit(X, r.c, d - 1, x, z, out); emit(X, Y - r.c, d - 1, x, z + r.c, out); return; }
    const a = r.turn ? w : l, b = r.turn ? l : w;
    out.push({ x, z, a, b, nx: fl(X / a), ny: fl(Y / b) });
  };
  const depth = (X, Y) => { const P = fl(X / l) + fl(X / w) + fl(Y / l) + fl(Y / w); return P <= 40 ? 3 : P <= 160 ? 2 : P <= 700 ? 1 : 0; };
  return {
    count: (X, Y) => best(X, Y, depth(X, Y)).n,
    blocks: (X, Y) => { const out = []; emit(X, Y, depth(X, Y), 0, 0, out); return out.sort((p, q) => p.x - q.x || p.z - q.z); },
  };
}

// Shortest length (from the allowed steps) that still holds `floorNeeded` packages on the floor.
function shortest(plan, Lmax, W, l, w, floorNeeded) {
  const nl = fl(Lmax / l), nw = fl(Lmax / w), set = new Set();
  const mix = nl * nw <= 4000;
  for (let i = 0; i <= nl; i++) { if (mix) { for (let j = 0; j <= nw; j++) if (i * l + j * w <= Lmax + EPS) set.add(Math.round((i * l + j * w) * 1e6)); } else set.add(Math.round(i * l * 1e6)); }
  if (!mix) for (let j = 0; j <= nw; j++) set.add(Math.round(j * w * 1e6));
  const cand = [...set].sort((a, b) => a - b).map((v) => v / 1e6);
  let lo = 0, hi = cand.length - 1;
  if (plan.count(cand[hi], W) < floorNeeded) return Lmax;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (plan.count(cand[mid], W) >= floorNeeded) hi = mid; else lo = mid + 1; }
  return cand[lo];
}

// Loads products one after another from the back wall towards the doors, each kept upright.
export function fill(state) {
  const c = containerById(state.container);
  if (c.kind === "tank") return fillTank(c, state.products[0] || {});
  let x = 0, weightLeft = c.payload, cbm = 0;
  const rows = state.products.map((p) => {
    const k = toM(p.mu), pk = packById(p.pack);
    const l = num(p.l) * k, w = (pk.shape === "drum" ? num(p.l) : num(p.w)) * k, h = num(p.h) * k, unitKg = num(p.weight);
    const out = { ok: l > 0 && w > 0 && h > 0, max: 0, loaded: 0, left: 0, h, x0: x, nz: 0, blocks: [], shape: pk.shape, limit: "", kg: 0, cbm: 0, turned: false };
    if (!out.ok) return out;
    const plan = planner(l, w), Lrem = c.L - DOOR_GAP - x, nz = fl(c.H / h);
    const cap = plan.count(Lrem, c.W) * nz;
    const byWeight = unitKg > 0 ? Math.floor(weightLeft / unitKg + EPS) : Infinity;
    out.max = Math.min(cap, byWeight); out.nz = nz;
    out.limit = cap === 0 ? (h > c.H + EPS || Math.min(l, w) > c.W + EPS || Math.min(l, w) > c.L - DOOR_GAP + EPS ? "size" : "space") : byWeight < cap ? "weight" : "space";
    const want = num(p.qty) ? Math.floor(num(p.qty)) : out.max;
    out.loaded = Math.min(want, out.max);
    out.left = Math.max(0, want - out.loaded);
    if (out.loaded > 0) {
      const X = out.loaded >= cap ? Lrem : shortest(plan, Lrem, c.W, l, w, Math.ceil(out.loaded / nz));
      let need = out.loaded, used = 0;
      plan.blocks(X, c.W).forEach((b) => {
        if (need <= 0) return;
        const per = b.ny * nz, n = Math.min(need, b.nx * per);
        out.blocks.push({ ...b, n });
        used = Math.max(used, b.x + Math.ceil(n / per) * b.a); need -= n;
      });
      out.turned = new Set(out.blocks.map((b) => b.a.toFixed(5))).size > 1;
      out.kg = out.loaded * unitKg; out.cbm = out.loaded * l * w * h;
      x += used; weightLeft -= out.kg; cbm += out.cbm;
    }
    return out;
  });
  const kg = c.payload - weightLeft;
  return { c, rows, total: rows.reduce((s, r) => s + r.loaded, 0), cbm, kg, spacePct: Math.min(100, (cbm / (c.L * c.W * c.H)) * 100),
    weightPct: Math.min(100, (kg / c.payload) * 100), lengthUsed: x };
}

// A smaller container that still takes the whole order, or a bigger one when something is left out.
export const FAMILY = { box: ["20std", "40std", "40hc"], reefer: ["20rf", "40rf"], opentop: ["20ot", "40ot"], flat: ["20fr", "40fr"] };
export function containerTip(state, result) {
  const fam = FAMILY[result.c.kind];
  if (!fam || !state.products.every((p) => num(p.qty)) || !result.rows.every((r) => r.ok)) return null;
  const fits = (id) => fill({ ...state, container: id }).rows.every((r) => r.left === 0);
  const at = fam.indexOf(result.c.id), allIn = result.rows.every((r) => r.left === 0);
  if (allIn) { const id = fam.slice(0, at).find(fits); return id ? { id, kind: "smaller", label: containerById(id).label } : null; }
  const id = fam.slice(at + 1).find(fits);
  return id ? { id, kind: "bigger", label: containerById(id).label } : { kind: "many" };
}

function fillTank(c, p) {
  const density = num(p.weight) || 1;
  const max = Math.floor(Math.min(c.litres, c.payload / density));
  const want = num(p.qty) ? Math.floor(num(p.qty)) : Math.floor(max * 0.95);
  const loaded = Math.min(want, max);
  const row = { ok: true, tank: true, max, loaded, left: Math.max(0, want - loaded), kg: loaded * density, cbm: loaded / 1000,
    limit: c.payload / density < c.litres ? "weight" : "space" };
  return { c, rows: [row], total: loaded, cbm: row.cbm, kg: row.kg, spacePct: (loaded / c.litres) * 100, weightPct: Math.min(100, (row.kg / c.payload) * 100), lengthUsed: 0 };
}

const fmt = (n, d = 2) => (+n.toFixed(d)).toLocaleString("en-US");

// What we save on the project so costing and the packing list can use it.
export function buildLoad(state) {
  const r = fill(state);
  return {
    state,
    container: { id: r.c.id, label: r.c.label },
    products: state.products.map((p, i) => {
      const row = r.rows[i] || {}, pk = packById(p.pack);
      if (row.tank) return { name: p.name, hs: p.hs || "", tank: true, qty: row.loaded, unit: "LTR", packages: `1 x ${r.c.label}`, weightKg: +row.kg.toFixed(2), cbm: +row.cbm.toFixed(3), dims: "" };
      const dims = pk.shape === "drum" ? `${p.l} dia x ${p.h} ${p.mu}` : `${p.l} x ${p.w} x ${p.h} ${p.mu}`;
      return { name: p.name, hs: p.hs || "", pack: pk.id, qty: row.loaded || 0, unit: pk.label.split(" ")[0].toUpperCase(), packages: `${fmt(row.loaded || 0, 0)} ${pk.plural}`,
        dims, weightKg: +(row.kg || 0).toFixed(2), cbm: +(row.cbm || 0).toFixed(3) };
    }).filter((p) => p.qty > 0),
    totalCbm: +r.cbm.toFixed(3), totalKg: +r.kg.toFixed(2), spacePct: Math.round(r.spacePct),
  };
}

// How many containers of one type the typed order needs (null when a package cannot go in at all).
function containersNeeded(state, id) {
  const left = state.products.map((p) => Math.floor(num(p.qty)));
  let n = 0;
  while (left.some((q) => q > 0) && n < 60) {
    const idx = left.map((q, i) => (q > 0 ? i : -1)).filter((i) => i >= 0);
    const r = fill({ ...state, container: id, products: idx.map((i) => ({ ...state.products[i], qty: String(left[i]) })) });
    if (!r.total) return null;
    r.rows.forEach((row, k) => { left[idx[k]] -= row.loaded; });
    n++;
  }
  return left.some((q) => q > 0) ? null : n;
}

// Compares the user's own freight quotes: total cost for a typed order, or cost per package when filling to the top.
export function freightTip(state, result) {
  const fam = FAMILY[result.c.kind];
  if (!fam || !result.rows.every((r) => r.ok)) return null;
  const quoted = fam.filter((id) => num(state.rates?.[id]));
  if (!quoted.length) return null;
  const typed = state.products.every((p) => num(p.qty));
  let options;
  if (typed) {
    const total = state.products.reduce((t, p) => t + Math.floor(num(p.qty)), 0);
    options = quoted.map((id) => { const n = containersNeeded(state, id); return n ? { id, label: containerById(id).label, n, cost: n * num(state.rates[id]), per: (n * num(state.rates[id])) / total } : null; });
  } else if (state.products.length === 1) {
    options = quoted.map((id) => { const max = fill({ ...state, container: id }).rows[0].max; return max ? { id, label: containerById(id).label, n: 1, max, cost: num(state.rates[id]), per: num(state.rates[id]) / max } : null; });
  } else return null;
  options = options.filter(Boolean).sort((a, b) => (typed ? a.cost - b.cost : a.per - b.per));
  return options.length ? { mode: typed ? "order" : "each", best: options[0], others: options.slice(1) } : null;
}

// First product and container taken from what the user already entered in the Command Center project.
export function stateFromProject(cur) {
  const s = newState(cur.product || "");
  const unit = cur.unit, qty = parseFloat(cur.quantity) > 0 ? String(Math.floor(parseFloat(cur.quantity))) : "";
  if (PACKS.some((p) => p.id === unit)) s.products[0] = { ...newProduct(unit, cur.product || ""), qty };
  if (unit === "fcl40") s.container = "40std";
  s.products[0].hs = cur.hs || "";
  return s;
}

// Project fields a new Command Center deal takes from a plan made in the standalone tool.
export function projectFromPlan(state) {
  const load = buildLoad(state), first = load.products[0], out = { containerLoad: load, containerType: load.container.label, shipmentMode: "Sea FCL" };
  if (first) {
    out.quantity = first.qty;
    out.unit = first.tank ? "ltr" : ["carton", "box", "bag", "pallet"].includes(first.pack) ? first.pack : "unit";
  }
  const rate = num(state.rates?.[load.container.id]);
  if (rate) {
    out.assumptions = { containerCost: rate };
    if (first && load.products.length === 1) out.costs = { freight: +(rate / first.qty).toFixed(2) };
  }
  return out;
}

export const STORE_KEY = "vm_fill_container";
export const PENDING_KEY = "vm_fill_container_pending";
export const loadSaved = () => {
  try { const s = JSON.parse(localStorage.getItem(STORE_KEY) || "null"); return s && Array.isArray(s.products) && s.products.length ? s : null; } catch (_) { return null; }
};
