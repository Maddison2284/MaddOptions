import { pathToFileURL } from "node:url";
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
    "tests/billing.test.mjs",
    "tests/billing-http.test.mjs",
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
      // Resolve the Shopify integration from its own directory so Node doesn't
      // pick the older top-level shopify-api dependency when running bundled tests.
      b.onResolve({ filter: /^@shopify\/shopify-app-react-router\/(server|adapters\/node)$/ }, (args) => {
        const sub = args.path.endsWith("/server") ? "server/index.mjs" : "server/adapters/node/index.mjs";
        return { path: pathToFileURL(path.resolve("node_modules/@shopify/shopify-app-react-router/dist/esm", sub)).href, external: true };
      });
      b.onResolve({ filter: /shopify\.server(\.js)?$/ }, (args) => {
        if (args.importer.includes(path.join("tests", "mocks"))) return null;
        return { path: mock };
      });
    },
  }],
  logLevel: "warning",
});
