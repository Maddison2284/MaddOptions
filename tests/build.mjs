import { build } from "esbuild";
import path from "node:path";
const mock = path.resolve("tests/mocks/shopify.server.js");
await build({
  entryPoints: ["tests/shop-isolation.test.mjs"],
  bundle: true,
  platform: "node",
  format: "esm",
  jsx: "automatic",
  outfile: "tests/.build/shop-isolation.test.mjs",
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
