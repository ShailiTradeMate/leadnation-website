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

// Loads products one after another from the back wall towards the doors, each kept upright.
export function fill(state) {
  const c = containerById(state.container);
  if (c.kind === "tank") return fillTank(c, state.products[0] || {});
  let x = 0, weightLeft = c.payload, cbm = 0;
  const rows = state.products.map((p) => {
    const k = toM(p.mu), pk = packById(p.pack);
    const l = num(p.l) * k, w = (pk.shape === "drum" ? num(p.l) : num(p.w)) * k, h = num(p.h) * k, unitKg = num(p.weight);
    const out = { ok: l > 0 && w > 0 && h > 0, max: 0, loaded: 0, left: 0, a: l, b: w, h, x0: x, nx: 0, ny: 0, nz: 0, walls: 0, shape: pk.shape, limit: "" };
    if (!out.ok) return out;
    let best = null;
    [[l, w], [w, l]].forEach(([a, b]) => {
      const nx = Math.floor((c.L - x + 1e-9) / a), ny = Math.floor((c.W + 1e-9) / b), nz = Math.floor((c.H + 1e-9) / h);
      const cap = nx * ny * nz;
      if (!best || cap > best.cap) best = { a, b, nx, ny, nz, cap };
    });
    const byWeight = unitKg > 0 ? Math.floor(weightLeft / unitKg) : Infinity;
    out.max = Math.min(best.cap, byWeight);
    out.limit = best.cap === 0 ? (h > c.H || Math.min(l, w) > c.W || Math.max(l, w) > c.L ? "size" : "space") : byWeight < best.cap ? "weight" : "space";
    const want = num(p.qty) ? Math.floor(num(p.qty)) : out.max;
    out.loaded = Math.min(want, out.max);
    out.left = Math.max(0, want - out.loaded);
    Object.assign(out, { a: best.a, b: best.b, nx: best.nx, ny: best.ny, nz: best.nz });
    const perWall = best.ny * best.nz;
    out.walls = perWall ? Math.ceil(out.loaded / perWall) : 0;
    out.kg = out.loaded * unitKg;
    out.cbm = out.loaded * l * w * h;
    x += out.walls * best.a; weightLeft -= out.kg; cbm += out.cbm;
    return out;
  });
  const kg = c.payload - weightLeft;
  return { c, rows, total: rows.reduce((s, r) => s + r.loaded, 0), cbm, kg, spacePct: Math.min(100, (cbm / (c.L * c.W * c.H)) * 100),
    weightPct: Math.min(100, (kg / c.payload) * 100), lengthUsed: x };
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
      if (row.tank) return { name: p.name, tank: true, qty: row.loaded, unit: "LTR", packages: `1 x ${r.c.label}`, weightKg: +row.kg.toFixed(2), cbm: +row.cbm.toFixed(3), dims: "" };
      const dims = pk.shape === "drum" ? `${p.l} dia x ${p.h} ${p.mu}` : `${p.l} x ${p.w} x ${p.h} ${p.mu}`;
      return { name: p.name, pack: pk.id, qty: row.loaded || 0, unit: pk.label.split(" ")[0].toUpperCase(), packages: `${fmt(row.loaded || 0, 0)} ${pk.plural}`,
        dims, weightKg: +(row.kg || 0).toFixed(2), cbm: +(row.cbm || 0).toFixed(3) };
    }).filter((p) => p.qty > 0),
    totalCbm: +r.cbm.toFixed(3), totalKg: +r.kg.toFixed(2), spacePct: Math.round(r.spacePct),
  };
}

export const STORE_KEY = "vm_fill_container";
export const PENDING_KEY = "vm_fill_container_pending";
export const loadSaved = () => {
  try { const s = JSON.parse(localStorage.getItem(STORE_KEY) || "null"); return s && Array.isArray(s.products) && s.products.length ? s : null; } catch (_) { return null; }
};
