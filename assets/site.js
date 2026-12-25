/* Машините, проверката на детайла, рафтът и запитването */
(() => {
  const $ = id => document.getElementById(id), EMAIL = "metalrapid@gbg.bg", NS = "http://www.w3.org/2000/svg";
  const el = (t, a, p, x) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (x !== undefined) e.textContent = x; p?.append(e); return e; };

  /* Размерите на HAAS и универсалните машини са от сайта на фирмата. maker: данни на производителя, чакат потвърждение. */
  const M = [
    { id: "gt20", n: "HAAS GT20", t: "Струг с ЦПУ", d: 260, l: 300, w: "Втулки, пръстени, фланци и къси валове." },
    { id: "st10", n: "HAAS ST10", t: "Струг с ЦПУ", d: 356, l: 406, w: "Фланци, дискове и по-едри втулки." },
    { id: "st20y", n: "HAAS ST20Y", t: "Струг с ЦПУ и ос Y", d: 305, l: 533, w: "Детайли с канали, лиски и отвори встрани от оста. Ос Y ±50,8 мм." },
    { id: "sl20", n: "HAAS SL20", t: "Струг с ЦПУ, ос C, задвижвани инструменти", d: 260, l: 1000, w: "Дълги валове, оси и тръби, до един метър." },
    { id: "doosan", n: "DOOSAN PUMA 2100LY II", t: "Струг с ЦПУ и ос Y", d: 406, l: 760, maker: 1, w: "Едри стъпални валове, които се струговат и фрезоват с едно закрепване." },
    { id: "fanuc", n: "FANUC ROBODRILL", t: "Вертикален обработващ център α-D21LiB5 ADV Plus", b: [700, 400, 400], maker: 1, w: "Корпуси, плочи и фланци: джобове, отвори и резби." },
    { n: "Универсален струг", t: "Точност 0,01 мм", d: 580, l: 2000, hand: 1 },
    { n: "Универсална фреза", t: "Точност 0,05 мм", b: [600, 320, 400], hand: 1 }
  ];
  const size = m => m.b ? m.b.join(" × ") : `Ø${m.d} × ${m.l}`;
  $("mash").innerHTML = M.map(m => `<tr><th scope="row">${m.n}</th><td>${size(m)}${m.maker ? " *" : ""}</td><td>${m.t}</td></tr>`).join("");

  /* ---------- ще се побере ли детайлът ---------- */
  const part = { d: 120, l: 180, x: 200, y: 140, z: 80 };
  const F = { d: "Диаметър, мм", l: "Дължина, мм", x: "Дължина", y: "Ширина", z: "Височина, мм" };
  let cur = null;
  const lim = (m, k) => m.b ? m.b["xyz".indexOf(k)] : m[k], keys = m => m.b ? ["x", "y", "z"] : ["d", "l"];
  const ok = (m, p = part) => keys(m).every(k => p[k] <= lim(m, k));
  const word = p => cur?.b ? `${p.x} × ${p.y} × ${p.z} мм` : `Ø${p.d} × ${p.l} мм`;

  const fields = m => {
    $("fitFields").replaceChildren(...keys(m).map(k => {
      const max = Math.ceil(lim(m, k) * 1.4 / 10) * 10, w = document.createElement("label"); w.className = "fld";
      w.innerHTML = `<span>${F[k]}</span><input type="range" min="1" max="${max}" step="1" aria-label="${F[k]}"><input type="number" min="1" max="9999" inputmode="numeric" aria-label="${F[k]}">`;
      const [, r, num] = w.children, show = src => { if (src !== r) r.value = part[k]; if (src !== num) num.value = part[k]; r.style.setProperty("--p", Math.min(100, (part[k] - 1) / (max - 1) * 100) + "%"); };
      r.oninput = () => { part[k] = +r.value; show(r); judge(); };
      num.oninput = () => { if (+num.value > 0) { part[k] = Math.round(+num.value); show(num); judge(); } };
      num.onblur = () => show(); show(); return w;
    }));
  };
  const drawLathe = (m, good) => {
    const s = $("draw"), { d, l } = part, k = Math.min(272 / Math.max(m.l, l), 92 / Math.max(m.d, d)), cy = 52, X = 22, w = Math.max(3, l * k), h = Math.max(3, d * k), H = m.d * k;
    s.setAttribute("viewBox", "0 0 340 132"); s.replaceChildren();
    const g = el("linearGradient", { id: "st", x1: 0, y1: 0, x2: 0, y2: 1 }, el("defs", {}, s)); [[0, "#7d858d"], [.28, "#f4f6f7"], [.5, "#aab1b8"], [1, "#4d545b"]].forEach(([o, c]) => el("stop", { offset: o, "stop-color": c }, g));
    el("path", { d: `M0 ${cy - 34}H12V${cy + 34}H0ZM12 ${cy - 24}h7v14h-7ZM12 ${cy + 10}h7v14h-7Z`, fill: "#5a6068" }, s);
    el("rect", { x: X, y: cy - H / 2, width: m.l * k, height: H, fill: "none", stroke: "#f5c400", "stroke-width": 1.6, "stroke-dasharray": "6 5" }, s);
    const c = Math.min(h * .12, w * .12, 6); el("path", { d: `M${X} ${cy - h / 2}H${X + w - c}L${X + w} ${cy - h / 2 + c}V${cy + h / 2 - c}L${X + w - c} ${cy + h / 2}H${X}Z`, fill: good ? "url(#st)" : "#e5675a" }, s);
    el("path", { d: `M${X - 4} ${cy}H${X + w + 8}`, stroke: good ? "#0d0e10" : "#fff", "stroke-width": 1, "stroke-dasharray": "12 3 2 3" }, s);
    const by = cy + Math.max(h, H) / 2 + 12; el("path", { d: `M${X} ${by - 4}v8M${X + w} ${by - 4}v8M${X} ${by}H${X + w}`, stroke: "#b9bec4", fill: "none" }, s);
    el("text", { x: X + Math.max(w, 30) / 2, y: by + 18, "text-anchor": "middle" }, s, l); el("text", { x: Math.min(X + Math.max(w, m.l * k) + 8, 300), y: cy + 5 }, s, `Ø${d}`);
  };
  const drawBox = (m, good) => {
    const s = $("draw"), P = [part.x, part.y, part.z], T = m.b.map((v, i) => Math.max(v, P[i])), k = Math.min(300 / (T[0] * .87 + T[1] * .6), 112 / (T[2] + T[0] * .22 + T[1] * .3)), ox = 8, oy = 118 - T[0] * .22 * k;
    s.setAttribute("viewBox", "0 0 340 132"); s.replaceChildren();
    const q = (x, y, z) => [ox + (x * .87 + y * .6) * k, oy + (x * .22 - y * .3 - z) * k].map(v => v.toFixed(1)).join(" "), face = (a, f) => el("path", { d: "M" + a.map(p => q(...p)).join("L") + "Z", ...f }, s);
    const [A, B, C] = m.b, ln = { fill: "none", stroke: "#f5c400", "stroke-width": 1.5, "stroke-dasharray": "6 5" }, [a, b, c] = P, col = good ? ["#c4cad0", "#eef1f3", "#848c94"] : ["#d2584c", "#ee7b6f", "#a8423a"];
    face([[0, 0, 0], [A, 0, 0], [A, B, 0], [0, B, 0]], ln); face([[0, B, 0], [A, B, 0], [A, B, C], [0, B, C]], ln);
    face([[0, 0, 0], [a, 0, 0], [a, 0, c], [0, 0, c]], { fill: col[0] }); face([[0, 0, c], [a, 0, c], [a, b, c], [0, b, c]], { fill: col[1] }); face([[a, 0, 0], [a, b, 0], [a, b, c], [a, 0, c]], { fill: col[2] });
    face([[0, 0, 0], [A, 0, 0], [A, 0, C], [0, 0, C]], ln);
  };
  const judge = () => {
    const m = cur; if (!m) return; const good = ok(m), v = $("verdict"), o = $("other"); m.b ? drawBox(m, good) : drawLathe(m, good); inMachine();
    v.className = "verdict " + (good ? "yes" : "no"); o.hidden = true; const b = document.createElement("b"); let t;
    const by = { d: "по диаметър", l: "по дължина", x: "по дължина", y: "по ширина", z: "по височина" };
    if (good) { b.textContent = "Побира се"; t = `Остават ${keys(m).map(k => `${lim(m, k) - part[k]} мм ${by[k]}`).join(m.b ? ", " : " и ")}.`; }
    else {
      b.textContent = "Не се побира тук"; t = `В повече са ${keys(m).filter(k => part[k] > lim(m, k)).map(k => `${part[k] - lim(m, k)} мм ${by[k]}`).join(" и ")}. `;
      const x = M.find(a => a !== m && !!a.b === !!m.b && ok(a));
      if (x?.id) { o.hidden = false; o.textContent = `Побира се на ${x.n}`; o.onclick = () => window.TOUR.go(x.id); }
      else t += x ? `Ще стане на ${x.b ? "универсалната фреза" : "универсалния струг"}, до ${size(x)} мм.` : `Обадете се на 0899 665 685, ще потърсим решение.`;
    }
    v.replaceChildren(b, t);
  };
  /* ---------- 3D: зарежда се, когато стигнете до рафта; без него остават снимките и чертежът ---------- */
  let D3 = null, need = null;
  const solid = () => need ||= (async () => { try { if (!window.DecompressionStream || !document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true })) return null; D3 = await import("./det3d.js?v=20"); return D3; } catch { return null; } })();
  addEventListener("bez3d", () => { D3 = null; need = Promise.resolve(null); $("panel").classList.remove("d3"); window.TOUR.solid = false; });
  let openNow = false;
  const inMachine = async () => {
    const m = cur; if (!m || !openNow) return; const d = await solid(); if (!d || cur !== m || !openNow) return; $("panel").classList.add("d3"); window.TOUR.solid = true;
    d.machine.show(m, part, ok(m), { host: $("work"), dim: $("dim"), view: window.TOUR.view, floor: () => $("panel").offsetTop + window.TOUR.lifted, photo: id => { const im = window.TOUR.photo(id); return im.complete && im.naturalWidth ? im : new Promise(r => { im.addEventListener("load", () => r(im), { once: true }); im.addEventListener("error", () => r(im), { once: true }); }); } });
  };
  $("fit").onsubmit = e => e.preventDefault();
  $("useSize").onclick = () => { ask(`Детайл ${word(part)}${cur && ok(cur) ? `, гледан за ${cur.n}` : ""}.`); };

  addEventListener("spirka", e => {
    const { id, open, raft } = e.detail, m = M.find(x => x.id === id), T = $("mtitle"), P = $("panel");
    T.classList.toggle("on", !!m); P.classList.toggle("on", open); openNow = open; if (!open) D3?.machine.stop(); if (raft || open) solid();
    if (m && T.dataset.id !== id) { T.dataset.id = id; T.children[0].textContent = m.n; T.children[1].textContent = m.t; }
    if (m && open && cur !== m) {
      cur = m; P.classList.toggle("box", !!m.b); $("pLab").textContent = (m.b ? "Работен ход X × Y × Z" : "Най-голям детайл") + (m.maker ? ", по данни на производителя" : ""); $("pMax").textContent = size(m) + " мм"; $("pWhat").textContent = m.w; fields(m); judge();
    } else if (m && open) inMachine();
    if (!raft) { tag.classList.remove("on"); document.activeElement?.closest?.("#hot") && document.activeElement.blur(); }
    raftNow = raft; groups.forEach((g, i) => g.style.display = i + 1 === raft ? "" : "none");
  });

  /* ---------- детайлите на рафта: светват, показват име и се отварят ---------- */
  const N = { // първо детайлите от горния ред, после тези от долните рафтове: те се виждат с „Следващ“
    "gayka-shestosten": ["Месингова пробка с вътрешен шестостен", "Струговане отвън и отвътре, резба и обработка на шестостена."],
    "glava-prorezi": ["Глава с винтови канали", "Струговане на тялото и фрезоване на винтовите канали."],
    "vtulka-korona": ["Преход с резба и шестостен", "Струговане, нарязване на резба, фрезоване на шестостена и прорезите."],
    "traba-flanec": ["Втулка с фланец", "Струговане отвън и отвътре, с фланец в единия край."],
    "prasten-mesing": ["Месингов пръстен с резба", "Струговане отвън и отвътре, нарязване на резбата."],
    "nakraynik-konus": ["Конусен накрайник с отвори", "Струговане на конуса и пробиване на отворите под ъгъл."],
    "shtucer-shestosten": ["Месингов щуцер с резба", "Струговане, нарязване на резба и фрезоване на шестостена."],
    "reshetka": ["Капачка с решетка", "Струговане на капачката и пробиване на отворите по обиколката."],
    "kapachka": ["Стъпална капачка с отвори", "Струговане на стъпалата и пробиване на отворите в челото."],
    "nakraynik-kanali": ["Месингов накрайник с канали", "Струговане на каналите и стъпалата."],
    "polusfera": ["Полусфера", "Профилно струговане на сферата."],
    "prasten-rezba": ["Пръстен с външна резба", "Струговане отвън и отвътре, нарязване на резбата."],
    "os-kanal": ["Ос с лиски и вътрешна резба", "Струговане на стъпалата, фрезоване на лиските и нарязване на резбата."],
    "vtulka-bord": ["Месингова втулка с фланец", "Струговане отвън и отвътре."],
    "vtulka-kanali": ["Тяло с канали и прорези", "Струговане на каналите и фрезоване на прорезите."],
    "cilindar-otvor": ["Цилиндър с централен отвор", "Струговане отвън, пробиване и разстъргване на отвора."],
    "tyalo-rezba": ["Тяло с вътрешна резба", "Струговане отвън и отвътре, нарязване на резбата."],
    "tyalo-stapala": ["Тяло с вътрешни стъпала", "Струговане отвън и разстъргване на стъпалата."],
    "flanec-otvori": ["Фланец с крепежни отвори", "Струговане на челата и централния отвор, после пробиване на отворите."],
    "flanec": ["Дебел фланец", "Струговане отвън и отвътре, пробиване."],
    "vtulka-stapala": ["Втулка със стъпала и прорези", "Струговане на стъпалата и конуса, фрезоване на прорезите."],
    "val-konus": ["Ос с конус и резбови отвор", "Струговане на конусите, пробиване и нарязване на резба."],
    "vtulka-rezba": ["Втулка с вътрешна резба", "Струговане, разстъргване и нарязване на резбата."],
    "prehod-golyam": ["Преход с вътрешни стъпала", "Струговане отвън и разстъргване на стъпалата отвътре."],
    "prehod": ["Конусен преход", "Струговане на стъпалата и конуса, фрезоване на канали."],
    "disk-kanali": ["Диск с радиални канали", "Струговане на диска и фрезоване на каналите."],
    "zabno-koleso": ["Зъбно колело", "Обработка на венеца и на отвора с канали."],
    "sferichna-glava": ["Детайл със сферична глава", "Профилно струговане на сферата и основата."],
    "traba-mesing": ["Тръба с месингов накрайник", "Струговане и нарязване на резбата."],
    "prasten-stapala": ["Стъпален пръстен", "Струговане отвън и отвътре."],
    "flanec-malak": ["Стъпален фланец", "Струговане и разстъргване на стъпалата."],
    "val-shestosten": ["Ос с шестостен и резба", "Струговане, фрезоване на шестостена и нарязване на резба."],
    "mesing-rezba": ["Месингов детайл с резба", "Струговане на канали и резба по месинг."],
    "mesing-prasten": ["Месингов фланец", "Струговане отвън и отвътре."],
    "cheren-konus": ["Черен конусен преход", "Струговане на конуса и стъпалата."],
    "traba": ["Тънка тръба", "Струговане по цялата дължина."],
    "cilindar": ["Цилиндър с вътрешно стъпало", "Струговане отвън и разстъргване отвътре."],
    "vtulka-prasten": ["Втулка с надлъжни канали", "Струговане и фрезоване на каналите."],
    "flanec-dupki": ["Фланец с конусно чело", "Струговане на челото и пробиване на отворите."],
    "golyam-prasten": ["Тънкостенен пръстен", "Струговане отвън и отвътре."],
    "cheren-baraban": ["Черна втулка с фаска", "Струговане отвън и отвътре."],
    "mesing-vtulki": ["Месингови втулки", "Струговане, разстъргване и нарязване на резба."]
  };
  const hot = $("hot"), tag = $("tag"), stage = $("stage"), defs = el("defs", {}, hot), order = []; let raftNow = 0;
  const sh = el("linearGradient", { id: "shine", x1: 0, y1: 0, x2: 1, y2: .35 }, defs); [[.3, 0], [.46, .55], [.52, 1], [.58, .55], [.74, 0]].forEach(([o, a]) => el("stop", { offset: o, "stop-color": "#fffbe6", "stop-opacity": a }, sh));
  const groups = [PARTS].map(list => {
    const g = el("g", {}, hot); g.style.display = "none";
    const lit = el("image", { class: "lit", href: `assets/walk/stop/raft-s.webp?v=20`, width: 1920, height: 1080, preserveAspectRatio: "none" }, g); // същата снимка, но осветена, само върху посочения детайл
    list.forEach(([id, p]) => {
      const pts = []; for (let i = 0; i < p.length; i += 2) pts.push([p[i], p[i + 1]]);
      const d = "M" + pts.map(q => q.join(" ")).join("L") + "Z", X = pts.map(q => q[0]), Y = pts.map(q => q[1]), x = Math.min(...X), y = Math.min(...Y), w = Math.max(...X) - x, h = Math.max(...Y) - y;
      el("path", { d }, el("clipPath", { id: "c-" + id }, defs)); order.push(id);
      const a = el("a", { role: "button", tabindex: 0, "aria-label": N[id][0], "data-id": id }, g);
      const cg = el("g", { "clip-path": `url(#c-${id})` }, a), gl = el("rect", { class: "glint", x: x - w * .3, y, width: w * 1.6, height: h, fill: "url(#shine)" }, cg); gl.style.transformBox = "fill-box";
      el("path", { class: "edge", d }, a); el("path", { class: "hit", d }, a);
      const label = on => { lit.classList.toggle("on", on); if (on) lit.setAttribute("clip-path", `url(#c-${id})`); if (!on) return tag.classList.remove("on"); const b = a.getBoundingClientRect(), s = stage.getBoundingClientRect(); tag.textContent = N[id][0]; const tw = tag.offsetWidth; tag.style.transform = `translate(${Math.max(8, Math.min(s.width - tw - 8, b.left - s.left + b.width / 2 - tw / 2))}px,${Math.max(80, b.top - s.top - 46)}px)`; tag.classList.add("on"); };
      el("path", { class: "away", d }, a); a.addEventListener("pointerenter", () => D3?.geometry(id).catch(() => {}));
      a.addEventListener("pointerenter", e => e.pointerType === "mouse" && label(true)); a.addEventListener("pointerleave", () => label(false)); a.addEventListener("focus", () => a.matches(":focus-visible") && label(true)); a.addEventListener("blur", () => label(false));
      a.addEventListener("click", () => openPart(id)); a.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openPart(id); } });
    });
    return g;
  });
  order.push(...Object.keys(N).filter(id => !order.includes(id)));
  // от време на време някой детайл проблясва, за да се види, че може да се цъка
  if (!matchMedia("(prefers-reduced-motion:reduce)").matches) setInterval(() => {
    if (!raftNow || document.hidden || $("part").open) return; const a = groups[raftNow - 1].querySelectorAll("a"), x = a[Math.random() * a.length | 0]; x.classList.add("idle"); setTimeout(() => x.classList.remove("idle"), 1200);
  }, 520);

  /* детайлът се вдига от рафта в центъра на екрана и се върти с мишка, пръст или стрелките */
  const dlg = $("part"), see = $("see"), turn = $("turn"); let open = 0, call = 0;
  const spot = id => groups[0].querySelector(`[data-id="${id}"] .edge`), away = id => hot.querySelectorAll(".away").forEach(x => x.classList.toggle("on", x.parentNode.dataset.id === id));
  const openPart = async id => {
    const me = ++call, first = !dlg.open, [n, h] = N[id]; open = order.indexOf(id); $("partName").textContent = n; $("partHow").textContent = h; tag.classList.remove("on");
    const src = `assets/parts/${id}.webp`, big = $("partImg"); $("realImg").src = src; $("realImg").alt = `${n}, снимка от рафта`;
    const flat = () => { D3?.hand.stop(); away(""); dlg.classList.remove("d3"); big.src = src; big.alt = n; if (!dlg.open) dlg.showModal(); };
    dlg.classList.remove("bye"); const d = PARTS.some(p => p[0] === id) ? await Promise.race([solid(), new Promise(r => setTimeout(r, 2500))]) : null; if (me !== call) return; if (!d?.MODELS.has(id)) return flat();
    try {
      await d.geometry(id); if (me !== call) return; big.removeAttribute("src"); dlg.classList.add("d3"); if (!dlg.open) dlg.showModal(); dlg.style.setProperty("--pt", $("partT").offsetHeight + "px");
      const low = () => innerWidth < 900 ? $("partT").offsetHeight + 34 : 0;
      await d.hand.open(id, { host: see, stale: () => me !== call, from: first && raftNow ? () => spot(id).getBoundingClientRect() : null, area: () => ({ x: 0, y: low() ? 40 : 14, w: see.clientWidth, h: see.clientHeight - (low() ? low() + 40 : 84) }), turned: () => turn.classList.add("off") });
      see.setAttribute("aria-label", `${n}: триизмерен модел. Завъртате го със стрелките.`); see.focus({ preventScroll: true }); away(first && raftNow ? id : "");
    } catch { if (me === call) flat(); }
  };
  const shut = () => { if (!dlg.open) return; call++; const end = () => { dlg.close(); dlg.classList.remove("bye"); away(""); }; if (D3?.hand.on) { dlg.classList.add("bye"); D3.hand.close(end); } else end(); };
  const step = k => openPart(order[(open + k + order.length) % order.length]);
  $("partPrev").onclick = () => step(-1); $("partNext").onclick = () => step(1); $("partX").onclick = shut; dlg.addEventListener("cancel", e => { e.preventDefault(); shut(); }); dlg.onclick = e => { if (e.target === dlg) shut(); };
  dlg.addEventListener("keydown", e => {
    const k = { ArrowLeft: [-.35, 0], ArrowRight: [.35, 0], ArrowUp: [0, -.35], ArrowDown: [0, .35] }[e.key];
    if (D3?.hand.on) { if (k) { e.preventDefault(); D3.hand.turn(...k); turn.classList.add("off"); } if (e.key === "+" || e.key === "=") D3.hand.zoom(1.2); if (e.key === "-") D3.hand.zoom(1 / 1.2); if (e.key === "PageUp" || e.key === "PageDown") { e.preventDefault(); step(e.key === "PageDown" ? 1 : -1); } }
    else if (k?.[0]) step(Math.sign(k[0]));
  });
  $("partAsk").onclick = () => { const n = N[order[open]][0]; call++; D3?.hand.stop(); away(""); dlg.close(); ask(`Детайл, подобен на: ${n.toLowerCase()}. Размери: `); };

  /* ---------- запитване: отваря готов имейл, без сървър ---------- */
  const form = $("ask"), f = form.elements, state = $("askState");
  const mode = () => { const v = f.vid.value !== "Оферта"; form.querySelectorAll(".v").forEach(x => x.hidden = !v); form.querySelectorAll(".o").forEach(x => x.hidden = v); };
  form.addEventListener("change", mode); mode(); f.den.min = new Date().toLocaleDateString("sv");
  const ask = t => { f.vid.value = "Оферта"; mode(); f.opis.value = t; $("zapitvane").scrollIntoView({ behavior: "auto" }); f.ime.focus({ preventScroll: true }); };
  const text = () => { const v = f.vid.value !== "Оферта", day = f.den.value && f.den.value.split("-").reverse().join("."); return ["Здравейте,", "", v ? "Искам да посетя цеха." : "Моля за оферта.", ...(v ? [day && `Ден: ${day}`, f.chas.value && `Час: ${f.chas.value}`] : [f.mat.value && `Материал: ${f.mat.value}`, f.broi.value && `Брой: ${f.broi.value}`]), f.opis.value && `Детайл: ${f.opis.value}`, "", f.ime.value, f.tel.value].filter(x => x || x === "").join("\n"); };
  form.addEventListener("submit", e => { e.preventDefault(); location.href = `mailto:${EMAIL}?subject=${encodeURIComponent((f.vid.value === "Оферта" ? "Запитване за оферта" : "Посещение в цеха") + (f.ime.value ? ", " + f.ime.value : ""))}&body=${encodeURIComponent(text())}`; state.textContent = `Имейлът е готов в пощата ви. Добавете чертежа и го изпратете. Ако не се е отворил, копирайте текста и пишете на ${EMAIL}.`; });
  $("copy").onclick = async () => { try { await navigator.clipboard.writeText(text()); state.textContent = `Текстът е копиран. Изпратете го на ${EMAIL} заедно с чертежа.`; } catch { state.textContent = `Копирането не успя. Пишете ни на ${EMAIL}.`; } };
  window.TOUR?.kick();
})();
