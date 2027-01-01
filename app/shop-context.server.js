import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Per-request shop context.
 *
 * The root middleware (app/root.jsx) runs every request inside its own store.
 * Authentication helpers (requireAdmin, authenticate.admin, app-proxy and
 * webhook authentication) record the authenticated shop in that store, and the
 * Prisma client in db.server.js reads it to scope every query to that shop.
 */
export const shopContextStorage = new AsyncLocalStorage();

export function normalizeShop(shop) {
  return String(shop || "").trim().toLowerCase();
}

/** Start a fresh, empty context for one request. */
export function runWithShopContext(fn) {
  return shopContextStorage.run({ shop: null }, fn);
}

/** Record the authenticated shop for the current request. */
export function setCurrentShop(shop) {
  const normalized = normalizeShop(shop);
  if (!normalized) return;
  const store = shopContextStorage.getStore();
  if (store) {
    store.shop = normalized;
  } else {
    // No request store (should not happen for HTTP requests once the root
    // middleware is active). Fall back to enterWith so the shop is still scoped.
    shopContextStorage.enterWith({ shop: normalized });
  }
}

/** The authenticated shop for the current request, or null. */
export function getCurrentShop() {
  return shopContextStorage.getStore()?.shop ?? null;
}

/**
 * Run fn with database access scoped to a specific shop (used by webhooks and
 * maintenance scripts).
 */
export function runAsShop(shop, fn) {
  return shopContextStorage.run({ shop: normalizeShop(shop) }, fn);
}

/** Run fn with unscoped database access (maintenance scripts only). */
export function runUnscoped(fn) {
  return shopContextStorage.run({ shop: null, unscoped: true }, fn);
}

export function isUnscoped() {
  return shopContextStorage.getStore()?.unscoped === true;
}
