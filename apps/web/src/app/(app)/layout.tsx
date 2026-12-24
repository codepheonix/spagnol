import Link from "next/link";
import { prisma } from "@sm/db";
import { getAiConfig, mfaEnabled } from "@sm/core";
import { requireUser, getActiveBrand } from "@/lib/auth";
import { getLocale } from "@/lib/i18n";
import { BrandSwitcher, LocaleToggle, LogoutButton } from "@/components/BrandSwitcher";
import { ThemeToggle } from "@/components/ThemeToggle";
import { NavLink, NavScrim, NavToggle } from "@/components/NavLink";
import { Wordmark } from "@/components/Logo";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const brand = await getActiveBrand(user);
  const brands = await prisma.brand.findMany({ where: { ownerId: user.id, archivedAt: null }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, kind: true } });
  const unread = await prisma.notification.count({ where: { readAt: null, OR: [{ brandId: { in: brands.map((b) => b.id) } }, { brandId: null }] } });
  const ai = await getAiConfig();
  const locale = await getLocale();
  const L = (en: string, it: string) => (locale === "it" ? it : en);
  const groups: Array<[string, Array<[string, string]>]> = [
    [L("Accounts", "Account"), [["/", L("Overview", "Panoramica")], ["/organizations", L("Organizations", "Organizzazioni")], ["/accounts", L("All accounts", "Tutti gli account")], ["/connections", L("Social connections", "Collegamenti social")]]],
    [L("Start here", "Inizia qui"), [["/discover", L("1. Discover Trends", "1. Scopri le tendenze")], ["/create", L("2. Generate", "2. Genera")], ["/edit", L("3. Edit", "3. Modifica")], ["/publish", L("4. Publish", "4. Pubblica")]]],
    [L("Create", "Crea"), [["/director", L("AI Brain", "Cervello AI")], ["/research", L("Research board", "Ricerca")], ["/autopilot", L("Autopilot", "Pilota automatico")], ["/continuous", L("Continuous channel", "Canale continuo")], ["/ai", L("AI command center", "Centro AI")], ["/viral", L("Reference analysis", "Analisi dei riferimenti")], ["/studio", L("AI Video Studio", "Studio video AI")], ["/footage", L("Footage", "Riprese")], ["/approvals", L("Approval Centre", "Centro approvazioni")], ["/brain", L("Content brain", "Cervello contenuti")], ["/tiktok", L("TikTok folders", "Cartelle TikTok")], ["/posts", L("Content studio", "Contenuti")], ["/media", L("Media library", "Libreria media")], ["/computer", L("Workers", "Computer locale")], ["/calendar", L("Publishing calendar", "Calendario")]]],
    [L("Respond and grow", "Rispondi e cresci"), [["/inbox", L("Unified inbox", "Messaggi")], ["/ads", L("Ads manager", "Inserzioni")], ["/objectives", L("Objectives and leads", "Obiettivi e contatti")], ["/analytics", L("Analytics", "Statistiche")], ["/automations", L("Automation flows", "Automazioni")]]],
    [L("System", "Sistema"), [["/architecture", L("Workflow diagrams", "Diagrammi di flusso")], ["/security", L("Security", "Sicurezza")], ["/health", L("System health", "Stato del sistema")], ["/integrations", L("Integrations", "Integrazioni")], ["/activity", L("Activity", "Attività")], ["/settings", L("Settings", "Impostazioni")]]],
  ];
  return (
    <div className="shell">
      <nav className="nav" aria-label={L("Main", "Principale")}>
        <Wordmark href="/" />
        {groups.map(([title, items]) => (
          <div key={title} style={{ display: "contents" }}>
            <div className="section">{title}</div>
            {items.map(([href, label]) => <NavLink key={href} href={href} label={label} badge={href === "/" ? unread : undefined} />)}
          </div>
        ))}
      </nav>
      <NavScrim label={L("Close the menu", "Chiudi il menu")} />
      <div className="col">
        <header className="topbar">
          <NavToggle label={L("Show or hide the menu", "Mostra o nascondi il menu")} />
          <BrandSwitcher brands={brands} activeId={brand?.id ?? null} />
          <form className="search" action="/accounts" role="search">
            <label className="sr-only" htmlFor="q">{L("Search accounts", "Cerca account")}</label>
            <input id="q" name="q" type="search" placeholder={L("Search accounts", "Cerca account")} />
          </form>
          <span className="spacer" />
          <Link className="chip hide-s" href="/ai" title={ai ? L("AI is configured", "AI configurata") : L("AI is not configured", "AI non configurata")}>
            <span className={`dot ${ai ? "on" : ""}`} />
            {ai ? ai.model : L("AI not set up", "AI da configurare")}
          </Link>
          <Link className="chip" href="/#notifications" aria-label={L(`${unread} unread notifications`, `${unread} notifiche non lette`)}>
            <span className={`dot ${unread ? "alert" : ""}`} />
            {unread}
          </Link>
          <details className="menu">
            <summary className="chip" title={user.email}>{(user.name || user.email).slice(0, 18)}</summary>
            <div className="pop">
              <div className="small muted" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{user.email}</div>
              <ThemeToggle labels={{ dark: L("Dark", "Scuro"), light: L("Light", "Chiaro") }} />
              <div className="row">
                <LocaleToggle locale={locale} />
                <Link className="btn small" href="/account/security">{L("Account security", "Sicurezza account")}</Link>
                <Link className="btn small" href="/settings">{L("Settings", "Impostazioni")}</Link>
                <LogoutButton label={L("Sign out", "Esci")} />
              </div>
            </div>
          </details>
        </header>
        {!mfaEnabled(user) && (
          <div className="notice-bar" role="status">
            <span>{user.mfaGraceUntil ? L(`Two-factor sign-in must be on by ${new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: user.timezone || "UTC" }).format(user.mfaGraceUntil)}.`, `La verifica in due passaggi va attivata entro il ${new Intl.DateTimeFormat("it-IT", { dateStyle: "medium", timeZone: user.timezone || "UTC" }).format(user.mfaGraceUntil)}.`) : L("This account is protected by its password alone.", "Questo account è protetto dalla sola password.")}</span>
            <Link className="btn small" href="/account/security">{L("Set up two-factor sign-in", "Attiva la verifica in due passaggi")}</Link>
          </div>
        )}
        <main className="main">{children}</main>
      </div>
    </div>
  );
}
