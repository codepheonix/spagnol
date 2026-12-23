// Scratch (not committed): a review owner in the local test database, separate from the browser-test owner.
import { randomBytes } from "node:crypto";
import { writeFileSync, existsSync, readFileSync } from "node:fs";
import { prisma } from "@sm/db";
import { encryptJson, hashPassword } from "@sm/security";
import { authenticator } from "otplib";
if ((process.env.APP_ENV ?? "").toLowerCase() === "production") throw new Error("refusing to touch a live database");
const file = "/home/claude/demo4/owner.json";
const o = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { email: "review-owner@test.local", password: randomBytes(18).toString("base64url"), totp: authenticator.generateSecret() };
writeFileSync(file, JSON.stringify(o), { mode: 0o600 });
if (!(await prisma.user.findUnique({ where: { email: o.email } }))) { const now = new Date(); await prisma.user.create({ data: { email: o.email, name: "Review Owner", passwordHash: await hashPassword(o.password), passwordChangedAt: now, totpSecretEnc: JSON.stringify(encryptJson({ secret: o.totp })), totpEnabledAt: now, locale: "en" } }); console.log("owner created"); } else console.log("owner exists");
await prisma.$disconnect();
