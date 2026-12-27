/**
 * Sources an assistant names for the figures it writes (Update 017). The app opens each page itself and looks for the
 * figures there; the assistant's word is not enough. A figure that is not on a page it named is refused by the same
 * check that refuses a figure without a source.
 */
import { z } from "zod";
import { AppError } from "./connections";
import { readPublicPage } from "./knowledge";

export const sourceListSchema = z.array(z.object({ title: z.string().trim().min(3).max(160), url: z.string().url().max(600) })).max(4);
export interface CheckedSource { title: string; url: string; kind: "reference"; readAt: string; /** The figures of the piece that were found on this page. */ found: string[] }

/** "64,000", "64.000" and "64 000" are one figure; "0.5" and "0,5" are another. "4k" on a page also counts as 4000. */
export const figure = (s: string): string => { const x = s.replace(/[\s\u00a0\u202f]/g, ""); return String(Number(/^\d{1,3}([.,]\d{3})+$/.test(x) ? x.replace(/[.,]/g, "") : x.replace(",", "."))); };
export const figuresIn = (text: string): Set<string> => new Set([...text.matchAll(/\d{1,3}(?:[.,\u00a0\u202f]\d{3})+(?!\d)|\d+(?:[.,]\d+)?/g)].map((m) => figure(m[0])).concat([...text.matchAll(/(?<![\d.,])(\d{1,4}(?:[.,]\d{1,2})?)\s?[kK](?![A-Za-z])/g)].map((m) => String(Math.round(Number(figure(m[1]!)) * 1000)))));
/** The figures a technical piece draws: the values of its bars and memory parts. */
export function drawnFigures(answer: unknown): string[] {
  const scenes = (answer as { scenes?: Array<{ data?: Record<string, unknown> }> } | null)?.scenes; if (!Array.isArray(scenes)) return [];
  return [...new Set(scenes.flatMap((s) => { const d = s?.data ?? {}; return [...((d.rows as Array<{ value?: unknown }>) ?? []), ...((d.parts as Array<{ value?: unknown }>) ?? [])].map((r) => r?.value).concat(d.total).filter((v): v is number => typeof v === "number").map((v) => String(v)); }))];
}
const words = (html: string) => html.replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&[a-z#0-9]+;/gi, " ");
export async function checkSources(raw: unknown, figures: string[]): Promise<CheckedSource[]> {
  const list = sourceListSchema.safeParse(raw); if (!list.success) throw new AppError("Give each source as {title, url}, at most four.", 422, "bad_sources");
  return Promise.all(list.data.map(async (s) => {
    let html: string; try { html = (await readPublicPage(s.url, 4_000_000)).html; } catch (e) { throw new AppError(`The source ${s.url} could not be opened (${(e as Error).message}). The task is still open: name another page.`, 422, "source_unreachable"); }
    const on = figuresIn(words(html)); return { title: s.title, url: s.url, kind: "reference" as const, readAt: new Date().toISOString(), found: figures.filter((f) => on.has(f)) };
  }));
}
