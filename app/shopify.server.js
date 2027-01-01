import "@shopify/shopify-app-react-router/adapters/node";
import {
  ApiVersion,
  AppDistribution,
  shopifyApp,
} from "@shopify/shopify-app-react-router/server";
import { PrismaSessionStorage } from "@shopify/shopify-app-session-storage-prisma";
import prisma from "./db.server";
import { setCurrentShop } from "./shop-context.server.js";

import {
  BILLING_CONFIG,
  BILLING_PLANS,
  EARLY_BIRD_LIMIT,
  TRIAL_DAYS,
} from "./billing.server.js";

export { BILLING_PLANS, EARLY_BIRD_LIMIT, TRIAL_DAYS };

const shopify = shopifyApp({
  apiKey: process.env.SHOPIFY_API_KEY,
  apiSecretKey: process.env.SHOPIFY_API_SECRET || "",
  apiVersion: ApiVersion.October25,
  scopes: process.env.SCOPES?.split(","),
  appUrl: process.env.SHOPIFY_APP_URL || "",
  authPathPrefix: "/auth",
  sessionStorage: new PrismaSessionStorage(prisma),
  distribution: AppDistribution.AppStore,
  billing: BILLING_CONFIG,
  future: {
    expiringOfflineAccessTokens: true,
  },
  ...(process.env.SHOP_CUSTOM_DOMAIN
    ? { customShopDomains: [process.env.SHOP_CUSTOM_DOMAIN] }
    : {}),
});

export default shopify;
export const apiVersion = ApiVersion.October25;
export const addDocumentResponseHeaders = shopify.addDocumentResponseHeaders;
// Wrap authentication so the authenticated shop is recorded in the current
// request's shop context (db.server.js scopes store-owned data to it).
function recordShop(result, fallbackShop) {
  const shop = result?.session?.shop || result?.shop || fallbackShop;
  if (shop) setCurrentShop(shop);
  return result;
}

export const authenticate = {
  ...shopify.authenticate,
  admin: async (request) => recordShop(await shopify.authenticate.admin(request)),
  public: {
    ...shopify.authenticate.public,
    appProxy: async (request) =>
      recordShop(
        await shopify.authenticate.public.appProxy(request),
        new URL(request.url).searchParams.get("shop"),
      ),
  },
  webhook: async (request) => recordShop(await shopify.authenticate.webhook(request)),
};
export const unauthenticated = shopify.unauthenticated;
export const login = shopify.login;
export const registerWebhooks = shopify.registerWebhooks;
export const sessionStorage = shopify.sessionStorage;
