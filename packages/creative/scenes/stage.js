// iGerald creative stage. Every scene is a pure function of its clock: __frame(t) sets every
// moving value from t, so a frame can be filmed in any order and twice gives the same picture.
import { oldSite, newSite, newMobile, compMobile, SEARCH_RESULTS } from "./sites.js";
import { addLab, FULL as LAB } from "./lab.js";
import { addLearn, LEARN } from "./learn.js";
import { addTech, TECH } from "./tech.js";
const FULL = { ...LAB, ...LEARN, ...TECH };

// ---------- helpers ----------
const $ = (html) => { const d = document.createElement("div"); d.innerHTML = html.trim(); return d.firstElementChild; };
const css = (el, o) => { for (const k in o) el.style[k] = o[k]; return el; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const E = {
  lin: (t) => t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  in: (t) => t * t * t,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  back: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  expo: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const P = (t, a, b) => clamp((t - a) / (b - a || 1e-6));
const lerp = (a, b, p) => a + (b - a) * p;
/** Keyframes: [[time, value|array, ease?], ...] */
function kf(t, fr, ease = E.inOut) {
  if (!fr || !fr.length) return undefined;
  if (t <= fr[0][0]) return fr[0][1];
  for (let i = 1; i < fr.length; i++) {
    const [t1, v1, e] = fr[i];
    const [t0, v0] = fr[i - 1];
    if (t <= t1) {
      const p = (e ? E[e] : ease)((t - t0) / (t1 - t0 || 1e-6));
      return Array.isArray(v0) ? v0.map((a, j) => a + (v1[j] - a) * p) : v0 + (v1 - v0) * p;
    }
  }
  return fr[fr.length - 1][1];
}
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const CURSOR = '<svg viewBox="0 0 24 24" width="38" height="38"><path d="M4 2.5l7 18.5 2.7-7.6 7.6-2.8z" fill="#111" stroke="#fff" stroke-width="1.7" stroke-linejoin="round"/></svg>';
const CHECK = '<svg viewBox="0 0 24 24" width="46" height="46"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#062517" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CHECK_S = '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#062517" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const BUBBLE = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 5h16v11H9l-5 4z" fill="#fff"/></svg>';

const stage = document.getElementById("stage");
const bg = document.getElementById("bg");
const cam = document.getElementById("cam");
const over = document.getElementById("over");

// ---------- shared background (driven by the video's global clock so cuts stay continuous) ----------
bg.innerHTML = '<div class="glow g1"></div><div class="glow g2"></div><div class="floor"></div>';
const [g1, g2, floor] = bg.children;
function renderBg(T, mode) {
  bg.style.display = mode === "none" ? "none" : "";
  css(g1, { left: `${-260 + Math.sin(T * 0.21) * 140}px`, top: `${-380 + Math.cos(T * 0.17) * 120}px` });
  css(g2, { left: `${260 + Math.cos(T * 0.15) * 160}px`, top: `${900 + Math.sin(T * 0.19) * 140}px` });
  floor.style.backgroundPosition = `0 ${(T * 22) % 90}px`;
}

// ---------- devices ----------
function laptop(parent, top) {
  const el = $(`<div class="laptop" style="top:${top}px"><div class="lid"><div class="screen"></div></div><div class="base"><div class="notch"></div></div></div>`);
  parent.appendChild(el);
  return { el, screen: el.querySelector(".screen"), x: 92, y: top + 24, w: 896, h: 556, kind: "laptop" };
}
function phone(parent, top, time = "9:41", dark = false) {
  const el = $(`<div class="phone" style="top:${top}px"><div class="screen"><div class="island"></div><div class="statusbar" style="color:${dark ? "#fff" : "#111"}"><span>${time}</span><span>●●● ▮</span></div></div></div>`);
  parent.appendChild(el);
  return { el, screen: el.querySelector(".screen"), status: el.querySelector(".statusbar"), x: 321, y: top + 16, w: 438, h: 928, kind: "phone" };
}
/** A tiny picture stretched with hard pixels: the dated site's low-resolution photo. */
const PIX = (() => {
  const c = document.createElement("canvas"); c.width = 36; c.height = 22; const g = c.getContext("2d"), r = rng(5);
  for (let y = 0; y < 22; y++) for (let x = 0; x < 36; x++) { const n = r() * 26 - 13, b = 150 + (x / 36) * 40 - (y / 22) * 30 + n; g.fillStyle = `rgb(${b - 12},${b},${b - 6})`; g.fillRect(x, y, 1, 1); }
  g.fillStyle = "#7a5f3c"; g.fillRect(8, 14, 18, 8); g.fillStyle = "#e6e2d6"; g.fillRect(12, 12, 10, 2); g.fillStyle = "#c9d6d6"; g.fillRect(13, 3, 8, 7); g.fillStyle = "#5d6b67"; g.fillRect(29, 6, 4, 16);
  return `url(${c.toDataURL()})`;
})();
/** A page inside a device screen. set(scroll, zoom, px, py): scroll in page px, zoom about screen point. */
function page(screen, html, scale, z = 1) {
  const el = $(html); el.classList.add("site"); el.style.zIndex = z; screen.appendChild(el);
  const marq = el.querySelector("[data-marq]");
  el.querySelectorAll(".pix").forEach((x) => (x.style.backgroundImage = PIX));
  return {
    el,
    set(scroll = 0, zoom = 1, px = 0, py = 0, T = 0) {
      el.style.transform = `translate(${px * (1 - zoom)}px, ${py * (1 - zoom)}px) scale(${scale * zoom}) translateY(${-scroll}px)`;
      if (marq) marq.style.left = `${1280 - ((T * 160) % 2600)}px`;
    },
  };
}
function cursor(screen) {
  const c = $(`<div class="cursor">${CURSOR}</div>`); screen.appendChild(c);
  const r = $('<div class="ripple"></div>'); screen.appendChild(r);
  return (t, path, clicks = []) => {
    if (!path) { c.style.display = r.style.display = "none"; return; }
    const [x, y] = kf(t, path.map(([tt, x, y]) => [tt, [x, y]]));
    const last = clicks.filter((k) => k <= t).pop();
    const press = last !== undefined ? P(t, last, last + 0.12) * (1 - P(t, last + 0.12, last + 0.3)) : 0;
    css(c, { left: `${x}px`, top: `${y}px`, transform: `scale(${1 - press * 0.18})`, display: "" });
    if (last !== undefined && t - last < 0.5) {
      const p = E.out(P(t, last, last + 0.5)), s = 10 + p * 70;
      css(r, { display: "", left: `${x + 4 - s / 2}px`, top: `${y + 4 - s / 2}px`, width: `${s}px`, height: `${s}px`, opacity: `${1 - p}` });
    } else r.style.display = "none";
  };
}
/** Finger indicator. path: [[t, x, y]], taps: [t]. Visible only while within show windows. */
function touch(screen) {
  const el = $('<div class="touch"></div>'); screen.appendChild(el);
  const r = $('<div class="ripple" style="border-color:rgba(255,255,255,.9)"></div>'); screen.appendChild(r);
  return (t, path, taps = [], show = [[0, 99]]) => {
    const vis = path && show.some(([a, b]) => t >= a && t <= b);
    if (!vis) { el.style.display = r.style.display = "none"; return; }
    const [x, y] = kf(t, path.map(([tt, x, y]) => [tt, [x, y]]));
    const win = show.find(([a, b]) => t >= a && t <= b);
    const fade = Math.min(P(t, win[0], win[0] + 0.15), 1 - P(t, win[1] - 0.15, win[1]));
    const last = taps.filter((k) => k <= t).pop();
    const press = last !== undefined ? P(t, last - 0.06, last + 0.06) * (1 - P(t, last + 0.1, last + 0.28)) : 0;
    css(el, { display: "", left: `${x}px`, top: `${y}px`, opacity: `${fade}`, transform: `scale(${1 - press * 0.25})` });
    if (last !== undefined && t - last < 0.45) {
      const p = E.out(P(t, last, last + 0.45)), s = 30 + p * 90;
      css(r, { display: "", left: `${x - s / 2}px`, top: `${y - s / 2}px`, width: `${s}px`, height: `${s}px`, opacity: `${1 - p}` });
    } else r.style.display = "none";
  };
}
/** Hand-drawn style circle plus a label pill, in stage coordinates. */
function mark(parent, m) {
  const w = m.w, h = m.h;
  const el = $(`<div class="mark" style="left:${m.x}px;top:${m.y}px;width:${w}px;height:${h}px"><svg viewBox="0 0 ${w} ${h}"><path pathLength="1" d="M ${w * 0.08} ${h * 0.2} C ${w * 0.3} ${-h * 0.08}, ${w * 1.02} ${-h * 0.02}, ${w * 0.98} ${h * 0.48} S ${w * 0.25} ${h * 1.1}, ${w * 0.03} ${h * 0.55} S ${w * 0.4} ${-h * 0.06}, ${w * 0.7} ${h * 0.04}" fill="none" stroke="${m.color || "#ff5a5f"}" stroke-width="7" stroke-linecap="round" stroke-dasharray="1 1"/></svg></div>`);
  const pill = $(`<div class="pill ${m.cls || ""}" style="left:${m.lx}px;top:${m.ly}px">${m.label}</div>`);
  parent.appendChild(el); parent.appendChild(pill);
  const path = el.querySelector("path");
  return (t) => {
    const p = E.out(P(t, m.t, m.t + 0.45));
    path.style.strokeDashoffset = `${1 - p}`;
    const gone = m.end ? P(t, m.end - 0.2, m.end) : 0;
    el.style.opacity = t < m.t ? 0 : 1 - gone;
    const q = E.back(P(t, m.t + 0.25, m.t + 0.6));
    css(pill, { opacity: `${P(t, m.t + 0.25, m.t + 0.35) * (1 - (m.pillStays ? 0 : gone))}`, transform: `scale(${0.6 + q * 0.4}) rotate(${(m.rot ?? -2) * q}deg)` });
  };
}
function caption(parent, c) {
  if (!c) return () => {};
  const el = $(`<div class="pill ${c.cls || "dark"}" style="left:50%;top:${c.y ?? 150}px;font-size:${c.size || 40}px">${c.text}</div>`);
  parent.appendChild(el);
  return (t) => {
    const p = E.back(P(t, c.t ?? 0.2, (c.t ?? 0.2) + 0.45)), out = c.end ? P(t, c.end - 0.25, c.end) : 0;
    css(el, { opacity: `${Math.min(1, p * 1.5) * (1 - out)}`, transform: `translateX(-50%) translateY(${(1 - p) * 30 - out * 20}px) scale(${0.85 + p * 0.15})` });
  };
}
/** Device entrance: rises with a slight 3D tilt. */
function enter(el, t, at = 0, from = 260) {
  const p = E.out(P(t, at, at + 0.7));
  css(el, { transform: `perspective(1800px) translateY(${(1 - p) * from}px) rotateX(${(1 - p) * 18}deg)`, opacity: `${P(t, at, at + 0.25)}` });
}
function deviceFor(root, kind, top, time, dark) { return kind === "laptop" ? laptop(root, top ?? 560) : phone(root, top ?? 250, time, dark); }
function siteFor(screen, kind, which, z, shot) {
  if (which === "shot") return page(screen, `<img src="${shot.src}" style="width:${shot.width}px;display:block">`, (kind === "laptop" ? 896 : 438) / shot.width, z);
  if (kind === "laptop") return page(screen, which === "old" ? oldSite() : newSite(), 0.7, z);
  const sb = screen.querySelector(".statusbar");
  if (sb && which !== "old") sb.style.background = which === "comp" ? "#eef6f6" : "#f3efe8";
  if (which === "old") { screen.style.background = "#d9d7c4"; return page(screen, oldSite(), 438 / 1280, z); }
  return page(screen, which === "comp" ? compMobile() : newMobile(), 438 / 390, z);
}

// ---------- scenes: (root, params, dur, cue) => (t, T) => void ----------
const SCENES = {};

/** A website on a laptop or phone: scroll, cursor or finger, marks, zoom, loading, booking sheet. */
SCENES.site = (root, p, dur, cue) => {
  const d = deviceFor(root, p.device, p.top, p.time);
  const pg = siteFor(d.screen, d.kind, p.site, undefined, p.shot);
  const cur = d.kind === "laptop" ? cursor(d.screen) : null;
  const fin = d.kind === "phone" ? touch(d.screen) : null;
  const marks = (p.marks || []).map((m) => mark(root, m));
  const cap = caption(root, p.caption);
  let load = null;
  if (p.loading) {
    load = { bar: $('<div class="loadbar"></div>'), spin: $('<div class="spin"></div>'), white: $('<div class="layer" style="background:#fff;z-index:20"></div>') };
    d.screen.append(load.white, load.bar, load.spin);
    const wait = $(`<div class="pill dark" style="left:50%;top:${(p.top ?? 250) - 110}px;font-size:36px"></div>`); root.appendChild(wait); load.wait = wait;
  }
  let sticky = null, sheet = null, done = null;
  if (p.sticky) { sticky = $('<div class="sticky"><div>Chiama</div><div class="main">Prenota</div></div>'); d.screen.appendChild(sticky); }
  if (p.sheet) {
    sheet = $(`<div class="sheet"><h4>${p.sheet.title || "Scegli il sopralluogo"}</h4><div class="slots">${(p.sheet.slots || ["Mar 10:00", "Mar 16:30", "Mer 9:00", "Gio 11:30"]).map((s) => `<div class="slot">${s}</div>`).join("")}</div></div>`);
    d.screen.appendChild(sheet);
    done = $(`<div class="done"><div class="ck">${CHECK}</div><h4>${p.sheet.doneTitle || "Richiesta inviata"}</h4><p>${p.sheet.doneText || "Ti confermiamo il sopralluogo a breve."}</p></div>`);
    d.screen.appendChild(done);
    cue(p.sheet.open, "whoosh-soft"); cue(p.sheet.pick, "tap"); cue(p.sheet.pick + 0.35, "success");
  }
  (p.clicks || []).forEach((k) => cue(k, "click"));
  (p.taps || []).forEach((k) => cue(k, "tap"));
  (p.marks || []).forEach((m) => cue(m.t + 0.25, "pop"));
  if (p.loading) cue(p.loading[1], "pop");
  return (t, T) => {
    if (p.enter !== false) enter(d.el, t, 0);
    const scroll = kf(t, p.scroll || [[0, 0]], E.inOut) ?? 0;
    const [zm, zx, zy] = p.zoom ? kf(t, p.zoom.map(([tt, z, x, y]) => [tt, [z, x, y]])) : [1, 0, 0];
    pg.set(scroll, zm, zx, zy, T);
    if (cur) cur(t, p.cursor, p.clicks);
    if (fin) fin(t, p.touch, p.taps, p.touchShow);
    marks.forEach((m) => m(t));
    cap(t);
    if (load) {
      const [a, b] = p.loading, on = t < b;
      load.white.style.display = load.spin.style.display = on ? "" : "none";
      load.bar.style.display = t < b + 0.3 ? "" : "none";
      css(load.bar, { width: `${on ? 8 + 62 * Math.pow(P(t, a, b), 0.6) : 100}%`, opacity: `${1 - P(t, b, b + 0.3)}` });
      load.spin.style.transform = `rotate(${t * 300}deg)`;
      // page paints top to bottom once loaded
      pg.el.style.clipPath = t < b ? "inset(0 0 100% 0)" : `inset(0 0 ${100 - 100 * E.out(P(t, b, b + 0.7))}% 0)`;
      const secs = Math.min(Math.floor(P(t, a, b) * (b - a)) + 1, Math.ceil(b - a));
      load.wait.textContent = t < b ? `Caricamento… ${secs} s` : "Finalmente.";
      css(load.wait, { opacity: `${P(t, a + 0.2, a + 0.5) * (1 - P(t, b + 0.6, b + 0.9))}`, transform: "translateX(-50%)" });
    }
    if (sticky) sticky.style.transform = `translateY(${(1 - E.out(P(t, p.stickyAt ?? 0.4, (p.stickyAt ?? 0.4) + 0.4))) * 120}px)`;
    if (sheet) {
      const o = E.out(P(t, p.sheet.open, p.sheet.open + 0.45));
      sheet.style.transform = `translateY(${(1 - o) * 110}%)`;
      sheet.querySelectorAll(".slot").forEach((s, i) => s.classList.toggle("on", i === (p.sheet.slot ?? 0) && t >= p.sheet.pick));
      const q = E.back(P(t, p.sheet.pick + 0.35, p.sheet.pick + 0.75));
      css(done, { opacity: `${P(t, p.sheet.pick + 0.35, p.sheet.pick + 0.5)}`, transform: `scale(${0.7 + 0.3 * q})` });
    }
  };
};

/** A real clip or screen recording: full screen, or playing on a phone or laptop. Labels sit on top. */
SCENES.clip = (root, p, dur, cue) => {
  const full = p.frame === "full" || !p.frame, win = p.frame === "window", wy = p.top ?? 600, d = full || win ? null : deviceFor(root, p.frame, p.top ?? (p.frame === "laptop" ? 620 : 330), p.time);
  const img = document.createElement("img"); css(img, { position: "absolute", left: 0, top: 0, width: "100%", height: "100%", objectFit: "cover", zIndex: 2 });
  if (full) { const box = $('<div class="abs" style="left:-40px;top:-60px;width:1160px;height:2040px;overflow:hidden"></div>'); box.appendChild(img); root.appendChild(box); } else if (win) { const box = $(`<div class="abs clipwin" style="left:40px;top:${wy}px;width:1000px;height:625px"></div>`); box.appendChild(img); root.appendChild(box); } else { d.screen.appendChild(img); const is = d.screen.querySelector(".island"); if (is) is.style.zIndex = 9; if (p.hideStatus) { const sb = d.screen.querySelector(".statusbar"); if (sb) sb.style.display = "none"; } }
  const labels = (p.labels || []).map((text, i) => { const el = $(`<div class="pill ${p.cls || "dark"}" style="left:50%;top:${win ? wy + 700 + i * 104 : full ? 250 + i * 104 : (p.frame === "laptop" ? 470 : 190) + i * 96}px;font-size:44px">${text}</div>`); root.appendChild(el); const at = 0.5 + i * Math.min(1.4, dur * 0.35); cue(at, "pop"); return { el, at }; });
  let shown = -1;
  return async (t) => {
    if (d && p.enter !== false) enter(d.el, t, 0);
    const n = Math.min(p.count, Math.max(1, Math.floor(t * 30 + 1e-6) + 1));
    if (n !== shown) { shown = n; img.src = `/f/${p.dir}/${String(n).padStart(4, "0")}.jpg`; await img.decode(); }
    labels.forEach(({ el, at }) => { const k = E.back(P(t, at, at + 0.4)), out = P(t, dur - 0.3, dur - 0.05); css(el, { opacity: `${P(t, at, at + 0.15) * (1 - out)}`, transform: `translateX(-50%) scale(${0.7 + 0.3 * k})` }); });
  };
};

/** Big words that arrive one line at a time. No device and no footage: the words are the picture. */
SCENES.kinetic = (root, p, dur, cue) => {
  const lines = (p.lines || []).filter(Boolean).slice(0, 3), strong = lines.length - 1;
  const wrap = $(`<div class="kin">${lines.map((l, i) => `<div class="kl${i === strong ? " strong" : ""}" style="font-size:${Math.round(Math.max(62, Math.min(132, 1650 / Math.max(8, l.length))))}px">${l}</div>`).join("")}</div>`);
  root.appendChild(wrap);
  const els = [...wrap.children], step = Math.min(0.9, (dur - 0.9) / Math.max(1, lines.length));
  els.forEach((_, i) => cue(0.25 + i * step, i === els.length - 1 ? "impact" : "pop"));
  return (t) => { els.forEach((el, i) => { const s = 0.25 + i * step, k = E.back(P(t, s, s + 0.45)), out = P(t, dur - 0.3, dur - 0.05); css(el, { opacity: `${P(t, s, s + 0.14) * (1 - out)}`, transform: `translateX(${(1 - k) * (i % 2 ? 90 : -90)}px) scale(${0.92 + 0.08 * k})` }); }); };
};

/** Boxes joined by arrows, built one after the other: a process or a chain of cause and effect. */
SCENES.diagram = (root, p, dur, cue) => {
  const nodes = (p.nodes || []).filter(Boolean).slice(0, 4);
  const wrap = $(`<div class="dia" style="top:${760 - nodes.length * 115}px">${nodes.map((n, i) => `${i ? '<div class="da"><svg viewBox="0 0 24 60"><path d="M12 2v50M3 42l9 12 9-12" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>' : ""}<div class="dn${i === nodes.length - 1 ? " last" : ""}"><span>${i + 1}</span><b>${n}</b></div>`).join("")}</div>`);
  root.appendChild(wrap);
  const boxes = [...wrap.querySelectorAll(".dn")], arrows = [...wrap.querySelectorAll(".da")], step = Math.min(0.8, (dur - 1.1) / Math.max(1, nodes.length));
  boxes.forEach((_, i) => cue(0.3 + i * step, i === boxes.length - 1 ? "impact" : "pop"));
  return (t) => {
    boxes.forEach((b, i) => { const s = 0.3 + i * step, k = E.back(P(t, s, s + 0.4)); css(b, { opacity: `${P(t, s, s + 0.15)}`, transform: `translateY(${(1 - k) * 50}px) scale(${0.9 + 0.1 * k})` }); });
    arrows.forEach((a, i) => { const s = 0.3 + (i + 1) * step - 0.25; css(a, { opacity: `${P(t, s, s + 0.2)}`, transform: `scaleY(${E.out(P(t, s, s + 0.3))})` }); });
  };
};

/** Old page turns into the new one under a scanning line. */
SCENES.transform = (root, p, dur, cue) => {
  const d = deviceFor(root, p.device, p.top);
  const a = siteFor(d.screen, d.kind, "old", 1), b = siteFor(d.screen, d.kind, "new", 2);
  const line = $('<div class="abs" style="left:-20px;right:-20px;height:6px;z-index:30;background:#fff;box-shadow:0 0 30px 10px rgba(157,140,255,.9),0 0 80px 30px rgba(157,140,255,.5)"></div>');
  d.screen.appendChild(line);
  const R = rng(7), sparks = Array.from({ length: 18 }, () => { const s = $('<div class="abs" style="width:8px;height:8px;border-radius:50%;background:#fff;z-index:31;box-shadow:0 0 12px #9d8cff"></div>'); d.screen.appendChild(s); return { s, x: R() * d.w, v: 30 + R() * 90, ph: R() * 6 }; });
  const lb1 = $('<div class="pill bad" style="left:110px;top:0">Prima</div>'), lb2 = $('<div class="pill good" style="right:110px;top:0">Dopo</div>');
  root.append(lb1, lb2);
  const [s0, s1] = p.sweep || [0.5, 2.1];
  cue(s0 - 0.5, "riser"); cue(s1, "impact");
  return (t, T) => {
    if (p.enter) enter(d.el, t, 0); else d.el.style.transform = "";
    a.set(p.scrollOld ?? 0, 1, 0, 0, T); b.set(kf(t, p.scrollNew || [[0, 0]]) ?? 0);
    const k = E.inOut(P(t, s0, s1)), y = k * d.h;
    b.el.style.clipPath = `inset(0 0 ${100 - k * 100}% 0)`;
    css(line, { top: `${y - 3}px`, opacity: `${t > s0 - 0.05 && t < s1 + 0.15 ? 1 : 0}` });
    sparks.forEach((s) => { const life = (T * 2 + s.ph) % 1; css(s.s, { left: `${s.x}px`, top: `${y - life * s.v}px`, opacity: `${(t > s0 && t < s1 ? 1 : 0) * (1 - life)}` }); });
    const top = d.kind === "laptop" ? d.y - 120 : d.y - 112;
    css(lb1, { top: `${top}px`, opacity: `${P(t, 0.1, 0.3) * (1 - P(t, s1 - 0.2, s1))}` });
    css(lb2, { top: `${top}px`, opacity: `${P(t, s1, s1 + 0.25)}`, transform: `scale(${0.8 + 0.2 * E.back(P(t, s1, s1 + 0.4))})` });
  };
};

/** Generic search app on a phone: query typed, results, tap. */
SCENES.search = (root, p, dur, cue) => {
  const d = phone(root, p.top ?? 250, p.time);
  const s = $(`<div class="search"><div class="bar"><svg width="22" height="22" viewBox="0 0 24 24"><circle cx="10" cy="10" r="6.5" fill="none" stroke="#5f6570" stroke-width="2.4"/><path d="M15 15l5 5" stroke="#5f6570" stroke-width="2.4" stroke-linecap="round"/></svg><span data-q></span><i class="caret"></i></div>${SEARCH_RESULTS.map((r) => `<div class="res"><div class="u">${r.u}</div><h5>${r.h}</h5><p>${r.p}</p></div>`).join("")}</div>`);
  d.screen.appendChild(s);
  const q = s.querySelector("[data-q]"), caret = s.querySelector(".caret"), res = [...s.querySelectorAll(".res")];
  const kb = $(`<div class="kb">${["qwertyuiop", "asdfghjkl", "zxcvbnm"].map((r) => `<div>${[...r].map((k) => `<i data-k="${k}">${k}</i>`).join("")}</div>`).join("")}<div><i class="sp" data-k=" ">spazio</i><i class="en">Cerca</i></div></div>`);
  d.screen.appendChild(kb); const keys = [...kb.querySelectorAll("[data-k]")];
  const fin = touch(d.screen);
  const [a, b] = p.type || [0.6, 2.0];
  cue(a, "typing", b - a); (p.taps || []).forEach((k) => cue(k, "tap"));
  const cap = caption(root, p.caption);
  return (t) => {
    if (p.enter !== false) enter(d.el, t, 0); else d.el.style.transform = "";
    if (p.move) d.el.style.transform += ` translateY(${kf(t, p.move)}px)`;
    const n = Math.round(P(t, a, b) * p.query.length);
    q.textContent = p.query.slice(0, n) || (t < a ? "Cerca" : "");
    q.style.color = n ? "#1b1c20" : "#9aa0ab";
    kb.style.transform = `translateY(${E.inOut(P(t, b + 0.15, b + 0.45)) * 110}%)`;
    const now = t >= a && t < b ? p.query[n - 1] : null; keys.forEach((k) => k.classList.toggle("on", k.dataset.k === now));
    caret.style.opacity = t < b + 0.3 ? (Math.floor(t * 2.5) % 2 ? 0 : 1) : 0;
    res.forEach((r, i) => {
      const st = (p.resultsAt ?? b + 0.25) + i * 0.12, k = E.out(P(t, st, st + 0.35));
      css(r, { opacity: `${k}`, transform: `translateY(${(1 - k) * 30}px)`, background: p.taps && t >= p.taps[0] && i === (p.pick ?? 0) ? "#eef2ff" : "#fff" });
    });
    fin(t, p.touch, p.taps, p.touchShow);
    cap(t);
  };
};

/** Back from the slow site, a competitor's page opens straight away and books. */
SCENES.compare = (root, p, dur, cue) => {
  const d = phone(root, p.top ?? 250, p.time);
  const s = $(`<div class="search"><div class="bar"><span>${p.query}</span></div>${SEARCH_RESULTS.map((r) => `<div class="res"><div class="u">${r.u}</div><h5>${r.h}</h5><p>${r.p}</p></div>`).join("")}</div>`);
  d.screen.appendChild(s);
  const res = [...s.querySelectorAll(".res")];
  const old = page(d.screen, oldSite(), 438 / 1280, 5);
  const comp = page(d.screen, compMobile(), 438 / 390, 6);
  const sticky = $('<div class="sticky" style="z-index:7"><div>Chiama</div><div class="main" style="background:#137a7f">Prenota</div></div>'); d.screen.appendChild(sticky);
  const sheet = $(`<div class="sheet" style="z-index:8"><h4>Scegli il giorno</h4><div class="slots">${["Mar 10:00", "Mar 16:30", "Mer 9:00", "Gio 11:30"].map((x) => `<div class="slot">${x}</div>`).join("")}</div></div>`); d.screen.appendChild(sheet);
  const done = $(`<div class="done" style="z-index:9"><div class="ck">${CHECK}</div><h4>Prenotato</h4><p>Sopralluogo martedì alle 10:00</p></div>`); d.screen.appendChild(done);
  const fin = touch(d.screen);
  const { back, tap2, open, pick } = p;
  cue(back, "whoosh-soft"); cue(tap2, "tap"); cue(open, "tap"); cue(pick, "tap"); cue(pick + 0.35, "success");
  const cap = caption(root, p.caption), cap2 = caption(root, p.caption2);
  return (t) => {
    old.set(p.oldScroll ?? 260, 1, 0, 0);
    const bk = E.inOut(P(t, back, back + 0.45));
    old.el.style.transform += ` translateX(${bk * 1400}px)`;
    old.el.style.display = bk >= 1 ? "none" : "";
    res.forEach((r, i) => r.style.background = i === 1 && t >= tap2 ? "#e6f6f6" : "#fff");
    const c = E.expo(P(t, tap2 + 0.15, tap2 + 0.4));
    comp.set(0); comp.el.style.opacity = c; comp.el.style.display = t < tap2 + 0.15 ? "none" : "";
    sticky.style.display = t < tap2 + 0.15 ? "none" : ""; sticky.style.opacity = c;
    sheet.style.transform = `translateY(${(1 - E.out(P(t, open + 0.05, open + 0.5))) * 110}%)`;
    sheet.querySelectorAll(".slot").forEach((x, i) => x.classList.toggle("on", i === 0 && t >= pick));
    if (t >= pick) sheet.querySelector(".slot.on").style.background = "#137a7f";
    css(done, { opacity: `${P(t, pick + 0.35, pick + 0.5)}`, transform: `scale(${0.7 + 0.3 * E.back(P(t, pick + 0.35, pick + 0.75))})` });
    fin(t, p.touch, [tap2, open, pick], p.touchShow);
    cap(t); cap2(t);
  };
};

/** Night: big clock, a phone wakes with a new enquiry. */
SCENES.night = (root, p, dur, cue) => {
  const sky = $('<div class="sky" style="background:linear-gradient(#050717,#0d1233 60%,#1a1f4a)"></div>'); root.appendChild(sky);
  const R = rng(3), stars = Array.from({ length: 70 }, () => { const s = $('<div class="star"></div>'); sky.appendChild(s); const o = { s, x: R() * 1080, y: R() * 1300, ph: R() * 6, sz: 2 + R() * 4 }; css(s, { left: `${o.x}px`, top: `${o.y}px`, width: `${o.sz}px`, height: `${o.sz}px` }); return o; });
  const moon = $('<div class="moon" style="left:820px;top:150px"></div>'); sky.appendChild(moon);
  const clock = $(`<div class="clock" style="top:200px">${p.clock}<small>${p.clockSub || ""}</small></div>`); root.appendChild(clock);
  const d = phone(root, p.top ?? 560, p.clock, true);
  const lock = $(`<div class="lock"><div class="lt">${p.clock}</div><div class="ld">${p.date || ""}</div></div>`); d.screen.appendChild(lock);
  const n = $(`<div class="notif"><div class="ic">${BUBBLE}</div><div><b>${p.notif.title}</b><p>${p.notif.text}</p></div><span class="when">ora</span></div>`); lock.appendChild(n);
  const dim = $('<div class="layer" style="background:#000;z-index:30"></div>'); d.screen.appendChild(dim);
  const glow = $('<div class="abs" style="left:190px;width:700px;height:700px;border-radius:50%;background:radial-gradient(closest-side,rgba(157,140,255,.35),rgba(157,140,255,0))"></div>'); root.insertBefore(glow, d.el);
  const cap = caption(root, p.caption);
  cue(p.notif.t, "ding");
  return (t, T) => {
    stars.forEach((s) => (s.s.style.opacity = `${0.35 + 0.65 * Math.abs(Math.sin(T * 1.3 + s.ph))}`));
    moon.style.transform = `translateY(${Math.sin(T * 0.3) * 6}px)`;
    const ca = p.clockAt ?? 0;
    css(clock, { opacity: `${P(t, ca, ca + 0.5)}`, transform: `translateY(${(1 - E.out(P(t, ca, ca + 0.8))) * 40}px)` });
    css(d.el, { transform: `translateY(${p.enter === false ? 0 : (1 - E.out(P(t, 0, 0.9))) * 300}px)` });
    dim.style.opacity = `${0.85 * (1 - P(t, p.notif.t - 0.15, p.notif.t + 0.1))}`;
    const k = E.back(P(t, p.notif.t, p.notif.t + 0.5));
    css(n, { opacity: `${P(t, p.notif.t, p.notif.t + 0.15)}`, transform: `translateY(${(1 - k) * -120}px) scale(${0.92 + 0.08 * k})` });
    css(glow, { top: `${(p.top ?? 560) + 120}px`, opacity: `${P(t, p.notif.t, p.notif.t + 0.4) * (0.75 + 0.25 * Math.sin(T * 3))}` });
    cap(t);
  };
};

/** Chat with an automatic assistant: bubbles grow in, typing dots, reply chips, a pick. */
SCENES.chat = (root, p, dur, cue) => {
  const d = phone(root, p.top ?? 250, p.time);
  const c = $(`<div class="chat"><div class="hd"><div class="av">E</div><div><b>${p.title || "Ristrutturazioni Esempio"}</b><span>● Assistente automatico</span></div></div><div class="list"></div><div class="inp">Scrivi un messaggio…</div></div>`);
  d.screen.appendChild(c);
  const list = c.querySelector(".list");
  const items = p.script.map((m) => {
    const wrap = $('<div style="display:flex;flex-direction:column;overflow:visible"></div>');
    let inner;
    if (m.kind === "dots") inner = $('<div class="dots"><i></i><i></i><i></i></div>');
    else if (m.kind === "chips") inner = $(`<div class="chips">${m.chips.map((x) => `<div class="chip">${x}</div>`).join("")}</div>`);
    else inner = $(`<div class="bub ${m.kind}">${m.kind === "bot" ? "<small>ASSISTENTE</small>" : ""}${m.text}</div>`);
    wrap.appendChild(inner); list.appendChild(wrap);
    return { m, wrap, inner, h: 0 };
  });
  items.forEach((it) => (it.h = it.wrap.offsetHeight));
  list.style.gap = "0";
  items.forEach((it) => { it.inner.style.marginTop = "12px"; it.h += 12; });
  const fin = touch(d.screen);
  const cap = caption(root, p.caption);
  p.script.forEach((m) => { if (m.kind === "me" || m.kind === "bot" || m.kind === "chips") cue(m.t, m.kind === "me" ? "send" : "pop"); if (m.pick) cue(m.pick.t, "tap"); });
  return (t) => {
    if (p.enter !== false) enter(d.el, t, 0);
    items.forEach((it, i) => {
      const { m } = it;
      const end = m.kind === "dots" ? (m.until ?? items[i + 1]?.m.t ?? 99) : 99;
      const g = E.out(P(t, m.t, m.t + 0.3)) * (1 - E.out(P(t, end, end + 0.15)));
      it.wrap.style.height = `${it.h * g}px`;
      it.wrap.style.display = g <= 0 ? "none" : "flex";
      const k = E.back(P(t, m.t + 0.05, m.t + 0.4));
      css(it.inner, { opacity: `${P(t, m.t, m.t + 0.15) * (1 - P(t, end, end + 0.1))}`, transform: `scale(${0.6 + 0.4 * k})` });
      if (m.kind === "dots") it.inner.querySelectorAll("i").forEach((dot, j) => (dot.style.transform = `translateY(${Math.sin(t * 10 - j * 0.9) * 4}px)`));
      if (m.kind === "chips" && m.pick) it.inner.querySelectorAll(".chip").forEach((ch, j) => ch.classList.toggle("on", j === m.pick.i && t >= m.pick.t));
    });
    fin(t, p.touch, p.taps || p.script.filter((m) => m.pick).map((m) => m.pick.t), p.touchShow);
    cap(t);
  };
};

/** Week calendar: the new appointment flies in and lands. */
SCENES.calendar = (root, p, dur, cue) => {
  const top = p.top ?? 420;
  const card = $(`<div class="cal" style="top:${top}px"><div class="ch"><b>${p.title || "Agenda"}</b><span>${p.week || ""}</span></div><div class="grid"><div></div>${p.days.map((x, i) => `<div class="dn ${i === p.hot ? "hot" : ""}">${x}</div>`).join("")}${p.hours.map((h) => `<div class="hr">${h}</div>${p.days.map(() => '<div class="cell"></div>').join("")}`).join("")}</div></div>`);
  root.appendChild(card);
  const grid = card.querySelector(".grid");
  const colW = (940 - 68 - 70) / 5, rowH = 74, head = 43;
  const at = (dIdx, hIdx, len) => ({ left: 70 + dIdx * colW + 4, top: head + hIdx * rowH + 4, w: colW - 8, h: len * rowH - 8 });
  (p.events || []).forEach((e) => { const g = at(e.d, e.h, e.len); grid.appendChild($(`<div class="ev grey" style="left:${g.left}px;top:${g.top}px;width:${g.w}px;height:${g.h}px">${e.label}</div>`)); });
  const ne = p.newEv, g = at(ne.d, ne.h, ne.len);
  const ev = $(`<div class="ev new" style="left:${g.left}px;top:${g.top}px;width:${g.w}px;height:${g.h}px;z-index:3">${ne.label}<small>${ne.sub || ""}</small></div>`); grid.appendChild(ev);
  const toast = $(`<div class="pill good" style="left:50%;top:${top - 120}px">${p.toast || "Aggiunto all'agenda"}</div>`); root.appendChild(toast);
  cue(ne.t, "whoosh-soft"); cue(ne.t + 0.55, "pop"); cue(ne.t + 0.9, "success");
  return (t) => {
    const e0 = E.out(P(t, 0, 0.7));
    css(card, { opacity: `${P(t, 0, 0.3)}`, transform: `perspective(1800px) translateY(${(1 - e0) * 200}px) rotateX(${(1 - e0) * 14}deg)` });
    const k = E.back(P(t, ne.t, ne.t + 0.6));
    css(ev, { opacity: `${P(t, ne.t, ne.t + 0.1)}`, transform: `translate(${(1 - k) * 380}px, ${(1 - k) * -420}px) rotate(${(1 - k) * 18}deg) scale(${0.8 + 0.2 * k})` });
    const q = E.back(P(t, ne.t + 0.9, ne.t + 1.3));
    css(toast, { opacity: `${P(t, ne.t + 0.9, ne.t + 1.0)}`, transform: `translateX(-50%) scale(${0.7 + 0.3 * q})` });
  };
};

/** Dashboard inside the laptop: counters, activity rows. Figures are labelled as demonstration data. */
SCENES.dashboard = (root, p, dur, cue) => {
  const d = laptop(root, p.top ?? 600);
  const dash = $(`<div class="dash"><div class="sb"><i class="on"></i><i></i><i></i><i></i></div><div class="mn"><div class="top"><b>${p.title || "Richieste dal sito"}</b><span class="demo">Dati dimostrativi</span></div><div class="kpis">${p.kpis.map((k) => `<div class="k"><span>${k.label}</span><b class="${k.uv ? "uv" : ""}">0</b></div>`).join("")}</div><div class="rows">${p.rows.map((r) => `<div class="row"><span class="t">${r.time}</span><span>${r.text}</span><span class="st ${r.warn ? "w" : ""}">${r.st}</span></div>`).join("")}</div></div></div>`);
  d.screen.appendChild(dash);
  const nums = [...dash.querySelectorAll(".k b")], rows = [...dash.querySelectorAll(".row")];
  const cap = caption(root, p.caption);
  p.rows.forEach((r) => cue(r.t, "pop"));
  p.kpis.forEach((k) => { for (let i = 1; i <= k.to; i++) cue(k.t + ((i - 0.5) / k.to) * (k.dur ?? 0.8), "tick"); });
  return (t) => {
    enter(d.el, t, 0);
    p.kpis.forEach((k, i) => (nums[i].textContent = String(Math.round(k.to * E.out(P(t, k.t, k.t + (k.dur ?? 0.8)))))));
    rows.forEach((r, i) => { const k = E.out(P(t, p.rows[i].t, p.rows[i].t + 0.4)); css(r, { opacity: `${k}`, transform: `translateX(${(1 - k) * -40}px)`, background: t - p.rows[i].t < 0.8 && t > p.rows[i].t ? "rgba(157,140,255,.10)" : "transparent" }); });
    cap(t);
  };
};

/** Morning: sunrise, clock, the laptop opens on an overnight summary. */
SCENES.morning = (root, p, dur, cue) => {
  const sky = $('<div class="sky"></div>'); root.appendChild(sky);
  const sun = $('<div class="sun" style="left:330px"></div>'); sky.appendChild(sun);
  const clock = $(`<div class="clock" style="top:170px;color:#1b1e29">${p.clock}<small>${p.clockSub || ""}</small></div>`); root.appendChild(clock);
  const d = laptop(root, p.top ?? 660);
  d.screen.style.background = "#0f1117"; // the screen is dark until the summary fades in
  const s = $(`<div class="summary"><h3>${p.heading}</h3><div class="sub">${p.sub || ""}</div>${p.items.map((x) => `<div class="it"><i>${CHECK_S}</i>${x}</div>`).join("")}</div>`);
  d.screen.appendChild(s);
  const its = [...s.querySelectorAll(".it")];
  const lid = d.el.querySelector(".lid");
  lid.style.transformOrigin = "50% 100%";
  (p.itemsAt || []).forEach((k) => cue(k, "pop"));
  return (t) => {
    const dawn = E.inOut(P(t, 0, 2.2));
    sky.style.background = `linear-gradient(rgb(${lerp(43, 255, dawn)},${lerp(47, 214, dawn)},${lerp(92, 186, dawn)}), rgb(${lerp(20, 255, dawn)},${lerp(24, 238, dawn)},${lerp(60, 222, dawn)}))`;
    css(sun, { top: `${lerp(1100, 380, E.out(P(t, 0, 2.6)))}px`, opacity: `${0.4 + 0.6 * dawn}` });
    css(clock, { opacity: `${P(t, 0.2, 0.7)}`, color: dawn > 0.5 ? "#1b1e29" : "#fff" });
    const o = E.out(P(t, p.open ?? 0.5, (p.open ?? 0.5) + 1.0));
    lid.style.transform = `perspective(1600px) rotateX(${(1 - o) * -88}deg)`;
    s.style.opacity = `${P(t, (p.open ?? 0.5) + 0.5, (p.open ?? 0.5) + 0.9)}`;
    its.forEach((it, i) => { const k = E.back(P(t, p.itemsAt[i], p.itemsAt[i] + 0.4)); css(it, { opacity: `${P(t, p.itemsAt[i], p.itemsAt[i] + 0.12)}`, transform: `translateY(${(1 - k) * 20}px) scale(${0.9 + 0.1 * k})` }); });
  };
};

/** End card. */
SCENES.cta = (root, p, dur, cue) => {
  const w = $(`<div class="cta"><div class="word" style="top:520px;${String(p.word ?? "").length > 9 ? `font-size:${Math.round(1500 / String(p.word).length)}px` : ""}">${[...String(p.word ?? "")].map((ch, i) => `<span class="${i === 0 ? "i" : ""}">${ch === " " ? "&nbsp;" : esc(ch)}</span>`).join("")}</div><div class="line" style="top:800px">${p.line}</div><div class="btn" style="top:1000px">${p.button}</div></div>`);
  root.appendChild(w);
  const rings = [0, 1, 2].map((i) => { const r = $(`<div class="ring" style="width:${700 + i * 220}px;height:${700 + i * 220}px;margin-left:${-(350 + i * 110)}px;top:${620 - (350 + i * 110)}px"></div>`); root.insertBefore(r, w); return r; });
  const letters = [...w.querySelectorAll(".word span")], line = w.querySelector(".line"), btn = w.querySelector(".btn");
  cue(0.1, "whoosh"); cue(0.62, "impact"); cue(p.buttonAt ?? 1.4, "pop");
  return (t, T) => {
    letters.forEach((l, i) => { const k = E.back(P(t, 0.1 + i * 0.06, 0.55 + i * 0.06)); css(l, { opacity: `${P(t, 0.1 + i * 0.06, 0.25 + i * 0.06)}`, transform: `translateY(${(1 - k) * 120}px) rotate(${(1 - k) * 8}deg)` }); });
    const l2 = E.out(P(t, 0.8, 1.3)); css(line, { opacity: `${l2}`, transform: `translateY(${(1 - l2) * 30}px)` });
    const b = E.back(P(t, p.buttonAt ?? 1.4, (p.buttonAt ?? 1.4) + 0.5));
    css(btn, { opacity: `${P(t, p.buttonAt ?? 1.4, (p.buttonAt ?? 1.4) + 0.15)}`, transform: `scale(${(0.7 + 0.3 * b) * (1 + 0.025 * Math.sin(Math.max(0, t - 2) * 5))})` });
    rings.forEach((r, i) => css(r, { opacity: `${P(t, 0.3 + i * 0.15, 0.9 + i * 0.15) * (0.6 + 0.4 * Math.sin(T * 1.5 + i))}`, transform: `scale(${0.85 + 0.15 * E.out(P(t, 0.3, 1.5)) + 0.02 * Math.sin(T + i)})` }));
  };
};

// ---------- hook overlay ----------
function hookOverlay(root, o, cue) {
  const shade = $('<div class="shade"></div>'); root.appendChild(shade);
  const h = $('<div class="hook"></div>'); root.appendChild(h);
  const em = new Set((o.emphasis || []).map((w) => w.toLowerCase()));
  const words = o.text.split(/\s+/).map((w) => {
    const key = w.toLowerCase().replace(/[^\p{L}]/gu, "");
    const el = $(`<span class="w ${em.has(key) ? "em" : ""}">${em.has(key) ? '<i class="hl"></i>' : ""}${w}</span>`);
    h.appendChild(el); h.appendChild(document.createTextNode(" "));
    return { el, hl: el.querySelector(".hl") };
  });
  const st = o.start ?? 0.15, gap = o.gap ?? 0.1, end = o.end;
  cue(st, "whoosh"); cue(st + words.length * gap + 0.25, "impact");
  return (t) => {
    const out = end ? E.in(P(t, end - 0.35, end)) : 0;
    shade.style.opacity = `${P(t, 0, 0.3) * (1 - out)}`;
    words.forEach((w, i) => {
      const s = st + i * gap, k = E.back(P(t, s, s + 0.4));
      css(w.el, { opacity: `${P(t, s, s + 0.12) * (1 - out)}`, transform: `translateY(${(1 - k) * 70 - out * 60}px) scale(${1.25 - 0.25 * k})` });
      if (w.hl) w.hl.style.transform = `scaleX(${E.out(P(t, st + words.length * gap + 0.1, st + words.length * gap + 0.45))})`;
    });
  };
}

addLab(SCENES, { $, css, esc, E, P, kf, clamp });
addLearn(SCENES, { $, css, esc, E, P, kf, clamp });
addTech(SCENES, { $, css, esc, E, P, kf, clamp });

// ---------- entry points used by the capture script ----------
let cur = null;
window.__setup = (spec) => {
  cam.innerHTML = ""; over.innerHTML = "";
  document.body.dataset.look = (FULL[spec.type] === "param" ? spec.params?.look : FULL[spec.type]) || "";
  const cues = [];
  const cue = (t, kind, dur) => { if (typeof t === "number" && isFinite(t)) cues.push({ t, kind, dur }); };
  const render = SCENES[spec.type](cam, spec.params || {}, spec.dur, cue);
  const ov = spec.overlay ? hookOverlay(over, spec.overlay, cue) : null;
  cur = { spec, render, ov };
  return { cues: cues.filter((c) => c.t >= 0 && c.t <= spec.dur).sort((a, b) => a.t - b.t) };
};
window.__frame = async (t) => {
  const { spec, render, ov } = cur, T = (spec.t0 || 0) + t;
  const full = Boolean(FULL[spec.type]);
  renderBg(T, full ? "none" : spec.bg);
  const camK = spec.camera || (full ? [[0, [1, 540, 960]]] : [[0, [1, 540, 820]], [spec.dur, [1.05, 540, 820]]]);
  const [s, ox, oy] = kf(t, camK.map(([tt, v, e]) => [tt, v, e]));
  cam.style.transformOrigin = `${ox}px ${oy}px`;
  cam.style.transform = full ? `scale(${s})` : `translate(${Math.sin(T * 0.8) * 3}px, ${Math.cos(T * 0.6) * 3}px) scale(${s})`;
  await render(t, T);
  if (ov) ov(t);
};
const faces = ["800 90px Bricolage", "700 30px Bricolage", "400 18px Hanken", "600 18px Hanken", "700 18px Hanken", "300 96px Hanken", "200 200px Hanken"];
Promise.all(faces.flatMap((f) => [document.fonts.load(f, "Aàèéìòù"), document.fonts.load(f, "ăğş")])).then(() => { window.__ready = true; });
