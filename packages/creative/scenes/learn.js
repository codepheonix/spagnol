// Scenes for lessons: a real screen recording with the camera on what matters, a card for one limit or one
// source, and a table that checks a result. They fill the frame themselves on a calm background, so a lesson
// does not look like the animated-text videos. Each is a pure function of its clock.

export const LEARN = { demo: "learn", card: "learn", check: "learn" };
const WIN = { x: 40, y: 250, w: 1000 };     // where the recording sits in the 1080×1920 frame, below the networks' own top bar

export function addLearn(SCENES, { $, css, esc, E, P, clamp }) {
  const head = (root, p) => {
    if (!p.chip && !p.kicker) return null;
    const el = $(`<div class="learn-head">${p.n ? `<b>${esc(p.n)}</b>` : ""}<span>${esc(p.chip || p.kicker)}</span></div>`); root.appendChild(el); return el;
  };

  /**
   * A stretch of a real recording, framed so a phone can read it (Update 011 §4). The window no longer shows the
   * whole desktop: the camera comes close enough for the program's own words to be read, goes to what was pressed,
   * then to what changed. The exact words that matter are set large under the window.
   * params: dir, count, size [w, h] of the recording, action, focus / view [x, y, w, h] (the area the recorder wrote
   * down), auto { changed, control, wordPx } (found in the recording by demo/focus.py), clicks [{ t, x, y }],
   * read { label, text, code }, speed, chip, n, title.
   */
  SCENES.demo = (root, p, dur, cue) => {
    const [sw, sh] = p.size, A = p.auto || {}, read = p.read && p.read.text ? p.read : null, WH = read ? 830 : 1010;   // the window takes the height the phone gives: the read panel and the subtitles sit under it, above the area the apps cover
    // close enough to read: the program's words must stand about 44 px tall on the 1080-wide frame
    const zr = clamp(44 / (A.wordPx || 18), WIN.w / sw, 3.4);
    const win = $(`<div class="learn-win v2" style="left:${WIN.x}px;top:${WIN.y}px;width:${WIN.w}px;height:${WH}px"></div>`); root.appendChild(win);
    const mov = $('<div class="learn-mov"></div>'); win.appendChild(mov); css(mov, { width: `${sw}px`, height: `${sh}px` });
    const img = document.createElement("img"); css(img, { width: "100%", height: "100%", display: "block" }); mov.appendChild(img);
    const click = (p.clicks || [])[0], big = (r) => (r && (r[2] >= 60 || r[3] >= 60) ? r : null), base = p.view || p.focus || [0, 0, sw, sh];
    // What changed counts only where the step says to look: a blinking caret elsewhere on the screen is not the subject.
    const meets = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3], ch0 = big(A.changed), ch = ch0 && (click || !(p.view || p.focus) || meets(ch0, base)) ? ch0 : null;
    const lim = (ox, oy, z) => [clamp(ox, 0, Math.max(0, sw - WIN.w / z)), clamp(oy, 0, Math.max(0, sh - WH / z)), z];
    const around = (cx, cy, z) => lim(cx - WIN.w / z / 2, cy - WH / z / 2, z), corner = (r, z) => lim(r[0] - 28, r[1] - 28, z);
    const pan = 110;   // recording pixels a second, at most: a slow read, not a scroll
    const down = (r, z, secs) => { const [ox, oy] = corner(r, z); return lim(ox, Math.min(r[1] + r[3] + 28 - WH / z, oy + pan * secs), z); };
    let keys, mark = null;
    if (click) {
      const a = around(click.x, click.y, zr); keys = [[0, around(click.x, click.y, zr * 0.78)], [Math.min(0.7, Math.max(0.3, click.t - 0.3)), a], [click.t + 0.45, a]];
      if (ch && (Math.abs(ch[0] + ch[2] / 2 - click.x) > WIN.w / zr / 2 || Math.abs(ch[1] + ch[3] / 2 - click.y) > WH / zr / 2)) keys.push([Math.min(dur, click.t + 1.3), corner(ch, zr)], [dur, down(ch, zr, Math.max(0, dur - click.t - 1.3))]);
      mark = A.control || [click.x - 150, click.y - 46, 300, 92];
    } else if (ch && (p.action === "type" || p.action === "key")) { keys = [[0, corner(ch, zr * 0.8)], [0.6, corner(ch, zr)], [dur, lim(Math.min(ch[0] + ch[2] - WIN.w / zr + 28, corner(ch, zr)[0] + pan * dur), corner(ch, zr)[1], zr)]]; mark = ch; }
    else {
      // A line wider than the view is read from left to right; a block of text wider than the view is shown whole across, as close as its width allows, and read downwards.
      const r = ch || base, wide = r[2] + 56 > WIN.w / zr, block = wide && r[3] > WH / zr * 0.6, z = p.title ? Math.min(zr, 1.7) : block ? Math.max(WIN.w / (r[2] + 56), zr * 0.55) : zr;
      const a = corner(r, z), end = wide && !block ? lim(Math.min(r[0] + r[2] + 28 - WIN.w / z, a[0] + pan * 1.6 * Math.max(0, dur - 1.2)), a[1], z) : down(r, z, Math.max(0, dur - 0.7));
      keys = [[0, corner(r, z * 0.85)], [0.7, a], ...(wide && !block ? [[1.2, a]] : []), [dur, end]];
    }
    const box = mark && !p.title ? $('<div class="learn-box v2"></div>') : null; if (box) { mov.appendChild(box); css(box, { left: `${mark[0] - 6}px`, top: `${mark[1] - 6}px`, width: `${mark[2] + 12}px`, height: `${mark[3] + 12}px` }); }
    const rings = (p.clicks || []).map((c) => { const r = $('<div class="learn-ring"><i></i><i></i><u></u></div>'); mov.appendChild(r); css(r, { left: `${c.x}px`, top: `${c.y}px` }); cue(c.t, "pop"); return { r, t: c.t }; });
    const ptr = click ? $('<div class="learn-ptr"><svg viewBox="0 0 24 24" width="64" height="64"><path d="M4 2l14 9-6.2 1.6L15.6 20l-3 1.4-3.6-7.4L4 18z" fill="#fff" stroke="#14102e" stroke-width="1.6" stroke-linejoin="round"/></svg></div>') : null; if (ptr) mov.appendChild(ptr);
    const h = head(root, p), fast = p.speed >= 1.4 ? $(`<div class="learn-fast v2">${esc(p.fastLabel || "faster")} ×${p.speed >= 10 ? Math.round(p.speed) : p.speed.toFixed(1)}</div>`) : null; if (fast) root.appendChild(fast);
    const title = p.title ? $(`<div class="learn-title v2">${esc(p.title)}</div>`) : null; if (title) root.appendChild(title);
    const panel = read ? $(`<div class="learn-read${read.code ? " code" : ""}" style="top:${WIN.y + WH + 26}px"><small>${esc(read.label || "")}</small><p>${esc(read.text)}</p></div>`) : null;
    if (panel) { root.appendChild(panel); const n = read.text.length; panel.lastElementChild.style.fontSize = `${n <= 28 ? 68 : n <= 60 ? 54 : n <= 110 ? 44 : 38}px`; }
    const K = keys.filter((k, i) => i === 0 || k[0] > keys[i - 1][0] + 0.01);
    let shown = -1;
    return async (t) => {
      const n = Math.min(p.count, Math.max(1, Math.floor(t * 30 + 1e-6) + 1));
      if (n !== shown) { shown = n; img.src = `/f/${p.dir}/${String(n).padStart(4, "0")}.jpg`; await img.decode(); }
      let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
      const [t0, a] = K[i], [t1, b] = K[Math.min(i + 1, K.length - 1)], k = E.inOut(clamp((t - t0) / Math.max(0.001, t1 - t0))), ox = a[0] + (b[0] - a[0]) * k, oy = a[1] + (b[1] - a[1]) * k, z = a[2] + (b[2] - a[2]) * k;
      // A held picture still breathes: a slow push-in of a few per cent, so a long explanation is never over a frozen frame.
      const push = 1 + 0.05 * clamp(t / Math.max(1, dur));
      mov.style.transform = `scale(${z * push}) translate(${-ox - (WIN.w / z) * (1 - 1 / push) / 2}px, ${-oy - (WH / z) * (1 - 1 / push) / 2}px)`;
      if (box) { const end = click ? click.t + 0.5 : dur - 0.3; css(box, { opacity: `${P(t, 0.45, 0.75) * (1 - P(t, end, end + 0.3))}`, borderWidth: `${5 / z}px` }); }
      if (ptr) { const q = E.out(P(t, Math.max(0, click.t - 0.8), click.t - 0.05)); css(ptr, { left: `${click.x + (1 - q) * 150}px`, top: `${click.y + (1 - q) * 110}px`, opacity: `${P(t, Math.max(0, click.t - 0.8), click.t - 0.6) * (1 - P(t, click.t + 0.5, click.t + 0.8))}`, transform: `scale(${1 / z})` }); }
      rings.forEach(({ r, t: ct }) => { const q = P(t, ct, ct + 0.75); r.style.opacity = t < ct - 0.02 || q >= 1 ? "0" : "1"; r.style.transform = `translate(-50%,-50%) scale(${1 / z})`; const [i1, i2, u] = r.children; css(i1, { transform: `scale(${0.3 + 1.5 * E.out(q)})`, opacity: `${1 - q}` }); css(i2, { transform: `scale(${0.2 + 1.0 * E.out(P(t, ct + 0.12, ct + 0.75))})`, opacity: `${1 - P(t, ct + 0.12, ct + 0.75)}` }); u.style.transform = `scale(${1 - 0.35 * Math.sin(Math.PI * clamp(q * 2.5))})`; });
      if (h) css(h, { opacity: `${P(t, 0.05, 0.3)}`, transform: `translateY(${(1 - E.out(P(t, 0.05, 0.4))) * -24}px)` });
      if (panel) css(panel, { opacity: `${P(t, 0.35, 0.7)}`, transform: `translateY(${(1 - E.out(P(t, 0.35, 0.8))) * 30}px)` });
      if (title) css(title, { opacity: `${P(t, 0.1, 0.4) * (1 - P(t, dur - 0.5, dur - 0.15))}`, transform: `translateY(${(1 - E.out(P(t, 0.1, 0.6))) * 40}px)` });
    };
  };

  /** One thing to know, in words: a limit, a precaution, or where a statement comes from.
   *  params: kind "limit" | "source" | "why", kicker, heading, lines [..], source { title, ref, url, date } */
  SCENES.card = (root, p, dur, cue) => {
    const src = p.source ? `<div class="src"><b>${esc(p.source.title)}</b>${p.source.ref ? `<em>${esc(p.source.ref)}</em>` : ""}${p.source.url ? `<span>${esc(p.source.url)}</span>` : ""}${p.source.date ? `<small>${esc(p.source.date)}</small>` : ""}</div>` : "";
    const el = $(`<div class="learn-card ${esc(p.kind || "limit")}"><div class="k">${esc(p.kicker || "")}</div><h2>${esc(p.heading || "")}</h2>${(p.lines || []).map((l) => `<p>${esc(l)}</p>`).join("")}${src}</div>`); root.appendChild(el);
    const parts = [...el.children]; cue(0.2, "whoosh");
    // The kicker and heading come at once; each further line arrives in its own share of the scene, so a card is read as it is spoken and never held as a finished picture.
    const body = Math.max(0, parts.length - 2), step = body ? Math.min(3.2, Math.max(0.22, (dur - 2.4) / body)) : 0, at = (i) => (i < 2 ? 0.15 + i * 0.22 : 0.6 + (i - 2) * step);
    return (t) => { el.style.transformOrigin = "50% 40%"; el.style.transform = `scale(${1 + 0.035 * P(t, 0, dur)})`; parts.forEach((c, i) => css(c, { opacity: `${P(t, at(i), at(i) + 0.3)}`, transform: `translateY(${(1 - E.out(P(t, at(i), at(i) + 0.55))) * 36}px)` })); };
  };

  /** A result checked line by line. params: kicker, heading, cols [a, b], rows [{ label, want, got, ok }], foot */
  SCENES.check = (root, p, dur, cue) => {
    const el = $(`<div class="learn-check"><div class="k">${esc(p.kicker || "")}</div><h2>${esc(p.heading || "")}</h2><div class="t"><div class="r h"><span></span><span>${esc(p.cols?.[0] || "")}</span><span>${esc(p.cols?.[1] || "")}</span><span></span></div>${(p.rows || []).map((r) => `<div class="r ${r.ok ? "ok" : "no"}"><span>${esc(r.label)}</span><span>${esc(r.want)}</span><span>${esc(r.got)}</span><b>${r.ok ? "✓" : "✗"}</b></div>`).join("")}</div>${p.foot ? `<p class="f">${esc(p.foot)}</p>` : ""}</div>`); root.appendChild(el);
    const rows = [...el.querySelectorAll(".r:not(.h)")], gap = Math.min(3.5, Math.max(0.5, (dur - 2.6) / Math.max(1, rows.length))); rows.forEach((_, i) => cue(0.7 + i * gap + 0.25, "pop"));   // each result arrives while it is spoken, so the table is never a finished picture held for seconds
    return (t) => { css(el.children[0], { opacity: `${P(t, 0.05, 0.3)}` }); css(el.children[1], { opacity: `${P(t, 0.15, 0.45)}` }); el.style.transformOrigin = "50% 40%"; el.style.transform = `scale(${1 + 0.035 * P(t, 0, dur)})`;
      rows.forEach((r, i) => { const a = 0.7 + i * gap; css(r, { opacity: `${P(t, a, a + 0.25)}`, transform: `translateX(${(1 - E.out(P(t, a, a + 0.4))) * 40}px)` }); r.lastElementChild.style.transform = `scale(${E.back(P(t, a + 0.2, a + 0.55))})`; });
      const f = el.querySelector(".f"); if (f) f.style.opacity = `${P(t, 0.9 + rows.length * gap, 1.3 + rows.length * gap)}`; };
  };
}
