"use client";

/**
 * Asks for the password in a small window over the page. What was typed on the page stays where it is, and the request
 * that needed the password is then sent again by itself.
 */
function confirmHere(): Promise<boolean> {
  return new Promise((done) => {
    const d = document.createElement("dialog"), f = document.createElement("form"); d.className = "card"; f.style.display = "grid"; f.style.gap = "8px";
    const el = <E extends HTMLElement = HTMLElement>(tag: string, props: Partial<E>): E => { const x = Object.assign(document.createElement(tag), props) as unknown as E; f.append(x); return x; };
    el("h2", { textContent: "Confirm it is you" }).style.margin = "0"; el("p", { textContent: "Keys and passwords need your password once more. What you typed on the page is kept.", className: "small" });
    el<HTMLLabelElement>("label", { textContent: "Password", htmlFor: "re-pw" }); const pw = el<HTMLInputElement>("input", { id: "re-pw", type: "password", required: true, autocomplete: "current-password" });
    el<HTMLLabelElement>("label", { textContent: "6-digit code from your authenticator app, if you use one", htmlFor: "re-code" }); const code = el<HTMLInputElement>("input", { id: "re-code", type: "text", inputMode: "numeric", autocomplete: "one-time-code", maxLength: 6 });
    const err = el("div", { className: "msg err", hidden: true }); err.setAttribute("role", "alert");
    const go = el<HTMLButtonElement>("button", { type: "submit", className: "primary", textContent: "Confirm" }), no = el<HTMLButtonElement>("button", { type: "button", textContent: "Cancel" });
    const end = (ok: boolean) => { d.close(); d.remove(); done(ok); };
    no.onclick = () => end(false); d.addEventListener("cancel", (e) => { e.preventDefault(); end(false); });
    f.onsubmit = async (e) => { e.preventDefault(); go.disabled = true; err.hidden = true; const r = await fetch("/api/account/reauth", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: pw.value, code: code.value.trim() || undefined }) }).catch(() => null); if (r?.ok) return end(true); go.disabled = false; err.textContent = ((await r?.json().catch(() => null)) as { error?: string } | null)?.error ?? "That did not work. Try again."; err.hidden = false; };
    d.append(f); document.body.append(d); d.showModal(); pw.focus();
  });
}

export async function api<T = unknown>(path: string, init?: RequestInit & { json?: unknown }, again = false): Promise<T> {
  const headers: Record<string, string> = { ...((init?.headers as Record<string, string>) ?? {}) };
  let body = init?.body;
  if (init?.json !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(init.json);
  }
  const res = await fetch(path, { ...init, headers, body, credentials: "same-origin" });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }
  if (!res.ok) {
    const err = new Error((data as { error?: string })?.error ?? `HTTP ${res.status}`) as Error & { code?: string; status?: number };
    err.code = (data as { code?: string })?.code;
    err.status = res.status;
    if (err.code === "reauth_required" && !again && !window.location.pathname.startsWith("/account/")) { if (await confirmHere()) return api<T>(path, init, true); err.message = "Not saved: the password was not confirmed."; throw err; }
    // The server decides when a step is owed; the page only follows it.
    const here = `${window.location.pathname}${window.location.search}`;
    const go: Record<string, string> = { ...(again ? { reauth_required: `/account/confirm?next=${encodeURIComponent(here)}` } : {}), password_change_required: "/account/password", mfa_setup_required: "/account/security" };
    if (err.code && go[err.code] && !window.location.pathname.startsWith("/account/")) window.location.assign(go[err.code]!);
    throw err;
  }
  return data as T;
}
