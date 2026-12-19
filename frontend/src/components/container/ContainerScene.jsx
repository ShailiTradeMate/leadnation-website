import React, { useEffect, useMemo, useRef, useState } from "react";
import { Cube, HandGrabbing, X } from "@phosphor-icons/react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { COLORS } from "@/lib/containerFill";

const BG = 0x050b1a, DECK = 0.02, MAX_INSTANCES = 6000;
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.1, ...o });
const box = (w, h, d, material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); m.position.set(x, y, z); return m; };

function buildShip() {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(-19, -4.6); s.lineTo(11, -4.6); s.quadraticCurveTo(17, -3.4, 20, 0); s.quadraticCurveTo(17, 3.4, 11, 4.6); s.lineTo(-19, 4.6); s.closePath();
  const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 3.2, bevelEnabled: false }), [mat(0x25364f), mat(0x0e2a47)]);
  hull.geometry.rotateX(Math.PI / 2);
  g.add(hull);
  const rail = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(s.getPoints(24).map((p) => new THREE.Vector3(p.x, 0.03, p.y))), new THREE.LineBasicMaterial({ color: 0x7dd3fc }));
  g.add(rail);
  const keel = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: false }), mat(0x7f1d1d));
  keel.geometry.rotateX(Math.PI / 2); keel.position.y = -2.1; keel.scale.set(1.002, 1, 1.002);
  g.add(keel);
  g.add(box(4.2, 5.2, 7.4, mat(0xdfe7f1), -15.6, 2.6, 0), box(4.3, 0.9, 7.5, mat(0x0b1b30), -15.55, 4.1, 0), box(5, 0.25, 8.2, mat(0xc5d0de), -15.6, 5.3, 0));
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.85, 2.2, 20), mat(0x22d3ee)); funnel.position.set(-16.4, 6.5, 0); g.add(funnel);
  g.add(box(0.12, 3, 0.12, mat(0x94a3b8), 17, 1.5, 0));
  const dim = [0x1e3a5f, 0x7c2d12, 0x14532d, 0x374151, 0x713f12];
  [[13.6, 0, 0], [13.6, 0, 1], [-9.2, -3.25, 0], [-3.1, -3.25, 0], [3, -3.25, 0], [9.1, -3.25, 0]].forEach(([x, z, tier], i) =>
    g.add(box(i < 2 ? 4.4 : 6, 2.5, i < 2 ? 2.4 : 2.3, mat(dim[i % dim.length]), x, 1.25 + tier * 2.55, z)));
  return g;
}

const EDGE = { box: 0x38bdf8, reefer: 0xe2e8f0, opentop: 0xfbbf24, flat: 0xfb923c, tank: 0x38bdf8 };
const VIEWS = [["Angle", [0.55, 0.42, 0.78]], ["Side", [0.02, 0.22, 1]], ["Top", [0.18, 0.95, 0.3]], ["End", [1, 0.3, 0.1]]];
function buildContainer(c) {
  const g = new THREE.Group();
  const L = c.L / 2, W = c.W / 2, H = c.H, col = EDGE[c.kind];
  const pts = [];
  const seg = (a, b) => pts.push(...a, ...b);
  [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([sx, sz]) => seg([sx * L, 0, sz * W], [sx * L, H, sz * W]));
  [-1, 1].forEach((sz) => seg([-L, 0, sz * W], [L, 0, sz * W]));
  [-1, 1].forEach((sx) => { seg([sx * L, 0, -W], [sx * L, 0, W]); seg([sx * L, H, -W], [sx * L, H, W]); });
  if (c.kind !== "flat") [-1, 1].forEach((sz) => seg([-L, H, sz * W], [L, H, sz * W]));
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  g.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: col })));
  g.add(box(c.L + 0.12, 0.12, c.W + 0.12, mat(0x1e293b), 0, -0.06, 0));
  const wall = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: c.kind === "flat" ? 0.35 : 0.1, side: THREE.DoubleSide, depthWrite: false });
  if (c.kind !== "flat" && c.kind !== "tank") g.add(box(c.L, H, 0.02, wall, 0, H / 2, -W));
  if (c.kind !== "tank") g.add(box(0.02, H, c.W, wall, -L, H / 2, 0));
  if (c.kind === "flat") g.add(box(0.02, H, c.W, wall, L, H / 2, 0));
  if (c.kind === "box" || c.kind === "reefer") g.add(box(c.L, 0.02, c.W, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.05, depthWrite: false }), 0, H, 0));
  if (c.kind === "reefer") {
    g.add(box(0.45, H, c.W + 0.1, mat(0xe2e8f0), -L - 0.25, H / 2, 0));
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 24), mat(0x0ea5e9)); fan.rotation.z = Math.PI / 2; fan.position.set(-L - 0.5, H * 0.68, 0); g.add(fan);
  }
  const cast = mat(0x94a3b8);
  [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => [0, H].forEach((y) => g.add(box(0.16, 0.16, 0.16, cast, sx * L, y, sz * W)))));
  return g;
}

const liquidLevel = (frac, r) => { // height of liquid in a lying cylinder for a volume fraction
  let lo = -r, hi = r;
  for (let i = 0; i < 24; i++) { const y = (lo + hi) / 2, f = (r * r * Math.acos(-y / r) + y * Math.sqrt(r * r - y * y)) / (Math.PI * r * r); if (f < frac) lo = y; else hi = y; }
  return (lo + hi) / 2;
};

export default function ContainerScene({ result }) {
  const host = useRef(null), api = useRef(null);
  const [failed, setFailed] = useState(false);
  const [touchOn, setTouchOn] = useState(false);
  const [hint, setHint] = useState(false);
  const coarse = useMemo(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches, []);
  const toggle = (on) => { setTouchOn(on); api.current?.setTouch(on); if (on) { setHint(true); setTimeout(() => setHint(false), 4000); } };
  const setView = (dir) => api.current?.view(dir);

  useEffect(() => {
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); } catch (_) { setFailed(true); return undefined; }
    const el = host.current;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); renderer.localClippingEnabled = true;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(BG); scene.fog = new THREE.Fog(BG, 45, 120);
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
    scene.add(new THREE.HemisphereLight(0xbfe9ff, 0x0b1730, 1.15));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(14, 22, 16); scene.add(sun);
    const waterGeo = new THREE.PlaneGeometry(260, 260, 56, 56); waterGeo.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(waterGeo, new THREE.MeshStandardMaterial({ color: 0x0a4a66, roughness: 0.35, metalness: 0.3, flatShading: true }));
    water.position.y = -1.7; scene.add(water);
    const base = Float32Array.from(waterGeo.attributes.position.array);
    const ship = new THREE.Group(); ship.add(buildShip()); scene.add(ship);
    const slot = new THREE.Group(); slot.position.y = DECK; ship.add(slot);
    const controls = new OrbitControls(camera, renderer.domElement);
    Object.assign(controls, { enablePan: false, enableZoom: false, enableDamping: true, maxPolarAngle: Math.PI / 2.15, minPolarAngle: 0.45 });
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
    controls.autoRotateSpeed = 0.55;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    if (coarse) { controls.enabled = false; controls.autoRotate = true; renderer.domElement.style.touchAction = "pan-y"; }
    const state = { anim: null, tank: null, cam: null, dist: 20, target: new THREE.Vector3() };
    const resize = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();

    const clock = new THREE.Clock(), dummy = new THREE.Object3D();
    let raf;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const t = clock.getElapsedTime(), pos = waterGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) { const x = base[i * 3], z = base[i * 3 + 2]; pos.array[i * 3 + 1] = Math.sin(x * 0.22 + t * 0.9) * 0.22 + Math.cos(z * 0.27 + t * 0.7) * 0.18; }
      pos.needsUpdate = true; waterGeo.computeVertexNormals();
      ship.position.y = Math.sin(t * 0.8) * 0.12; ship.rotation.z = Math.sin(t * 0.6) * 0.008; ship.rotation.x = Math.cos(t * 0.5) * 0.006;
      if (state.cam) { camera.position.lerp(state.cam.pos, 0.06); controls.target.lerp(state.cam.target, 0.06); if (camera.position.distanceTo(state.cam.pos) < 0.05) state.cam = null; }
      const a = state.anim;
      if (a) {
        const e = (performance.now() - a.t0) / 1000;
        a.meshes.forEach(({ mesh, items }) => {
          items.forEach((it, i) => {
            const k = Math.min(1, Math.max(0, (e - it.delay) / 0.45)), ease = 1 - Math.pow(1 - k, 3);
            dummy.position.set(it.x, it.y + (1 - ease) * 4, it.z); dummy.scale.set(it.sx * ease, it.sy * ease, it.sz * ease); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
          });
          mesh.instanceMatrix.needsUpdate = true;
        });
        if (e > a.dur + 0.5) state.anim = null;
      }
      const tk = state.tank;
      if (tk) { tk.cur += (tk.to - tk.cur) * 0.05; tk.plane.constant = ship.position.y + DECK + tk.cy + tk.cur; }
      controls.update(); renderer.render(scene, camera);
    };
    tick();
    api.current = {
      slot, state, camera, controls, coarse,
      setTouch(on) {
        controls.enabled = on;
        controls.enableZoom = on;
        controls.autoRotate = !on;
        renderer.domElement.style.touchAction = on ? "none" : "pan-y";
      },
      view(dir) {
        const d = new THREE.Vector3(...dir).normalize().multiplyScalar(state.dist);
        state.cam = { pos: state.target.clone().add(d), target: state.target.clone() };
      },
    };
    return () => { cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); renderer.dispose(); el.removeChild(renderer.domElement); api.current = null; };
  }, []);

  const cid = result.c.id;
  const sig = JSON.stringify(result.rows.map((r) => [r.loaded, r.h, r.x0, r.shape, r.blocks]));
  useEffect(() => {
    const a = api.current; if (!a) return;
    const { slot, state } = a, c = result.c;
    if (slot.userData.cid !== cid) {
      slot.clear(); slot.userData.cid = cid;
      slot.add(buildContainer(c));
      const cargo = new THREE.Group(); cargo.name = "cargo"; slot.add(cargo);
      const far = Math.max(1, 1.3 / a.camera.aspect);
      state.cam = { pos: new THREE.Vector3(6 + c.L * 0.25, 4.6 + c.L * 0.12, 9.5 + c.L * 0.85).multiplyScalar(far), target: new THREE.Vector3(0, c.H * 0.4, 0) };
      state.target.copy(state.cam.target);
      state.dist = state.cam.pos.distanceTo(state.cam.target);
      a.controls.minDistance = state.dist * 0.45;
      a.controls.maxDistance = state.dist * 1.8;
      if (!slot.userData.placed) { slot.userData.placed = true; a.camera.position.copy(state.cam.pos).multiplyScalar(1.5); a.controls.target.copy(state.cam.target); }
    }
    const cargo = slot.getObjectByName("cargo"); cargo.clear(); state.tank = null; state.anim = null;
    if (c.kind === "tank") {
      const r = 1.12, len = c.L - 0.5, cy = c.H / 2, frac = result.rows[0].loaded / c.litres;
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 40), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.16, metalness: 0.6, roughness: 0.3, depthWrite: false }));
      shell.rotation.z = Math.PI / 2; shell.position.y = cy; cargo.add(shell);
      const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
      const liquid = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.04, r - 0.04, len - 0.08, 40), new THREE.MeshStandardMaterial({ color: COLORS[0], clippingPlanes: [plane], side: THREE.DoubleSide, roughness: 0.2 }));
      liquid.rotation.z = Math.PI / 2; liquid.position.y = cy; cargo.add(liquid);
      state.tank = { plane, cy, cur: -r, to: frac <= 0 ? -r - 0.1 : liquidLevel(Math.min(1, frac), r - 0.04) };
      return;
    }
    const total = result.rows.reduce((s, r) => s + r.loaded, 0);
    const k = Math.max(1, Math.ceil(Math.cbrt(total / MAX_INSTANCES)));
    const meshes = []; let order = 0;
    const count = result.rows.reduce((s, r) => s + Math.ceil(r.loaded / (k * k * k)), 0) || 1, dur = Math.min(2.4, 0.6 + count * 0.004);
    result.rows.forEach((r, pi) => {
      if (!r.loaded) return;
      const items = [];
      r.blocks.forEach((b) => {
        const per = b.ny * r.nz, walls = Math.ceil(b.n / per);
        for (let wx = 0; wx < walls; wx += k) for (let z = 0; z < r.nz; z += k) for (let y = 0; y < b.ny; y += k) {
          if (wx * per + z * b.ny + y >= b.n) continue;
          const nx = Math.min(k, walls - wx), nz = Math.min(k, r.nz - z), ny = Math.min(k, b.ny - y);
          items.push({ x: -c.L / 2 + r.x0 + b.x + (wx + nx / 2) * b.a, y: (z + nz / 2) * r.h, z: -c.W / 2 + b.z + (y + ny / 2) * b.b,
            sx: nx * b.a, sy: nz * r.h, sz: ny * b.b, delay: (order++ / count) * dur });
        }
      });
      const g = r.shape === "drum" && k === 1 ? new THREE.CylinderGeometry(0.47, 0.47, 0.98, 18) : new THREE.BoxGeometry(0.955, r.shape === "bag" ? 0.9 : 0.955, 0.955);
      const mesh = new THREE.InstancedMesh(g, mat(COLORS[pi % COLORS.length], { roughness: r.shape === "bag" ? 0.95 : 0.6 }), items.length);
      mesh.frustumCulled = false; cargo.add(mesh); meshes.push({ mesh, items });
    });
    state.anim = { meshes, t0: performance.now(), dur };
  }, [cid, sig]); // eslint-disable-line react-hooks/exhaustive-deps

  if (failed) return <div className="h-full grid place-items-center text-sm text-slate-400 p-6 text-center" data-testid="fmc-scene-fallback">The 3D view is not available on this device. The numbers below are still correct.</div>;
  return (
    <>
      <div ref={host} className="absolute inset-0 cursor-grab active:cursor-grabbing" data-testid="fmc-scene" />
      {coarse && !touchOn && (
        <button type="button" onClick={() => toggle(true)} data-testid="fmc-scene-touch-on"
          className="absolute bottom-3 left-1/2 -translate-x-1/2 text-[12px] font-semibold text-slate-900 bg-cyan-300 px-4 py-2 rounded-full inline-flex items-center gap-1.5 shadow-lg active:scale-95 transition-transform">
          <Cube size={15} weight="fill" /> Tap to turn it in 3D
        </button>
      )}
      {coarse && touchOn && (
        <button type="button" onClick={() => toggle(false)} data-testid="fmc-scene-touch-off"
          className="absolute top-3 right-3 text-[11px] font-semibold text-slate-900 bg-white/90 px-3 py-1.5 rounded-full inline-flex items-center gap-1 active:scale-95 transition-transform">
          <X size={13} weight="bold" /> Done
        </button>
      )}
      {(!coarse || touchOn) && (
        <div className={`absolute left-3 ${coarse ? "bottom-12" : "bottom-3"} flex gap-1.5`} data-testid="fmc-views">
          {VIEWS.map(([label, dir]) => (
            <button key={label} type="button" onClick={() => setView(dir)} data-testid={`fmc-view-${label.toLowerCase()}`}
              className="text-[11px] text-cyan-100 bg-black/45 backdrop-blur border border-white/10 px-2.5 py-1 rounded-full hover:bg-black/70 active:scale-95 transition-all">
              {label}
            </button>
          ))}
        </div>
      )}
      {coarse && touchOn && hint && (
        <div className="absolute bottom-3 right-3 text-[11px] text-slate-200 bg-black/55 backdrop-blur px-3 py-1 rounded-full inline-flex items-center gap-1.5 pointer-events-none whitespace-nowrap">
          <HandGrabbing size={13} /> Drag to turn · pinch to zoom
        </div>
      )}
    </>
  );
}
