/* Разходката: един скрол = една спирка. Между спирките камерата минава бързо по същото видео, на спирката стои и чака. */
(() => {
  const W = window.WALK, $ = id => document.getElementById(id);
  const stage = $("stage"), cv = $("cv"), ctx = cv.getContext("2d", { alpha: false }), hot = $("hot"), bar = $("load"), poster = stage.querySelector(".poster");
  const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), n = W.n, E = W.edges;

  /* ---------- спирките ----------
     PATH е редът при скрол: 7 скрола от началото до последната машина. Първият минава през отвора на детайла и влиза в цеха.
     Махната от PATH спирка се подминава в движение и се отваря само от лентата долу. */
  const PATH = ["vhod", "raft", "gt20", "st10", "st20y", "sl20", "doosan", "fanuc"];
  const STOPS = [["vhod", "Начало"], ["raft", "Готови детайли"], ["gt20", "HAAS GT20"], ["st10", "HAAS ST10"], ["st20y", "HAAS ST20Y"], ["sl20", "HAAS SL20"], ["doosan", "DOOSAN PUMA"], ["fanuc", "FANUC"]].map(([id, t]) => ({ id, t }));
  const rank = id => STOPS.findIndex(s => s.id === id), edge = (a, b) => E.find(e => e.a === a && e.b === b);
  const after = id => PATH.includes(id) ? PATH[PATH.indexOf(id) + 1] : PATH.find(p => rank(p) > rank(id));
  const before = id => PATH.includes(id) ? PATH[PATH.indexOf(id) - 1] : PATH.findLast(p => rank(p) < rank(id));
  const way = (a, b) => { const e = b && edge(a, b); if (e) return { e, dir: 1, from: e.i0, to: e.i1, id: b, back: a }; const r = b && edge(b, a); return r ? { e: r, dir: -1, from: r.i1, to: r.i0, id: b, back: a } : null; };
  /* редът, по който се теглят парчетата видео: първо пътят при скрол, после останалото */
  const ROAD = [...new Set([...PATH.slice(1).map((id, j) => edge(PATH[j], id)), ...E].flatMap(e => Array.from({ length: Math.floor(e.i1 / W.seg) - Math.floor(e.i0 / W.seg) + 1 }, (_, k) => Math.floor(e.i0 / W.seg) + k)))];

  let here = "vhod", run = null, pos = 0, rest = 0, small, vw, vh, dpr, pan = 0;

  /* ---------- кадрите: истинско видео, разкодирано само около мястото, на което сте ---------- */
  class Reel {
    constructor(k, ready, fail) {
      Object.assign(this, { k, m: W[k], ready, fail, buf: [], load: new Set(), cache: new Map(), full: new Map(), wait: [], step: 1, i: 0, dir: 1, plan: [0], max: k === "d" ? 66 : 54 });
      this.off = []; let s = 0; for (let i = 0; i < n; i++) { if (i % W.seg === 0) s = 0; this.off.push(s); s += this.m.len[i]; }
      this.segs = Math.ceil(n / W.seg); this.gops = Math.ceil(n / W.gop); this.cfg = { codec: this.m.codec, codedWidth: this.m.w, codedHeight: this.m.h }; this.ways = ["prefer-software", "no-preference"]; // процесорът е по-надежден за къси парчета; видеокартата е резерва
      this.lazy = !!navigator.connection?.saveData; this.start();
    }
    async start() {
      try { if (!await this.way()) throw 0; this.fetch(); } catch { this.stop(); this.fail(); }
    }
    /* следващият начин за разкодиране, който браузърът приема; при грешка минаваме на него, без картината да изчезва */
    async way() {
      while (this.ways.length && !this.dead) { const cfg = { ...this.cfg, hardwareAcceleration: this.ways.shift() }; try { if ((await VideoDecoder.isConfigSupported(cfg)).supported) { this.use = cfg; this.open(); return true; } } catch {} } return false;
    }
    open() {
      this.dec = new VideoDecoder({
        output: f => { const i = Math.round(f.timestamp / 1000); if (this.dead || i % W.gop % this.step) return f.close(); if (f.format === "I420") return this.put(i, f); /* разкодиран от процесора: държим го както е */ this.wait.push(createImageBitmap(f).then(b => { f.close(); this.dead ? b.close() : this.put(i, b); }, () => f.close())); },
        error: () => {}
      });
      this.dec.configure(this.use);
    }
    put(i, b) { this.cache.get(i)?.close(); this.cache.set(i, b); this.ready(); }
    stop() { this.dead = true; try { this.dec?.close(); } catch {} this.cache.forEach(b => b.close()); this.cache.clear(); }
    /* i: къде сме; plan: кои кадри ще потрябват, по важност */
    want(i, dir, fast, plan) { this.i = i; this.dir = dir; this.fast = fast; this.plan = plan; this.fetch(); this.pump(); }
    has(i) { return !!this.buf[Math.floor(i / W.seg)]; }
    next() {
      const near = this.plan.map(i => Math.floor(i / W.seg)); const k = ROAD.indexOf(near[0]); near.push(ROAD[k + this.dir], ROAD[k + 2 * this.dir]);
      if (!this.lazy) near.push(...ROAD.slice(k), ...ROAD);
      return near.find(j => j >= 0 && j < this.segs && !this.buf[j] && !this.load.has(j));
    }
    async fetch() {
      while (!this.dead && this.load.size < 3) {
        const j = this.next(); if (j === undefined) return; this.load.add(j);
        fetch(`assets/walk/${this.k}/${String(j).padStart(2, "0")}.bin?v=20`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); })
          .then(b => { this.buf[j] = b; this.load.delete(j); this.pump(); this.ready(); this.fetch(); }, () => { setTimeout(() => { this.load.delete(j); this.fetch(); }, 1500); });
      }
    }
    pick() {
      const s = this.fast ? 2 : 1, g = this.plan.map(i => Math.floor(i / W.gop)).find(x => x >= 0 && x < this.gops && this.has(x * W.gop) && !(this.full.get(x) <= s));
      return g === undefined ? null : { g, s };
    }
    async pump() {
      if (this.busy || this.dead || !this.dec) return; this.busy = true; let j;
      while (!this.dead && (j = this.pick())) {
        this.step = j.s; const a = j.g * W.gop, b = Math.min(a + W.gop, n), buf = this.buf[Math.floor(a / W.seg)];
        try {
          for (let i = a; i < b; i++) this.dec.decode(new EncodedVideoChunk({ type: i === a ? "key" : "delta", timestamp: i * 1000, data: new Uint8Array(buf, this.off[i], this.m.len[i]) }));
          await this.dec.flush(); await Promise.all(this.wait.splice(0));
        } catch { if (this.dead) return; await Promise.allSettled(this.wait.splice(0)); if (await this.way()) continue; if (!this.dead) { this.stop(); this.fail(); } return; }
        this.full.set(j.g, j.s); this.trim();
      }
      this.busy = false;
    }
    trim() { // пазим това, което е в плана, после най-близкото
      if (this.cache.size <= this.max) return;
      const keep = new Set(this.plan.map(i => Math.floor(i / W.gop))), far = [...this.cache.keys()].sort((a, b) => keep.has(Math.floor(a / W.gop)) - keep.has(Math.floor(b / W.gop)) || Math.abs(b - this.i) - Math.abs(a - this.i));
      while (this.cache.size > this.max) { const i = far.shift(); this.cache.get(i).close(); this.cache.delete(i); this.full.delete(Math.floor(i / W.gop)); }
    }
    get(i, lo = 0, hi = n - 1) { for (let o = 0; o < 40; o++) for (const j of [i - o * this.dir, i + o * this.dir]) if (j >= lo && j <= hi && this.cache.has(j)) return { j, img: this.cache.get(j) }; return null; }
  }
  /* резервен начин за по-стари браузъри: обикновено видео, пуснато от спирка до спирка */
  class Film {
    constructor(k, ready) {
      const v = this.v = document.createElement("video"); Object.assign(v, { muted: true, playsInline: true, preload: "auto", src: `assets/walk/${k}.mp4?v=20` }); this.k = k; this.film = true; this.t = 0; v.requestVideoFrameCallback?.(() => { this.seen = true; ready(); }); v.addEventListener("loadeddata", () => setTimeout(() => { this.seen = true; ready(); }, 350), { once: true });
      ["seeked", "loadeddata", "timeupdate"].forEach(x => v.addEventListener(x, ready));
    }
    play(i, rate) { this.v.playbackRate = rate; if (this.on) return; this.on = true; this.v.currentTime = (i + .5) / 60; this.v.play().catch(() => {}); }
    want(i) { if (this.on) return; const t = (i + .5) / 60; if (this.v.readyState && !this.v.seeking && Math.abs(this.v.currentTime - t) > .012) this.v.currentTime = t; }
    halt() { this.on = false; this.v.pause(); }
    get at() { return this.v.currentTime * 60 - .5; }
    get(i) { return this.seen && this.v.readyState >= 2 && !this.v.seeking ? { j: this.on ? clamp(Math.round(this.at), 0, n - 1) : i, img: this.v } : null; }
    has() { return this.v.readyState >= 2; }
    stop() { this.halt(); this.v.removeAttribute("src"); this.v.load(); }
  }

  let reel, still = {};
  const setReel = () => {
    const k = small ? "m" : "d"; if (reel?.k === k) return; reel?.stop();
    const film = () => { reel = new Film(k, kick); kick(); };
    if ("VideoDecoder" in window && location.protocol !== "file:") reel = new Reel(k, kick, film); else film();
    still = {};
  };
  const photo = id => still[id] ||= (() => { const im = new Image(); im.decoding = "async"; im.onload = kick; im.src = `assets/walk/stop/${id}${small && (id === "raft" || id === "vhod") ? "-s" : ""}.webp?v=20`; return im; })();
  const node = id => id === "vhod" ? 0 : E.find(e => e.b === id).i1;

  /* ---------- рисуване ---------- */
  const ghost = document.createElement("canvas"), gx = ghost.getContext("2d", { alpha: false }); ghost.id = "gh"; ghost.setAttribute("aria-hidden", "true"); cv.after(ghost);
  let veil = false, shown = "";
  const cover = () => { ghost.width = cv.width; ghost.height = cv.height; gx.drawImage(cv, 0, 0); ghost.style.transition = "none"; ghost.style.opacity = 1; veil = true; }; // последната картина остава отгоре, докато новата е готова
  const reveal = () => { if (!veil) return; veil = false; ghost.offsetWidth; ghost.style.transition = "opacity .32s"; ghost.style.opacity = 0; };
  const view = c => { const s = Math.max(vw / 1920, vh / 1080), wx = vw / s; return { s, x: clamp(c - wx / 2, 0, 1920 - wx), y: (1080 - vh / s) / 2 }; };
  const paint = (img, V, x, w, a = 1) => { ctx.globalAlpha = a; ctx.drawImage(img, (x - V.x) * V.s * dpr, -V.y * V.s * dpr, w * V.s * dpr, 1080 * V.s * dpr); };
  const draw = i => {
    const id = run ? null : here, im = id && photo(id), ok = im?.complete && im.naturalWidth, f = reel.get(i, run?.e.i0, run?.e.i1), a = ok ? rest : 0, cx = id === "raft" && small ? pan : W.cx[i] + aside;
    const key = `${a >= 1 ? id : f?.j}|${a.toFixed(2)}|${cx | 0}|${vw}x${vh}`;
    if (key !== shown && (f || a > 0)) {
      if (f && a < 1) { const V = view(id === "raft" && small ? cx : W.cx[f.j]); small ? paint(f.img, V, W.cx[f.j] - 405, 810) : paint(f.img, V, 0, 1920); }
      if (a > 0 && (f || a >= 1)) id === "vhod" && small ? paint(im, view(cx), cx - 405, 810, a) : paint(im, view(cx), 0, 1920, a);
      shown = key; poster.style.visibility = "hidden"; reveal();
    }
    if (id === "raft") { const V = view(cx); hot.style.transform = `matrix(${V.s},0,0,${V.s},${-V.x * V.s},${-V.y * V.s})`; }
    return ok || !id ? !!f || a >= 1 : false;
  };

  /* ---------- надписи и лента ---------- */
  const caps = [...stage.querySelectorAll(".cap")], nav = $("stops");
  const btn = STOPS.map(s => { const b = document.createElement("button"); b.type = "button"; b.textContent = s.t; b.setAttribute("aria-label", s.t); b.onclick = () => go(s.id); nav.append(b); return b; });
  const last = document.createElement("button"); last.type = "button"; last.textContent = "Вашият детайл"; last.setAttribute("aria-label", "Вашият детайл"); last.onclick = () => glide($("zapitvane").offsetTop); nav.append(last);
  /* панелът с размерите закрива долната част: картината се повдига, за да остане патронникът в свободното място */
  const FOCUS = { gt20: 580, st10: 740, st20y: 830, sl20: 690, doosan: 590, fanuc: 700 }, tab = $("mtitle"), panel = $("panel");
  /* на телефон картината се отмества, за да има място заготовката да расте на дължина */
  const SIDE = { gt20: 225, st10: 245, st20y: 215, sl20: 240, doosan: 170, fanuc: 55 }; let aside = 0, still3d = false, lifted = 0;
  const lift = id => { const s = Math.max(vw / 1920, vh / 1080), y = (FOCUS[id] - (1080 - vh / s) / 2) * s, free = (tab.offsetTop + tab.offsetHeight + panel.offsetTop) / 2; return Math.round(clamp(y - free, 0, vh - panel.offsetTop - (small ? 38 : 66))); };
  let seen = "", up = "";
  const state = () => {
    const id = run ? run.id : here, left = run ? Math.abs(run.to - pos) : 0, tour = scrollY < H() * .5;
    caps.forEach(c => c.classList.toggle("on", c.dataset.at === id && left < 16));
    const machine = id !== "vhod" && id !== "raft", title = machine && left < 74, open = machine && left < 20, raft = !run && here === "raft" && rest > .6 ? 1 : 0;
    hot.classList.toggle("on", !!raft);
    const u = `${open && id}|${vw}x${vh}`; if (u !== up) { up = u; requestAnimationFrame(() => { lifted = open ? lift(id) : 0; const t = open ? `translateY(${-lifted}px)` : "none"; [cv, $("work"), $("dim")].forEach(x => x.style.transform = t); $("dim").style.setProperty("--up", t); }); }
    const k = `${title && id}|${open}|${raft}`; if (k !== seen) { seen = k; dispatchEvent(new CustomEvent("spirka", { detail: { id: title ? id : null, open, raft } })); }
    const p = run ? rank(run.back) + (rank(run.id) - rank(run.back)) * clamp(1 - left / Math.abs(run.to - run.from), 0, 1) : rank(here);
    btn.forEach((b, j) => { b.style.setProperty("--p", clamp(p - j + 1, 0, 1) * 100 + "%"); STOPS[j].id === id && tour ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current"); });
  };

  /* ---------- движение ---------- */
  const start = (w, from = w.from) => { if (aside) { cover(); aside = 0; } run = w; pos = from; rest = 0; run.rate = 1; kick(); };
  const arrive = id => { here = id; run = null; pos = node(id); rest = 0; aside = 0; arrived = performance.now(); reel.film && reel.halt(); kick(); };
  const go = id => {
    if (scrollY > 2) glide(0);
    if (run?.id === id || !run && here === id) return;
    if (run && run.back === id) return turn();
    if (here === "raft" && !run && small && Math.abs(pan - W.cx[node("raft")]) > 12) cover();
    const w = !run && way(here, id);
    if (w && !calm && !(reel.film && w.dir < 0)) return start(w);
    cover(); const e = E.find(x => x.b === id); // далечна спирка: само последните метри до нея
    if (!e || calm) return arrive(id);
    start({ e, dir: 1, from: e.i0, to: e.i1, id, back: e.a }, Math.round(e.i0 + (e.i1 - e.i0) * .5));
  };
  const turn = () => { if (reel.film) { cover(); return arrive(run.back); } const { e, dir, from, to, id, back } = run; run = { e, dir: -dir, from: to, to: from, id: back, back: id, rate: 1 }; };
  const step = d => {
    if (run) { d === run.dir ? run.rate = 1.7 : turn(); return; }
    const to = d > 0 ? after(here) : before(here); if (to) go(to); else if (d > 0) glide(H());
  };
  const plan = i => { // какво да се разкодира предварително
    const g = W.gop; if (run) return [0, 1, 2, 3, 4].map(k => clamp(i + k * g * run.dir, run.e.i0, run.e.i1));
    const a = way(here, after(here)), b = way(here, before(here)), p = [i]; if (a) p.push(a.from + a.dir, a.from + g * a.dir, a.from + 2 * g * a.dir); if (b) p.push(b.from + b.dir * g); return p;
  };
  let raf = 0, prev = 0, arrived = 0;
  const loop = t => {
    raf = 0; const dt = Math.min(50, t - prev || 16); prev = t; let slow = false;
    if (run) {
      if (reel.film) { reel.play(pos, run.rate); if (reel.has() && !reel.v.seeking) pos = Math.max(pos, reel.at); }
      else { const f = reel.get(Math.round(pos), run.e.i0, run.e.i1); if (f && Math.abs(f.j - pos) < 11) pos += run.dir * dt * .06 * run.rate; else slow = true; }
      if ((run.to - pos) * run.dir <= 0) arrive(run.id);
    } else if (rest < 1 && photo(here).complete) rest = Math.min(1, rest + dt / 220);
    const far = small && still3d && !run && rest >= 1 && SIDE[here] || 0; if (aside !== far && (rest >= 1 || !far)) { aside = calm || Math.abs(far - aside) < .5 ? far : aside + (far - aside) * (1 - Math.exp(-dt / 130)); kick(); }
    const i = clamp(Math.round(pos), 0, n - 1); reel.want(i, run ? run.dir : 1, run?.rate > 1, plan(i)); const drawn = draw(i); state();
    if (run && !reel.has(i)) slow = true; bar.classList.toggle("on", slow); if (slow) bar.style.transform = `scaleX(${.15 + .85 * ((t / 1400) % 1)})`;
    if (run || rest < 1 && drawn) kick(); else if (!run && !calm) [after(here), before(here)].forEach(x => x && photo(x));
  };
  function kick() { if (!raf) raf = requestAnimationFrame(loop); }

  /* ---------- скрол: горе се сменят спирките, под разходката страницата се скролва нормално ---------- */
  const H = () => stage.offsetHeight, busy = () => document.querySelector("dialog[open]"), inTour = () => scrollY < 2;
  let auto = 0, touching = false, lastY = scrollY;
  const glide = (top, tries = 0) => {
    const me = ++glide.n; auto = me; scrollTo({ top, behavior: calm ? "auto" : "smooth" }); let p = -1, same = 0; const t0 = performance.now();
    const w = () => { if (auto !== me) return; same = scrollY === p ? same + 1 : 0; p = scrollY; if (same < 8 || performance.now() - t0 < 200) return requestAnimationFrame(w); auto = 0; lastY = scrollY; state(); if (tries < 2 && scrollY > 1 && scrollY < H() - 1) glide(top, tries + 1); };
    requestAnimationFrame(w);
  };
  glide.n = 0;
  const settle = () => { const y = scrollY; if (auto || touching || busy()) return; if (y > 1 && y < H() - 1) glide(y >= lastY ? H() : 0); lastY = y; };
  let calmDown = 0; addEventListener("scroll", () => { if (touching) return; clearTimeout(calmDown); if (matchMedia("(hover:none)").matches) calmDown = setTimeout(settle, 90); else settle(); }, { passive: true });

  /* един жест = една стъпка: инерцията на тъчпада и няколкото прещраквания на колелцето се броят за един */
  let tick = 0, size0 = 0, fired = -1e4;
  addEventListener("wheel", e => {
    if (e.ctrlKey || busy()) return; const d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1), now = performance.now(), a = Math.abs(d);
    if (auto) return e.preventDefault(); if (!inTour() || Math.abs(e.deltaX) > a) return; e.preventDefault(); if (a < 3) return;
    const pause = now - tick > 140, turnAway = run && Math.sign(d) !== run.dir, again = now - fired > 500 && (pause || a > size0 * 1.8 + 12);
    tick = now; size0 = a; const ok = run ? again || turnAway && now - fired > 250 && pause : again || now - fired > 1500 && now - arrived > 220;
    if (ok) { fired = now; step(Math.sign(d)); }
  }, { passive: false });

  let T = null;
  stage.addEventListener("touchstart", e => { T = e.touches.length === 1 && !e.target.closest("input") ? { x: e.touches[0].clientX, y: e.touches[0].clientY, pan, axis: "" } : null; }, { passive: true });
  stage.addEventListener("touchmove", e => {
    if (!T || busy() || !inTour()) return; const x = e.touches[0].clientX - T.x, y = e.touches[0].clientY - T.y;
    if (!T.axis && Math.hypot(x, y) > 9) T.axis = Math.abs(x) > Math.abs(y) ? "x" : "y";
    if (T.axis === "x" && small && !run && here === "raft") { const V = view(pan), w = vw / V.s / 2; pan = clamp(T.pan - x / V.s, w, 1920 - w); kick(); }
    if (T.axis === "y" && Math.abs(y) > 34) { T = null; step(y < 0 ? 1 : -1); }
  }, { passive: true });
  addEventListener("touchstart", () => { touching = true; }, { passive: true }); ["touchend", "touchcancel"].forEach(x => addEventListener(x, () => { touching = false; clearTimeout(calmDown); calmDown = setTimeout(settle, 120); }, { passive: true }));

  addEventListener("keydown", e => {
    if (e.altKey || e.ctrlKey || e.metaKey || busy() || !inTour() || auto) return; const t = e.target, typing = t.closest?.("input,textarea,select"), press = t.closest?.("button,a,[role=button]");
    const d = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key] || (e.key === " " && !press ? e.shiftKey ? -1 : 1 : 0); if (typing) return;
    if (e.key === "Home") { e.preventDefault(); return go("vhod"); } if (e.key === "End") { e.preventDefault(); return glide(document.documentElement.scrollHeight); }
    if (d) { e.preventDefault(); if (!e.repeat || !run) step(d); }
  });
  document.addEventListener("click", e => {
    const a = e.target.closest?.('a[href^="#"]'); if (!a) return; const id = a.getAttribute("href").slice(1), x = $(id); if (!x) return; e.preventDefault();
    if (id === "walk") { glide(0); go("vhod"); } else { glide(x.offsetTop); x.tabIndex = -1; x.focus({ preventScroll: true }); }
  });

  const size = () => {
    const r = cv.getBoundingClientRect(), was = small; vw = r.width; vh = r.height; small = vw / vh < .74;
    dpr = Math.min(devicePixelRatio || 1, small ? 2 : 1.5); cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr); ctx.imageSmoothingQuality = "high"; shown = "";
    if (was !== small) { pan = W.cx[node("raft")]; setReel(); rest = 0; }
    kick();
  };
  size(); new ResizeObserver(() => { const r = cv.getBoundingClientRect(); if (Math.abs(r.width - vw) > .5 || Math.abs(r.height - vh) > .5) size(); }).observe(cv);
  settle(); kick();
  window.TOUR = { go, step, kick, photo, view: () => ({ ...view(here === "raft" && small ? pan : W.cx[node(here)] + aside), moving: aside !== (small && still3d && SIDE[here] || 0) }), get lifted() { return lifted; }, set solid(v) { still3d = v; kick(); }, get here() { return here; }, get run() { return run; }, get pos() { return pos; }, get reel() { return reel; } };
})();
