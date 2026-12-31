// Add-on pricing tests (Option B: only merchant-linked variants charge extra).
// Run with: node tests/build.mjs && node --test tests/.build/addon-pricing.test.mjs
// Needs DATABASE_URL pointing at a disposable Postgres database with the schema pushed.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { PrismaClient } from "@prisma/client";
import { runAsShop } from "../app/shop-context.server.js";
import {
  applyLinkedVariantPricing,
  collectLinkedVariantIds,
  fetchLinkedVariants,
  numericVariantId,
} from "../app/utils/linked-variant-pricing.server.js";
import * as proxy from "../app/routes/apps.maddoptions.jsx";

// Load the storefront helper exactly as the theme block does (browser global).
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync("extensions/madd-options/assets/madd-options-cart.js", "utf8"), sandbox);
const cart = sandbox.window.MaddOptionsCart;

const plain = (v) => JSON.parse(JSON.stringify(v));

test("numeric ids are read from GIDs and plain ids", () => {
  assert.equal(numericVariantId("gid://shopify/ProductVariant/123"), "123");
  assert.equal(numericVariantId("456"), "456");
  assert.equal(numericVariantId(""), "");
  assert.equal(cart.numericVariantId("gid://shopify/ProductVariant/789"), "789");
});

test("cart payload without linked add-ons keeps the single-item shape and properties", () => {
  const payload = plain(cart.buildCartPayload({ id: "111", quantity: 2, properties: { Engraving: "Hi" } }, []));
  assert.deepEqual(payload, { id: "111", quantity: 2, properties: { Engraving: "Hi" } });
});

test("cart payload with linked add-ons uses items[], matches quantity, shares _mo_group", () => {
  const payload = plain(
    cart.buildCartPayload(
      { id: "gid://shopify/ProductVariant/111", quantity: "3", properties: { Size: "L" }, selling_plan: "55" },
      [
        { id: "gid://shopify/ProductVariant/222", label: "Gift wrap" },
        { id: "333", label: "Engraving" },
        { id: "222", label: "Gift wrap" },
      ],
      "mo-test",
    ),
  );
  assert.equal(payload._mo_group, "mo-test");
  assert.equal(payload.items.length, 3);
  assert.deepEqual(payload.items[0], {
    id: "111",
    quantity: 3,
    properties: { Size: "L", _mo_group: "mo-test" },
    selling_plan: "55",
  });
  assert.deepEqual(payload.items[1], {
    id: "222",
    quantity: 3,
    properties: { _mo_group: "mo-test", _mo_addon_for: "Gift wrap" },
  });
  assert.equal(payload.items[2].id, "333");
  assert.equal(payload.items[2].quantity, 3);
  assert.equal(payload.items[2].properties._mo_group, "mo-test");
});

test("theme add-to-cart bodies are parsed (JSON, urlencoded)", () => {
  const json = plain(cart.parseAddBody(JSON.stringify({ id: 111, quantity: 2, properties: { A: "b" } })));
  assert.equal(json.id, "111");
  assert.equal(json.quantity, 2);
  assert.deepEqual(json.properties, { A: "b" });
  const form = plain(cart.parseAddBody("id=222&quantity=4&properties%5BColor%5D=Red&selling_plan=9"));
  assert.equal(form.id, "222");
  assert.equal(form.quantity, "4");
  assert.equal(form.properties.Color, "Red");
  assert.equal(form.selling_plan, "9");
});

test("rollback removes new lines and restores grown lines", () => {
  const before = { items: [{ key: "a", quantity: 1 }, { key: "b", quantity: 2 }] };
  const after = { items: [{ key: "a", quantity: 3 }, { key: "b", quantity: 2 }, { key: "c", quantity: 1 }] };
  assert.deepEqual(plain(cart.rollbackChanges(before, after)), [
    { id: "a", quantity: 1 },
    { id: "c", quantity: 0 },
  ]);
});

test("incomplete multi-item add responses are detected", () => {
  const payload = cart.buildCartPayload({ id: "1", quantity: 2 }, [{ id: "2" }], "g");
  assert.equal(cart.addResponseComplete(payload, { items: [{ variant_id: 1, quantity: 2 }, { variant_id: 2, quantity: 2 }] }), true);
  assert.equal(cart.addResponseComplete(payload, { items: [{ variant_id: 1, quantity: 2 }] }), false);
  assert.equal(cart.addResponseComplete(payload, { items: [{ variant_id: 1, quantity: 2 }, { variant_id: 2, quantity: 1 }] }), false);
});

test("storefront prices come only from resolved linked variants", () => {
  assert.equal(cart.choiceAddonPrice({ price: 9, linkedVariantId: "" }), 0);
  assert.equal(cart.choiceAddonPrice({ linkedVariantId: "5", linkedVariant: { price: "4.50" } }), 4.5);
  assert.equal(cart.choiceAddonPrice({ linkedVariantId: "5", linkedVariant: { missing: true } }), 0);
  assert.equal(cart.fieldAddonPrice({ flatPrice: 7, config: {} }), 0);
  assert.equal(cart.fieldAddonPrice({ config: { linkedVariantId: "8" }, linkedVariant: { price: "2.00" } }), 2);
});

test("proxy pricing replaces typed prices with linked variant prices", () => {
  const set = {
    fields: [
      {
        flatPrice: 7,
        priceMode: "fixed",
        config: { linkedVariantId: "gid://shopify/ProductVariant/30" },
        choices: [
          { price: 5, priceMode: "fixed", linkedVariantId: "" },
          { price: 1, priceMode: "fixed", linkedVariantId: "gid://shopify/ProductVariant/10" },
          { price: 3, priceMode: "fixed", linkedVariantId: "20" },
        ],
      },
    ],
  };
  assert.deepEqual(collectLinkedVariantIds({
    fields: [{ configJson: JSON.stringify({ linkedVariantId: "gid://shopify/ProductVariant/30" }), choices: set.fields[0].choices }],
  }).sort(), ["gid://shopify/ProductVariant/10", "gid://shopify/ProductVariant/20", "gid://shopify/ProductVariant/30"]);

  applyLinkedVariantPricing(set, {
    10: { id: "10", title: "Wrap - Gold", price: "4.25", available: true },
    30: { id: "30", title: "Engraving", price: "12.00", available: false },
  });
  const f = set.fields[0];
  assert.equal(f.choices[0].price, 0, "unlinked typed price is not shown");
  assert.equal(f.choices[1].price, 4.25, "linked choice shows the variant price");
  assert.equal(f.choices[2].price, 0, "deleted linked variant shows no price");
  assert.equal(f.choices[2].linkedVariant.missing, true);
  assert.equal(f.flatPrice, 12);
  assert.equal(f.linkedVariant.available, false);
  assert.equal(set.pricingMode, "linked_variants");

  const unresolved = { fields: [{ flatPrice: 7, config: {}, choices: [{ price: 5, linkedVariantId: "10" }] }] };
  applyLinkedVariantPricing(unresolved, null);
  assert.equal(unresolved.fields[0].choices[0].price, 0);
  assert.equal(unresolved.fields[0].choices[0].linkedVariant.resolved, false);
});

test("fetchLinkedVariants maps found, deleted, and failed lookups", async () => {
  const admin = {
    graphql: async () => ({
      json: async () => ({
        data: { nodes: [{ id: "gid://shopify/ProductVariant/10", title: "Gold", displayName: "Wrap - Gold", price: "4.25", availableForSale: true, product: { title: "Wrap" } }, null] },
      }),
    }),
  };
  const map = await fetchLinkedVariants(admin, ["gid://shopify/ProductVariant/10", "gid://shopify/ProductVariant/20"]);
  assert.equal(map["10"].price, "4.25");
  assert.equal(map["10"].title, "Wrap - Gold");
  assert.equal(map["20"].missing, true);
  assert.equal(await fetchLinkedVariants(null, ["gid://shopify/ProductVariant/10"]), null);
  assert.equal(await fetchLinkedVariants({ graphql: async () => { throw new Error("boom"); } }, ["gid://shopify/ProductVariant/10"]), null);
});

test("app proxy returns linked variant prices and zeroes unlinked typed prices", async () => {
  const db = new PrismaClient();
  const shop = "addon-shop.myshopify.com";
  const set = await db.optionSet.create({
    data: {
      shop,
      name: "Addon test set",
      fields: {
        create: [
          {
            label: "Gift options",
            type: "checkbox",
            sortOrder: 0,
            priceValue: 6,
            priceMode: "fixed",
            configJson: JSON.stringify({ linkedVariantId: "gid://shopify/ProductVariant/30", flatPrice: "6" }),
            choices: {
              create: [
                { label: "Typed only", value: "typed_only", priceValue: 5, priceMode: "fixed", sortOrder: 0 },
                { label: "Gold wrap", value: "gold_wrap", priceValue: 1, priceMode: "fixed", linkedVariantId: "gid://shopify/ProductVariant/10", sortOrder: 1 },
                { label: "Deleted", value: "deleted", priceValue: 3, priceMode: "fixed", linkedVariantId: "gid://shopify/ProductVariant/20", sortOrder: 2 },
              ],
            },
          },
        ],
      },
    },
  });
  try {
    const url = "http://localhost/apps/maddoptions?source=manual_option_set_id&option_set_id=" + set.id + "&shop=" + shop;
    const res = await runAsShop(shop, () => proxy.loader({ request: new Request(url, { headers: { "x-test-shop": shop } }) }));
    assert.equal(res.status, 200);
    const body = await res.json();
    const field = body.optionSet.fields[0];
    const byLabel = Object.fromEntries(field.choices.map((c) => [c.label, c]));
    assert.equal(byLabel["Typed only"].price, 0);
    assert.equal(byLabel["Gold wrap"].price, 4.25);
    assert.equal(byLabel["Gold wrap"].linkedVariant.title, "Wrap - Gold");
    assert.equal(byLabel["Deleted"].price, 0);
    assert.equal(byLabel["Deleted"].linkedVariant.missing, true);
    assert.equal(field.flatPrice, 12);
    assert.equal(body.optionSet.pricingMode, "linked_variants");
  } finally {
    await db.optionSet.delete({ where: { id: set.id } });
    await db.$disconnect();
  }
});
