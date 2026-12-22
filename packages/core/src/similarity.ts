/**
 * How alike two pieces of content are, measured on their wording: shared words and word pairs.
 * It is not a measure of meaning. Two texts that say the same thing in different words score low,
 * so this catches repeated hooks, subjects and captions, and the owner still judges the idea.
 */
const STOP = new Set("a ad al alla alle allo ai agli anche che chi ci come con da dal dalla de dei del della delle dello di e ed era gli ha hai ho i il in io la le lo loro ma mi nei nel nella nelle non noi o per piu quando quel questa questo se sei si sono su sua sue sul sulla suo te ti tra tu tua tuo tuoi un una uno vi voi ecco cosa perche the an and are as at be by for from has have how if is it its of on or our so that this to was we what when which who why will with you your not can do does more than they them their my me".split(" "));

/** Words that carry the subject, cut to a common stem so "automazione" and "automazioni" meet. */
export function wordStems(s: string): string[] {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => (w.length > 6 ? w.slice(0, 6) : w));
}
function bag(s: string): Map<string, number> {
  const w = wordStems(s), m = new Map<string, number>();
  for (const x of w) m.set(x, (m.get(x) ?? 0) + 1);
  for (let i = 0; i + 1 < w.length; i++) { const k = `${w[i]} ${w[i + 1]}`; m.set(k, (m.get(k) ?? 0) + 1); }
  return m;
}
/** 0 = no words in common, 1 = the same wording. */
export function similarity(a: string, b: string): number {
  const A = bag(a), B = bag(b);
  if (!A.size || !B.size) return 0;
  let dot = 0, na = 0, nb = 0;
  for (const [k, v] of A) { na += v * v; const w = B.get(k); if (w) dot += v * w; }
  for (const v of B.values()) nb += v * v;
  return dot / Math.sqrt(na * nb);
}
export const firstSentence = (s: string) => (s.trim().split(/(?<=[.!?])\s+|\n/)[0] ?? "").slice(0, 220);

export interface Fingerprint { id: string; label: string; platform: string; format: string; pillar: string | null; subject: string; opening: string; cta: string; caption: string; scenes: string[]; footage: string[]; text: string; /** Pieces that are language editions of one concept share this, and are not compared with each other as repeats. */ concept?: string }
export interface Repeat { a: string; b: string; aspect: string; level: "critical" | "advice"; score: number }
export const REPEAT_AT = { opening: 0.6, subject: 0.6, text: 0.55, caption: 0.7 } as const;
const same = (a: string, b: string) => { const x = wordStems(a).join(" "); return x.length > 0 && x === wordStems(b).join(" "); };

/** Every pair inside a campaign, and every piece against what was made, published or rejected before. */
export function diversityReport(items: Fingerprint[], history: Fingerprint[] = []) {
  const repeats: Repeat[] = [], top = { opening: 0, subject: 0, text: 0, caption: 0 }; let editions = 0;
  const pair = (x: Fingerprint, y: Fingerprint, past: boolean) => {
    if (x.concept && x.concept === y.concept) { editions++; return; }
    const b = past ? `${y.label} (earlier)` : y.label, add = (aspect: string, level: Repeat["level"], score: number) => repeats.push({ a: x.label, b, aspect, level, score: Math.round(score * 100) / 100 });
    for (const k of ["opening", "subject", "text", "caption"] as const) {
      const s = similarity(x[k], y[k]);
      if (!past) top[k] = Math.max(top[k], s);
      if (s >= REPEAT_AT[k]) add(k === "text" ? "wording" : k, k === "caption" ? "advice" : "critical", s);
    }
    if (!past && x.pillar && x.pillar === y.pillar) add("content pillar", "advice", 1);
    if (x.scenes.length > 1 && x.scenes.join(">") === y.scenes.join(">")) add("scene sequence", "critical", 1);
    if (x.footage.length && x.footage.length === y.footage.length && x.footage.every((f) => y.footage.includes(f))) add("identical footage", "critical", 1);
    if (same(x.cta, y.cta)) add("call to action", "advice", 1);
  };
  items.forEach((x, i) => { items.slice(i + 1).forEach((y) => pair(x, y, false)); history.forEach((y) => pair(x, y, true)); });
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return {
    ok: !repeats.some((r) => r.level === "critical"),
    method: "Wording similarity: shared words and word pairs. It does not measure meaning.",
    pieces: items.length, comparedWithEarlier: history.length, editionPairs: editions,
    pillars: new Set(items.map((i) => i.pillar).filter(Boolean)).size, formats: new Set(items.map((i) => i.format)).size, platforms: new Set(items.map((i) => i.platform)).size,
    highest: { opening: r2(top.opening), subject: r2(top.subject), wording: r2(top.text), caption: r2(top.caption) },
    repeats,
  };
}
