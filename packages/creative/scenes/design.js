// Draws the pages of a carousel, a PDF document or a single graphic. Called by the design renderer with one payload.
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const hex = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ""); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null; };
const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
const TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5"/></svg>';
const ARROW = '<svg viewBox="0 0 24 40" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v32M4 27l8 9 8-9"/></svg>';

/** The cover's own drawing: rings counted from the number of pages, one of them in the accent colour. Made from the piece, not a stock picture. */
function mark(n, seed) {
  const k = Math.max(3, Math.min(9, n)), on = seed % k;
  return `<svg class="mark" viewBox="0 0 200 200" fill="none">${Array.from({ length: k }, (_, i) => { const r = 16 + i * (82 / k); return `<circle cx="${100 + i * 3}" cy="${100 - i * 2}" r="${r.toFixed(1)}" stroke="${i === on ? "var(--accent)" : "var(--line)"}" stroke-width="${i === on ? 3.2 : 1.4}"/>`; }).join("")}<circle cx="${100 + on * 3}" cy="${100 - on * 2 - (16 + on * (82 / k))}" r="5.5" fill="var(--accent)"/></svg>`;
}
function viz(kind, items) {
  const it = (items || []).filter(Boolean).slice(0, 4);
  if (it.length < 2 || kind === "none") return "";
  if (kind === "steps") return `<div class="viz steps">${it.map((x, i) => `<div class="row"><span class="dot">${i + 1}</span><span>${esc(x)}</span></div>`).join("")}</div>`;
  if (kind === "checklist") return `<div class="viz check">${it.map((x) => `<div class="row"><span class="tick" style="color:var(--accent)">${TICK}</span><span>${esc(x)}</span></div>`).join("")}</div>`;
  if (kind === "flow") return `<div class="viz flow">${it.map((x, i) => `${i ? `<div class="arrow" style="color:var(--soft)">${ARROW}</div>` : ""}<div class="box${i === it.length - 1 ? " last" : ""}">${esc(x)}</div>`).join("")}</div>`;
  const half = Math.ceil(it.length / 2);
  return `<div class="viz versus"><div class="side a">${it.slice(0, half).map((x) => `<div>${esc(x)}</div>`).join("")}</div><div class="side b">${it.slice(half).map((x) => `<div>${esc(x)}</div>`).join("")}</div></div>`;
}
function page(s, i, n, d) {
  const two = (v) => String(v).padStart(2, "0"), multi = n > 1;
  const top = `<div class="top"><span class="brand">${esc(d.brand.name)}</span>${multi ? `<span class="count">${two(i + 1)} / ${two(n)}</span>` : ""}</div>`;
  const foot = `<div class="foot">${multi ? `<div class="bar">${Array.from({ length: n }, (_, k) => `<i class="${k <= i ? "on" : ""}"></i>`).join("")}</div>` : ""}<div class="site"><span>${esc(d.brand.site)}</span><span>${multi && i < n - 1 ? (d.language === "it" ? "scorri" : "swipe") : ""}</span></div></div>`;
  let body;
  if (s.type === "cover") body = `${mark(n, s.heading.length)}<div class="rule"></div><h1 class="fit">${esc(s.heading)}</h1>${s.text ? `<p class="text">${esc(s.text)}</p>` : ""}`;
  else if (s.type === "closing") body = `<div class="rule"></div><h1 class="fit">${esc(s.heading)}</h1>${s.text ? `<p class="text">${esc(s.text)}</p>` : ""}<div class="action">${esc(s.action)}</div>`;
  else if (s.type === "poster") body = `${mark(7, s.heading.length)}<div class="rule"></div><h1 class="fit">${esc(s.heading)}</h1>${s.text ? `<p class="text">${esc(s.text)}</p>` : ""}`;
  else body = `<div class="num">${two(i)}</div><h2 class="fit">${esc(s.heading)}</h2>${s.text ? `<p class="text">${esc(s.text)}</p>` : ""}${viz(s.visual, s.items)}`;
  return `<section class="slide ${d.theme} ${s.type}${d.size[0] > d.size[1] ? " wide" : ""}">${top}<div class="body">${body}</div>${foot}</section>`;
}
/** Headings shrink until the page holds everything. A page that still overflows is reported, not hidden. */
function fit(slide) {
  const body = slide.querySelector(".body"), h = slide.querySelector(".fit"), texts = [...slide.querySelectorAll("p.text, .viz .row, .viz .box, .viz .side")];
  let size = parseFloat(getComputedStyle(h).fontSize); const min = size * 0.5;
  while (body.scrollHeight > body.clientHeight + 1 && size > min) { size *= 0.94; h.style.fontSize = `${size}px`; }
  let k = 1;
  while (body.scrollHeight > body.clientHeight + 1 && k > 0.72) { k -= 0.04; texts.forEach((t) => { t.style.fontSize = `${parseFloat(getComputedStyle(t).fontSize) * 0.96}px`; }); }
  return body.scrollHeight <= body.clientHeight + 1 && h.scrollWidth <= h.clientWidth + 1;
}
window.__design = async (d) => {
  const a = hex(d.brand.accent) || [109, 93, 252], deck = document.getElementById("deck");
  deck.style.setProperty("--w", `${d.size[0]}px`); deck.style.setProperty("--h", `${d.size[1]}px`);
  deck.style.setProperty("--accent", `rgb(${a.join(",")})`); deck.style.setProperty("--on", lum(a) > 0.45 ? "#11141a" : "#ffffff");
  deck.style.setProperty("--tint", `rgb(${a.map((v) => Math.round(255 - (255 - v) * 0.09)).join(",")})`);
  document.documentElement.lang = d.language || "it";
  deck.innerHTML = d.slides.map((s, i) => page(s, i, d.slides.length, d)).join("");
  await document.fonts.ready;
  await Promise.all(["800 90px Bricolage", "700 30px Bricolage", "400 30px Hanken", "600 30px Hanken", "700 30px Hanken"].map((f) => document.fonts.load(f, "Aàèéìòù")));
  return [...deck.querySelectorAll(".slide")].map(fit);
};
window.__ready = true;
