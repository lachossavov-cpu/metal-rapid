/* Триизмерните неща на сайта: детайлите от рафта, които се вдигат и се въртят, и заготовката в машините.
   Моделите са правени по снимките на истинските детайли. Зарежда се чак когато стигнете до рафта. */
import * as THREE from "./vendor/three-0.170.0.module.min.js";
const { Vector3: V3, Quaternion: Q4, Color, Matrix4 } = THREE;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, soft = t => t * t * (3 - 2 * t);
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;

/* ---------- метал ---------- */
const TONE = { // цвят, грапавост
  alu: [.80, .815, .84, .33], steel: [.60, .61, .625, .27], bronze: [.83, .545, .32, .30], brass: [.89, .68, .28, .27], gray: [.42, .425, .44, .34], jaw: [.40, .405, .42, .36], bar: [.66, .67, .69, .25]
};
/* една картинка с фини следи от ножа: два канала наклон, един канал височина */
const marks = (() => {
  const n = 512, h = new Float32Array(n * n); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [cells, amp] of [[256, .16], [128, .3], [64, .5], [32, .6], [12, .8], [5, .9]]) {
    const g = Float32Array.from({ length: cells * cells }, () => rnd() * 2 - 1);
    for (let y = 0; y < n; y++) { const fy = y / n * cells, y0 = fy | 0, ty = soft(fy - y0), a = y0 % cells * cells, b = (y0 + 1) % cells * cells; for (let x = 0; x < n; x++) { const fx = x / n * cells, x0 = fx | 0, tx = soft(fx - x0), c = x0 % cells, d = (x0 + 1) % cells; h[y * n + x] += amp * mix(mix(g[a + c], g[a + d], tx), mix(g[b + c], g[b + d], tx), ty); } }
  }
  const px = new Uint8Array(n * n * 4), at = (x, y) => h[(y + n) % n * n + (x + n) % n];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4; px[o] = clamp(128 + 240 * (at(x + 1, y) - at(x - 1, y)), 0, 255); px[o + 1] = clamp(128 + 240 * (at(x, y + 1) - at(x, y - 1)), 0, 255); px[o + 2] = clamp(128 + 55 * at(x, y), 0, 255); px[o + 3] = 255; }
  const t = new THREE.DataTexture(px, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
})();
const metal = (kind, o = {}) => {
  const [r, g, b, ro] = TONE[kind], m = new THREE.MeshPhysicalMaterial({ metalness: 1, roughness: ro, anisotropy: o.flat ? 0 : .5, anisotropyRotation: Math.PI / 2 }); m.color.setRGB(r, g, b);
  m.vertexTangents = true; const u = m.userData.u = { tMark: { value: marks }, uFlat: { value: o.flat || 0 }, uDark: { value: o.dark ?? -1e4 }, uCut: { value: new THREE.Vector4(1e4, 1e4, 0, 0) }, uAmp: { value: o.amp ?? .30 }, uScale: { value: o.scale ?? 1 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float ao;varying float vAo;varying vec3 vP;varying vec3 vN0;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAo=ao;vP=position;vN0=normal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
uniform mat3 normalMatrix;uniform sampler2D tMark;uniform float uFlat,uDark,uAmp,uScale;uniform vec4 uCut;varying float vAo;varying vec3 vP;varying vec3 vN0;`)
      .replace("#include <roughnessmap_fragment>", `
vec3 q=vP*uScale;float rr=length(q.xy);vec3 er=vec3(q.xy/max(rr,.02),0.),n0=normalize(vN0);
float mill=max(min(uFlat,1.),smoothstep(.05,.11,abs(dot(n0.xy,vec2(-er.y,er.x)))));
vec3 fine=texture2D(tMark,vec2(rr,q.z)*.075).xyz-.5,wide=texture2D(tMark,vec2(rr,q.z)*.011+.3).xyz-.5;
vec2 fl=abs(n0.z)>.7?q.xy:abs(n0.x)>abs(n0.y)?q.yz:q.xz;vec3 grain=texture2D(tMark,fl*vec2(.016,.12)).xyz-.5;float sweep=0.;
if(uFlat>1.5){float w=mod(fl.y+31.,62.)-31.;vec2 a=vec2((fl.x-sqrt(max(0.,38.*38.-w*w)))*.05,floor((fl.y+31.)/62.)*.37);grain=texture2D(tMark,a).xyz-.5;grain.x*=.4;sweep=texture2D(tMark,a*.23+.5).z-.5;}
float spot=texture2D(tMark,vec2(q.x+q.z*.6,q.y-q.z*.4)*.0045).z-.5,skin=step(q.z,uDark);
float roughnessFactor=roughness+spot*.12+wide.z*.10*(1.-mill)+mill*.05+grain.z*.10*mill+skin*.2+sweep*.3;diffuseColor.rgb*=1.+sweep*.5;
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.175,.115),skin);
float over=max(smoothstep(-.3,.3,q.z-uCut.x),smoothstep(-.3,.3,rr-uCut.y))*uCut.z;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.11,.07),over*.86);roughnessFactor+=over*.12;`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
vec3 dg=(er*fine.x+vec3(0.,0.,fine.y)+(er*wide.x+vec3(0.,0.,wide.y))*.35)*(1.-mill)*uAmp;dg+=vec3(grain.y,grain.x*.3,grain.y*.7)*mill*uAmp*.38;dg-=n0*dot(dg,n0);normal=normalize(normal-normalMatrix*dg);`)
      .replace("#include <aomap_fragment>", `float occ=pow(clamp(vAo,0.,1.),.95);vec3 occ3=mix(material.specularColor*material.specularColor*.42,vec3(1.),occ);reflectedLight.indirectSpecular*=occ3;reflectedLight.indirectDiffuse*=occ;reflectedLight.directSpecular*=occ;`);
  };
  return m;
};
const tangents = g => { const p = g.attributes.position, t = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y); if (r < 1e-3) t[i * 4] = 1; else { t[i * 4] = -y / r; t[i * 4 + 1] = x / r; } t[i * 4 + 3] = 1; } g.setAttribute("tangent", new THREE.BufferAttribute(t, 4)); return g; };

/* ---------- моделите ---------- */
const LOOK = { // материал и как да застане в началото: наклон, завъртане
  "glava-prorezi": ["steel"], "vtulka-korona": ["bronze", { dark: 5 }], "cilindar-otvor": ["alu"], "shtucer-shestosten": ["bronze", {}, "lying"], "nakraynik-konus": ["bronze"], "traba-flanec": ["alu"], "gayka-shestosten": ["bronze"], "prasten-mesing": ["bronze"], "nakraynik-kanali": ["brass"], "polusfera": ["steel"], "prasten-rezba": ["alu"], "reshetka": ["gray"], "kapachka": ["steel"], "os-kanal": ["steel"], "vtulka-bord": ["bronze"], "vtulka-kanali": ["alu"], "tyalo-rezba": ["steel"], "tyalo-stapala": ["steel"]
};
const files = new Map();
const geometry = id => files.get(id) || files.set(id, (async () => {
  const r = await fetch(new URL(`3d/${id}.bin?v=20`, import.meta.url)); if (!r.ok) throw Error(id);
  const b = await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(), dv = new DataView(b), nv = dv.getUint32(0, true), nt = dv.getUint32(4, true), k = dv.getFloat32(8, true) / 16000, B = new Uint8Array(b, 12);
  let o = 0; const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), ao = new Float32Array(nv), idx = new Uint32Array(nt * 3);
  for (let a = 0; a < 3; a++) { let v = 0; for (let i = 0; i < nv; i++) { const z = B[o + i] | B[o + nv + i] << 8; v += z >> 1 ^ -(z & 1); pos[i * 3 + a] = v * k; } o += nv * 2; }
  for (let i = 0; i < nv; i++) { let x = (B[o + i] << 24 >> 24) / 127, y = (B[o + nv + i] << 24 >> 24) / 127; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const q = x; x = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(q)) * (y >= 0 ? 1 : -1); } const l = Math.hypot(x, y, z); nor[i * 3] = x / l; nor[i * 3 + 1] = y / l; nor[i * 3 + 2] = z / l; }
  o += nv * 2; for (let i = 0; i < nv; i++) ao[i] = B[o + i] / 255; o += nv;
  const n = nt * 3; let hi = -1; for (let i = 0; i < n; i++) { const d = B[o + i] | B[o + n + i] << 8 | B[o + 2 * n + i] << 16, v = hi + 1 - d; idx[i] = v; if (v > hi) hi = v; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("ao", new THREE.BufferAttribute(ao, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return tangents(g);
})().catch(e => { files.delete(id); throw e; })).get(id);

/* ---------- платно ---------- */
const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
R.setClearColor(0, 0); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; const C = R.domElement; C.className = "gl"; C.setAttribute("aria-hidden", "true");
const pm = new THREE.PMREMGenerator(R), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 1, 20000);
/* светлината избледнява към ръба на платното, както при истински софтбокс: преливане вместо ивици */
const glow = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"), d = x.createImageData(128, 128); for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { const e = v => { const t = Math.min(v, 127 - v) / 46; return soft(clamp(t, 0, 1)); }, o = (j * 128 + i) * 4; d.data[o] = d.data[o + 1] = d.data[o + 2] = 255; d.data[o + 3] = 255 * e(i + .5) * (.35 + .65 * e(j + .5)); } x.putImageData(d, 0, 0); return new THREE.CanvasTexture(c); })();
const panel = (S, az, el, d, w, h, power, tint = [1, 1, 1]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, alphaMap: null, map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false })), a = az * Math.PI / 180, e = el * Math.PI / 180; m.material.color.setRGB(...tint.map(t => t * power)); m.position.set(d * Math.cos(e) * Math.sin(a), d * Math.sin(e), d * Math.cos(e) * Math.cos(a)); m.lookAt(0, 0, 0); S.add(m); return m; };
/* студио с меки светлини: високи ленти отстрани дават дългите отблясъци по стругованите стени */
const studio = () => {
  const S = new THREE.Scene(); S.background = new Color().setRGB(.045, .05, .06);
  panel(S, 0, 90, 5, 9, 9, .55, [1, .99, .97]); panel(S, 180, 52, 5, 8, 4.4, 2.3, [.97, .985, 1]); panel(S, -30, 46, 5, 3.4, 2.6, 1.5, [1, .98, .95]);
  panel(S, -64, 4, 5, 2.7, 10, 2.9, [1, .97, .93]); panel(S, -26, 0, 5, .9, 10, 1.25, [1, 1, 1]); panel(S, 30, 0, 5, 1.5, 10, .85, [.95, .975, 1]); panel(S, 72, 4, 5, 2.6, 10, 3.1, [.90, .95, 1]); panel(S, 128, 0, 5, 2.4, 10, 2.2, [1, .98, .95]); panel(S, -122, 0, 5, 2.6, 10, 2.2, [.96, .98, 1]);
  panel(S, 0, -90, 5, 9, 9, .22, [1, .97, .93]); const t = pm.fromScene(S, .006).texture; return t;
};
/* светлината в машината се взима от самата снимка, плюс лампата отгоре */
const inside = (img, k) => {
  const S = new THREE.Scene(), c = document.createElement("canvas"); c.width = 256; c.height = 128; const x = c.getContext("2d"); x.filter = "blur(5px)"; x.drawImage(img, 0, 0, 128, 128); x.save(); x.translate(256, 0); x.scale(-1, 1); x.drawImage(img, 0, 0, 128, 128); x.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide }); m.color.setScalar(k.sky); S.background = new Color().setScalar(.05); S.add(new THREE.Mesh(new THREE.SphereGeometry(9, 32, 16), m));
  panel(S, 10, 62, 5, 5, 1.5, 5.5 * k.lamp, [1, .99, .96]); panel(S, 35, 14, 5, 1.1, 5, 2.4 * k.lamp, [.96, .98, 1]); panel(S, 150, 40, 5, 4, 1.2, 3 * k.lamp); return pm.fromScene(S, .01).texture;
};
const box = { w: 0, h: 0 };
const fit = (host, dprMax = 2) => { const w = host.clientWidth, h = host.clientHeight, d = Math.min(devicePixelRatio || 1, dprMax); if (C.parentNode !== host) host.append(C); if (box.w !== w || box.h !== h || R.getPixelRatio() !== d) { box.w = w; box.h = h; R.setPixelRatio(d); R.setSize(w, h, false); } };
let job = null, raf = 0, last = 0;
const tick = t => { raf = 0; const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; if (job && !document.hidden && job(dt, t) !== false) wake(); };
const wake = () => { if (!raf) raf = requestAnimationFrame(tick); };
document.addEventListener("visibilitychange", () => { last = performance.now(); if (job) wake(); });

/* ================= детайлът в ръка ================= */
const hand = (() => {
  let env, host, mesh, id = "", W = null, on = false; const S = { q: new Q4(), v: new V3(), zoom: 1, zoomTo: 1, t: 1, dir: 1, idle: 9, x: 0, y: 0 };
  const qs = new Q4(), qa = new Q4(), qb = new Q4(), ax = new V3(), tilt = (e, l = 0, s = 0) => new Q4().setFromEuler(new THREE.Euler(-Math.PI / 2 + e, 0, 0, "XYZ")).premultiply(new Q4().setFromAxisAngle(new V3(0, 0, 1), l)).multiply(new Q4().setFromAxisAngle(new V3(0, 0, 1), s));
  const mats = {}, D = 100;
  const layout = () => { fit(host); cam.fov = 24; cam.aspect = box.w / box.h; cam.near = 5; cam.far = 400; cam.position.set(0, 0, D); cam.quaternion.identity(); cam.updateProjectionMatrix(); };
  const ppu = () => box.h / (2 * D * Math.tan(cam.fov * Math.PI / 360)); // пиксели за единица в равнината на детайла
  const frame = dt => {
    if (!on || !mesh) return false; if (host.clientWidth !== box.w || host.clientHeight !== box.h) layout();
    S.t = clamp(S.t + S.dir * dt / (S.dir > 0 ? 1.15 : .45), 0, 1); const t = calm ? S.dir > 0 ? 1 : 0 : S.t, e = S.dir > 0 ? soft(1 - (1 - t) ** 1.7) : soft(t), area = W.area(), k = ppu(), r = mesh.geometry.boundingSphere.radius;
    if (!S.drag) {
      const w = S.v.length(); if (w > .002) { S.q.premultiply(qa.setFromAxisAngle(ax.copy(S.v).divideScalar(w), w * dt)); S.v.multiplyScalar(Math.exp(-dt * 2.3)); }
      S.idle += dt; const sp = calm ? 0 : clamp((S.idle - 1.6) / 1.6, 0, 1) * .42 * (.25 + .75 * e); if (sp) S.q.multiply(qa.setFromAxisAngle(ax.set(0, 0, 1), sp * dt));
    }
    S.zoom += (S.zoomTo - S.zoom) * (1 - Math.exp(-dt * 11)); const s1 = Math.min(area.w * .47, area.h * .44) / k / r * S.zoom, cx1 = (area.x + area.w / 2 - box.w / 2) / k, cy1 = -(area.y + area.h / 2 - box.h / 2) / k, f = W.from?.();
    if (f) { const bb = mesh.geometry.boundingBox, hh = (bb.max.z - bb.min.z) * Math.cos(.48) + (bb.max.x - bb.min.x) * Math.sin(.48), s0 = f.height / k / hh, cx0 = (f.left + f.width / 2 - box.w / 2) / k, cy0 = -(f.top + f.height / 2 - box.h / 2) / k; mesh.scale.setScalar(mix(s0, s1, e)); mesh.position.set(mix(cx0, cx1, e), mix(cy0, cy1, e) + Math.sin(Math.PI * e) * 2.2, 0); mesh.quaternion.slerpQuaternions(qs, S.q, soft(clamp(e * 1.15, 0, 1))); }
    else { mesh.scale.setScalar(s1 * mix(.86, 1, e)); mesh.position.set(cx1, cy1, 0); mesh.quaternion.copy(S.q); }
    C.style.opacity = f ? clamp(t * 9, 0, 1) : clamp(t * 4, 0, 1); R.toneMappingExposure = 1.0; scene.environment = env; R.render(scene, cam);
    if (S.dir < 0 && t <= 0) { const d = S.done; stop(); d?.(); return false; }
    return true;
  };
  const stop = () => { on = false; if (mesh) scene.remove(mesh); mesh = null; id = ""; if (job === frame) job = null; };
  const spin = (dx, dy) => { const l = Math.hypot(dx, dy); if (l) S.q.premultiply(qb.setFromAxisAngle(ax.set(dy / l, dx / l, 0), l)); };
  /* пръсти и мишка */
  const P = new Map(); let pinch = 0, moved = 0;
  const bind = h => {
    if (h === host) return; host = h; const unit = () => 2.6 / Math.min(box.w, box.h);
    h.addEventListener("pointerdown", e => { if (!on || e.button) return; try { h.setPointerCapture(e.pointerId); } catch {} P.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp }); S.drag = true; S.v.set(0, 0, 0); moved = 0; h.classList.add("grab"); pinch = 0; });
    h.addEventListener("pointermove", e => {
      const p = P.get(e.pointerId); if (!p || !on) return; const dx = e.clientX - p.x, dy = e.clientY - p.y, dt = Math.max(4, e.timeStamp - p.t) / 1000; Object.assign(p, { x: e.clientX, y: e.clientY, t: e.timeStamp });
      if (P.size > 1) { const [a, b] = [...P.values()], l = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) S.zoomTo = clamp(S.zoomTo * l / pinch, .7, 2.6); pinch = l; return; }
      const u = unit(); spin(dx * u, dy * u); S.v.lerp(ax.set(dy * u / dt, dx * u / dt, 0), .45); if (S.v.length() > 9) S.v.setLength(9); moved += Math.abs(dx) + Math.abs(dy); if (moved > 24) W.turned?.(); wake();
    });
    const up = e => { if (!P.delete(e.pointerId)) return; pinch = 0; if (P.size) return; S.drag = false; S.idle = 0; if (e.timeStamp - (S.lastMove || 0) > 0 && calm) S.v.set(0, 0, 0); h.classList.remove("grab"); wake(); };
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(x => h.addEventListener(x, up));
    h.addEventListener("wheel", e => { if (!on) return; e.preventDefault(); S.zoomTo = clamp(S.zoomTo * Math.exp(-e.deltaY * (e.deltaMode ? 33 : 1) * .0012), .7, 2.6); }, { passive: false });
    h.addEventListener("dblclick", () => { S.zoomTo = S.zoomTo > 1.3 ? 1 : 1.8; });
  };
  return {
    /* w: { host, area(): свободното място, from(): откъде се вдига, turned(): вече е завъртян } */
    async open(name, w) {
      const g = await geometry(name); if (w.stale?.()) return false; W = w; bind(w.host); machine.stop(); env ||= studio(); const [kind, o, pose] = LOOK[name];
      if (mesh) scene.remove(mesh); mesh = new THREE.Mesh(g, mats[name] ||= metal(kind, { ...o, scale: 45 / g.boundingSphere.radius })); if (o?.dark) mats[name].userData.u.uDark.value = o.dark * 45 / g.boundingSphere.radius; scene.add(mesh); layout();
      const lying = pose === "lying"; qs.copy(tilt(.48, lying ? -1.45 : 0, .5)); S.q.copy(tilt(.52, lying ? -1.02 : -.2, .5)); S.v.set(0, 0, 0); S.zoom = S.zoomTo = 1; S.t = 0; S.dir = 1; S.idle = 1.2; S.done = null; id = name; on = true; job = frame; last = performance.now(); C.style.transform = "none"; frame(0); wake(); return true;
    },
    close(done) { if (!on) return done?.(); S.dir = -1; S.t = Math.min(S.t, 1); S.done = done; W.from ? qs.copy(tilt(.48, LOOK[id][2] ? -1.45 : 0, .5)) : 0; if (calm) { stop(); return done?.(); } wake(); },
    turn(dx, dy) { spin(dx, dy); S.v.set(dy * 2.2, dx * 2.2, 0); S.idle = 0; wake(); }, zoom(k) { S.zoomTo = clamp(S.zoomTo * k, .7, 2.6); }, stop, get on() { return on; }, get state() { return S; }
  };
})();

/* ================= заготовката в машината ================= */
let F = 1200; // фокусното разстояние на камерата на съответната спирка, в точки от картина 1920×1080
const HOLD = { // местата са взети направо от 3D модела на цеха
  gt20: { f: 1259.1, c: [-111.4, -20.59, -724.2], yaw: 1.0955, pitch: .0073, R: 105, roll: 69.9, jaws: 1, z0: 50, sky: 1.05, lamp: 1 },
  sl20: { f: 1151.5, c: [-101.84, -80.53, -832.99], yaw: 1.2648, pitch: .0202, R: 105, roll: 74.7, jaws: 1, z0: 50, sky: 1.5, lamp: .62 },
  st10: { f: 1195.9, c: [-103.4, -93.5, -740], yaw: 1.131, pitch: .0032, R: 112, z0: 48, sky: 1.5, lamp: .62 },
  st20y: { f: 1215.1, c: [-99.7, -180.9, -765], yaw: 1.4459, pitch: -.0148, R: 119, z0: 53, sky: 1.5, lamp: .62 },
  doosan: { f: 1219.2, c: [-182.9, -18.1, -1126], yaw: 1.0907, pitch: -.0025, R: 70, z0: 13, neck: 21, sky: 1, lamp: .85 },
  fanuc: { block: 1, f: 1224.8, c: [104.1, -260.7, -1158.3], yaw: -.6745, sky: 1.05, lamp: .9 }
};
const NS = "http://www.w3.org/2000/svg", el = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p?.append(e); return e; };
const machine = (() => {
  let floor = () => 1e4, id = "", H, lim, want = {}, now = null, good = true, G, bar, neck, jaws = [], dim, host, view, env = {}, born = 0; const A = 128, cs = Array.from({ length: A + 1 }, (_, i) => [Math.cos(i / A * 2 * Math.PI), Math.sin(i / A * 2 * Math.PI)]);
  /* профил [r, z, сенка] за завъртане; всяка отсечка има свои нормали, за да са остри ръбовете */
  const lathe = (g, prof) => {
    const segs = prof.length - 1, n = segs * 2 * (A + 1); let p = g.attributes.position; if (!p || p.count !== n) { for (const [k, s] of [["position", 3], ["normal", 3], ["ao", 1], ["tangent", 4]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s)); const ix = []; for (let s = 0; s < segs; s++) for (let i = 0; i < A; i++) { const a = s * 2 * (A + 1) + i, b = a + A + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); } g.setIndex(ix); p = g.attributes.position; }
    const P = p.array, N = g.attributes.normal.array, O = g.attributes.ao.array, T = g.attributes.tangent.array; let v = 0;
    for (let s = 0; s < segs; s++) { const [r0, z0, a0 = 1] = prof[s], [r1, z1, a1 = 1] = prof[s + 1], l = Math.hypot(r1 - r0, z1 - z0) || 1, nr = (z1 - z0) / l, nz = -(r1 - r0) / l; for (const [r, z, a] of [[r0, z0, a0], [r1, z1, a1]]) for (let i = 0; i <= A; i++, v++) { const [c, q] = cs[i]; P[v * 3] = r * c; P[v * 3 + 1] = r * q; P[v * 3 + 2] = z; N[v * 3] = nr * c; N[v * 3 + 1] = nr * q; N[v * 3 + 2] = nz; O[v] = a; T[v * 4] = -q; T[v * 4 + 1] = c; T[v * 4 + 3] = 1; } }
    for (const k of ["position", "normal", "ao", "tangent"]) g.attributes[k].needsUpdate = true; return g;
  };
  const tube = (g, d, l) => { // тръба: стена около една пета от диаметъра, фаски, отвор, който потъва в сянка
    const r = Math.max(.5, d / 2), i = r * .6, c = Math.min(r * .06, l * .2, 3.2), e = Math.min(l * .985, 1e4), P = [[0, 0, .3], [r - c, 0, .45], [r, c, .55], [r, Math.min(l * .3, 26), 1], [r, l - c, 1], [r - c, l, 1], [i + c, l, 1], [i, l - c, .85]];
    for (const k of [.4, .9, 1.6, 2.6, 4.2]) P.push([i, Math.max(l - k * i * 1.25, l - e), [.6, .36, .2, .1, .04][[.4, .9, 1.6, 2.6, 4.2].indexOf(k)]]); P.push([0, Math.max(l - 5.3 * i, l - e), .02]); return lathe(g, P);
  };
  const brick = (g, x, y, z) => { // блок с фаски
    const c = Math.min(3, x * .12, y * .12, z * .12), P = [], N = [], O = [], T = [], ix = [], h = [x / 2, y / 2, z / 2], at = (ax, s) => s * h[ax];
    const quad = (pts, n) => { const o = P.length / 3; for (const p of pts) { P.push(p[0], p[1], p[2] + h[2]); N.push(...n); O.push((p[2] < 0 ? .34 : .95) * (p[0] < 0 ? .82 : 1)); T.push(1, 0, 0, 1); } const a = new V3(...pts[0]), b = new V3(...pts[1]).sub(a), d = new V3(...pts[2]).sub(a), f = b.cross(d).dot(new V3(...n)) > 0; ix.push(...(f ? [o, o + 1, o + 2, o, o + 2, o + 3] : [o, o + 2, o + 1, o, o + 3, o + 2])); };
    for (let a = 0; a < 3; a++) for (const s of [1, -1]) { const b = (a + 1) % 3, d = (a + 2) % 3, q = (u, v) => { const p = [0, 0, 0]; p[a] = at(a, s); p[b] = u * (h[b] - c); p[d] = v * (h[d] - c); return p; }, n = [0, 0, 0]; n[a] = s; quad([q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)], n);
      for (const t of [1, -1]) { const e = (inA, v) => { const p = [0, 0, 0]; p[a] = s * (h[a] - (inA ? 0 : c)); p[b] = t * (h[b] - (inA ? c : 0)); p[d] = v * (h[d] - c); return p; }, m = [0, 0, 0]; m[a] = s * .7071; m[b] = t * .7071; quad([e(1, -1), e(0, -1), e(0, 1), e(1, 1)], m); } }
    for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) { const n = [sx * .577, sy * .577, sz * .577], a = [sx * h[0], sy * (h[1] - c), sz * (h[2] - c)], b = [sx * (h[0] - c), sy * h[1], sz * (h[2] - c)], d = [sx * (h[0] - c), sy * (h[1] - c), sz * h[2]]; quad([a, b, d, d], n); }
    g.dispose(); g.setIndex(ix); for (const [k, v, s] of [["position", P, 3], ["normal", N, 3], ["ao", O, 1], ["tangent", T, 4]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(v), s)); return g;
  };
  let mBar, mNeck, mJaw, mBlock, shade;
  const shadow = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { r: { value: 40 }, R: { value: 105 }, k: { value: .6 } }, vertexShader: "varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying vec2 p;uniform float r,R,k;void main(){float d=length(p-vec2(r*.06,-r*.10));float a=k*(1.-smoothstep(r*.8,r*1.42+16.,d))*(1.-smoothstep(R*.96,R,length(p)));gl_FragColor=vec4(0.,0.,0.,a);}" });
  const project = v => { const p = v.clone().applyMatrix4(G.matrixWorld), s = view().s, V = view(); return [(960 + F * p.x / -p.z - V.x) * s, (540 - F * p.y / -p.z - V.y) * s]; };
  const lens = () => { const V = view(), n = 20, k = n / F; cam.projectionMatrix.makePerspective((V.x - 960) * k, (V.x + box.w / V.s - 960) * k, (540 - V.y) * k, (540 - V.y - box.h / V.s) * k, n, 6000); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.position.set(0, 0, 0); cam.quaternion.identity(); cam.updateMatrixWorld(); };
  /* колко да се свие дължината, за да влезе най-дългият детайл в кадъра */
  const narrow = () => clamp(box.w / view().s / 900, .5, 1), squeeze = () => { const V = view(), X = V.x + box.w / V.s * .9; let z = 0; for (; z < 1600; z += 4) { const p = new V3(0, 0, H.z0 + z).applyMatrix4(G.matrixWorld); if (p.z > -160 || 960 + F * p.x / -p.z + F * lim.d * .22 / -p.z > X) break; } return Math.min(1, z / lim.l); };
  const path = a => "M" + a.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join("L");
  const label = (x, y, t, bad) => { const g = el("g", { class: bad ? "bad" : "" }, dim), w = t.length * 9.2 + 18; x = clamp(x, w / 2 + 6, box.w - w / 2 - 6); y = Math.max(y, 14); el("rect", { x: x - w / 2, y: y - 14, width: w, height: 28 }, g); el("text", { x, y: y + 5.5, "text-anchor": "middle" }, g).textContent = t; };
  const lines = (kl, kd = 1) => { // жълтият пунктир: най-голямото, което машината поема; белите линии: вашият размер
    dim.replaceChildren(); const ring = (r, z) => Array.from({ length: 73 }, (_, i) => project(new V3(r * Math.cos(i / 36 * Math.PI), r * Math.sin(i / 36 * Math.PI), z)));
    const sides = (r, z0, z1) => { const a = ring(r, z0), b = ring(r, z1), c0 = project(new V3(0, 0, z0)), c1 = project(new V3(0, 0, z1)), l = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) || 1, nx = -(c1[1] - c0[1]) / l, ny = (c1[0] - c0[0]) / l, far = (P, k) => P.reduce((m, p) => ((p[0] - m[0]) * nx + (p[1] - m[1]) * ny) * k > 0 ? p : m); return [[far(a, -1), far(b, -1)], [far(a, 1), far(b, 1)]]; };
    const most = d => { el("path", { class: "env under", d }, dim); el("path", { class: "env", d }, dim); };
    if (!H.block) {
      const z0 = H.z0, zl = z0 + lim.l * kl, z1 = z0 + now.l * kl; const R1 = lim.d / 2 * kd, r1 = now.d / 2 * kd; most(path(ring(R1, z0)) + path(ring(R1, zl)) + sides(R1, z0, zl).map(path).join(""));
      const [top, low] = sides(r1, z0, z1), up = Math.max(low[0][1], low[1][1]) + 42 > floor(), e = up ? top : low, k = up ? -1 : 1; // ако долу няма място, мярката минава отгоре
      const dx = e[1][0] - e[0][0], dy = e[1][1] - e[0][1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * k, ny = dx / l * k, o = 18, a = [e[0][0] + nx * o, e[0][1] + ny * o], b = [e[1][0] + nx * o, e[1][1] + ny * o], tk = p => path([[p[0] - nx * 7, p[1] - ny * 7], [p[0] + nx * 7, p[1] + ny * 7]]);
      el("path", { class: "dim" + (want.l > lim.l ? " bad" : ""), d: path([a, b]) + tk(a) + tk(b) }, dim); label((a[0] + b[0]) / 2 + nx * 22, (a[1] + b[1]) / 2 + ny * 22, `${want.l} мм`, want.l > lim.l);
      const end = ring(r1, z1), rx = Math.max(...end.map(p => p[0])), my = end.reduce((m, p) => p[0] > m[0] ? p : m)[1]; if (up) label(rx + 48, Math.min(my, floor() - 22), `Ø${want.d}`, want.d > lim.d); else label(top[1][0], top[1][1] - 24, `Ø${want.d}`, want.d > lim.d);
    } else {
      const E = (x, y, z) => { const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * x / 2, b * y / 2]), p = (i, h) => project(new V3(c[i % 4][0], c[i % 4][1], h)); return { p, d: path([0, 1, 2, 3, 4].map(i => p(i, 0))) + path([0, 1, 2, 3, 4].map(i => p(i, z))) + [0, 1, 2, 3].map(i => path([p(i, 0), p(i, z)])).join("") }; };
      most(E(...lim.b.map(v => v * kl)).d); const { p } = E(now.x * kl, now.y * kl, now.z * kl), m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], c = [0, 1, 2, 3].map(i => p(i, 0)), f = c.reduce((q, v, i) => v[1] > c[q][1] ? i : q, 0), one = (f % 2 ? f + 3 : f + 1) % 4, two = (f % 2 ? f + 1 : f + 3) % 4; // от предния ъгъл тръгват дължината и ширината
      const tag = (at, t, bad, side) => label(at[0] + side * 30, Math.min(at[1] + 20, floor() - 20), t, bad), X = m(c[f], c[one]), Y = m(c[f], c[two]), k = Math.sign(X[0] - Y[0]) || 1, far = X[0] < Y[0] ? one : two, z = m(p(far, 0), p(far, now.z * kl));
      tag(X, `${want.x}`, want.x > lim.b[0], k); tag(Y, `${want.y}`, want.y > lim.b[1], -k); label(z[0] - 34, z[1], `${want.z}`, want.z > lim.b[2]);
    }
  };
  const frame = (dt, t) => {
    if (!id || !G) return false; if (host.clientWidth !== box.w || host.clientHeight !== box.h) fit(host); lens(); G.updateMatrixWorld(true); let move = 0; const k = calm ? 1 : 1 - Math.exp(-dt * 9);
    for (const a in now) { const d = want[a] - now[a]; if (Math.abs(d) < .15) now[a] = want[a]; else { now[a] += d * k; move = 1; } }
    if (H.block) { const ks = narrow(); brick(bar.geometry, now.x * ks, now.y * ks, now.z * ks); const u = mBlock.userData.u.uCut.value; u.z = 0; mBlock.color.setRGB(...(good ? TONE.steel.slice(0, 3) : [.80, .14, .09])); lines(ks); }
    else {
      const kl = squeeze(), kd = kl < .62 ? clamp(kl * 1.62, .55, 1) : 1, D = now.d * kd, l = now.l * kl, u = mBar.userData.u.uCut.value; tube(bar.geometry, D, l); bar.position.z = H.z0; u.set(lim.l * kl, now.d > lim.d + .4 ? 0 : 1e4, 1, 0);
      const g = H.jaws ? Math.min(D, 96) : H.neck ? Math.min(D / 2, H.neck) * 2 : 0; neck.visible = g > 0; if (g) lathe(neck.geometry, [[g / 2, 0, .5], [g / 2, H.z0 * .5, .55], [g / 2, H.z0 + .5, D > g * 1.3 ? .4 : 1]]);
      jaws.forEach((j, i) => { const a = (H.roll + 120 * i) * Math.PI / 180, r = Math.max(g / 2, 12); j.position.set(r * Math.cos(a), r * Math.sin(a), 0); j.rotation.z = a; });
      shade.uniforms.r.value = H.jaws ? Math.max(g / 2 + 34, D * .42) : D / 2; shade.uniforms.R.value = H.R; shade.uniforms.k.value = H.jaws ? .5 : H.neck ? .55 : .42; lines(kl, kd);
    }
    scene.environment = env[id]; R.toneMappingExposure = 1; R.render(scene, cam); return !!(move || t - born < 900 || view().moving);
  };
  const stop = () => { if (!id) return; id = ""; if (G) scene.remove(G); if (job === frame) job = null; C.classList.remove("on"); dim?.classList.remove("on"); };
  return {
    /* m: машината от списъка, part: размерите, ok: побира ли се */
    async show(m, part, ok, w) {
      if (hand.on || !HOLD[m.id]) return; const same = id === m.id; host = w.host; view = w.view; dim = w.dim; floor = w.floor; good = ok; want = m.b ? { x: part.x, y: part.y, z: part.z } : { d: part.d, l: part.l }; if (same) { job = frame; return wake(); }
      stop(); id = m.id; H = HOLD[id]; F = H.f; lim = m; const jg = H.jaws ? await geometry("chelyust") : null, im = await w.photo(m.id); if (id !== m.id) return; env[id] ||= inside(im, H);
      G = new THREE.Group(); jaws = []; mBar ||= metal("bar", { amp: .1 }); mNeck ||= metal("bar"); mJaw ||= metal("jaw", { flat: 1 }); mBlock ||= metal("steel", { flat: 2, amp: .34 }); shade ||= shadow();
      const y = H.yaw, p = H.pitch || 0; if (H.block) { G.matrix.makeBasis(new V3(Math.cos(y), 0, -Math.sin(y)), new V3(-Math.sin(y), 0, -Math.cos(y)), new V3(0, 1, 0)); bar = new THREE.Mesh(new THREE.BufferGeometry(), mBlock); }
      else { const a = new V3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)), u = new V3(0, 1, 0).cross(a).normalize(); G.matrix.makeBasis(u, a.clone().cross(u), a); bar = new THREE.Mesh(new THREE.BufferGeometry(), mBar); neck = new THREE.Mesh(new THREE.BufferGeometry(), mNeck); neck.frustumCulled = false; const sh = new THREE.Mesh(new THREE.CircleGeometry(H.R, 96), shade); sh.position.z = .6; sh.renderOrder = -1; G.add(neck, sh); if (jg) for (let i = 0; i < 3; i++) { const j = new THREE.Mesh(jg, mJaw); jaws.push(j); G.add(j); } }
      G.matrix.setPosition(...H.c); G.matrixAutoUpdate = false; bar.frustumCulled = false; G.add(bar); scene.add(G); now = m.b ? { x: want.x * .5, y: want.y * .5, z: 4 } : { d: want.d * .6, l: 4 }; if (calm) now = { ...want };
      fit(host); C.style.opacity = ""; born = performance.now(); last = born; job = frame; frame(0, born); C.classList.add("on"); dim.classList.add("on"); wake();
    },
    kick() { if (id) { job = frame; wake(); } }, stop, get on() { return !!id; }, get state() { return { id, now, want }; }
  };
})();
R.domElement.addEventListener("webglcontextlost", e => { e.preventDefault(); machine.stop(); hand.stop(); dispatchEvent(new Event("bez3d")); });
const MODELS = new Set(Object.keys(LOOK));
export { hand, machine, geometry, MODELS, C };
