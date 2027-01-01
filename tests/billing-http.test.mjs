/* eslint-env node */
// HTTP-level pricing/billing tests against a production build (NODE_ENV=production).
// These exercise the real React Router server, root shop-context middleware and
// single-fetch (.data) handling, which direct action calls in billing.test.mjs skip.
// Needs DATABASE_URL pointing at a disposable Postgres database with the schema.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const root = process.cwd();
const SHOP = "billing-http.myshopify.com";
const API_KEY = "http-test-key";
const API_SECRET = "http-test-secret";
const CONFIRMATION = "https://" + SHOP + "/admin/charges/1/confirm_recurring_application_charge?signature=x";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36";

const db = new PrismaClient();
let server;
let base;
let serverLog = "";
let preload;

function token(secret = API_SECRET) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const h = b64({ alg: "HS256", typ: "JWT" });
  const p = b64({
    iss: "https://" + SHOP + "/admin", dest: "https://" + SHOP, aud: API_KEY, sub: "1",
    exp: now + 600, nbf: now - 10, iat: now - 10, jti: crypto.randomUUID(), sid: "s",
  });
  const sig = crypto.createHmac("sha256", secret).update(h + "." + p).digest("base64url");
  return h + "." + p + "." + sig;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
    s.on("error", reject);
  });
}

async function post(fields, { auth = token() } = {}) {
  const headers = { "user-agent": UA, "content-type": "application/x-www-form-urlencoded" };
  if (auth) headers.authorization = "Bearer " + auth;
  const res = await fetch(base + "/app/pricing.data?embedded=1", {
    method: "POST", headers, body: new URLSearchParams(fields),
  });
  return { res, body: await res.text() };
}

before(async () => {
  const build = spawnSync("npx", ["react-router", "build"], { cwd: root, encoding: "utf8" });
  assert.equal(build.status, 0, "production build failed:\n" + build.stdout + build.stderr);

  preload = path.join(root, "tests/.build/billing-http-shopify-mock.mjs");
  fs.mkdirSync(path.dirname(preload), { recursive: true });
  fs.writeFileSync(preload, [
    "const realFetch = globalThis.fetch;",
    "globalThis.fetch = async (input, init) => {",
    "  const req = new Request(input, init);",
    "  const url = new URL(req.url);",
    "  if (url.hostname === " + JSON.stringify(SHOP) + ") {",
    "    let q = ''; try { q = JSON.parse(await req.text()).query || ''; } catch {}",
    "    if (q.includes('partnerDevelopment')) return Response.json({ data: { shop: { plan: { partnerDevelopment: true } } } });",
    "    if (q.includes('AppSubscriptionCreate')) return Response.json({ data: { appSubscriptionCreate: { appSubscription: { id: 'gid://shopify/AppSubscription/1' }, confirmationUrl: " + JSON.stringify(CONFIRMATION) + ", userErrors: [] } } });",
    "    if (q.includes('currentAppInstallation')) return Response.json({ data: { currentAppInstallation: { activeSubscriptions: [], oneTimePurchases: { edges: [], pageInfo: { hasNextPage: false, endCursor: null } } } } });",
    "    return Response.json({ data: {} });",
    "  }",
    "  return realFetch(input, init);",
    "};",
  ].join("\n"));

  await db.session.upsert({
    where: { id: "offline_" + SHOP },
    update: { accessToken: "test-token", expires: null },
    create: { id: "offline_" + SHOP, shop: SHOP, state: "", isOnline: false, accessToken: "test-token" },
  });

  const port = await freePort();
  base = "http://127.0.0.1:" + port;
  server = spawn(process.execPath, ["node_modules/@react-router/serve/dist/cli.js", "./build/server/index.js"], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      NODE_ENV: "production",
      SHOPIFY_API_KEY: API_KEY,
      SHOPIFY_API_SECRET: API_SECRET,
      SHOPIFY_APP_URL: "https://maddoptions.com",
      SCOPES: "read_products",
      NODE_OPTIONS: "--import=" + preload,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", (d) => { serverLog += d; });
  server.stderr.on("data", (d) => { serverLog += d; });
  const deadline = Date.now() + 30000;
  for (;;) {
    try {
      await fetch(base + "/support");
      break;
    } catch {
      if (Date.now() > deadline) throw new Error("server did not start:\n" + serverLog);
      await new Promise((r) => setTimeout(r, 250));
    }
  }
});

after(async () => {
  server?.kill();
  await db.appSetting.deleteMany({ where: { shop: SHOP } });
  await db.session.deleteMany({ where: { shop: SHOP } });
  await db.$disconnect();
});

test("pricing loader renders over a single-fetch data request", async () => {
  const res = await fetch(base + "/app/pricing.data?embedded=1", {
    headers: { "user-agent": UA, authorization: "Bearer " + token() },
  });
  assert.equal(res.status, 200);
  assert.match(await res.text(), /currentPlan/);
});

for (const cycle of ["monthly", "annually"]) {
  test("Monthly/Annually toggle saves the cycle for the authenticated shop: " + cycle, async () => {
    const { res, body } = await post({ intent: "setCycle", cycle });
    assert.equal(res.status, 200, body + "\n" + serverLog);
    assert.doesNotMatch(body, /SanitizedError|ErrorResponse/);
    const row = await db.appSetting.findUnique({ where: { shop_key: { shop: SHOP, key: "pricing.cycle" } } });
    assert.equal(JSON.parse(row.valueJson).cycle, cycle);
  });
}

test("Upgrade keeps Shopify's App Bridge confirmation redirect header on the .data response", async () => {
  for (const fields of [
    { intent: "subscribe", tier: "pro", earlyBird: "false", cycle: "monthly" },
    { intent: "subscribe", tier: "unlimited", earlyBird: "true", cycle: "annually" },
  ]) {
    const { res, body } = await post(fields);
    assert.equal(res.status, 401, body + "\n" + serverLog);
    assert.equal(res.headers.get("x-shopify-api-request-failure-reauthorize-url"), CONFIRMATION);
    assert.doesNotMatch(body, /SanitizedError|ErrorResponse/, "redirect must not be delivered as a route error");
  }
});

test("session-token failures keep Shopify's retry header instead of becoming route errors", async () => {
  const { res, body } = await post({ intent: "setCycle", cycle: "monthly" }, { auth: "bad.token.here" });
  assert.equal(res.status, 401, body);
  assert.equal(res.headers.get("x-shopify-retry-invalid-session-request"), "1");
  assert.doesNotMatch(body, /ErrorResponse/);
});

test("pricing action logs unexpected errors", async () => {
  const source = fs.readFileSync(path.join(root, "app/routes/app.pricing.jsx"), "utf8");
  assert.match(source, /console\.error\("\[MaddOptions pricing\] action failed"/);
});

// Behind Replit's proxy the app sees http://<host> (TLS ends at the proxy), while
// the embedded admin's browser sends Origin: https://maddoptions.com. React
// Router's CSRF check compares full origins, so without allowedActionOrigins
// every admin action POST was rejected with 400 "Unexpected Server Error".
async function postWithOrigin(path, origin, fields, { auth = token() } = {}) {
  const headers = { "user-agent": UA, "content-type": "application/x-www-form-urlencoded" };
  if (origin) headers.origin = origin;
  if (auth) headers.authorization = "Bearer " + auth;
  const res = await fetch(base + path, {
    method: "POST", headers, body: new URLSearchParams(fields),
  });
  return { res, body: await res.text() };
}

for (const origin of ["https://maddoptions.com", "https://madd-options.replit.app"]) {
  test("admin action POST from the app's own https origin is not rejected as CSRF: " + origin, async () => {
    const { res, body } = await postWithOrigin("/app/pricing.data?embedded=1", origin, { intent: "setCycle", cycle: "annually" });
    assert.equal(res.status, 200, body + "\n" + serverLog);
    assert.doesNotMatch(body, /SanitizedError|Unexpected Server Error/);

    const upgrade = await postWithOrigin("/app/pricing.data?embedded=1", origin, {
      intent: "subscribe", tier: "pro", earlyBird: "false", cycle: "monthly",
    });
    assert.equal(upgrade.res.status, 401, upgrade.body + "\n" + serverLog);
    assert.equal(upgrade.res.headers.get("x-shopify-api-request-failure-reauthorize-url"), CONFIRMATION);
  });
}

test("other admin action routes accept the app's own https origin", async () => {
  for (const path of ["/app/option-sets.data?embedded=1", "/app/settings.data?embedded=1", "/app/assignments.data?embedded=1"]) {
    const { res, body } = await postWithOrigin(path, "https://maddoptions.com", { intent: "noop" });
    assert.notEqual(res.status, 400, path + " " + body);
    assert.doesNotMatch(body, /Unexpected Server Error/, path);
  }
});

test("CSRF protection still rejects action POSTs from foreign origins", async () => {
  for (const origin of ["https://evil.example", "https://maddoptions.com.evil.example", "https://admin.shopify.com"]) {
    const { res, body } = await postWithOrigin("/app/pricing.data?embedded=1", origin, { intent: "setCycle", cycle: "monthly" });
    assert.equal(res.status, 400, origin + " " + body);
    const row = await db.appSetting.findUnique({ where: { shop_key: { shop: SHOP, key: "pricing.cycle" } } });
    assert.equal(JSON.parse(row.valueJson).cycle, "annually", "foreign-origin POST must not run the action");
  }
});
