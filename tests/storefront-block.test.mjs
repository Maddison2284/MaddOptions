import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const LIQUID_PATH = path.resolve("extensions/madd-options/blocks/madd-options.liquid");
const DEV_TOML_PATH = path.resolve("shopify.app.development.toml");
const PROD_TOML_PATH = path.resolve("shopify.app.toml");
const OPTION_SETS_PATH = path.resolve("app/routes/app.option-sets.jsx");

test("theme block has valid script tags with no escaped closing tags", () => {
  const liquid = fs.readFileSync(LIQUID_PATH, "utf8");
  assert.ok(!liquid.includes("<\\/script"), "must not contain escaped <\\/script>");
  assert.ok(
    liquid.includes(`<script src="{{ 'madd-options-cart.js' | asset_url }}" defer></script>`),
    "madd-options-cart.js script tag must close with </script>",
  );
  const openCount = (liquid.match(/<script\b/gi) || []).length;
  const closeCount = (liquid.match(/<\/script>/gi) || []).length;
  assert.equal(openCount, closeCount, `balanced script tags (${openCount} open vs ${closeCount} close)`);
});

test("theme block uses configurable proxy_path setting instead of hardcoded fetch URL", () => {
  const liquid = fs.readFileSync(LIQUID_PATH, "utf8");
  assert.ok(liquid.includes('data-proxy-path="{{ proxy_path | escape }}"'));
  assert.ok(liquid.includes("fetch(proxyPath + '?' + params.toString()"));
  assert.ok(!liquid.includes("fetch('/apps/maddoptions?'"));
  assert.ok(liquid.includes('"id": "proxy_path"'));
});

test("dev app uses a distinct app proxy subpath from production", () => {
  const devToml = fs.readFileSync(DEV_TOML_PATH, "utf8");
  const prodToml = fs.readFileSync(PROD_TOML_PATH, "utf8");
  const devSub = devToml.match(/^subpath\s*=\s*"([^"]+)"/m)?.[1];
  const prodSub = prodToml.match(/^subpath\s*=\s*"([^"]+)"/m)?.[1];
  assert.equal(prodSub, "maddoptions");
  assert.equal(devSub, "maddoptions-dev");
  assert.notEqual(devSub, prodSub);
});

test("OptionSets FieldCard reads hasResourcePicker from fieldCardCtxRef (no stale false closure)", () => {
  const src = fs.readFileSync(OPTION_SETS_PATH, "utf8");
  const ctxAssign = src.match(/fieldCardCtxRef\.current\s*=\s*\{([\s\S]*?)\};/)?.[1] || "";
  const ctxDestruct = src.match(/const\s*\{([\s\S]*?)\}\s*=\s*fieldCardCtxRef\.current;/)?.[1] || "";
  assert.ok(ctxAssign.includes("hasResourcePicker"), "fieldCardCtxRef.current must include hasResourcePicker");
  assert.ok(ctxDestruct.includes("hasResourcePicker"), "FieldCard must destructure hasResourcePicker from fieldCardCtxRef.current");
});

import prisma from "../app/db.server.js";
import { loader as proxyLoader } from "../app/routes/apps.maddoptions.jsx";
import { runWithShopContext, setCurrentShop } from "../app/shop-context.server.js";

test("app proxy resolves GID-assigned option set when storefront sends numeric product_id and honors path_prefix", async () => {
  const shop = "sf-block-test.myshopify.com";
  await runWithShopContext(async () => {
    setCurrentShop(shop);
    await prisma.productOptionSet.deleteMany();
    await prisma.optionSet.deleteMany();
    const set = await prisma.optionSet.create({
      data: {
        name: "Snowboard Add-ons",
        fields: {
          create: [
            {
              label: "Add-on",
              type: "dropdown",
              sortOrder: 0,
              choices: {
                create: [{ label: "Ski Wax", value: "ski_wax", sortOrder: 0 }],
              },
            },
          ],
        },
      },
    });
    await prisma.productOptionSet.create({
      data: {
        shopifyProductId: "gid://shopify/Product/8964508188828",
        optionSetId: set.id,
      },
    });
  });

  try {
    const req = new Request(
      "http://localhost/apps/maddoptions?source=auto_product_assignment&product_id=8964508188828&shop=" +
        shop +
        "&path_prefix=%2Fapps%2Fmaddoptions-dev",
    );
    const res = await runWithShopContext(() => proxyLoader({ request: req }));
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.optionSet?.name, "Snowboard Add-ons");
    assert.equal(body.upload?.endpoint, "/apps/maddoptions-dev/upload");
  } finally {
    await runWithShopContext(async () => {
      setCurrentShop(shop);
      await prisma.productOptionSet.deleteMany();
      await prisma.optionSet.deleteMany();
    });
  }
});
