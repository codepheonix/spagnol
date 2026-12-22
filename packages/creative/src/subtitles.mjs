// Subtitles in ASS, timed from the narration's own word timings (measured by listening back).
// Short groups of words, the spoken word lit as it is said, keywords kept in a second colour.

const norm = (w) => w.toLowerCase().normalize("NFC").replace(/[^\p{L}\p{N}]/gu, "");
const esc = (s) => s.replace(/\\/g, "＼").replace(/[{}]/g, "").replace(/\n/g, " ");
const ts = (t) => {
  const c = Math.max(0, Math.round(t * 100));
  const h = Math.floor(c / 360000), m = Math.floor((c % 360000) / 6000), s = Math.floor((c % 6000) / 100), cs = c % 100;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
};

/** words: [{w, s, e}] in absolute seconds -> groups of up to 3 words / 20 characters, split at punctuation. */
export function groupWords(words, { maxWords = 3, maxChars = 18 } = {}) {
  const groups = [];
  let cur = [];
  for (const w of words) {
    const len = cur.reduce((n, x) => n + x.w.length + 1, 0) + w.w.length;
    if (cur.length && (cur.length >= maxWords || len > maxChars)) { groups.push(cur); cur = []; }
    cur.push(w);
    if (/[.,!?;:…]$/.test(w.w)) { groups.push(cur); cur = []; }
  }
  if (cur.length) groups.push(cur);
  return groups;
}

/** subBottom: where the words sit; size: their height; accent: the colour of the spoken word (RRGGBB); maxChars: letters on one line. */
export function buildAss({ lines, keywords = [], label, brand = "iGerald", duration, width = 1080, height = 1920, subBottom = 1510, size = 92, accent = "B9AEFF", maxChars = 18 }) {
  const acc = `&H00${accent.slice(4, 6)}${accent.slice(2, 4)}${accent.slice(0, 2)}&`.toUpperCase();
  const keys = new Set(keywords.map(norm));
  const head = `[Script Info]
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Sub,Poppins ExtraBold,${size},&H00FFFFFF,&H00FFFFFF,&H00101014,&H96000000,0,0,0,0,100,100,0,0,1,7,4,2,60,60,${height - subBottom},1
Style: Label,Poppins SemiBold,30,&H30FFFFFF,&H30FFFFFF,&H00000000,&H8C000000,0,0,0,0,100,100,0,0,3,9,0,7,46,46,62,1
Style: Brand,Poppins ExtraBold,40,${acc.slice(0, -1)},${acc.slice(0, -1)},&H00101014,&H00000000,0,0,0,0,100,100,0,0,1,3,0,9,46,46,56,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
  const ev = [];
  if (label) ev.push(`Dialogue: 2,${ts(0)},${ts(duration)},Label,,0,0,0,,${esc(label)}`);
  if (brand) ev.push(`Dialogue: 2,${ts(0)},${ts(duration)},Brand,,0,0,0,,${esc(brand)}`);
  for (const ln of lines) {
    const groups = groupWords(ln.words, { maxChars });
    groups.forEach((g, gi) => {
      const gStart = g[0].s, next = groups[gi + 1]?.[0].s;
      const gEnd = Math.min(next ?? g[g.length - 1].e + 0.35, (next ?? Infinity), g[g.length - 1].e + 0.6);
      g.forEach((w, wi) => {
        const s = wi === 0 ? gStart : w.s, e = wi === g.length - 1 ? gEnd : g[wi + 1].s;
        if (e - s < 0.02) return;
        const pop = wi === 0 ? "{\\fscx88\\fscy88\\t(0,90,\\fscx100\\fscy100)}" : "";
        const text = g.map((x, xi) => {
          const kw = keys.has(norm(x.w));
          const col = xi === wi ? `\\c${acc}\\fscx106\\fscy106` : kw ? "\\c&H0066D1FF&" : "\\c&H00FFFFFF&";
          return `{${col}}${esc(x.w)}{\\fscx100\\fscy100}`;
        }).join(" ");
        ev.push(`Dialogue: 1,${ts(s)},${ts(e)},Sub,,0,0,0,,${pop}${text}`);
      });
    });
  }
  return head + ev.join("\n") + "\n";
}
