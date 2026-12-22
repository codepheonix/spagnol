// Production formats that do not share the dark device stage: a real 3D product you can configure (studio),
// recorded terminal runs side by side (terminal), a chart of measured numbers, and a marker-on-whiteboard
// explanation (paper). Each is a pure function of its clock, like every other scene.
import { createConfigurator, OPTIONS, START } from "./config3d.js";

/** Scenes that fill the frame themselves: no shared background, no camera drift. */
export const FULL = { three: "studio", term: "terminal", chart: "terminal", paper: "paper", end: "param" };

export function addLab(SCENES, { $, css, esc, E, P, kf, clamp }) {
  const finger = (root) => {
    const f = $('<div class="lab-finger"></div>'); root.appendChild(f);
    /** path: [[t, x, y], ...], taps: [t, ...] */
    return (t, path, taps = []) => {
      if (!path?.length || t < path[0][0] - 0.3 || t > path[path.length - 1][0] + 0.5) { f.style.opacity = "0"; return; }
      const [x, y] = kf(t, path.map(([tt, a, b]) => [tt, [a, b]]));
      const tap = taps.reduce((m, tt) => Math.max(m, 1 - clamp(Math.abs(t - tt) / 0.16)), 0);
      css(f, { opacity: `${Math.min(P(t, path[0][0] - 0.3, path[0][0]), 1 - P(t, path[path.length - 1][0] + 0.2, path[path.length - 1][0] + 0.5))}`, transform: `translate(${x - 46}px, ${y - 46}px) scale(${1 - 0.2 * tap})` });
    };
  };

  /** A real 3D product with its configurator. params: steps [{at, key, to}], shots [[t, {turn, tilt, dist, y, fov}, ease?]],
   *  labels {fabric, legs, arms, stool, light, names{}}, badge, panel {from, hide:[a,b]}, drags [[t0, t1]]. */
  SCENES.three = (root, p, dur, cue) => {
    const wrap = $('<div class="lab-studio"><canvas width="1080" height="1920"></canvas></div>'); root.appendChild(wrap);
    const cfg = createConfigurator(wrap.firstElementChild, { width: 1080, height: 1920, pixelRatio: 1, shadow: p.shadow || 2048 });
    const L = { fabric: "Fabric", legs: "Legs", arms: "Armrests", stool: "Footstool", light: "Evening light", names: {}, ...(p.labels || {}) };
    const nm = (k, id) => L.names[id] || OPTIONS[k][id][0];
    if (p.badge) wrap.appendChild($(`<div class="lab-badge">${esc(p.badge)}</div>`));
    const panel = $(`<div class="lab-panel">
      <div class="row"><h6>${esc(L.fabric)}</h6><b data-n="fabric"></b><div class="sw">${Object.entries(OPTIONS.fabric).map(([id, v]) => `<i data-k="fabric" data-v="${id}" style="background:${v[1]}"></i>`).join("")}</div></div>
      <div class="row"><h6>${esc(L.legs)}</h6><b data-n="legs"></b><div class="sw">${Object.entries(OPTIONS.legs).map(([id, v]) => `<i data-k="legs" data-v="${id}" style="background:${v[1]}"></i>`).join("")}</div></div>
      <div class="tg">${["arms", "stool", "light"].map((k) => `<span data-k="${k}"><em></em>${esc(L[k])}</span>`).join("")}</div></div>`);
    wrap.appendChild(panel);
    const first = { ...START, ...(p.start || {}) }, steps = [...(p.steps || [])].sort((a, b) => a.at - b.at), CH = p.change ?? 0.7;
    // where each control sits, so the finger really lands on it
    const at = (k, v) => {
      if (k === "fabric") return [150 + Object.keys(OPTIONS.fabric).indexOf(v) * 134 + 48, 1478];
      if (k === "legs") return [150 + Object.keys(OPTIONS.legs).indexOf(v) * 134 + 48, 1640];
      return [90 + ["arms", "stool", "light"].indexOf(k) * 310 + 60, 1770];
    };
    const path = [], taps = [];
    steps.forEach((s) => { if (s.touch === false) return; const [x, y] = at(s.key, s.to); path.push([s.at - 0.45, x + 60, y + 90], [s.at - 0.05, x, y], [s.at + 0.3, x, y]); taps.push(s.at); cue(s.at, "tap"); cue(s.at + 0.1, "whoosh-soft"); });
    (p.drags || []).forEach(([a, b]) => { path.push([a, 800, 760], [b, 280, 800]); });
    path.sort((a, b) => a[0] - b[0]);
    const fin = finger(wrap);
    const ph = p.panel || {};
    return (t) => {
      const st = { ...first }, pose = {};
      for (const k in first) pose[k] = [first[k], first[k], 1];
      for (const s of steps) { if (t < s.at) break; pose[s.key] = [st[s.key], s.to, E.inOut(P(t, s.at, s.at + CH))]; st[s.key] = s.to; }
      cfg.pose(pose); cfg.look(kf(t, (p.shots || [[0, {}]]).map(([tt, v, e]) => [tt, [v.turn ?? 0.6, v.tilt ?? 0.32, v.dist ?? 4.2, v.y ?? 0.48, v.fov ?? 32, v.x ?? 0, v.z ?? 0.1], e])).reduce((o, v, i) => (o[["turn", "tilt", "dist", "y", "fov", "x", "z"][i]] = v, o), {}));
      cfg.render();
      panel.querySelectorAll("i").forEach((el) => el.classList.toggle("on", st[el.dataset.k] === el.dataset.v));
      panel.querySelectorAll("b").forEach((el) => { el.textContent = nm(el.dataset.n, st[el.dataset.n]); });
      panel.querySelectorAll(".tg span").forEach((el) => el.classList.toggle("on", st[el.dataset.k] === (el.dataset.k === "light" ? "evening" : "on")));
      const hide = ph.hide ? E.inOut(P(t, ph.hide[0], ph.hide[0] + 0.4)) * (1 - E.inOut(P(t, ph.hide[1], ph.hide[1] + 0.4))) : 0;
      const show = E.out(P(t, ph.from ?? 0, (ph.from ?? 0) + 0.5)) * (1 - hide);
      css(panel, { transform: `translateY(${(1 - show) * 640}px)` });
      wrap.classList.toggle("dark", st.light === "evening" && pose.light[2] > 0.5);
      fin(t, hide > 0.5 ? null : path, taps);
    };
  };

  /** Recorded terminal runs, replayed at the speed they happened. params: title, sub, foot,
   *  panes [{name, tag, color, prompt, offset, timeline [[t, text, cls?]], wait, meter}], notes [{at, until, pane, text}]. */
  SCENES.term = (root, p, dur, cue) => {
    const n = p.panes.length, top = p.title ? 330 : 150, gap = 26, bot = p.reserve ?? (p.foot ? 150 : 80), h = (1920 - top - bot - gap * (n - 1)) / n;
    const wrap = $(`<div class="lab-term">${p.title ? `<h2>${esc(p.title)}</h2>` : ""}${p.sub ? `<p class="sub">${esc(p.sub)}</p>` : ""}${p.foot ? `<p class="foot" style="top:${1920 - bot + 16}px;bottom:auto">${esc(p.foot)}</p>` : ""}</div>`); root.appendChild(wrap);
    const panes = p.panes.map((pn, i) => {
      const el = $(`<div class="pane" style="top:${top + i * (h + gap)}px;height:${h}px;--c:${pn.color || "#7ee0a1"}"><div class="bar"><i></i><b>${esc(pn.name)}</b>${pn.tag ? `<span>${esc(pn.tag)}</span>` : ""}<em></em></div><div class="body"${pn.top ? ' style="justify-content:flex-start"' : ""}><div class="txt"></div></div>${pn.meter === false ? "" : '<div class="meter"><strong>0</strong><small></small></div>'}</div>`);
      wrap.appendChild(el);
      const tl = pn.timeline || [], first = tl.find((x) => !x[2])?.[0] ?? 0;
      tl.forEach(([tt, , cls]) => { const s = (tt - (pn.offset || 0)) / (p.rate || 1) + (pn.start || 0); if ((cls === "tool" || cls === "ok") && s > 0 && s < dur) cue(s, cls === "ok" ? "success" : "tap"); });
      return { pn, el, txt: el.querySelector(".txt"), clock: el.querySelector(".bar em"), num: el.querySelector(".meter strong"), unit: el.querySelector(".meter small"), tl, first, shown: -1 };
    });
    const notes = (p.notes || []).map((nt) => { const el = $(`<div class="note" style="top:${top + (nt.pane || 0) * (h + gap) + (nt.y ?? 0.5) * h}px">${esc(nt.text)}</div>`); wrap.appendChild(el); if (nt.at > 0) cue(nt.at, "pop"); return { nt, el }; });
    const U = { tps: "tokens / s", wait: "waiting", done: "done", ...(p.units || {}) };
    return (t) => {
      for (const a of panes) {
        const rt = Math.min(a.pn.until ?? Infinity, (t - (a.pn.start || 0)) * (p.rate || 1) + (a.pn.offset || 0));
        let k = 0, toks = 0; while (k < a.tl.length && a.tl[k][0] <= rt) { if (!a.tl[k][2]) toks++; k++; }
        if (k !== a.shown) {
          a.shown = k;
          a.txt.innerHTML = (a.pn.prompt ? `<span class="cmd">&gt; ${esc(a.pn.prompt)}</span>\n` : "") + a.tl.slice(0, k).map(([, s, cls]) => (cls ? `<span class="${cls}">${esc(s)}</span>` : esc(s))).join("") + (k < a.tl.length ? '<span class="cur"></span>' : "");
        }
        if (a.num) {
          const last = a.tl[a.tl.length - 1]?.[0] ?? 0, end = Math.min(rt, last);
          const rate = toks > 1 ? (toks - 1) / Math.max(0.05, end - a.first) : 0;
          a.num.textContent = toks > 1 ? rate.toFixed(rate < 10 ? 1 : 0) : rt >= 0 ? "…" : "";
          a.unit.textContent = toks > 1 ? (k >= a.tl.length ? `${U.tps} · ${U.done}` : U.tps) : rt >= 0 ? U.wait : "";
          a.el.classList.toggle("idle", toks < 1 && rt >= 0);
        }
        a.clock.textContent = rt >= 0 ? `${Math.min(rt, (a.tl[a.tl.length - 1]?.[0] ?? rt) + 0.001).toFixed(1)} s` : "";
      }
      for (const { nt, el } of notes) {
        const o = P(t, nt.at, nt.at + 0.25) * (1 - P(t, (nt.until ?? dur) - 0.25, nt.until ?? dur + 1));
        css(el, { opacity: `${o}`, transform: `translateX(${(1 - E.out(P(t, nt.at, nt.at + 0.35))) * 80}px)` });
      }
    };
  };

  /** The last frame, in the look of the video it closes. params: look, line, sub, url, brand. */
  SCENES.end = (root, p, dur, cue) => {
    const el = $(`<div class="lab-end ${esc(p.look || "terminal")}"><h2>${esc(p.line)}</h2>${p.sub ? `<p>${esc(p.sub)}</p>` : ""}<div class="who"><b>${esc(p.brand || "")}</b>${p.url ? `<span>${esc(p.url)}</span>` : ""}</div></div>`); root.appendChild(el);
    const [h, sub, who] = [el.querySelector("h2"), el.querySelector("p"), el.querySelector(".who")];
    cue(0.15, "whoosh"); cue(0.9, "pop");
    return (t) => {
      const k = E.out(P(t, 0.1, 0.7)); css(h, { opacity: `${P(t, 0.1, 0.4)}`, transform: `translateY(${(1 - k) * 60}px)` });
      if (sub) sub.style.opacity = `${P(t, 0.5, 0.9)}`;
      css(who, { opacity: `${P(t, 0.9, 1.2)}`, transform: `scale(${0.92 + 0.08 * E.back(P(t, 0.9, 1.4))})` });
    };
  };

  /** Measured numbers as bars. params: title, sub, unit, decimals, bars [{label, value, color, note}], source, start, gap. */
  SCENES.chart = (root, p, dur, cue) => {
    const max = p.max || Math.max(...p.bars.map((b) => b.value)), st = p.start ?? 0.4, gap = p.gap ?? 0.55;
    const wrap = $(`<div class="lab-chart"><h2>${esc(p.title)}</h2>${p.sub ? `<p class="sub">${esc(p.sub)}</p>` : ""}<div class="bars">${p.bars.map((b) => `<div class="bar" style="--c:${b.color || "#7ee0a1"}"><div class="lab"><b>${esc(b.label)}</b>${b.note ? `<span>${esc(b.note)}</span>` : ""}</div><div class="track"><i></i></div><div class="val"><strong></strong><small>${esc(p.unit || "")}</small></div></div>`).join("")}</div>${p.source ? `<p class="foot">${esc(p.source)}</p>` : ""}</div>`);
    root.appendChild(wrap);
    const rows = [...wrap.querySelectorAll(".bar")];
    p.bars.forEach((_, i) => cue(st + i * gap, "pop"));
    return (t) => rows.forEach((r, i) => {
      const k = E.out(P(t, st + i * gap, st + i * gap + 0.9)), b = p.bars[i];
      r.style.opacity = `${P(t, st + i * gap - 0.1, st + i * gap + 0.15)}`;
      r.querySelector("i").style.width = `${Math.max(1.2, (b.value / max) * 100 * k)}%`;
      r.querySelector("strong").textContent = (b.value * k).toFixed(p.decimals ?? 1);
    });
  };

  /** A marker drawing on a whiteboard. params: title, nodes [{id, x, y, w, h, text, sub, at, accent}],
   *  links [{from, to, label, at, bend}], notes [{x, y, text, at}]. */
  SCENES.paper = (root, p, dur, cue) => {
    const N = Object.fromEntries(p.nodes.map((n) => [n.id, n])), ctr = (n) => [n.x + n.w / 2, n.y + n.h / 2];
    const edge = (a, b, bend = 0) => {
      const [ax, ay] = ctr(a), [bx, by] = ctr(b), dx = bx - ax, dy = by - ay;
      const cut = (n, sx, sy) => { const kx = Math.abs(sx) < 1e-6 ? Infinity : (n.w / 2 + 14) / Math.abs(sx), ky = Math.abs(sy) < 1e-6 ? Infinity : (n.h / 2 + 14) / Math.abs(sy); return Math.min(kx, ky); };
      const k0 = cut(a, dx, dy), k1 = cut(b, dx, dy), x0 = ax + dx * k0, y0 = ay + dy * k0, x1 = bx - dx * k1, y1 = by - dy * k1;
      const len = Math.hypot(x1 - x0, y1 - y0) || 1, mx = (x0 + x1) / 2 - ((y1 - y0) / len) * bend, my = (y0 + y1) / 2 + ((x1 - x0) / len) * bend;
      const ang = Math.atan2(y1 - my, x1 - mx), h = 30;
      return { d: `M${x0} ${y0} Q${mx} ${my} ${x1} ${y1}`, head: `M${x1 - h * Math.cos(ang - 0.45)} ${y1 - h * Math.sin(ang - 0.45)} L${x1} ${y1} L${x1 - h * Math.cos(ang + 0.45)} ${y1 - h * Math.sin(ang + 0.45)}`, lx: mx, ly: my };
    };
    const links = (p.links || []).map((l) => ({ l, g: edge(N[l.from], N[l.to], l.bend || 0) }));
    const wrap = $(`<div class="lab-paper"><h2>${esc(p.title || "")}</h2><svg viewBox="0 0 1080 1920" width="1080" height="1920">
      <defs><filter id="wob" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="9"/></filter></defs>
      <g filter="url(#wob)" fill="none" stroke-linecap="round" stroke-linejoin="round">
        ${p.nodes.map((n, i) => `<rect class="nd${n.accent ? " ac" : ""}" data-i="${i}" x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="26" pathLength="1"/>`).join("")}
        ${links.map(({ g }, i) => `<path class="lk" data-i="${i}" d="${g.d}" pathLength="1"/><path class="hd" data-i="${i}" d="${g.head}" pathLength="1"/>`).join("")}
      </g></svg>
      ${p.nodes.map((n, i) => `<div class="nt${n.accent ? " ac" : ""}" data-i="${i}" style="left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px"><b>${esc(n.text)}</b>${n.sub ? `<span>${esc(n.sub)}</span>` : ""}</div>`).join("")}
      ${links.map(({ l, g }, i) => (l.label ? `<div class="ll" data-i="${i}" style="left:${g.lx + (l.dx || 0)}px;top:${g.ly + (l.dy || 0)}px">${esc(l.label)}</div>` : "")).join("")}
      ${(p.notes || []).map((n, i) => `<div class="hand" data-i="${i}" style="left:${n.x}px;top:${n.y}px;${n.w ? `width:${n.w}px` : ""}">${esc(n.text)}</div>`).join("")}</div>`);
    root.appendChild(wrap);
    const q = (s) => [...wrap.querySelectorAll(s)];
    const nd = q(".nd"), nt = q(".nt"), lk = q(".lk"), hd = q(".hd"), ll = q(".ll"), hand = q(".hand");
    p.nodes.forEach((n) => cue(n.at ?? 0, "pop")); (p.links || []).forEach((l) => cue(l.at ?? 0, "whoosh-soft"));
    return (t) => {
      nd.forEach((el, i) => { const a = p.nodes[i].at ?? 0; el.style.strokeDasharray = "1"; el.style.strokeDashoffset = `${1 - E.inOut(P(t, a, a + 0.7))}`; });
      nt.forEach((el, i) => { const a = (p.nodes[i].at ?? 0) + 0.3; el.style.opacity = `${P(t, a, a + 0.3)}`; });
      lk.forEach((el, i) => { const a = links[i].l.at ?? 0; el.style.strokeDasharray = "1"; el.style.strokeDashoffset = `${1 - E.inOut(P(t, a, a + 0.6))}`; });
      hd.forEach((el, i) => { const a = (links[i].l.at ?? 0) + 0.5; el.style.strokeDasharray = "1"; el.style.strokeDashoffset = `${1 - P(t, a, a + 0.2)}`; });
      ll.forEach((el) => { const a = (links[+el.dataset.i].l.at ?? 0) + 0.4; el.style.opacity = `${P(t, a, a + 0.3)}`; });
      hand.forEach((el, i) => { const a = p.notes[i].at ?? 0; css(el, { opacity: `${P(t, a, a + 0.3)}`, transform: `rotate(-2deg) scale(${0.9 + 0.1 * E.back(P(t, a, a + 0.4))})` }); });
    };
  };
}
