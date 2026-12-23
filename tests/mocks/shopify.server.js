// Test stub for app/shopify.server.js. The shop is taken from the x-test-shop
// header (admin + webhooks) or the shop query param (app proxy), and recorded in
// the request shop context exactly like the real wrapper in app/shopify.server.js.
import { setCurrentShop } from "../../app/shop-context.server.js";

export const BILLING_PLANS = {
  PRO_MONTHLY: "MaddOptions Pro",
  PRO_ANNUAL: "MaddOptions Pro Annual",
  UNLIMITED_MONTHLY: "MaddOptions Unlimited",
  UNLIMITED_ANNUAL: "MaddOptions Unlimited Annual",
  UNLIMITED_EARLY_BIRD_MONTHLY: "MaddOptions Unlimited Early Bird",
  UNLIMITED_EARLY_BIRD_ANNUAL: "MaddOptions Unlimited Early Bird Annual",
};
export const EARLY_BIRD_LIMIT = 100;
export const TRIAL_DAYS = 7;

const admin = {
  graphql: async () => ({ json: async () => ({ data: { shop: { myshopifyDomain: "" } } }) }),
};

function headerShop(request) {
  const shop = request.headers.get("x-test-shop");
  if (!shop) throw new Response("no shop", { status: 401 });
  return shop;
}

export const authenticate = {
  admin: async (request) => {
    const shop = headerShop(request);
    setCurrentShop(shop);
    return { admin, session: { shop, id: "offline_" + shop }, billing: {} };
  },
  webhook: async (request) => {
    const shop = headerShop(request);
    setCurrentShop(shop);
    return { shop, topic: "TEST", session: { shop, id: "offline_" + shop }, payload: {} };
  },
  public: {
    appProxy: async (request) => {
      const shop = new URL(request.url).searchParams.get("shop");
      setCurrentShop(shop);
      return { session: { shop }, admin: null };
    },
  },
};
export default {};
