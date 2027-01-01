import { build } from "esbuild";
import path from "node:path";
const mock = path.resolve("tests/mocks/shopify.server.js");
await build({
  entryPoints: [
    "tests/shop-isolation.test.mjs",
    "tests/gdpr-webhooks.test.mjs",
    "tests/addon-pricing.test.mjs",
    "tests/app-proxy-scope.test.mjs",
    "tests/dev-mode.test.mjs",
    "tests/storefront-block.test.mjs",
    "tests/app-proxy-fallback.test.mjs",
    "tests/sold-out.test.mjs",
    "tests/upload-finalize.test.mjs",
    "tests/storefront-fixes.test.mjs",
  ],
  bundle: true,
  platform: "node",
  format: "esm",
  jsx: "automatic",
  outdir: "tests/.build",
  outExtension: { ".js": ".mjs" },
  packages: "external",
  plugins: [{
    name: "mock-shopify",
    setup(b) {
      b.onResolve({ filter: /shopify\.server(\.js)?$/ }, (args) => {
        if (args.importer.includes(path.join("tests", "mocks"))) return null;
        return { path: mock };
      });
    },
  }],
  logLevel: "warning",
});
