/** Test identities. Local ones are fixed and exist only in the throwaway test database. */
export const live = Boolean(process.env.E2E_BASE_URL);
export const owner = live
  ? { email: process.env.E2E_EMAIL ?? "", password: process.env.E2E_PASSWORD ?? "", totp: process.env.E2E_TOTP_SECRET ?? "" }
  : { email: "e2e-owner@test.local", password: "E2e-local-only-pass-2026", totp: "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP" };
export const stranger = { email: "e2e-stranger@test.local", workspace: "Stranger Workspace E2E" };
export const ownerWorkspace = live ? null : "iGerald E2E";
