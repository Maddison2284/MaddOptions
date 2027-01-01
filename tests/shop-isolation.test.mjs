// Two-shop isolation tests. Run with: npm test
// Needs DATABASE_URL pointing at a disposable Postgres database with the schema migrated.
// Authentication is stubbed (tests/mocks/shopify.server.js): the shop comes from the
// x-test-shop request header for admin/webhook calls and from ?shop= for the app proxy.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import prisma from "../app/db.server.js";
import { runAsShop, runWithShopContext } from "../app/shop-context.server.js";
import { deleteShopData } from "../app/shop-data.server.js";

import * as dashboard from "../app/routes/app._index.jsx";
import * as assignments from "../app/routes/app.assignments.jsx";
import * as sizeCharts from "../app/routes/app.size-charts.jsx";
import * as settings from "../app/routes/app.settings.jsx";
import * as setup from "../app/routes/app.setup.jsx";
import * as templates from "../app/routes/app.templates.jsx";
import * as importExport from "../app/routes/app.import-export.jsx";
import * as translations from "../app/routes/app.translations.jsx";
import * as variantOptions from "../app/routes/app.variant-options.jsx";
import * as storefront from "../app/routes/apps.maddoptions.jsx";
import * as shopRedact from "../app/routes/webhooks.shop.redact.jsx";
import * as uninstalled from "../app/routes/webhooks.app.uninstalled.jsx";

const A = "shop-a.myshopify.com";
const B = "shop-b.myshopify.com";
const raw = new PrismaClient();

function form(fields) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, String(v));
  return fd;
}
const post = (shop, path, fields) =>
  new Request("http://localhost" + path, { method: "POST", body: form(fields), headers: { "x-test-shop": shop } });
const get = (shop, path) => new Request("http://localhost" + path, { headers: { "x-test-shop": shop } });
const hook = (shop, path) => new Request("http://localhost" + path, { method: "POST", headers: { "x-test-shop": shop } });
const proxy = (shop, qs) => new Request("http://localhost/apps/maddoptions?shop=" + shop + "&" + qs);

async function reset() {
  await raw.optionChoice.deleteMany();
  await raw.optionField.deleteMany();
  await raw.productOptionSet.deleteMany();
  await raw.optionSet.deleteMany();
  await raw.sizeChart.deleteMany();
  await raw.appSetting.deleteMany();
  await raw.translationEntry.deleteMany();
  await raw.translationLocale.deleteMany();
  await raw.session.deleteMany();
}

async function seedShop(shop, tag) {
  return runAsShop(shop, async () => {
    const set = await prisma.optionSet.create({
      data: {
        name: tag + " set",
        fields: {
          create: [
            {
              label: "Color",
              type: "color",
              choices: { create: [{ label: tag + " red", value: "red", linkedVariantId: "gid://shopify/ProductVariant/1" }] },
            },
          ],
        },
      },
      include: { fields: { include: { choices: true } } },
    });
    const assignment = await prisma.productOptionSet.create({
      data: { shopifyProductId: "555", optionSetId: set.id },
    });
    const chart = await prisma.sizeChart.create({ data: { title: tag + " chart" } });
    await prisma.appSetting.create({ data: { key: "settings.theme", valueJson: JSON.stringify({ accentColor: tag }) } });
    const locale = await prisma.translationLocale.create({ data: { code: "fr", label: tag + " French" } });
    await raw.session.create({ data: { id: "offline_" + shop, shop, state: "", isOnline: false, accessToken: "x" } });
    return { set, assignment, chart, locale, field: set.fields[0], choice: set.fields[0].choices[0] };
  });
}

let a, b;
beforeEach(async () => {
  await reset();
  a = await seedShop(A, "A");
  b = await seedShop(B, "B");
});

test("reads are scoped: each shop only sees its own rows", async () => {
  await runAsShop(A, async () => {
    assert.deepEqual((await prisma.optionSet.findMany()).map((s) => s.name), ["A set"]);
    assert.deepEqual((await prisma.sizeChart.findMany()).map((s) => s.title), ["A chart"]);
    assert.equal(await prisma.optionSet.findUnique({ where: { id: b.set.id } }), null);
    assert.equal((await prisma.productOptionSet.findFirst({ where: { shopifyProductId: "555" } })).id, a.assignment.id);
    assert.deepEqual((await prisma.optionField.findMany()).map((f) => f.id), [a.field.id]);
    assert.deepEqual((await prisma.optionChoice.findMany()).map((c) => c.label), ["A red"]);
    assert.deepEqual((await prisma.translationLocale.findMany()).map((l) => l.label), ["A French"]);
    assert.equal(await prisma.optionSet.count(), 1);
  });
});

test("writes are scoped: shop A cannot update or delete shop B rows by id", async () => {
  await runAsShop(A, async () => {
    await assert.rejects(prisma.optionSet.update({ where: { id: b.set.id }, data: { name: "hacked" } }), { code: "P2025" });
    await assert.rejects(prisma.optionSet.delete({ where: { id: b.set.id } }), { code: "P2025" });
    await assert.rejects(prisma.sizeChart.update({ where: { id: b.chart.id }, data: { title: "hacked" } }), { code: "P2025" });
    await assert.rejects(prisma.sizeChart.delete({ where: { id: b.chart.id } }), { code: "P2025" });
    await assert.rejects(prisma.productOptionSet.delete({ where: { id: b.assignment.id } }), { code: "P2025" });
    await assert.rejects(prisma.translationLocale.update({ where: { id: b.locale.id }, data: { label: "hacked" } }), { code: "P2025" });
    assert.equal((await prisma.optionSet.deleteMany({ where: { id: b.set.id } })).count, 0);
    assert.equal((await prisma.sizeChart.updateMany({ where: { id: b.chart.id }, data: { title: "hacked" } })).count, 0);
    await assert.rejects(prisma.productOptionSet.update({ where: { id: a.assignment.id }, data: { optionSetId: b.set.id } }));
    await assert.rejects(prisma.productOptionSet.create({ data: { shopifyProductId: "777", optionSetId: b.set.id } }));
    await prisma.optionSet.update({ where: { id: a.set.id }, data: { shop: B, name: "A renamed" } });
  });
  assert.equal((await raw.optionSet.findUnique({ where: { id: b.set.id } })).name, "B set");
  assert.equal((await raw.optionSet.findUnique({ where: { id: a.set.id } })).shop, A);
  assert.equal((await raw.sizeChart.findUnique({ where: { id: b.chart.id } })).title, "B chart");
});

test("same product id can be assigned independently in two shops; settings are per shop", async () => {
  await runAsShop(B, async () => {
    await prisma.productOptionSet.upsert({
      where: { shopifyProductId: "555" },
      update: { displayTitle: "B title" },
      create: { shopifyProductId: "555", optionSetId: b.set.id },
    });
    await prisma.appSetting.upsert({
      where: { key: "settings.theme" },
      update: { valueJson: '{"accentColor":"B2"}' },
      create: { key: "settings.theme", valueJson: "{}" },
    });
  });
  const aAssign = await raw.productOptionSet.findUnique({ where: { id: a.assignment.id } });
  assert.equal(aAssign.displayTitle, null);
  assert.equal(aAssign.optionSetId, a.set.id);
  const aTheme = await raw.appSetting.findFirst({ where: { shop: A, key: "settings.theme" } });
  assert.equal(JSON.parse(aTheme.valueJson).accentColor, "A");
  const bTheme = await raw.appSetting.findFirst({ where: { shop: B, key: "settings.theme" } });
  assert.equal(JSON.parse(bTheme.valueJson).accentColor, "B2");
  assert.equal(await raw.productOptionSet.count({ where: { shopifyProductId: "555" } }), 2);
});

test("no shop context => store-owned queries are refused", async () => {
  await runWithShopContext(async () => {
    await assert.rejects(prisma.optionSet.findMany(), { name: "MissingShopContextError" });
    await assert.rejects(prisma.sizeChart.deleteMany({}), { name: "MissingShopContextError" });
  });
});

test("dashboard, assignments, size charts, settings, setup, variant options only show own data", async () => {
  const d = await dashboard.loader({ request: get(A, "/app") });
  assert.equal(d.optionSetCount, 1);
  assert.deepEqual(d.recentSets.map((s) => s.name), ["A set"]);
  const as = await assignments.loader({ request: get(A, "/app/assignments") });
  assert.deepEqual(as.optionSets.map((s) => s.name), ["A set"]);
  assert.equal(as.assignments.length, 1);
  const sc = await sizeCharts.loader({ request: get(A, "/app/size-charts") });
  assert.deepEqual(sc.charts.map((c) => c.title), ["A chart"]);
  const st = await settings.loader({ request: get(A, "/app/settings") });
  assert.equal(st.settings.theme.accentColor, "A");
  const su = await setup.loader({ request: get(A, "/app/setup") });
  assert.equal(su.optionSetCount, 1);
  const vo = await variantOptions.loader({ request: get(A, "/app/variant-options") });
  assert.deepEqual(vo.linkedFields.map((f) => f.optionSet.name), ["A set"]);

  const dB = await dashboard.loader({ request: get(B, "/app") });
  assert.deepEqual(dB.recentSets.map((s) => s.name), ["B set"]);
});

test("admin actions cannot modify the other shop's rows", async () => {
  await sizeCharts.action({ request: post(A, "/app/size-charts", { intent: "delete", id: b.chart.id }) }).catch(() => {});
  await sizeCharts.action({ request: post(A, "/app/size-charts", { intent: "save", id: b.chart.id, title: "hacked" }) }).catch(() => {});
  await assignments.action({ request: post(A, "/app/assignments", { intent: "delete", assignmentId: b.assignment.id }) }).catch(() => {});
  await assignments.action({ request: post(A, "/app/assignments", { intent: "create", optionSetId: b.set.id, shopifyProductId: "555" }) });

  assert.equal((await raw.sizeChart.findUnique({ where: { id: b.chart.id } })).title, "B chart");
  assert.ok(await raw.productOptionSet.findUnique({ where: { id: b.assignment.id } }));
  const aAssign = await raw.productOptionSet.findUnique({ where: { id: a.assignment.id } });
  assert.equal(aAssign.optionSetId, a.set.id);
});

test("templates and export only touch the acting shop", async () => {
  const r = await templates.action({ request: post(A, "/app/templates", { templateId: "gift-box" }) });
  assert.equal(r.ok, true);
  const created = await raw.optionSet.findUnique({ where: { id: r.optionSetId } });
  assert.equal(created.shop, A);
  const res = await importExport.action({ request: post(A, "/app/import-export", { intent: "export" }) });
  const payload = await res.json();
  assert.ok(payload.optionSets.every((s) => !s.name.startsWith("B")));
  assert.ok(payload.optionSets.some((s) => s.name === "A set"));
});

test("translations are per shop", async () => {
  const t = await translations.loader({ request: get(B, "/app/translations") });
  assert.deepEqual(t.locales.map((l) => l.label), ["B French"]);
  await translations.action({ request: post(B, "/app/translations", { intent: "addLocale", code: "de", label: "German" }) });
  const de = await raw.translationLocale.findMany({ where: { code: "de" } });
  assert.deepEqual(de.map((l) => l.shop), [B]);
});

test("storefront proxy returns only the requesting shop's option set and size chart", async () => {
  for (const [shop, tag] of [[A, "A"], [B, "B"]]) {
    const res = await storefront.loader({ request: proxy(shop, "product_id=555&source=auto_product_assignment") });
    const data = await res.json();
    assert.equal(data.optionSet?.name, tag + " set");
    assert.equal(data.sizeChart?.title, tag + " chart");
    assert.equal(data.theme.accentColor, tag);
  }
  const res = await storefront.loader({ request: proxy(B, "source=manual_option_set_id&option_set_id=" + a.set.id) });
  const data = await res.json();
  assert.equal(data.optionSet, null);
});

test("shop/redact deletes only that shop's data", async () => {
  const res = await shopRedact.action({ request: hook(A, "/webhooks/shop/redact") });
  assert.equal(res.status, 200);
  assert.equal(await raw.optionSet.count({ where: { shop: A } }), 0);
  assert.equal(await raw.sizeChart.count({ where: { shop: A } }), 0);
  assert.equal(await raw.productOptionSet.count({ where: { shop: A } }), 0);
  assert.equal(await raw.appSetting.count({ where: { shop: A } }), 0);
  assert.equal(await raw.translationLocale.count({ where: { shop: A } }), 0);
  assert.equal(await raw.session.count({ where: { shop: A } }), 0);
  assert.equal(await raw.optionSet.count({ where: { shop: B } }), 1);
  assert.equal(await raw.optionField.count(), 1);
  assert.equal(await raw.optionChoice.count(), 1);
  assert.equal(await raw.sizeChart.count({ where: { shop: B } }), 1);
  assert.equal(await raw.productOptionSet.count({ where: { shop: B } }), 1);
  assert.equal(await raw.appSetting.count({ where: { shop: B } }), 1);
  assert.equal(await raw.translationLocale.count({ where: { shop: B } }), 1);
  assert.equal(await raw.session.count({ where: { shop: B } }), 1);
});

test("uninstall removes only that shop's sessions and keeps both shops' app data", async () => {
  await uninstalled.action({ request: hook(A, "/webhooks/app/uninstalled") });
  assert.equal(await raw.session.count({ where: { shop: A } }), 0);
  assert.equal(await raw.session.count({ where: { shop: B } }), 1);
  assert.equal(await raw.optionSet.count({ where: { shop: A } }), 1);
  assert.equal(await raw.optionSet.count({ where: { shop: B } }), 1);
  assert.equal(await raw.sizeChart.count({ where: { shop: B } }), 1);
});

test("deleteShopData leaves legacy unattributed rows alone", async () => {
  await raw.optionSet.create({ data: { name: "legacy", shop: null } });
  await deleteShopData(A);
  assert.equal(await raw.optionSet.count({ where: { name: "legacy" } }), 1);
  assert.equal(await raw.optionSet.count({ where: { shop: B } }), 1);
});
