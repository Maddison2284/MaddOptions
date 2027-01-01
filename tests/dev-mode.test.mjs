// Dev-preview detection. `shopify app dev` runs with NODE_ENV=development, so
// embedded admin requests must not be mistaken for the standalone preview.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isDevMode, requireAdmin } from "../app/auth.server.js";
import { getCurrentShop, runWithShopContext } from "../app/shop-context.server.js";

process.env.NODE_ENV = "development";
const SHOP = "maddisonempiredev.myshopify.com";
const req = (path, headers = {}) => new Request("http://localhost" + path, { headers });

test("standalone local preview (no Shopify context) is dev mode", () => {
  assert.equal(isDevMode(req("/app/assignments", { "sec-fetch-dest": "document" })), true);
  assert.equal(isDevMode(req("/api/product-search?q=snowboard")), true);
});

test("embedded document request with shop is not dev mode", () => {
  assert.equal(isDevMode(req(`/app/assignments?shop=${SHOP}&host=abc&embedded=1`, { "sec-fetch-dest": "iframe" })), false);
});

test("embedded fetcher request with session token and no shop param is not dev mode", () => {
  assert.equal(isDevMode(req("/api/product-search?q=Snowboard&type=product&_routes=routes%2Fapi.product-search", {
    authorization: "Bearer session.token.value",
    "sec-fetch-dest": "empty",
  })), false);
  assert.equal(isDevMode(req("/app/assignments.data", { authorization: "Bearer session.token.value" })), false);
});

test("embedded document navigation inside the admin iframe without shop param is not dev mode", () => {
  assert.equal(isDevMode(req("/app/assignments", { "sec-fetch-dest": "iframe" })), false);
});

test("id_token or host params mark a Shopify request", () => {
  assert.equal(isDevMode(req("/app?id_token=x")), false);
  assert.equal(isDevMode(req("/app?host=abc")), false);
});

test("never dev mode outside development", () => {
  const prev = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    assert.equal(isDevMode(req("/app/assignments")), false);
  } finally {
    process.env.NODE_ENV = prev;
  }
});

test("embedded fetcher authenticates the real shop instead of dev-preview", async () => {
  await runWithShopContext(async () => {
    const { session, devMode } = await requireAdmin(req("/api/product-search?q=Snowboard", {
      authorization: "Bearer session.token.value",
      "x-test-shop": SHOP,
    }));
    assert.equal(devMode, false);
    assert.equal(session.shop, SHOP);
    assert.equal(getCurrentShop(), SHOP);
  });
});

test("standalone preview still uses the dev-preview shop", async () => {
  await runWithShopContext(async () => {
    const { session, devMode } = await requireAdmin(req("/app/option-sets", { "sec-fetch-dest": "document" }));
    assert.equal(devMode, true);
    assert.equal(session.shop, "dev-preview.myshopify.com");
    assert.equal(getCurrentShop(), "dev-preview.myshopify.com");
  });
});
