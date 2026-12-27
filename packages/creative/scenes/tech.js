// Technical scenes (Update 011): diagrams that represent a concept, drawn from data. Each is a pure function of its
// clock, like every scene of the stage. Nothing here invents a figure: a number is drawn only when the storyboard
// gives it, and a diagram of something nobody can observe says "Conceptual illustration" on screen.
//
// One frame for all of them, inside the area a phone leaves free (no words under the networks' own buttons):
//   label 190 · title 250 · diagram 440–1250 · source line 1270 · subtitles end at 1500.
// No text is smaller than 34 px on the 1080-wide frame (about 12 px on a phone held upright).

export const TECH = { tech_network: "tech", tech_moe: "tech", tech_flow: "tech", tech_memory: "tech", tech_bars: "tech", tech_tokens: "tech", tech_lanes: "tech", tech_timeline: "tech", tech_vectors: "tech", tech_card: "tech" };
const X0 = 70, X1 = 950, W = X1 - X0, Y0 = 440, Y1 = 1250, FIT_Y = 1300, NS = "http://www.w3.org/2000/svg";
const UV = "#9d8cff", TEAL = "#3fd6c8", TITAN = "#c9ccd3", DIM = "#5b6172", AMBER = "#ffb547", BAD = "#ff6b6b";
export const EVIDENCE = {
  en: { concept: "Conceptual illustration", measured: "Measured by us", published: "Published figures", documented: "From the documentation", registry: "From the registry", source: "Source" },
  it: { concept: "Illustrazione concettuale", measured: "Misurato da noi", published: "Dati pubblicati", documented: "Dalla documentazione", registry: "Dal registro", source: "Fonte" },
};

export function addTech(SCENES, { $, css, esc, E, P, clamp }) {
  const S = (tag, a = {}) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const rnd = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  /** The frame every technical scene shares. Returns the layers to draw on and a function that fades the frame in. */
  const frame = (root, p) => {
    const L = EVIDENCE[p.lang === "it" ? "it" : "en"], ev = p.evidence || "concept";
    const box = $(`<div class="tech"><div class="tech-ev ${esc(ev)}">${esc(L[ev] || L.concept)}</div><h2 class="tech-h">${esc(p.title || "")}</h2><div class="tech-src">${p.source ? `${L.source}: ${esc(p.source)}` : ""}</div><div class="tech-body"></div></div>`);
    root.appendChild(box);
    const [evEl, h, src, body] = box.children;
    const svg = S("svg", { viewBox: "0 0 1080 1920", width: 1080, height: 1920, class: "tech-svg" }); body.appendChild(svg);
    const html = $('<div class="tech-html"></div>'); body.appendChild(html);
    // The diagram is drawn at its natural size, then enlarged once to fill the room it has: nothing stays small with half the frame empty.
    let fitted = false;
    const fit = () => { const b = svg.getBBox(); let x0 = b.width ? b.x : 1e9, y0 = b.height ? b.y : 1e9, x1 = b.width ? b.x + b.width : -1e9, y1 = b.height ? b.y + b.height : -1e9;
      for (const el of html.children) { const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue; x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom); }
      if (x1 <= x0 || y1 <= y0) return; const k = clamp(Math.min(W / (x1 - x0), (FIT_Y - Y0) / (y1 - y0)), 1, 1.45), bottom = Y0 + (y1 - y0) * k + 30;
      css(body, { transformOrigin: "0 0", transform: `translate(${X0 - x0 * k}px, ${Y0 - y0 * k}px) scale(${k})` }); css(src, { top: `${bottom}px` });
      // What is left over is shared above and below, so the block sits in the middle of the room a phone leaves free instead of hanging from the top.
      css(box, { transform: `translateY(${clamp((1420 - (bottom + (p.source ? 50 : 0))) / 2, 0, 250)}px)` }); };
    /**
     * The reading light: a soft band that goes from one entry to the next while the voice talks about them, so a finished diagram
     * still shows where to look. It points at what is already drawn and adds no information. items: [{ y, h }], from: when they are all there.
     */
    const reading = (items, from, x = X0 - 16, w = W + 32) => { if (!items.length) return () => {}; const b = S("rect", { x, y: items[0].y, width: w, height: items[0].h, rx: 20, fill: "rgba(157,140,255,.2)", opacity: 0 }); svg.insertBefore(b, svg.firstChild);
      return (t) => { const u = Math.max(0, t - from) / 2.2, i = Math.floor(u), k = i ? E.out(clamp((u - i) * 4, 0, 1)) : 1, a = items[(i + items.length - 1) % items.length], c = items[i % items.length]; b.setAttribute("y", lerp(a.y, c.y, k)); b.setAttribute("height", lerp(a.h, c.h, k)); b.setAttribute("opacity", P(t, from, from + 0.4)); }; };
    return { svg, html, reading, intro: (t) => { if (!fitted) { fitted = true; fit(); } css(evEl, { opacity: `${P(t, 0.05, 0.3)}` }); css(h, { opacity: `${P(t, 0.1, 0.45)}`, transform: `translateY(${(1 - E.out(P(t, 0.1, 0.55))) * 26}px)` }); css(src, { opacity: `${P(t, 0.6, 0.9)}` }); } };
  };
  const label = (html, x, y, w, text, cls = "") => { const d = $(`<div class="tech-l ${cls}" style="left:${x}px;top:${y}px;width:${w}px">${esc(text)}</div>`); html.appendChild(d); return d; };
  const line = (svg, x1, y1, x2, y2, c = DIM, w = 3) => { const l = S("line", { x1, y1, x2, y2, stroke: c, "stroke-width": w, "stroke-linecap": "round" }); svg.appendChild(l); return l; };
  const dot = (svg, r = 12, c = UV) => { const g = S("circle", { r, fill: c, cx: X0 + W / 2, cy: Y0 + 20 }); g.style.filter = "drop-shadow(0 0 10px rgba(157,140,255,.9))"; svg.appendChild(g); return g; };
  const rect = (svg, x, y, w, h, a = {}) => { const r = S("rect", { x, y, width: w, height: h, rx: 18, fill: "rgba(255,255,255,.05)", stroke: DIM, "stroke-width": 3, ...a }); svg.appendChild(r); return r; };
  const lerp = (a, b, k) => a + (b - a) * k;

  /** A small network: signals run from the inputs to the outputs. params: layers [4,6,6,3], labels [in, hidden, out], note. */
  SCENES.tech_network = (root, p, dur, cue) => {
    const f = frame(root, p), layers = (p.layers && p.layers.length >= 2 ? p.layers : [4, 6, 6, 3]).slice(0, 6).map((n) => clamp(n, 2, 8)), R = rnd(7 + layers.length);
    const xs = layers.map((_, i) => X0 + 60 + (i * (W - 120)) / (layers.length - 1)), mid = 760, gap = 96;
    const nodes = layers.map((n, i) => Array.from({ length: n }, (_, j) => ({ x: xs[i], y: mid + (j - (n - 1) / 2) * gap })));
    const edges = []; for (let i = 0; i < nodes.length - 1; i++) for (const a of nodes[i]) for (const b of nodes[i + 1]) edges.push({ a, b, i, w: R(), el: line(f.svg, a.x, a.y, b.x, b.y, DIM, 2) });
    const circles = nodes.map((col) => col.map((n) => { const c = S("circle", { cx: n.x, cy: n.y, r: 24, fill: "#12141c", stroke: TITAN, "stroke-width": 3 }); f.svg.appendChild(c); return c; }));
    const lb = p.labels || []; [[xs[0], lb[0]], [(xs[0] + xs.at(-1)) / 2, lb[1]], [xs.at(-1), lb[2]]].forEach(([x, t]) => t && label(f.html, x - 170, 1130, 340, t, "c"));
    if (p.note) label(f.html, X0, 1195, W, p.note, "note");
    const cyc = 2.2;
    return (t) => { f.intro(t); const q = ((t - 0.6) / cyc) % 1, wave = t < 0.6 ? -1 : q * (layers.length - 0.2), build = P(t, 0.2, 0.9);
      edges.forEach((e) => { const k = clamp(1 - Math.abs(wave - (e.i + 0.5)) * 1.6), on = k * (e.w > 0.45 ? 1 : 0.25); css(e.el, { stroke: on > 0.3 ? UV : DIM, strokeWidth: `${2 + on * 3}`, opacity: `${build * (0.22 + on * 0.78)}` }); });
      circles.forEach((col, i) => col.forEach((c, j) => { const k = clamp(1 - Math.abs(wave - i) * 1.5) * (((i * 7 + j * 3) % 5) / 4 * 0.6 + 0.4); css(c, { fill: k > 0.2 ? `rgba(157,140,255,${0.15 + k * 0.75})` : "#12141c", stroke: k > 0.2 ? UV : TITAN, opacity: `${P(t, 0.15 + i * 0.1, 0.45 + i * 0.1)}` }); })); };
  };

  /**
   * Dense against mixture of experts. params: experts (4–16), active (1–4), mode "dense" | "moe" | "both",
   * stored, used (words for the two counters, shown only when given), words { router, dense, moe, all, some }.
   */
  SCENES.tech_moe = (root, p, dur, cue) => {
    const f = frame(root, p), n = clamp(p.experts || 8, 4, 16), k = clamp(p.active || 2, 1, Math.min(4, n - 1)), mode = p.mode || "both", w = p.words || {};
    const cols = n <= 8 ? 4 : n <= 12 ? 4 : 4, rows = Math.ceil(n / cols), bw = 190, bh = 110, gx = (W - cols * bw) / (cols - 1), top = 760, R = rnd(n * 13 + k);
    const tok = rect(f.svg, X0 + W / 2 - 110, Y0, 220, 84, { stroke: TITAN }); label(f.html, X0 + W / 2 - 110, Y0 + 18, 220, w.token || "token", "c b");
    const router = rect(f.svg, X0 + W / 2 - 170, Y0 + 170, 340, 96, { stroke: UV, fill: "rgba(157,140,255,.10)" }); const rl = label(f.html, X0 + W / 2 - 170, Y0 + 192, 340, w.router || "router", "c b");
    line(f.svg, X0 + W / 2, Y0 + 84, X0 + W / 2, Y0 + 170, DIM, 3);
    const ex = Array.from({ length: n }, (_, i) => { const c = i % cols, r = Math.floor(i / cols), x = X0 + c * (bw + gx), y = top + r * (bh + 34); const el = rect(f.svg, x, y, bw, bh), ln = line(f.svg, X0 + W / 2, Y0 + 266, x + bw / 2, y, DIM, 2); const t = label(f.html, x, y + 30, bw, `${w.expert || "expert"} ${i + 1}`, "c s"); return { el, ln, t, x: x + bw / 2, y }; });
    const picks = Array.from({ length: 12 }, () => { const s = new Set(); while (s.size < k) s.add(Math.floor(R() * n)); return s; });
    const cap = label(f.html, X0, top + rows * (bh + 34) + 10, W, "", "note"), counters = (p.stored || p.used) ? label(f.html, X0, top + rows * (bh + 34) + 84, W, "", "b") : null;
    const split = mode === "both" ? 0.42 : mode === "dense" ? 2 : -1, step = 0.95;
    for (let s = 0.9; s < dur - 0.3; s += step) cue(s, "tap");
    return (t) => { f.intro(t); const dense = t / dur < split, i = Math.max(0, Math.floor((t - 0.9) / step)), ph = clamp(((t - 0.9) % step) / step), on = t > 0.9, set = picks[i % picks.length];
      css(router, { opacity: dense ? "0.25" : "1" }); css(rl, { opacity: dense ? "0.3" : "1" }); css(tok, { stroke: on && ph < 0.3 ? UV : TITAN });
      ex.forEach((e, j) => { const act = on && (dense || set.has(j)), g = act ? Math.sin(Math.PI * clamp(ph * 1.25)) : 0; css(e.el, { fill: act ? `rgba(${dense ? "63,214,200" : "157,140,255"},${0.12 + g * 0.55})` : "rgba(255,255,255,.04)", stroke: act ? (dense ? TEAL : UV) : DIM, opacity: `${P(t, 0.3 + j * 0.03, 0.6 + j * 0.03)}` }); css(e.ln, { stroke: act ? (dense ? TEAL : UV) : DIM, strokeWidth: act ? "4" : "2", opacity: `${P(t, 0.5, 0.8) * (act ? 0.9 : 0.25)}` }); css(e.t, { opacity: `${P(t, 0.4, 0.7) * (act ? 1 : 0.55)}` }); });
      cap.textContent = dense ? (w.dense || "Dense: every part works on every token") : (w.moe || `Mixture of experts: ${k} of ${n} work on each token`);
      if (counters) counters.textContent = [p.stored ? `${w.all || "Stored in memory"}: ${p.stored}` : "", !dense && p.used ? `${w.some || "Working per token"}: ${p.used}` : ""].filter(Boolean).join("   ·   "); };
  };

  /**
   * Boxes and the path between them. params: layout "pipeline" | "hub" | "loop", nodes [{ label, sub }] (2–7),
   * packet (a word that travels), exit (loop only: the box the loop ends in).
   */
  SCENES.tech_flow = (root, p, dur, cue) => {
    const f = frame(root, p), nodes = (p.nodes || []).slice(0, 7), n = nodes.length, layout = p.layout || "pipeline", pos = [];
    if (layout === "hub") { const cx = X0 + W / 2, cy = 830, r = 330; pos.push({ x: cx, y: cy, w: 320, h: 130 }); for (let i = 1; i < n; i++) { const a = -Math.PI / 2 + ((i - 1) / (n - 1)) * Math.PI * 2; pos.push({ x: cx + Math.cos(a) * r * 0.95, y: cy + Math.sin(a) * r, w: 270, h: 104 }); } }
    else if (layout === "loop") { const m = p.exit ? n - 1 : n, cx = X0 + W / 2 + 40, cy = 750, r = 250; for (let i = 0; i < m; i++) { const a = -Math.PI / 2 + (i / m) * Math.PI * 2; pos.push({ x: cx + Math.cos(a) * r * 1.12, y: cy + Math.sin(a) * r, w: 290, h: 110 }); } if (p.exit) pos.push({ x: X0 + 190, y: 1180, w: 380, h: 104 }); }
    else { const h = Math.min(120, (Y1 - Y0 - (n - 1) * 34) / n); for (let i = 0; i < n; i++) pos.push({ x: X0 + W / 2, y: Y0 + h / 2 + i * (h + 34), w: W - 60, h }); }
    const order = layout === "hub" ? Array.from({ length: (n - 1) * 2 }, (_, i) => (i % 2 ? [Math.ceil(i / 2), 0] : [0, i / 2 + 1])) : layout === "loop" ? [...Array.from({ length: (p.exit ? n - 1 : n) }, (_, i) => [i, (i + 1) % (p.exit ? n - 1 : n)]), ...(p.exit ? [[n - 2, n - 1]] : [])] : Array.from({ length: n - 1 }, (_, i) => [i, i + 1]);
    const seen = new Set(); order.forEach(([a, b]) => { const key = [Math.min(a, b), Math.max(a, b)].join(); if (seen.has(key)) return; seen.add(key); line(f.svg, pos[a].x, pos[a].y, pos[b].x, pos[b].y, DIM, 3); });
    const els = nodes.map((nd, i) => { const q = pos[i], r = rect(f.svg, q.x - q.w / 2, q.y - q.h / 2, q.w, q.h, { fill: "#12141c" }); const t = $(`<div class="tech-node" style="left:${q.x - q.w / 2}px;top:${q.y - q.h / 2}px;width:${q.w}px;height:${q.h}px"><b>${esc(nd.label || "")}</b>${nd.sub && q.h >= 104 ? `<span>${esc(nd.sub)}</span>` : ""}</div>`); f.html.appendChild(t); return { r, t }; });
    const pk = dot(f.svg, 14), tag = p.packet && layout === "loop" ? label(f.html, 0, 0, 0, p.packet, "tag") : null, hop = Math.max(0.7, (dur - 1.4) / order.length);
    order.forEach((_, i) => cue(1 + i * hop + hop * 0.85, "pop"));
    return (t) => { f.intro(t); const tt = t - 1, i = clamp(Math.floor(tt / hop), 0, order.length - 1), k = E.inOut(clamp((tt - i * hop) / (hop * 0.8))), [a, b] = order[i], x = lerp(pos[a].x, pos[b].x, k), y = lerp(pos[a].y, pos[b].y, k), cur = tt < 0 ? -1 : k > 0.95 ? b : a;
      { const raw0 = clamp((tt - i * hop) / (hop * 0.8)); css(pk, { opacity: tt < 0 ? "0" : `${clamp((Math.sin(Math.PI * raw0) - 0.35) * 4)}` }); } pk.setAttribute("cx", x); pk.setAttribute("cy", y); if (tag) { const raw = clamp((tt - i * hop) / (hop * 0.8)), mid = Math.sin(Math.PI * raw); css(tag, { left: `${clamp(x - tag.offsetWidth / 2, X0, X1 - tag.offsetWidth)}px`, top: `${y - 30}px`, opacity: tt < 0 ? "0" : `${clamp((mid - 0.8) * 8)}` }); css(pk, { opacity: tt < 0 ? "0" : `${1 - clamp((mid - 0.8) * 8)}` }); }
      els.forEach((e, j) => { const visited = tt >= 0 && order.slice(0, i + (k > 0.95 ? 1 : 0)).some(([q, r]) => q === j || r === j), on = j === cur; css(e.r, { stroke: on ? UV : visited ? TITAN : DIM, fill: on ? "rgba(157,140,255,.16)" : "#12141c", opacity: `${P(t, 0.25 + j * 0.08, 0.55 + j * 0.08)}` }); css(e.t, { opacity: `${P(t, 0.3 + j * 0.08, 0.6 + j * 0.08) * (on || visited || tt < 0 ? 1 : 0.6)}` }); }); };
  };

  /** One bar of memory that fills part by part. params: total, unit, parts [{ label, value }], words { free, over }. Arithmetic is done here, never guessed. */
  SCENES.tech_memory = (root, p, dur, cue) => {
    const f = frame(root, p), parts = (p.parts || []).slice(0, 5), total = Number(p.total) || parts.reduce((s, x) => s + x.value, 0), used = parts.reduce((s, x) => s + x.value, 0), over = used > total, scale = W / Math.max(total, used), w = p.words || {}, cols = [UV, TEAL, AMBER, "#7fb2ff", "#d58cff"];
    rect(f.svg, X0, Y0 + 40, W, 150, { rx: 22 }); if (over) line(f.svg, X0 + total * scale, Y0 + 20, X0 + total * scale, Y0 + 210, BAD, 5);
    let x = X0; const segs = parts.map((pt, i) => { const sw = pt.value * scale, r = S("rect", { x, y: Y0 + 40, width: 0, height: 150, fill: cols[i % 5], opacity: 0.85 }); f.svg.appendChild(r); const row = $(`<div class="tech-row" style="top:${Y0 + 260 + i * 104}px"><i style="background:${cols[i % 5]}"></i><span>${esc(pt.label)}</span><b>${esc(String(pt.value))} ${esc(p.unit || "")}</b></div>`); f.html.appendChild(row); const o = { r, sw, x, row }; x += sw; cue(0.9 + i * 0.8, "pop"); return o; });
    const end = label(f.html, X0, Y0 + 260 + parts.length * 104 + 14, W, over ? `${w.over || "Does not fit"}: ${used.toFixed(1).replace(/\.0$/, "")} ${p.unit || ""} > ${total} ${p.unit || ""}` : `${w.free || "Left free"}: ${(total - used).toFixed(1).replace(/\.0$/, "")} ${p.unit || ""} / ${total} ${p.unit || ""}`, over ? "b bad" : "b");
    label(f.html, X0, Y0 - 26, W, `${total} ${p.unit || ""}`, "s r");
    const read = f.reading([...parts.map((_, i) => ({ y: Y0 + 242 + i * 104, h: 88 })), { y: Y0 + 260 + parts.length * 104, h: 78 }], 1.5 + parts.length * 0.8);
    return (t) => { f.intro(t); read(t); segs.forEach((s, i) => { const k = E.out(P(t, 0.8 + i * 0.8, 1.5 + i * 0.8)); s.r.setAttribute("width", Math.max(0, s.sw * k)); css(s.row, { opacity: `${P(t, 0.8 + i * 0.8, 1.1 + i * 0.8)}` }); }); css(end, { opacity: `${P(t, 0.9 + parts.length * 0.8, 1.3 + parts.length * 0.8)}` }); };
  };

  /** Bars for figures that have a source. params: unit, rows [{ label, value, note }] (2–6), lower (true: lower is better), words { lower, higher }. */
  SCENES.tech_bars = (root, p, dur, cue) => {
    const f = frame(root, p), rows = (p.rows || []).slice(0, 6), max = Math.max(...rows.map((r) => r.value), 1e-9), gap = Math.min(190, (Y1 - Y0 - 70) / rows.length), dec = rows.some((r) => r.value < 10 && r.value % 1 !== 0) ? 1 : 0;
    const els = rows.map((r, i) => { const y = Y0 + i * gap, lab = label(f.html, X0, y, W, r.label, "b"), bar = S("rect", { x: X0, y: y + 58, width: 0, height: 44, rx: 12, fill: i === 0 ? UV : TEAL, opacity: 0.9 }); f.svg.appendChild(bar); const val = label(f.html, X0, y + 52, 300, "", "num"), note = r.note && gap >= 160 ? label(f.html, X0, y + 110, W, r.note, "s dim") : null; cue(0.8 + i * 0.45, "pop"); return { bar, val, lab, note, w: (W - 250) * (r.value / max), v: r.value }; });
    label(f.html, X0, Y0 + rows.length * gap + 6, W, p.lower ? (p.words?.lower || "Lower is better") : (p.words?.higher || "Higher is better"), "s dim");
    const read = f.reading(rows.map((_, i) => ({ y: Y0 + i * gap - 14, h: Math.min(gap - 8, rows.some((x) => x.note) && gap >= 160 ? 178 : 134) })), 1.8 + rows.length * 0.45);
    return (t) => { f.intro(t); read(t); els.forEach((e, i) => { const k = E.out(P(t, 0.7 + i * 0.45, 1.6 + i * 0.45)); e.bar.setAttribute("width", Math.max(6, e.w * k)); e.val.textContent = `${k >= 1 ? String(e.v) : (e.v * k).toFixed(dec)} ${p.unit || ""}`; css(e.val, { left: `${X0 + e.w * k + 18}px`, opacity: `${P(t, 0.7 + i * 0.45, 1.0 + i * 0.45)}` }); css(e.lab, { opacity: `${P(t, 0.5 + i * 0.45, 0.8 + i * 0.45)}` }); if (e.note) css(e.note, { opacity: `${P(t, 1.2 + i * 0.45, 1.6 + i * 0.45)}` }); }); };
  };

  /**
   * Words going in, words coming out, one at a time. params: prompt, answer, speed (tokens a second, only when measured),
   * window (how many pieces the window holds: older ones fall out), words { in, out, forgotten, pieces, speed }.
   */
  SCENES.tech_tokens = (root, p, dur, cue) => {
    const f = frame(root, p), w = p.words || {}, a = String(p.prompt || "").split(/\s+/).filter(Boolean).slice(0, 14), b = String(p.answer || "").split(/\s+/).filter(Boolean).slice(0, 22), all = [...a.map((x) => ({ x, out: false })), ...b.map((x) => ({ x, out: true }))];
    label(f.html, X0, Y0 - 6, W, w.in || "Goes in", "s dim"); const area = $(`<div class="tech-tok" style="left:${X0}px;top:${Y0 + 50}px;width:${W}px"></div>`); f.html.appendChild(area);
    const chips = all.map((c) => { const e = $(`<span class="${c.out ? "o" : ""}">${esc(c.x)}</span>`); area.appendChild(e); return e; });
    const meter = label(f.html, X0, 1010, W, "", "b"), foot = label(f.html, X0, 1190, W, w.pieces || "Pieces are shown as whole words to keep this readable", "s dim");
    const t0 = 0.8, tin = 0.9, each = Math.max(0.12, (dur - t0 - tin - 0.8) / Math.max(1, b.length)), win = p.window ? clamp(p.window, 4, all.length) : 0;
    b.forEach((_, i) => { if (i % 3 === 0) cue(t0 + tin + i * each, "tap"); });
    return (t) => { f.intro(t); const shownIn = Math.floor(P(t, t0, t0 + tin) * a.length + 1e-6), shownOut = clamp(Math.floor((t - t0 - tin) / each) + 1, 0, b.length), shown = shownIn + (t >= t0 + tin ? shownOut : 0);
      chips.forEach((e, i) => { const on = i < shown, gone = win && on && i < shown - win; e.className = `${all[i].out ? "o" : ""}${gone ? " gone" : ""}${on && i === shown - 1 && all[i].out ? " now" : ""}`; e.style.opacity = on ? "1" : "0"; });
      meter.textContent = win ? `${w.inside || "In the window"}: ${Math.min(shown, win)} ${w.of || "of"} ${win}   ·   ${w.forgotten || "Fallen out"}: ${Math.max(0, shown - win)}` : p.speed && shownOut > 0 ? `${p.speed} ${w.speed || "tokens a second"}` : ""; css(foot, { opacity: `${P(t, 1.2, 1.6)}` }); };
  };

  /**
   * Two lanes side by side. params: mode "local_cloud" | "cpu_gpu" | "custom", left { title, steps[] }, right { title, steps[] },
   * border (words on the line data crosses, local_cloud only).
   */
  SCENES.tech_lanes = (root, p, dur, cue) => {
    const f = frame(root, p), lw = (W - 40) / 2, sides = [p.left || {}, p.right || {}], grid = p.mode === "cpu_gpu";
    const cols = sides.map((s, c) => { const x = X0 + c * (lw + 40); rect(f.svg, x, Y0, lw, Y1 - Y0 - 60, { rx: 26, stroke: c ? TEAL : UV, fill: "rgba(255,255,255,.03)" }); label(f.html, x + 20, Y0 + 22, lw - 40, s.title || "", "b c");
      if (grid) { const n = c ? 25 : 4, per = c ? 5 : 2, size = c ? 62 : 150, gx = (lw - 60 - per * size) / (per - 1), cells = Array.from({ length: n }, (_, i) => { const r = S("rect", { x: x + 30 + (i % per) * (size + gx), y: Y0 + 150 + Math.floor(i / per) * (size + (c ? 14 : 30)), width: size, height: size, rx: c ? 10 : 20, fill: "rgba(255,255,255,.05)", stroke: DIM, "stroke-width": 2 }); f.svg.appendChild(r); return r; }); (s.steps || []).slice(0, 2).forEach((st, i) => label(f.html, x + 16, Y1 - 236 + i * 60, lw - 32, st, "s c")); return { cells, c }; }
      const steps = (s.steps || []).slice(0, 5).map((st, i) => { const y = Y0 + 130 + i * 128; const r = rect(f.svg, x + 22, y, lw - 44, 104, { fill: "#12141c" }), t = label(f.html, x + 30, y + 14, lw - 60, st, "s c fit"); return { r, t }; }); return { steps, c }; });
    if (p.mode === "local_cloud" && p.border) { line(f.svg, X0 + lw + 20, Y0 + 100, X0 + lw + 20, Y1 - 80, AMBER, 4).setAttribute("stroke-dasharray", "14 14"); }
    const note = p.border ? label(f.html, X0, Y1 - 44, W, p.border, "note") : null;
    return (t) => { f.intro(t); cols.forEach((col) => { if (col.cells) { const n = col.cells.length; col.cells.forEach((r, i) => { const cyc = col.c ? 1.4 : 2.4, ph = ((t - 0.8) % cyc) / cyc, on = t > 0.8 && (col.c ? ph < 0.45 : Math.floor(ph * n) === i); css(r, { fill: on ? `rgba(${col.c ? "63,214,200" : "157,140,255"},.7)` : "rgba(255,255,255,.05)", stroke: on ? (col.c ? TEAL : UV) : DIM, opacity: `${P(t, 0.3, 0.7)}` }); }); return; }
        const n = col.steps.length, per = Math.max(0.6, (dur - 1.2) / Math.max(1, n)); col.steps.forEach((s, i) => { const on = t > 0.8 + i * per; css(s.r, { stroke: on ? (col.c ? TEAL : UV) : DIM, fill: on && Math.floor((t - 0.8) / 2.2) % n === i ? "#2a2d4a" : "#12141c", opacity: `${P(t, 0.3 + i * 0.1, 0.6 + i * 0.1)}` }); css(s.t, { opacity: `${P(t, 0.35 + i * 0.1, 0.65 + i * 0.1) * (on ? 1 : 0.55)}` }); }); });
      if (note) css(note, { opacity: `${P(t, 1.4, 1.9)}` }); };
  };

  /** Dated points on a line. params: points [{ date, label }] (2–6). */
  SCENES.tech_timeline = (root, p, dur, cue) => {
    const f = frame(root, p), pts = (p.points || []).slice(0, 6), gap = Math.min(170, (Y1 - Y0 - 40) / pts.length), x = X0 + 30;
    const rail = line(f.svg, x, Y0 + 20, x, Y0 + 20 + (pts.length - 1) * gap, DIM, 4);
    const els = pts.map((pt, i) => { const y = Y0 + 20 + i * gap, c = S("circle", { cx: x, cy: y, r: 16, fill: "#12141c", stroke: UV, "stroke-width": 5 }); f.svg.appendChild(c); const d = label(f.html, x + 44, y - 50, W - 80, pt.date, "s uv"), l = label(f.html, x + 44, y - 4, W - 80, pt.label, "b"); cue(0.7 + i * 0.6, "pop"); return { c, d, l }; });
    const read = f.reading(pts.map((_, i) => ({ y: Y0 - 44 + i * gap, h: Math.min(gap - 10, 128) })), 1.2 + pts.length * 0.6);
    return (t) => { f.intro(t); read(t); css(rail, { opacity: `${P(t, 0.3, 0.7)}` }); els.forEach((e, i) => { const k = P(t, 0.6 + i * 0.6, 0.95 + i * 0.6); [e.c, e.d, e.l].forEach((el) => css(el, { opacity: `${k}` })); css(e.l, { transform: `translateX(${(1 - E.out(k)) * 24}px)` }); }); };
  };

  /** Meanings as places: the question lands near what means the same. params: query, near [..], far [..], words { closest }. */
  SCENES.tech_vectors = (root, p, dur, cue) => {
    const f = frame(root, p), cx = X0 + W / 2, cy = 800, near = (p.near || []).slice(0, 4), far = (p.far || []).slice(0, 5), RR = 215;
    rect(f.svg, X0, Y0, W, 720, { rx: 26, fill: "rgba(255,255,255,.02)" });
    const NA = [-0.5, 2.5, 0.9, 3.9], FA = [-2.3, -0.75, 0.8, 2.1, 3.3];
    const pts = [...near.map((x, i) => ({ x, n: true, px: cx + Math.cos(NA[i]) * (95 + i * 22), py: cy + Math.sin(NA[i]) * (105 + i * 18) })), ...far.map((x, i) => ({ x, n: false, px: cx + Math.cos(FA[i]) * 345, py: cy + Math.sin(FA[i]) * 300 }))];
    const els = pts.map((q) => { const ln = q.n ? line(f.svg, cx, cy, q.px, q.py, UV, 3) : null, c = S("circle", { cx: q.px, cy: q.py, r: 13, fill: q.n ? TEAL : DIM }); f.svg.appendChild(c); const right = q.px > cx, l = right ? label(f.html, q.px + 22, q.py - 22, X1 - 20 - (q.px + 22), q.x, "s") : label(f.html, X0 + 14, q.py - 22, q.px - 24 - (X0 + 14), q.x, "s r"); return { ...q, c, l, ln }; });
    const ring = S("circle", { cx, cy, r: 0, fill: "rgba(157,140,255,.08)", stroke: UV, "stroke-width": 3, "stroke-dasharray": "10 12" }); f.svg.appendChild(ring); const wave = S("circle", { cx, cy, r: 0, fill: "rgba(157,140,255,.22)" }); f.svg.insertBefore(wave, ring); const qd = dot(f.svg, 18); qd.setAttribute("cx", cx); qd.setAttribute("cy", cy);
    const ql = $(`<div class="tech-q" style="left:${X0}px;top:${Y0 + 16}px;width:${W}px"><span>${esc(p.query || "")}</span></div>`); f.html.appendChild(ql);
    const foot = label(f.html, X0, Y0 + 740, W, p.words?.closest || "The closest meanings are fetched, not the matching words", "note"); cue(1.6, "whoosh-soft");
    return (t) => { f.intro(t); els.forEach((e, i) => { const k = P(t, 0.4 + i * 0.07, 0.7 + i * 0.07); css(e.c, { opacity: `${k}` }); css(e.l, { opacity: `${k * (e.n || t < 2 ? 1 : 0.5)}` }); if (e.ln) css(e.ln, { opacity: `${P(t, 2.3, 2.8)}` }); });
      css(qd, { opacity: `${P(t, 1.3, 1.6)}` }); css(ql, { opacity: `${P(t, 1.3, 1.7)}` }); ring.setAttribute("r", RR * E.out(P(t, 1.7, 2.6))); wave.setAttribute("r", t < 3 ? 0 : RR * E.out(clamp(((t - 3) % 3) / 1.6, 0, 1))); css(wave, { opacity: `${t < 3 ? 0 : 1 - clamp((((t - 3) % 3) - 1.6) / 1.2, 0, 1)}` }); css(foot, { opacity: `${P(t, 2.6, 3.0)}` }); };
  };

  /** What a source says about one thing, typeset large: a model's page, a release note. params: name, rows [{ k, v }] (2–6), evidence "registry" | "documented". */
  SCENES.tech_card = (root, p, dur, cue) => {
    const f = frame(root, { ...p, evidence: p.evidence || "registry" }), rows = (p.rows || []).slice(0, 6);
    const card = $(`<div class="tech-card" style="left:${X0}px;top:${Y0}px;width:${W}px"><h3>${esc(p.name || "")}</h3>${rows.map((r) => `<div><span>${esc(r.k)}</span><b>${esc(r.v)}</b></div>`).join("")}</div>`); f.html.appendChild(card);
    const kids = [...card.children]; kids.slice(1).forEach((_, i) => cue(0.7 + i * 0.4, "pop"));
    return (t) => { f.intro(t); css(card, { opacity: `${P(t, 0.25, 0.6)}`, transform: `translateY(${(1 - E.out(P(t, 0.25, 0.7))) * 30}px)` }); kids.slice(1).forEach((k, i) => css(k, { opacity: `${P(t, 0.6 + i * 0.4, 0.95 + i * 0.4)}`, background: t > 1.2 + rows.length * 0.4 && Math.floor((t - 1.2 - rows.length * 0.4) / 2.2) % rows.length === i ? "rgba(157,140,255,.22)" : "transparent" })); };
  };
}
