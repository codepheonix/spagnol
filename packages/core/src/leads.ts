/**
 * Leads and objective dashboards (Update 005). A lead is an inbound message that asks about buying.
 * It is found by plain rules, never guessed by a model; the suggested reply is built only from
 * approved knowledge and approved prices, and the owner sends it. The dashboards show stored records
 * only: a number that was never collected is shown as missing, not as zero.
 */
import { prisma, type Lead } from "@sm/db";
import { z } from "zod";
import { AppError } from "./connections";
import { AGENTS, AGENT_PLATFORMS, OBJECTIVES, objectiveOf, type AgentPlatform } from "./agents";
import { autopilotOf } from "./campaign";
import { detectLanguage } from "./qc";
import { similarity } from "./similarity";

export const INTENTS = { quotation: "Quotation request", pricing: "Pricing enquiry", consultation: "Consultation request", partnership: "Partnership", service: "Service question" } as const;
export type Intent = keyof typeof INTENTS;
const RULES: Array<[Intent, RegExp]> = [
  ["quotation", /\b(preventiv\w+|quotazion\w+|offerta economica|a quote|quote for|quotation|estimate|proposal)\b/i],
  ["pricing", /\b(quanto (costa|costano|verrebbe|viene|mi costerebbe|si spende)|prezz[oi]|cost[oi]\b|tariff\w+|listino|how much|what are your prices|prices?\b|pricing|rates\b)/i],
  ["consultation", /\b(consulenza|appuntamento|chiamata|videochiamata|incontrar\w+|sentirci|consultation|book a (call|meeting)|schedule a (call|meeting)|have a call)\b/i],
  ["partnership", /\b(collaborazion\w+|collaborare|partnership|rivenditor\w+|reseller|work together)\b/i],
  ["service", /\b(fate|realizzate|sviluppate|vi occupate|ti occupi|potete|potresti|puoi (fare|creare|realizzare|automatizzare)|do you (build|make|offer|develop|create)|can you (build|make|automate|help|create|develop))\b/i],
];
/** The commercial intent of a message, or null when it is not about buying. */
export function classifyIntent(text: string): Intent | null { return RULES.find(([, re]) => re.test(text))?.[0] ?? null; }

async function owned(userId: string, brandId: string) { const b = await prisma.brand.findFirst({ where: { id: brandId, ownerId: userId } }); if (!b) throw new AppError("Workspace not found.", 404, "not_found"); return b; }

/** A reply the owner can send or change. Every fact in it is an approved knowledge item; with none, it asks instead of stating. */
export async function suggestReply(brandId: string, intent: Intent, message: string): Promise<string> {
  const it = (detectLanguage(message) ?? "it") === "it", k = await prisma.knowledgeItem.findMany({ where: { brandId, status: "approved", category: { in: ["pricing", "service", "contact"] } } });
  const best = (cat: string, min: number) => k.filter((x) => x.category === cat).map((x) => ({ x, s: similarity(message, `${x.title} ${x.body}`) })).filter((y) => y.s >= min).sort((a, b) => b.s - a.s).map((y) => y.x);
  const lines = [it ? "Buongiorno, grazie per il messaggio." : "Hello, and thank you for your message."];
  if (intent === "pricing" || intent === "quotation") {
    const prices = best("pricing", 0.08).slice(0, 2).map((p) => { const d = p.data as { price: number; currency: string; unit?: string }; return `${p.title}: ${d.price} ${d.currency}${d.unit ? ` ${d.unit}` : ""}`; });
    lines.push(prices.length ? (it ? `Questi sono i prezzi di riferimento: ${prices.join("; ")}.` : `These are our reference prices: ${prices.join("; ")}.`) : (it ? "Per indicarle una cifra corretta mi servono alcuni dettagli sul progetto: di cosa ha bisogno e per quando?" : "To give you a correct figure I need a few details about the project: what do you need, and by when?"));
  } else if (intent === "service") {
    const s = best("service", 0.12)[0];
    lines.push(s ? (it ? `Sì, ce ne occupiamo: ${s.title}.` : `Yes, that is something we do: ${s.title}.`) : (it ? "Mi racconta qualcosa in più su ciò che le serve? Così le rispondo con precisione." : "Could you tell me a little more about what you need, so that I can answer precisely?"));
  } else lines.push(it ? "Volentieri: mi indichi due momenti in cui è disponibile." : "Gladly: tell me two times that suit you.");
  const contact = k.find((x) => x.category === "contact")?.body.split("\n")[0];
  if (contact) lines.push(it ? `Può anche scrivermi o chiamarmi qui: ${contact}.` : `You can also reach me here: ${contact}.`);
  return lines.join(" ");
}

/** Reads inbound messages not looked at yet and records the ones that ask about buying. */
export async function scanInbox(brandId: string): Promise<{ read: number; leads: number }> {
  const since = new Date(Date.now() - 30 * 86_400_000);
  const msgs = await prisma.inboxMessage.findMany({ where: { direction: "inbound", sentAt: { gte: since }, body: { not: null }, thread: { brandId } }, include: { thread: { select: { id: true, provider: true, socialAccountId: true } } }, orderBy: { sentAt: "desc" }, take: 400 });
  const have = new Set((await prisma.lead.findMany({ where: { brandId, messageId: { in: msgs.map((m) => m.id) } }, select: { messageId: true } })).map((l) => l.messageId));
  let leads = 0;
  for (const m of msgs) {
    if (have.has(m.id)) continue;
    const intent = classifyIntent(m.body ?? ""); if (!intent) continue;
    // The first lead of a conversation counts; later messages in the same thread belong to it.
    if (await prisma.lead.findFirst({ where: { brandId, threadId: m.thread.id } })) continue;
    await prisma.lead.create({ data: { brandId, socialAccountId: m.thread.socialAccountId, platform: m.thread.provider, threadId: m.thread.id, messageId: m.id, intent, excerpt: (m.body ?? "").slice(0, 280), suggestedReply: await suggestReply(brandId, intent, m.body ?? ""), createdAt: m.sentAt } });
    leads++;
  }
  return { read: msgs.length, leads };
}
export async function listLeads(userId: string, brandId: string) { await owned(userId, brandId); return prisma.lead.findMany({ where: { brandId }, orderBy: { createdAt: "desc" }, take: 200 }); }
export const leadUpdateSchema = z.object({ stage: z.enum(["enquiry", "quotation", "customer", "lost"]), value: z.number().min(0).max(100_000_000).optional(), currency: z.string().regex(/^[A-Z]{3}$/).optional() });
/** The owner moves a lead along: enquiry, quotation, confirmed customer. The value is the owner's own figure. */
export async function updateLead(userId: string, id: string, input: z.infer<typeof leadUpdateSchema>): Promise<Lead> {
  const l = await prisma.lead.findFirst({ where: { id, brand: { ownerId: userId } } });
  if (!l) throw new AppError("Lead not found.", 404, "not_found");
  return prisma.lead.update({ where: { id }, data: { stage: input.stage, ...(input.value !== undefined ? { valueCents: Math.round(input.value * 100), currency: input.currency ?? "EUR" } : {}) } });
}

export interface Tile { key: string; label: string; value: number | null; source: string }
export interface PlatformBoard { platform: AgentPlatform; label: string; objective: string; aim: string; accounts: number; tiles: Tile[] }
/** One board per platform, with the numbers its objective is judged by. null = never collected. */
export async function objectiveBoards(userId: string, brandId: string): Promise<PlatformBoard[]> {
  const brand = await owned(userId, brandId), a = autopilotOf(brand), since = new Date(Date.now() - 28 * 86_400_000);
  const [accounts, leads, metrics] = await Promise.all([
    prisma.socialAccount.findMany({ where: { brandId, status: "connected" }, select: { id: true, provider: true } }),
    prisma.lead.findMany({ where: { brandId, createdAt: { gte: since } } }),
    prisma.analyticsMetric.findMany({ where: { brandId, scope: "account", bucketTime: { gte: since }, value: { not: null } }, orderBy: { bucketTime: "asc" } }),
  ]);
  return AGENT_PLATFORMS.map((p) => {
    const o = OBJECTIVES[objectiveOf(a.objectives, p)], mine = accounts.filter((x) => x.provider === AGENTS[p].provider), ids = new Set(mine.map((x) => x.id)), L = leads.filter((l) => l.platform === AGENTS[p].provider);
    const tiles = o.metrics.map((m): Tile => {
      if (m.from === "leads") {
        if (!mine.length) return { key: m.key, label: m.label, value: null, source: "No account connected" };
        const paid = L.filter((l) => l.stage === "customer" && l.valueCents !== null);
        const v = m.key === "leads" ? L.length : m.key === "pricing" ? L.filter((l) => l.intent === "pricing").length : m.key === "quotation" ? L.filter((l) => l.intent === "quotation" || l.stage === "quotation").length : m.key === "consultation" ? L.filter((l) => l.intent === "consultation").length : m.key === "customers" ? L.filter((l) => l.stage === "customer").length : paid.length ? paid.reduce((t, l) => t + l.valueCents!, 0) / 100 : null;
        return { key: m.key, label: m.label, value: v, source: m.key === "revenue" ? "Values you entered on confirmed customers" : "Messages in the inbox, last 28 days" };
      }
      const base = m.key.replace(/_gained$/, ""), rows = metrics.filter((x) => ids.has(x.socialAccountId) && (x.metric === m.key || x.metric === base));
      if (!rows.length) return { key: m.key, label: m.label, value: null, source: mine.length ? "Not collected yet" : "No account connected" };
      const value = m.key.endsWith("_gained") ? (rows.length > 1 ? rows[rows.length - 1]!.value! - rows[0]!.value! : null) : rows.some((r) => r.granularity === "day") ? rows.filter((r) => r.granularity === "day").reduce((t, r) => t + r.value!, 0) : rows[rows.length - 1]!.value!;
      return { key: m.key, label: m.label, value, source: value === null ? "Needs two readings to show a change" : rows[rows.length - 1]!.source };
    });
    return { platform: p, label: AGENTS[p].label.replace(" agent", ""), objective: o.label, aim: o.aim, accounts: mine.length, tiles };
  });
}
