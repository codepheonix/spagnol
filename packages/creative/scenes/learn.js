// Scenes for lessons: a real screen recording with the camera on what matters, a card for one limit or one
// source, and a table that checks a result. They fill the frame themselves on a calm background, so a lesson
// does not look like the animated-text videos. Each is a pure function of its clock.

export const LEARN = { demo: "learn", card: "learn", check: "learn" };
const WIN = { x: 40, y: 196, w: 1000 };     // where the recording sits in the 1080×1920 frame

export function addLearn(SCENES, { $, css, esc, E, P, clamp }) {
  const head = (root, p) => {
    if (!p.chip && !p.kicker) return null;
    const el = $(`<div class="learn-head">${p.n ? `<b>${esc(p.n)}</b>` : ""}<span>${esc(p.chip || p.kicker)}</span></div>`); root.appendChild(el); return el;
  };

  /**
   * A stretch of a real recording (or one still picture). params: dir, count (pictures), size [w, h] of the
   * recording, focus [x, y, w, h] in the recording's own pixels (the camera moves there), box (draw an outline
   * round the focus), clicks [{ t, x, y }] in scene seconds, speed (how much faster than real time it plays),
   * chip (the action in words), n (its number), title (large words over the picture, for an opening).
   */
  SCENES.demo = (root, p, dur, cue) => {
    const [sw, sh] = p.size, k0 = WIN.w / sw, wh = Math.min(1500, Math.round(sh * k0));
    const win = $(`<div class="learn-win" style="left:${WIN.x}px;top:${WIN.y}px;width:${WIN.w}px;height:${wh}px"></div>`); root.appendChild(win);
    const mov = $('<div class="learn-mov"></div>'); win.appendChild(mov); css(mov, { width: `${sw}px`, height: `${sh}px` });
    const img = document.createElement("img"); css(img, { width: "100%", height: "100%", display: "block" }); mov.appendChild(img);
    const box = p.focus && p.box !== false ? $('<div class="learn-box"></div>') : null; if (box) mov.appendChild(box);
    const rings = (p.clicks || []).map((c) => { const r = $('<div class="learn-ring"><i></i><i></i><u></u></div>'); mov.appendChild(r); css(r, { left: `${c.x}px`, top: `${c.y}px` }); cue(c.t, "pop"); return { r, t: c.t }; });
    const h = head(root, p), fast = p.speed >= 1.4 ? $(`<div class="learn-fast">${esc(p.fastLabel || "faster")} ×${p.speed >= 10 ? Math.round(p.speed) : p.speed.toFixed(1)}</div>`) : null; if (fast) root.appendChild(fast);
    const title = p.title ? $(`<div class="learn-title">${esc(p.title)}</div>`) : null; if (title) root.appendChild(title);
    // the camera: from the whole window to the focus, never past the picture's edges
    const f = p.focus, zs = f ? clamp(Math.min(sw / (f[2] + 150), sh * (WIN.w / sw) / k0 / (f[3] + 260)), 1, p.maxZoom ?? 2.1) : 1;
    const at = (z) => { const vw = WIN.w / (k0 * z), vh = wh / (k0 * z); const cx = f ? f[0] + f[2] / 2 : sw / 2, cy = f ? f[1] + f[3] / 2 : sh / 2; return [clamp(cx - vw / 2, 0, Math.max(0, sw - vw)), clamp(cy - vh / 2, 0, Math.max(0, sh - vh))]; };
    if (f) css(box, { left: `${f[0]}px`, top: `${f[1]}px`, width: `${f[2]}px`, height: `${f[3]}px` });
    // A click changes the screen, so the camera lets go of the button just after it is pressed; otherwise it lets go near the end.
    const firstClick = (p.clicks || []).reduce((m, c) => Math.min(m, c.t), 9e9);
    let shown = -1; const a0 = p.zoomAt ?? 0.25, a1 = Math.min(a0 + (p.zoomFor ?? 0.9), Math.max(a0 + 0.3, firstClick - 0.35)), out = firstClick < 9e9 ? firstClick + 0.45 : p.zoomOut === false ? 9e9 : dur - 0.55;
    return async (t) => {
      const n = Math.min(p.count, Math.max(1, Math.floor(t * 30 + 1e-6) + 1));
      if (n !== shown) { shown = n; img.src = `/f/${p.dir}/${String(n).padStart(4, "0")}.jpg`; await img.decode(); }
      const k = p.steady ? 1 : E.inOut(P(t, a0, a1)) * (1 - E.inOut(P(t, out, out + 0.5))), z = 1 + (zs - 1) * k, [ox, oy] = at(z), s = k0 * z;
      mov.style.transform = `scale(${s}) translate(${-ox}px, ${-oy}px)`;
      if (box) css(box, { opacity: `${P(t, a1 - 0.2, a1 + 0.15) * (1 - P(t, out, out + 0.3))}`, borderWidth: `${4 / z}px` });
      rings.forEach(({ r, t: ct }) => { const q = P(t, ct, ct + 0.75); r.style.opacity = t < ct - 0.02 || q >= 1 ? "0" : "1"; r.style.transform = `translate(-50%,-50%) scale(${1 / z})`; const [i1, i2, u] = r.children; css(i1, { transform: `scale(${0.3 + 1.5 * E.out(q)})`, opacity: `${1 - q}` }); css(i2, { transform: `scale(${0.2 + 1.0 * E.out(P(t, ct + 0.12, ct + 0.75))})`, opacity: `${1 - P(t, ct + 0.12, ct + 0.75)}` }); u.style.transform = `scale(${1 - 0.35 * Math.sin(Math.PI * clamp(q * 2.5))})`; });
      if (h) css(h, { opacity: `${P(t, 0.05, 0.3)}`, transform: `translateY(${(1 - E.out(P(t, 0.05, 0.4))) * -24}px)` });
      if (title) css(title, { opacity: `${P(t, 0.1, 0.4) * (1 - P(t, dur - 0.5, dur - 0.15))}`, transform: `translateY(${(1 - E.out(P(t, 0.1, 0.6))) * 40}px)` });
    };
  };

  /** One thing to know, in words: a limit, a precaution, or where a statement comes from.
   *  params: kind "limit" | "source" | "why", kicker, heading, lines [..], source { title, ref, url, date } */
  SCENES.card = (root, p, dur, cue) => {
    const src = p.source ? `<div class="src"><b>${esc(p.source.title)}</b>${p.source.ref ? `<em>${esc(p.source.ref)}</em>` : ""}${p.source.url ? `<span>${esc(p.source.url)}</span>` : ""}${p.source.date ? `<small>${esc(p.source.date)}</small>` : ""}</div>` : "";
    const el = $(`<div class="learn-card ${esc(p.kind || "limit")}"><div class="k">${esc(p.kicker || "")}</div><h2>${esc(p.heading || "")}</h2>${(p.lines || []).map((l) => `<p>${esc(l)}</p>`).join("")}${src}</div>`); root.appendChild(el);
    const parts = [...el.children]; cue(0.2, "whoosh");
    return (t) => parts.forEach((c, i) => css(c, { opacity: `${P(t, 0.15 + i * 0.22, 0.45 + i * 0.22)}`, transform: `translateY(${(1 - E.out(P(t, 0.15 + i * 0.22, 0.7 + i * 0.22))) * 36}px)` }));
  };

  /** A result checked line by line. params: kicker, heading, cols [a, b], rows [{ label, want, got, ok }], foot */
  SCENES.check = (root, p, dur, cue) => {
    const el = $(`<div class="learn-check"><div class="k">${esc(p.kicker || "")}</div><h2>${esc(p.heading || "")}</h2><div class="t"><div class="r h"><span></span><span>${esc(p.cols?.[0] || "")}</span><span>${esc(p.cols?.[1] || "")}</span><span></span></div>${(p.rows || []).map((r) => `<div class="r ${r.ok ? "ok" : "no"}"><span>${esc(r.label)}</span><span>${esc(r.want)}</span><span>${esc(r.got)}</span><b>${r.ok ? "✓" : "✗"}</b></div>`).join("")}</div>${p.foot ? `<p class="f">${esc(p.foot)}</p>` : ""}</div>`); root.appendChild(el);
    const rows = [...el.querySelectorAll(".r:not(.h)")], gap = Math.min(0.5, (dur - 1.6) / Math.max(1, rows.length)); rows.forEach((_, i) => cue(0.7 + i * gap + 0.25, "pop"));
    return (t) => { css(el.children[0], { opacity: `${P(t, 0.05, 0.3)}` }); css(el.children[1], { opacity: `${P(t, 0.15, 0.45)}` });
      rows.forEach((r, i) => { const a = 0.7 + i * gap; css(r, { opacity: `${P(t, a, a + 0.25)}`, transform: `translateX(${(1 - E.out(P(t, a, a + 0.4))) * 40}px)` }); r.lastElementChild.style.transform = `scale(${E.back(P(t, a + 0.2, a + 0.55))})`; });
      const f = el.querySelector(".f"); if (f) f.style.opacity = `${P(t, 0.9 + rows.length * gap, 1.3 + rows.length * gap)}`; };
  };
}
