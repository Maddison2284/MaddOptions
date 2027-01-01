import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

// Shopify requires the write_app_proxy scope to configure an app proxy
// (https://shopify.dev/docs/apps/build/online-store/app-proxies). Without it,
// "shopify app dev" refuses to start the dev preview:
// "This app has an app proxy, so it must request write_app_proxy as a required access scope".

function scopesOf(file) {
  const toml = fs.readFileSync(path.resolve(file), "utf8");
  const section = toml.split(/^\[/m).find((s) => s.startsWith("access_scopes]")) || "";
  const m = section.match(/^scopes\s*=\s*"([^"]*)"/m);
  return {
    toml,
    hasProxy: /^\[app_proxy\]/m.test(toml),
    scopes: m ? m[1].split(",").map((s) => s.trim()).filter(Boolean) : [],
  };
}

for (const file of ["shopify.app.toml", "shopify.app.development.toml"]) {
  test(file + ": an app proxy config requests write_app_proxy", () => {
    const { hasProxy, scopes } = scopesOf(file);
    if (hasProxy) assert.ok(scopes.includes("write_app_proxy"), file + " scopes: " + scopes.join(","));
  });

  test(file + ": trimmed scopes stay read-only for products and exclude metaobjects", () => {
    const { scopes } = scopesOf(file);
    for (const s of ["read_products", "read_orders", "read_files", "write_files"]) assert.ok(scopes.includes(s), s);
    assert.ok(!scopes.includes("write_products"));
    assert.ok(!scopes.some((s) => s.includes("metaobject")));
  });
}

test("production and development configs request the same scopes", () => {
  assert.deepEqual(scopesOf("shopify.app.toml").scopes.slice().sort(), scopesOf("shopify.app.development.toml").scopes.slice().sort());
});
