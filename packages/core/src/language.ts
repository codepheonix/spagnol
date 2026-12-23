/**
 * The language editor (Update 011 §8 and §10).
 * A second model reads a finished piece in its own language and corrects grammar, spelling and wording.
 * It proposes; rules decide. Its version is used only when it changed the language and nothing else:
 * every number, link and hashtag is still there, none was added, and the length stayed close.
 * The corrected piece then goes through the same quality control as the original.
 */
const NAME: Record<string, string> = { it: "Italian", en: "English" };
export const EDITOR_ROLE = { it: "italian_review", en: "english_review" } as const;

export function editRequest(json: string, language: string) {
  const lang = NAME[language] ?? language;
  return { temperature: 0.2, maxTokens: Math.min(2400, Math.ceil(json.length / 2.6) + 200),
    system: `You are a ${lang} copy editor. You receive one JSON object. Return the same JSON object with the same keys and the same structure.\nCorrect only the ${lang} of the text values: grammar, spelling, word choice, sentences that a native speaker would not say, words left in another language.\nDo not add, remove or change any fact, number, name, link or hashtag. Do not add sentences. Do not translate names of programs or products. Values that are not prose (identifiers, kinds, numbers) stay exactly as they are.\nAnswer with the JSON object only.`,
    user: json };
}

const numbers = (s: string) => (s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, ".")).sort();
const links = (s: string) => (s.match(/https?:\/\/[^\s"\\]+/g) ?? []).sort();
const tags = (s: string) => (s.match(/#[\p{L}\p{N}_]+/gu) ?? []).map((t) => t.toLowerCase()).sort();
const same = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v === b[i]);

/** Why the editor's version may not be used, or null when it changed the language and nothing else. */
export function editRefused(original: string, edited: string): string | null {
  if (edited.trim() === original.trim()) return "it changed nothing";
  if (!same(numbers(original), numbers(edited))) return "a number was added, removed or changed";
  if (!same(links(original), links(edited))) return "a link was added, removed or changed";
  if (!same(tags(original), tags(edited))) return "a hashtag was added, removed or changed";
  const r = edited.length / Math.max(1, original.length);
  if (r < 0.85 || r > 1.2) return `the length changed by ${Math.round(Math.abs(r - 1) * 100)}%, more than a language correction needs`;
  return null;
}
