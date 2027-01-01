/* global process */
import { createRequire } from "node:module";
import path from "node:path";

// Node 20 does not expose a global WebSocket by default.
export function createTestWebSocket(url) {
  if (typeof globalThis.WebSocket !== "undefined") {
    return new globalThis.WebSocket(url);
  }
  const require = createRequire(path.resolve("package.json"));
  const Ws = require("ws");
  return new Ws(url);
}
