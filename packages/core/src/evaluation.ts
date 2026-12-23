/**
 * Update 011 §9. One video judged on eleven named things, each from what was measured or checked, and each
 * saying who judged it. A machine's reading is never the owner's acceptance: three of the eleven can only be
 * judged in part by rules, and the table says so instead of giving them points.
 */
export const DIMENSIONS = ["Technical accuracy", "Educational usefulness", "Visual quality", "Mobile readability", "Narration", "Originality", "Pacing", "Audience relevance", "Source quality", "Practical takeaway", "Language consistency"] as const;
export type Dimension = (typeof DIMENSIONS)[number];
export type Verdict = "passed" | "failed" | "not_judged";
export interface Judged { dimension: Dimension; verdict: Verdict; by: string; why: string }
interface CheckLike { name: string; ok: boolean | null; detail?: string }
interface In {
  /** The checks on the words (qc.ts, technical.ts, education.ts). */ text: CheckLike[];
  /** The checks on the rendered file (creative.ts lookChecks, size, sound, narration). Empty when no video exists yet. */ video: CheckLike[];
  /** What a second model answered, when one that is not the writer read the piece. */ reviewer?: { model?: string; canRepeat?: boolean; teachesOneThing?: boolean; honestAboutLimits?: boolean; openingEarnsAttention?: boolean } | null;
  /** How many of the brief's sources are official, a registry record, a paper or our own test, and how many there are. */ sources?: { firm: number; all: number } | null;
  /** True when the piece resembles something the owner rejected (see creative.ts). */ likeRejected?: string | null;
}
const find = (list: CheckLike[], ...names: string[]) => list.filter((c) => names.some((n) => c.name.toLowerCase() === n.toLowerCase()));
const all = (list: CheckLike[]): Verdict => (list.length === 0 ? "not_judged" : list.some((c) => c.ok === false) ? "failed" : list.every((c) => c.ok === true) ? "passed" : "not_judged");
const first = (list: CheckLike[]) => list.find((c) => c.ok === false)?.detail ?? list[0]?.detail ?? "";

export function evaluate(x: In): Judged[] {
  const r = x.reviewer, by2 = r?.model ? `a second model (${r.model})` : "";
  const acc = find(x.text, "Factual accuracy", "Our own measurements", "Evidence mode", "Published is not ours", "Sources named on screen", "Claims about what we did", "Demonstrations that happened", "No universal winner");
  const read = find(x.video, "words readable on a phone"), move = find(x.video, "the picture keeps moving", "no dead air"), fill = find(x.video, "the frame is used"), nar = find(x.video, "narration", "sound"), lang = find(x.text, "Language", "Professional English"), rep = find(x.text, "Repetition");
  const seen = x.video.length > 0, noVideo = "No video has been rendered yet.";
  return [
    { dimension: "Technical accuracy", verdict: all(acc), by: "rules on figures, sources and claims", why: all(acc) === "failed" ? first(acc) : "Every figure and claim the rules can check has a source. Whether the explanation itself is right is for a person who knows the subject." },
    { dimension: "Educational usefulness", verdict: r ? (r.canRepeat && r.teachesOneThing ? "passed" : "failed") : "not_judged", by: by2 || "nobody yet", why: r ? `It teaches one thing: ${r.teachesOneThing ? "yes" : "no"}. A viewer could repeat it: ${r.canRepeat ? "yes" : "no"}.` : "No second model read this piece. A model that wrote a piece does not grade it." },
    { dimension: "Visual quality", verdict: x.likeRejected ? "failed" : !seen ? "not_judged" : all(fill) === "failed" ? "failed" : "not_judged", by: seen ? "measurements on the rendered video; the owner's eye is still needed" : "nobody yet", why: x.likeRejected ?? (!seen ? noVideo : all(fill) === "failed" ? first(fill) : `${first(fill)} Whether it looks good is the owner's call: no rule here says so.`) },
    { dimension: "Mobile readability", verdict: !seen ? "not_judged" : all(read), by: "measurements on the rendered video", why: seen ? first(read) || "The size of the words was not measured." : noVideo },
    { dimension: "Narration", verdict: !seen ? "not_judged" : all(nar), by: "the voice is transcribed back and compared with the script", why: seen ? first(nar) : noVideo },
    { dimension: "Originality", verdict: x.likeRejected ? "failed" : all(rep), by: "comparison with earlier and rejected pieces", why: x.likeRejected ?? (first(rep) || "It was not compared with earlier pieces.") },
    { dimension: "Pacing", verdict: !seen ? "not_judged" : all(move), by: "measurements on the rendered video", why: seen ? move.map((c) => c.detail).filter(Boolean).join(" ") : noVideo },
    { dimension: "Audience relevance", verdict: r ? (r.openingEarnsAttention ? "passed" : "failed") : "not_judged", by: by2 || "nobody yet", why: r ? `The opening earns the attention of the people it is for: ${r.openingEarnsAttention ? "yes" : "no"}. Whether those people care is known only from real figures after publication.` : "Not judged. Only real figures after publication answer this." },
    { dimension: "Source quality", verdict: !x.sources ? "not_judged" : x.sources.firm >= 1 && x.sources.all >= 2 ? "passed" : "failed", by: "the two-source rule", why: x.sources ? `${x.sources.all} source${x.sources.all === 1 ? "" : "s"}, ${x.sources.firm} of them official, a registry record, a paper or our own test.` : "The piece has no editorial brief with sources." },
    { dimension: "Practical takeaway", verdict: r ? (r.honestAboutLimits ? "passed" : "failed") : "not_judged", by: by2 || "nobody yet", why: r ? `It says what it costs or cannot do: ${r.honestAboutLimits ? "yes" : "no"}.` : "No second model read this piece." },
    { dimension: "Language consistency", verdict: all(lang), by: "rules on the language of every sentence", why: first(lang) || "The language was not checked." },
  ];
}
/** A one-line summary that can never be mistaken for approval. */
export function evaluationLine(j: Judged[]): string {
  const n = (v: Verdict) => j.filter((x) => x.verdict === v).length;
  return `Automated evaluation: ${n("passed")} of ${j.length} passed, ${n("failed")} failed, ${n("not_judged")} not judged by a machine. This is not your approval.`;
}
