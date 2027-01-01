/* eslint-env node */
/* global globalThis */
// Billing configuration and pricing route tests.
// Run with: node tests/build.mjs && node --test tests/.build/billing.test.mjs
// Needs DATABASE_URL pointing at a disposable Postgres database with the schema migrated.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { PrismaClient } from "@prisma/client";
let runAsShop;

const root = process.cwd();
const rrRequire = createRequire(
  path.join(root, "node_modules/@shopify/shopify-app-react-router/package.json"),
);
// Use the same Shopify API copy that the React Router integration uses.
const apiRoot = path.resolve(path.dirname(rrRequire.resolve("@shopify/shopify-api")), "../..");
const lib = (p) => import(pathToFileURL(path.join(apiRoot, "esm", p)).href);

const DEV = "billing-dev.myshopify.com";
const LIVE = "billing-live.myshopify.com";
const CONFIRMATION = "https://admin.shopify.com/store/billing-dev/charges/confirm_test";

const expected = {
  "MaddOptions Pro": [9.99, "EVERY_30_DAYS"],
  "MaddOptions Pro Annual": [107.89, "ANNUAL"],
  "MaddOptions Unlimited": [19.99, "EVERY_30_DAYS"],
  "MaddOptions Unlimited Annual": [215.89, "ANNUAL"],
  "MaddOptions Unlimited Early Bird": [9.99, "EVERY_30_DAYS"],
  "MaddOptions Unlimited Early Bird Annual": [107.89, "ANNUAL"],
};

const savedEnv = {
  NODE_ENV: process.env.NODE_ENV,
  SHOPIFY_API_KEY: process.env.SHOPIFY_API_KEY,
};
const realFetch = globalThis.fetch;
const db = new PrismaClient();

let httpRuntime, api, Session, shopifyApi, pricing, helpers, captured, requestBillingFactory;
let mutations = [];
let state;

const log = { level: 0, log() {} };
function makeApi(billing) {
  return shopifyApi({
    apiKey: "test-api-key",
    apiSecretKey: "test-secret",
    hostName: "app.example.com",
    apiVersion: "2025-10",
    isEmbeddedApp: true,
    billing,
    logger: log,
  });
}

async function bundle(name, entry, mocks) {
  const outfile = path.join(root, "tests/.build", name + ".mjs");
  await build({
    ...(entry ? { entryPoints: [path.join(root, entry)] } : {
      stdin: {
        contents: [
          "import './app/shopify.server.js';",
          "export { loader, action } from './app/routes/app.pricing.jsx';",
          "export { runAsShop } from './app/shop-context.server.js';",
        ].join("\n"),
        resolveDir: root,
        sourcefile: "billing-entry.js",
      },
    }),
    bundle: true,
    platform: "node",
    format: "esm",
    jsx: "automatic",
    packages: "external",
    outfile,
    logLevel: "error",
    plugins: [{
      name: "billing-mocks",
      setup(b) {
        b.onResolve({ filter: /.*/ }, (args) => {
          for (const [filter, key] of Object.entries(mocks)) {
            if (key === "auth" && !args.importer.includes("app/routes/")) continue;
            if (new RegExp(filter).test(args.path)) return { path: key, namespace: "billing-mock" };
          }
          return null;
        });
        b.onResolve({ filter: /^@shopify\/shopify-app-react-router\/(server|adapters\/node)$/ }, (args) => {
          const sub = args.path.endsWith("/server") ? "server/index.mjs" : "server/adapters/node/index.mjs";
          return {
            path: pathToFileURL(path.join(root, "node_modules/@shopify/shopify-app-react-router/dist/esm", sub)).href,
            external: true,
          };
        });
        b.onLoad({ filter: /.*/, namespace: "billing-mock" }, (args) => ({
          contents: mockContents[args.path],
          loader: "js",
          resolveDir: root,
        }));
      },
    }],
  });
  return import(pathToFileURL(outfile).href);
}

const mockContents = {
  sessionStorage: "export class PrismaSessionStorage {}",
  shopifyApp: [
    `export { ApiVersion, AppDistribution, BillingInterval } from '${pathToFileURL(path.join(root, "node_modules/@shopify/shopify-app-react-router/dist/esm/server/index.mjs")).href}';`,
    "export function shopifyApp(config) { globalThis.__billingCaptured = config; return { authenticate: { public: {} } }; }",
  ].join("\n"),
  auth: [
    "import { setCurrentShop } from './app/shop-context.server.js';",
    "export const authenticate = { admin: async () => {",
    "  const s = globalThis.__billingState;",
    "  setCurrentShop(s.shop);",
    "  return s.context;",
    "} };",
    "export const BILLING_PLANS = globalThis.__billingHelpers.BILLING_PLANS;",
    "export const EARLY_BIRD_LIMIT = globalThis.__billingHelpers.EARLY_BIRD_LIMIT;",
    "export const TRIAL_DAYS = globalThis.__billingHelpers.TRIAL_DAYS;",
    "export default {};",
  ].join("\n"),
};

async function cleanup() {
  await db.appSetting.deleteMany({ where: { shop: { in: [DEV, LIVE] } } });
}

let earlyBirdBefore;

before(async () => {
  process.env.SHOPIFY_API_KEY = "test-api-key";
  await import(pathToFileURL(rrRequire.resolve("@shopify/shopify-api/adapters/node")).href);
  ({ shopifyApi, Session } = await lib("lib/index.mjs"));
  ({ requestBillingFactory } = await import(pathToFileURL(path.join(
    root, "node_modules/@shopify/shopify-app-react-router/dist/esm/server/authenticate/admin/billing/request.mjs",
  )).href));
  helpers = await import("../app/billing.server.js");
  globalThis.__billingHelpers = helpers;
  pricing = await bundle("billing-pricing", null, {
    "shopify-app-session-storage-prisma$": "sessionStorage",
    "^@shopify/shopify-app-react-router/server$": "shopifyApp",
    "shopify\\.server(\\.js)?$": "auth",
  });
  captured = globalThis.__billingCaptured;
  runAsShop = pricing.runAsShop;
  api = makeApi(captured.billing);

  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    if (![DEV, LIVE].includes(url.hostname)) throw new Error("Unexpected fetch: " + url.origin);
    const body = await req.json();
    if (body.query.includes("mutation AppSubscriptionCreate")) {
      mutations.push({ shop: url.hostname, ...body.variables });
      return Response.json({
        data: {
          appSubscriptionCreate: {
            appSubscription: { id: "gid://shopify/AppSubscription/1", name: body.variables.name },
            confirmationUrl: CONFIRMATION,
            userErrors: [],
          },
        },
      });
    }
    if (body.query.includes("currentAppInstallation")) {
      return Response.json({
        data: {
          currentAppInstallation: {
            activeSubscriptions: state?.subscriptions || [],
            oneTimePurchases: { edges: [], pageInfo: { hasNextPage: false, endCursor: null } },
          },
        },
      });
    }
    throw new Error("Unexpected GraphQL request");
  };
  httpRuntime = await lib("runtime/index.mjs");
  httpRuntime.setAbstractFetchFunc(globalThis.fetch);

  earlyBirdBefore = await db.appSetting.findMany({ where: { key: "pricing.unlimited_early_bird_count" } });
  await cleanup();
});

after(async () => {
  globalThis.fetch = realFetch;
  httpRuntime?.setAbstractFetchFunc(realFetch);
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  await cleanup();
  await db.appSetting.deleteMany({ where: { key: "pricing.unlimited_early_bird_count" } });
  if (earlyBirdBefore?.length) await db.appSetting.createMany({ data: earlyBirdBefore });
  await db.$disconnect();
});

function setShop(shop, { partnerDevelopment = shop === DEV, failLookup = false } = {}) {
  const session = new Session({ id: "offline_" + shop, shop, state: "", isOnline: false, accessToken: "test-token" });
  const calls = [];
  state = {
    shop,
    calls,
    subscriptions: [],
    context: {
      session,
      admin: {
        graphql: async (query) => {
          assert.match(query, /partnerDevelopment/);
          if (failLookup) return Response.json({ errors: [{ message: "throttled" }] });
          return Response.json({ data: { shop: { plan: { partnerDevelopment } } } });
        },
      },
      billing: {
        request: async (options) => {
          calls.push({ type: "request", options });
          const logger = { info() {}, debug() {}, warn() {}, error() {} };
          return requestBillingFactory(
            { api, logger, config: {} },
            new Request("https://app.example.com/app/pricing", {
              method: "POST",
              headers: { authorization: "Bearer test" },
            }),
            session,
          )(options);
        },
        check: async (options) => {
          calls.push({ type: "check", options });
          return api.billing.check({ ...options, session, returnObject: true });
        },
        cancel: async (options) => {
          calls.push({ type: "cancel", options });
        },
      },
    },
  };
  globalThis.__billingState = state;
  return session;
}

beforeEach(() => {
  mutations = [];
  process.env.NODE_ENV = "production";
  process.env.SHOPIFY_API_KEY = "test-api-key";
  setShop(LIVE);
});

async function post(fields) {
  const body = new URLSearchParams(fields);
  const request = new Request("https://app.example.com/app/pricing.data", {
    method: "POST",
    headers: { authorization: "Bearer test" },
    body,
  });
  try {
    return await runAsShop(state.shop, () => pricing.action({ request }));
  } catch (error) {
    return error;
  }
}

function assertConfirmation(result) {
  assert.ok(result instanceof Response, "expected a redirect, got " + String(result?.stack || result));
  const values = [...result.headers.values()];
  assert.ok(values.includes(CONFIRMATION), "redirect headers: " + JSON.stringify(values));
}

test("the app registers every monthly and annual plan with unchanged prices and trial", () => {
  assert.deepEqual(Object.keys(captured.billing).sort(), Object.keys(expected).sort());
  assert.deepEqual(Object.values(helpers.BILLING_PLANS).sort(), Object.keys(expected).sort());
  assert.equal(helpers.EARLY_BIRD_LIMIT, 100);
  for (const [name, [amount, interval]] of Object.entries(expected)) {
    assert.deepEqual(captured.billing[name], {
      trialDays: 7,
      lineItems: [{ amount, currencyCode: "USD", interval }],
    });
  }
});

for (const [name, [amount, interval]] of Object.entries(expected)) {
  test("Shopify library accepts plan: " + name, async () => {
    const session = setShop(DEV);
    const returnUrl = helpers.getBillingReturnUrl(DEV);
    const url = await api.billing.request({ session, plan: name, isTest: true, returnUrl });
    assert.equal(url, CONFIRMATION);
    assert.equal(mutations.length, 1);
    assert.equal(mutations[0].name, name);
    assert.equal(mutations[0].trialDays, 7);
    assert.equal(mutations[0].test, true);
    assert.equal(mutations[0].returnUrl, returnUrl);
    assert.deepEqual(mutations[0].lineItems, [{
      plan: { appRecurringPricingDetails: { interval, price: { amount, currencyCode: "USD" } } },
    }]);
  });
}

test("Shopify library rejects the old top-level recurring configuration", async () => {
  const session = setShop(DEV);
  const legacy = makeApi({
    "MaddOptions Pro": { amount: 9.99, currencyCode: "USD", interval: "EVERY_30_DAYS", trialDays: 7 },
  });
  await assert.rejects(
    legacy.billing.request({ session, plan: "MaddOptions Pro", isTest: true }),
    /Invalid billing configuration for plan MaddOptions Pro/,
  );
  assert.equal(mutations.length, 0);
});

const subscriptions = [
  ["pro", "false", "MaddOptions Pro"],
  ["unlimited", "false", "MaddOptions Unlimited"],
  ["unlimited", "true", "MaddOptions Unlimited Early Bird"],
];

for (const cycle of ["monthly", "annually"]) {
  test("pricing action requests the right plans and embedded return URL: " + cycle, async () => {
    process.env.NODE_ENV = "development";
    setShop(DEV);
    const toggled = await post({ intent: "setCycle", cycle });
    assert.deepEqual(toggled, { ok: true });
    process.env.NODE_ENV = "production";
    const loaded = await runAsShop(DEV, () => pricing.loader({
      request: new Request("https://app.example.com/app/pricing"),
    }));
    assert.equal(loaded.currentCycle, cycle);

    const countBefore = JSON.parse(
      (await db.appSetting.findUnique({
        where: { shop_key: { shop: "__global__", key: "pricing.unlimited_early_bird_count" } },
      }))?.valueJson || '{"count":0}',
    ).count;
    let i = 0;
    for (const [tier, earlyBird, base] of subscriptions) {
      const result = await post({ intent: "subscribe", tier, earlyBird, cycle: loaded.currentCycle });
      assertConfirmation(result);
      const name = cycle === "annually" ? base + " Annual" : base;
      const m = mutations[i++];
      assert.equal(m.name, name);
      assert.equal(m.test, true);
      assert.equal(m.trialDays, 7);
      assert.equal(m.lineItems[0].plan.appRecurringPricingDetails.price.amount, expected[name][0]);
      assert.equal(m.lineItems[0].plan.appRecurringPricingDetails.interval, expected[name][1]);
      assert.equal(
        m.returnUrl,
        "https://admin.shopify.com/store/billing-dev/apps/test-api-key/app/pricing",
      );
    }
    const reloaded = await runAsShop(DEV, () => pricing.loader({
      request: new Request("https://app.example.com/app/pricing"),
    }));
    assert.equal(reloaded.earlyBirdCount, countBefore + 1);
  });
}

test("production merchants get real charges for monthly and annual plans", async () => {
  setShop(LIVE);
  for (const cycle of ["monthly", "annually"]) {
    // Form fields cannot switch a real merchant to test billing.
    const result = await post({
      intent: "subscribe", tier: "pro", cycle, isTest: "true", returnUrl: "https://evil.example",
    });
    assertConfirmation(result);
  }
  assert.equal(mutations.length, 2);
  for (const m of mutations) {
    assert.equal(m.test, false);
    assert.equal(m.returnUrl, "https://admin.shopify.com/store/billing-live/apps/test-api-key/app/pricing");
  }
});

test("non-production servers use test charges", async () => {
  for (const env of ["development", "test"]) {
    process.env.NODE_ENV = env;
    setShop(LIVE);
    assert.equal(await helpers.getBillingIsTest(state.context.admin), true);
  }
});

test("subscription checks and cancellation recognize test charges only on dev stores", async () => {
  for (const shop of [DEV, LIVE]) {
    setShop(shop);
    state.subscriptions = [{
      id: "gid://shopify/AppSubscription/9",
      name: "MaddOptions Pro Annual",
      test: true,
      status: "ACTIVE",
      lineItems: [],
    }];
    const loaded = await runAsShop(shop, () => pricing.loader({
      request: new Request("https://app.example.com/app/pricing"),
    }));
    assert.equal(loaded.currentPlan, shop === DEV ? "pro" : "free");
    await post({ intent: "cancel" });
    const cancels = state.calls.filter((c) => c.type === "cancel");
    assert.equal(cancels.length, shop === DEV ? 1 : 0);
    for (const c of state.calls) assert.equal(c.options.isTest, shop === DEV);
  }
});

test("a failed store lookup creates no charge and uses no early-bird spot", async () => {
  setShop(DEV, { failLookup: true });
  const count = async () => JSON.stringify(
    (await db.appSetting.findMany({ where: { key: "pricing.unlimited_early_bird_count" } })).map((x) => x.valueJson),
  );
  const beforeCount = await count();
  const result = await post({ intent: "subscribe", tier: "unlimited", earlyBird: "true", cycle: "monthly" });
  assert.match(String(result?.message), /Could not determine/);
  assert.equal(mutations.length, 0);
  assert.equal(await count(), beforeCount);
});

test("return URL is built only from a valid shop domain", () => {
  assert.throws(() => helpers.getBillingReturnUrl("evil.example/path"));
  const route = fs.readFileSync(path.join(root, "app/routes/app.pricing.jsx"), "utf8");
  assert.ok(!route.includes("process.env.NODE_ENV"));
});
