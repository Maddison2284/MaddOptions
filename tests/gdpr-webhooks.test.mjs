import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const GLOBAL_SHOP = "__global__";
import { action as dataRequestAction } from "../app/routes/webhooks.customers.data_request.jsx";
import { action as customersRedactAction } from "../app/routes/webhooks.customers.redact.jsx";
import { action as shopRedactAction } from "../app/routes/webhooks.shop.redact.jsx";

const SHOP_A = "gdpr-alpha.myshopify.com";
const SHOP_B = "gdpr-beta.myshopify.com";

function webhookReq(uri, shop) {
  const headers = { "content-type": "application/json" };
  if (shop) headers["x-test-shop"] = shop;
  return new Request(`http://localhost${uri}`, {
    method: "POST",
    headers,
    body: JSON.stringify({ shop_domain: shop || "", customer: { id: 123456 } }),
  });
}

test("shopify.app.toml declares all three GDPR compliance webhooks with matching route files", () => {
  const toml = fs.readFileSync(path.resolve("shopify.app.toml"), "utf8");
  const expected = [
    ["customers/data_request", "/webhooks/customers/data_request", "app/routes/webhooks.customers.data_request.jsx"],
    ["customers/redact", "/webhooks/customers/redact", "app/routes/webhooks.customers.redact.jsx"],
    ["shop/redact", "/webhooks/shop/redact", "app/routes/webhooks.shop.redact.jsx"],
  ];
  for (const [topic, uri, routeFile] of expected) {
    assert.match(toml, new RegExp(`compliance_topics\\s*=\\s*\\[\\s*"${topic}"\\s*\\]`));
    assert.match(toml, new RegExp(`uri\\s*=\\s*"${uri}"`));
    assert.ok(fs.existsSync(path.resolve(routeFile)), `Missing route file ${routeFile}`);
  }
});

test("GDPR webhooks reject unauthenticated requests with 401", async () => {
  for (const [fn, uri] of [
    [dataRequestAction, "/webhooks/customers/data_request"],
    [customersRedactAction, "/webhooks/customers/redact"],
    [shopRedactAction, "/webhooks/shop/redact"],
  ]) {
    let caught = null;
    try {
      await fn({ request: webhookReq(uri, null) });
    } catch (err) {
      caught = err;
    }
    assert.ok(caught instanceof Response, `Expected 401 Response for ${uri}`);
    assert.equal(caught.status, 401);
  }
});

test("customers/data_request returns 200 with empty customer_data", async () => {
  const res = await dataRequestAction({
    request: webhookReq("/webhooks/customers/data_request", SHOP_A),
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.deepEqual(body.customer_data, []);
});

test("customers/redact returns 200 success", async () => {
  const res = await customersRedactAction({
    request: webhookReq("/webhooks/customers/redact", SHOP_A),
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
});

test("shop/redact deletes only the redacted shop's data and preserves other shops, global settings, and legacy rows", async () => {
  // Seed Shop A, Shop B, global setting, and legacy (shop = null) row
  const setA = await prisma.optionSet.create({
    data: {
      shop: SHOP_A,
      name: "Shop A Set",
      fields: {
        create: {
          label: "Engraving",
          type: "text",
          choices: { create: { label: "Gold", value: "gold" } },
        },
      },
    },
  });
  await prisma.productOptionSet.create({
    data: { shop: SHOP_A, shopifyProductId: "111", optionSetId: setA.id },
  });
  await prisma.sizeChart.create({ data: { shop: SHOP_A, title: "Shop A Chart" } });
  await prisma.appSetting.upsert({
    where: { shop_key: { shop: SHOP_A, key: "theme" } },
    update: { valueJson: "{}" },
    create: { shop: SHOP_A, key: "theme", valueJson: "{}" },
  });
  await prisma.translationLocale.upsert({
    where: { shop_code: { shop: SHOP_A, code: "en" } },
    update: { label: "English" },
    create: {
      shop: SHOP_A,
      code: "en",
      label: "English",
      entries: { create: { namespace: "ui", key: "add", value: "Add" } },
    },
  });
  await prisma.session.upsert({
    where: { id: "offline_" + SHOP_A },
    update: { accessToken: "tok_a" },
    create: { id: "offline_" + SHOP_A, shop: SHOP_A, state: "ok", accessToken: "tok_a" },
  });

  const setB = await prisma.optionSet.create({
    data: { shop: SHOP_B, name: "Shop B Set" },
  });
  await prisma.appSetting.upsert({
    where: { shop_key: { shop: SHOP_B, key: "theme" } },
    update: { valueJson: "{}" },
    create: { shop: SHOP_B, key: "theme", valueJson: "{}" },
  });
  await prisma.appSetting.upsert({
    where: { shop_key: { shop: GLOBAL_SHOP, key: "gdpr_test_global" } },
    update: { valueJson: "true" },
    create: { shop: GLOBAL_SHOP, key: "gdpr_test_global", valueJson: "true" },
  });
  const legacySet = await prisma.optionSet.create({
    data: { shop: null, name: "Legacy Set" },
  });

  const res = await shopRedactAction({
    request: webhookReq("/webhooks/shop/redact", SHOP_A),
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);

  // Shop A data must be completely gone
  assert.equal(await prisma.optionSet.count({ where: { shop: SHOP_A } }), 0);
  assert.equal(await prisma.productOptionSet.count({ where: { shop: SHOP_A } }), 0);
  assert.equal(await prisma.sizeChart.count({ where: { shop: SHOP_A } }), 0);
  assert.equal(await prisma.appSetting.count({ where: { shop: SHOP_A } }), 0);
  assert.equal(await prisma.translationLocale.count({ where: { shop: SHOP_A } }), 0);
  assert.equal(await prisma.session.count({ where: { shop: SHOP_A } }), 0);

  // Shop B, global setting, and legacy row must remain untouched
  assert.ok(await prisma.optionSet.findUnique({ where: { id: setB.id } }));
  assert.equal(await prisma.appSetting.count({ where: { shop: SHOP_B, key: "theme" } }), 1);
  assert.equal(await prisma.appSetting.count({ where: { shop: GLOBAL_SHOP, key: "gdpr_test_global" } }), 1);
  assert.ok(await prisma.optionSet.findUnique({ where: { id: legacySet.id } }));

  // Clean up test rows
  await prisma.optionSet.deleteMany({ where: { id: { in: [setB.id, legacySet.id] } } });
  await prisma.appSetting.deleteMany({ where: { shop: SHOP_B, key: "theme" } });
  await prisma.appSetting.deleteMany({ where: { shop: GLOBAL_SHOP, key: "gdpr_test_global" } });
});

test.after(async () => { await prisma.$disconnect(); });
