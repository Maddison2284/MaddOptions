/* global process */
import { test, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { PrismaClient } from "@prisma/client";
import prisma from "../app/db.server.js";
import { authenticate } from "../app/shopify.server.js";
import { loader } from "../app/routes/apps.maddoptions.jsx";
import { runWithShopContext, setCurrentShop } from "../app/shop-context.server.js";

const db = new PrismaClient();
const A = "fallback-a.myshopify.com";
const B = "fallback-b.myshopify.com";
const SECRET = "test-only-app-proxy-secret";
const originalAuth = authenticate.public.appProxy;
const originalError = console.error;
const originalSecret = process.env.SHOPIFY_API_SECRET;
let sets = {};
let logs = [];

const lib = path.resolve("node_modules/@shopify/shopify-app-react-router/dist/esm/server/authenticate/public/appProxy/authenticate.mjs");
const hmacLib = path.resolve("node_modules/@shopify/shopify-app-react-router/node_modules/@shopify/shopify-api/dist/esm/lib/utils/hmac-validator.mjs");

function sign(params, extra = {}) {
  const query = {
    shop: A,
    source: "manual_option_set_id",
    option_set_id: String(sets[A]?.id || 1),
    timestamp: String(Math.trunc(Date.now() / 1000)),
    ...params,
  };
  const message = Object.entries({ ...query, ...extra })
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => k + "=" + v).join("");
  const signature = createHmac("sha256", SECRET).update(message).digest("hex");
  return new URLSearchParams({ ...query, signature });
}

const call = (params) => runWithShopContext(() => loader({
  request: new Request("http://localhost/apps/maddoptions?" + params.toString()),
}));

async function cleanup() {
  await db.productOptionSet.deleteMany({ where: { shop: { in: [A, B] } } });
  await db.optionSet.deleteMany({ where: { shop: { in: [A, B] } } });
}

before(async () => {
  process.env.SHOPIFY_API_SECRET = SECRET;
  await cleanup();
  for (const shop of [A, B]) {
    sets[shop] = await db.optionSet.create({
      data: {
        shop,
        name: shop === A ? "Fallback A" : "Fallback B",
        fields: {
          create: [{
            label: "Add-on",
            type: "dropdown",
            configJson: JSON.stringify({ linkedVariantId: "gid://shopify/ProductVariant/30" }),
            choices: {
              create: [
                { label: "Wrap", value: "wrap", linkedVariantId: "gid://shopify/ProductVariant/10", sortOrder: 0 },
                { label: "Free", value: "free", sortOrder: 1 },
              ],
            },
          }],
        },
      },
    });
    await db.productOptionSet.create({ data: { shop, shopifyProductId: "12345", optionSetId: sets[shop].id } });
  }
});

beforeEach(() => {
  logs = [];
  console.error = (...args) => logs.push(args);
});

afterEach(() => {
  authenticate.public.appProxy = originalAuth;
  console.error = originalError;
});

after(async () => {
  authenticate.public.appProxy = originalAuth;
  console.error = originalError;
  if (originalSecret === undefined) delete process.env.SHOPIFY_API_SECRET;
  else process.env.SHOPIFY_API_SECRET = originalSecret;
  await cleanup();
  await db.$disconnect();
  await prisma.$disconnect();
});

function failAuth(error) {
  authenticate.public.appProxy = async () => { throw error; };
}

const serverError = () => new Response(undefined, { status: 500, statusText: "Internal Server Error" });

test("signed 5xx authentication failure returns only that shop's options with linked add-ons unavailable", async () => {
  failAuth(serverError());
  for (const shop of [A, B]) {
    const cases = [
      { shop, source: "manual_option_set_id", option_set_id: String(sets[shop].id) },
      { shop, source: "manual_option_set_handle", option_set_handle: shop === A ? "fallback-a" : "fallback-b" },
      { shop, source: "auto_product_assignment", product_id: "12345" },
    ];
    for (const params of cases) {
      const res = await call(sign(params));
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.ok, true);
      assert.equal(body.degraded, true);
      assert.equal(body.optionSet.id, sets[shop].id);
      const field = body.optionSet.fields[0];
      assert.deepEqual(field.linkedVariant, { id: "30", resolved: true, available: false });
      assert.deepEqual(field.choices[0].linkedVariant, { id: "10", resolved: true, available: false });
      assert.equal(field.choices[0].price, 0);
      assert.equal(field.choices[1].linkedVariant, null);
      assert.equal(body.upload, null);
    }
  }
  assert.ok(logs.some(([msg, meta]) => msg.includes("Authentication failed with server error") && meta.shop === A && meta.status === 500));

  const other = await call(sign({ shop: A, option_set_id: String(sets[B].id) }));
  assert.equal((await other.json()).optionSet, null);
});

test("fallback never returns data for missing, invalid, tampered, or expired signatures", async () => {
  failAuth(serverError());
  const unsigned = sign({});
  unsigned.delete("signature");
  const invalid = sign({});
  invalid.set("signature", "0".repeat(64));
  const tampered = sign({});
  tampered.set("shop", B);
  const expired = sign({ timestamp: String(Math.trunc(Date.now() / 1000) - 3600) });
  const duplicate = sign({});
  duplicate.append("shop", B);
  const global = sign({ shop: "__global__" });

  for (const params of [unsigned, invalid, tampered, expired, duplicate, global]) {
    const res = await call(params);
    assert.equal(res.status, 401);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(body.optionSet, null);
  }

  process.env.SHOPIFY_API_SECRET = "";
  try {
    const res = await call(sign({}));
    assert.equal(res.status, 401);
  } finally {
    process.env.SHOPIFY_API_SECRET = SECRET;
  }
});

test("client authentication errors and other authentication exceptions are logged without fallback", async () => {
  for (const status of [400, 401]) {
    failAuth(new Response(undefined, { status }));
    const res = await call(sign({}));
    assert.equal(res.status, status);
    assert.equal((await res.json()).optionSet, null);
    assert.ok(logs.some(([, meta, error]) => meta?.shop === A && meta?.status === status && error?.status === status));
  }
  const failure = new Error("session storage failed");
  failAuth(failure);
  const res = await call(sign({}));
  assert.equal(res.status, 500);
  assert.ok(logs.some(([, meta, error]) => meta?.shop === A && error === failure));
});

test("loader logs database errors with the shop", async () => {
  // Prisma rejects a non-integer option set id; the resulting error must be logged.
  const res = await call(sign({ option_set_id: "not-a-number" }));
  assert.equal(res.status, 500);
  assert.equal((await res.json()).optionSet, null);
  assert.ok(logs.some(([, meta, error]) => meta?.shop === A && meta?.status === 500 && error instanceof Error));
});

test("fallback is compatible with Shopify's own app proxy HMAC verification", async () => {
  const adapter = path.resolve("node_modules/@shopify/shopify-app-react-router/node_modules/@shopify/shopify-api/dist/esm/adapters/node/index.mjs");
  await import(pathToFileURL(adapter).href);
  const { authenticateAppProxyFactory } = await import(pathToFileURL(lib).href);
  const { validateHmac } = await import(pathToFileURL(hmacLib).href);
  const logger = { info() {}, debug() {}, warn() {}, error() {} };
  const real = authenticateAppProxyFactory({
    logger,
    api: {
      utils: { validateHmac: validateHmac({ apiSecretKey: SECRET }) },
      session: { getOfflineId: (shop) => "offline_" + shop },
    },
    config: {
      sessionStorage: {
        loadSession: async () => { throw serverError(); },
      },
    },
  });
  authenticate.public.appProxy = async (request) => {
    const result = await real(request);
    setCurrentShop(new URL(request.url).searchParams.get("shop"));
    return result;
  };

  const normal = sign({});
  normal.append("index", "");
  assert.equal((await call(normal)).status, 200);

  const framework = sign({}, { _data: "routes/apps.maddoptions" });
  const frameworkRes = await call(framework);
  assert.equal(frameworkRes.status, 200);
  assert.equal((await frameworkRes.json()).degraded, true);

  const bad = sign({});
  bad.set("signature", "f".repeat(64));
  const badRes = await call(bad);
  assert.equal(badRes.status, 400);
  assert.equal((await badRes.json()).optionSet, null);
});
