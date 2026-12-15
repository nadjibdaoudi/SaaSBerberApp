#!/usr/bin/env node
/**
 * Multi-tenant onboarding end-to-end check.
 *
 * Creates throwaway auth users, drives the real Supabase RPCs/RLS with the
 * anon key, and deletes every probe user at the end (cascading their profile,
 * shop and subscription). It never touches existing shops or client data.
 *
 * Required environment:
 *   SUPABASE_URL                 https://<ref>.supabase.co
 *   SUPABASE_ANON_KEY            anon or publishable key
 *   SUPABASE_SERVICE_ROLE_KEY    service role / secret key (admin user API)
 *
 * Optional:
 *   ONBOARDING_E2E_ALLOW_ANY_PROJECT=1  skip the project-ref safety check
 *   ONBOARDING_E2E_ENV_FILE=<path>      load the three values from a file
 *
 * Run with: npm run test:e2e:onboarding
 */

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const ALLOWED_PROJECT_REFS = ["xvzevfezpmlhpeglzcrt"];

function loadEnvFile(path) {
  if (!path || !existsSync(path)) return;
  const text = readFileSync(path, "utf8");
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    const key = match[1];
    if (process.env[key] !== undefined) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

loadEnvFile(process.env.ONBOARDING_E2E_ENV_FILE || resolve(process.cwd(), ".env.local"));

const BASE = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/+$/, "");
const ANON =
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  "";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "";

function fail(message) {
  console.error(`onboarding-e2e: ${message}`);
  process.exit(1);
}

if (!BASE) fail("SUPABASE_URL is not set.");
if (!ANON) fail("SUPABASE_ANON_KEY is not set.");
if (!SERVICE) fail("SUPABASE_SERVICE_ROLE_KEY is not set.");

const host = new URL(BASE).hostname;
const ref = host.split(".")[0];
if (
  process.env.ONBOARDING_E2E_ALLOW_ANY_PROJECT !== "1" &&
  !ALLOWED_PROJECT_REFS.includes(ref)
) {
  fail(
    `refusing to run against project "${ref}". Set ONBOARDING_E2E_ALLOW_ANY_PROJECT=1 to override.`
  );
}

const stamp = Date.now();
const emailA = `probe.owner.a.${stamp}@example.com`;
const emailB = `probe.owner.b.${stamp}@example.com`;
const emailC = `probe.unconfirmed.${stamp}@example.com`;
const password = `Probe-${stamp}-Aa1!`;
const createdUserIds = [];

async function api(path, { method = "GET", token, body, headers = {} } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      apikey: token === SERVICE ? SERVICE : ANON,
      Authorization: `Bearer ${token || ANON}`,
      "Content-Type": "application/json",
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

async function createUser(email, { confirm = true, fullName = "Probe Owner" } = {}) {
  const r = await api("/auth/v1/admin/users", {
    method: "POST",
    token: SERVICE,
    body: {
      email,
      password,
      email_confirm: confirm,
      user_metadata: { full_name: fullName },
    },
  });
  if (r.status >= 300) throw new Error(`createUser ${r.status}: ${JSON.stringify(r.data)}`);
  createdUserIds.push(r.data.id);
  return r.data;
}

async function signIn(email) {
  const r = await api("/auth/v1/token?grant_type=password", {
    method: "POST",
    body: { email, password },
  });
  if (r.status >= 300) throw new Error(`signIn ${r.status}: ${JSON.stringify(r.data)}`);
  return r.data.access_token;
}

function rpc(token, name, args) {
  return api(`/rest/v1/rpc/${name}`, { method: "POST", token, body: args });
}

function rest(token, path, options = {}) {
  return api(`/rest/v1/${path}`, { token, ...options });
}

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` :: ${detail}` : ""}`);
}

async function run() {
  const userA = await createUser(emailA, { fullName: "Probe Owner A" });
  const userB = await createUser(emailB, { fullName: "Probe Owner B" });
  const tokenA = await signIn(emailA);
  const tokenB = await signIn(emailB);

  // 1. A new owner gets a shop and is linked as its owner.
  let r = await rpc(tokenA, "create_shop_for_owner", {
    p_name: "Probe Shop A",
    p_owner_name: "Probe Owner A",
    p_phone: "+213 555 111 222",
    p_email: emailA,
    p_address: "1 Probe Street",
    p_city: "Algiers",
    p_currency: "DZD",
  });
  check(
    "new owner gets an auto-created shop",
    r.status === 200 && r.data?.owner_id === userA.id,
    `${r.status} ${JSON.stringify(r.data).slice(0, 200)}`
  );
  const shopA = r.data;

  // 2. Idempotency: the same owner calling again gets the same shop.
  r = await rpc(tokenA, "create_shop_for_owner", {
    p_name: "Probe Shop A duplicate",
    p_owner_name: "Probe Owner A",
    p_phone: "+213 555 111 222",
    p_email: emailA,
  });
  check(
    "duplicate create request returns the same shop",
    r.status === 200 && r.data?.id === shopA.id,
    `${r.status} ${r.data?.id}`
  );

  // 3. A second owner gets an independent shop.
  r = await rpc(tokenB, "create_shop_for_owner", {
    p_name: "Probe Shop B",
    p_owner_name: "Probe Owner B",
    p_phone: "+213 555 333 444",
    p_email: emailB,
    p_city: "Oran",
  });
  check(
    "second owner gets an independent shop",
    r.status === 200 && r.data?.owner_id === userB.id && r.data?.id !== shopA.id,
    `${r.status} ${r.data?.id}`
  );
  const shopB = r.data;

  // 4. Each owner sees only their own shop.
  r = await rest(tokenA, "shops?select=id,name,owner_id");
  check(
    "owner A lists only shop A",
    r.status === 200 && r.data.length === 1 && r.data[0].id === shopA.id,
    JSON.stringify(r.data)
  );
  r = await rest(tokenB, "shops?select=id,name,owner_id");
  check(
    "owner B lists only shop B",
    r.status === 200 && r.data.length === 1 && r.data[0].id === shopB.id,
    JSON.stringify(r.data)
  );

  // 5. Cross-tenant read returns nothing.
  r = await rest(tokenA, `shops?select=id&id=eq.${shopB.id}`);
  check("owner A cannot read shop B", r.status === 200 && r.data.length === 0, JSON.stringify(r.data));

  // 6. Cross-tenant write is rejected by RLS.
  r = await rest(tokenA, "clients", {
    method: "POST",
    body: { shop_id: shopB.id, name: "Probe Cross Client" },
    headers: { Prefer: "return=representation" },
  });
  check(
    "owner A cannot insert data into shop B",
    r.status === 403 ||
      (r.status === 400 && JSON.stringify(r.data).includes("row-level security")),
    `${r.status} ${JSON.stringify(r.data).slice(0, 200)}`
  );

  // 7. Direct shop inserts are blocked; only the RPC may create shops.
  r = await rest(tokenA, "shops", {
    method: "POST",
    body: { owner_id: userA.id, name: "Probe Direct Shop", slug: `probe-direct-${stamp}` },
    headers: { Prefer: "return=representation" },
  });
  check(
    "direct shop insert is blocked",
    r.status === 403 || r.status === 401,
    `${r.status} ${JSON.stringify(r.data).slice(0, 200)}`
  );

  // 8. Ownership is immutable.
  r = await rest(tokenA, `shops?id=eq.${shopA.id}`, {
    method: "PATCH",
    body: { owner_id: userB.id },
    headers: { Prefer: "return=representation" },
  });
  check("owner_id cannot be changed", r.status >= 400, `${r.status} ${JSON.stringify(r.data).slice(0, 200)}`);

  // 9. Every new shop gets a 7-day trial tied to that shop.
  r = await rest(
    tokenA,
    `subscriptions?select=shop_id,plan,status,end_date,start_date&shop_id=eq.${shopA.id}`
  );
  const sub = r.data?.[0];
  const days = sub
    ? Math.round((new Date(sub.end_date) - new Date(sub.start_date)) / 86400000)
    : 0;
  check(
    "new shop has a 7-day trial subscription",
    r.status === 200 &&
      sub?.shop_id === shopA.id &&
      sub?.plan === "trial" &&
      sub?.status === "trialing" &&
      days === 7,
    JSON.stringify(sub)
  );

  // 10. Owners cannot grant themselves a paid subscription.
  r = await rest(tokenA, "subscriptions", {
    method: "POST",
    body: {
      shop_id: shopA.id,
      plan: "yearly",
      status: "active",
      end_date: new Date(Date.now() + 365 * 86400000).toISOString(),
    },
  });
  check(
    "owner cannot insert a paid subscription",
    r.status === 403 || r.status === 401,
    `${r.status} ${JSON.stringify(r.data).slice(0, 200)}`
  );

  // 11. Cross-tenant subscription reads return nothing.
  r = await rest(tokenA, `subscriptions?select=shop_id&shop_id=eq.${shopB.id}`);
  check(
    "owner A cannot read shop B subscription",
    r.status === 200 && r.data.length === 0,
    JSON.stringify(r.data)
  );

  // 12. Onboarding is resumable and completes only when every step resolves.
  check(
    "onboarding starts at business only",
    Array.isArray(shopA.onboarding_completed_steps) &&
      shopA.onboarding_completed_steps.includes("business") &&
      shopA.onboarding_completed_at === null,
    JSON.stringify(shopA.onboarding_completed_steps)
  );
  r = await rpc(tokenA, "mark_onboarding_step", { p_step: "hours", p_status: "completed" });
  check(
    "completed step is stored without finishing setup",
    r.status === 200 &&
      r.data?.onboarding_completed_steps?.includes("hours") &&
      r.data?.onboarding_completed_at === null,
    `${r.status} ${JSON.stringify(r.data?.onboarding_completed_steps)}`
  );
  await rpc(tokenA, "mark_onboarding_step", { p_step: "services", p_status: "skipped" });
  await rpc(tokenA, "mark_onboarding_step", { p_step: "team", p_status: "skipped" });
  r = await rpc(tokenA, "mark_onboarding_step", { p_step: "logo", p_status: "skipped" });
  check(
    "onboarding completes once all steps are resolved",
    r.status === 200 && !!r.data?.onboarding_completed_at,
    `${r.status} ${r.data?.onboarding_completed_at}`
  );

  // 13. Email confirmation gates the shop creation.
  const unconfirmed = await createUser(emailC, {
    confirm: false,
    fullName: "Probe Unconfirmed",
  });
  r = await api("/auth/v1/token?grant_type=password", {
    method: "POST",
    body: { email: emailC, password },
  });
  check(
    "unconfirmed user cannot sign in",
    r.status >= 400 && JSON.stringify(r.data).toLowerCase().includes("confirm"),
    `${r.status} ${JSON.stringify(r.data).slice(0, 160)}`
  );
  r = await api(`/auth/v1/admin/users/${unconfirmed.id}`, {
    method: "PUT",
    token: SERVICE,
    body: { email_confirm: true },
  });
  check("admin can confirm the email", r.status < 300, `${r.status}`);
  r = await api("/auth/v1/token?grant_type=password", {
    method: "POST",
    body: { email: emailC, password },
  });
  check("confirmed user can sign in", r.status === 200 && !!r.data?.access_token, `${r.status}`);
  const tokenC = r.data?.access_token;
  r = await rpc(tokenC, "create_shop_for_owner", {
    p_name: "Probe Shop C",
    p_owner_name: "Probe Unconfirmed",
    p_city: "Constantine",
  });
  check(
    "confirmed user gets a shop",
    r.status === 200 && r.data?.owner_id === unconfirmed.id,
    `${r.status}`
  );
}

try {
  await run();
} catch (error) {
  console.error("onboarding-e2e error:", error);
  process.exitCode = 1;
} finally {
  for (const id of createdUserIds) {
    const r = await api(`/auth/v1/admin/users/${id}`, { method: "DELETE", token: SERVICE });
    if (r.status >= 300) {
      console.warn(`cleanup failed for ${id}: ${r.status} ${JSON.stringify(r.data).slice(0, 200)}`);
    }
  }

  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) {
    process.exitCode = 1;
    for (const item of failed) console.error(`FAILED: ${item.name} :: ${item.detail ?? ""}`);
  }
}
