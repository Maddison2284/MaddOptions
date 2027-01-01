import { authenticate } from "./shopify.server.js";
import { setCurrentShop } from "./shop-context.server.js";

const MOCK_ADMIN = {
  graphql: async (_query, _opts) => ({
    json: async () => ({
      data: {
        products: { edges: [] },
        collection: null,
        collections: { edges: [] },
      },
    }),
  }),
};

/**
 * True only for the standalone local preview (e.g. http://localhost:PORT/app
 * opened directly in a browser tab during development, with no Shopify store).
 *
 * Requests that come from the Shopify admin must never be treated as preview,
 * even in development (`shopify app dev` runs with NODE_ENV=development):
 *  - data requests (fetchers, client-side navigation, form posts) carry an
 *    App Bridge session token in the Authorization header and usually no
 *    `shop` query param;
 *  - document requests carry `shop`/`host`/`id_token`, or at least load
 *    inside the admin iframe (Sec-Fetch-Dest: iframe).
 * The old check ("development and no ?shop=") misclassified embedded data
 * requests and in-app navigations as preview, which scoped their data to the
 * fake "dev-preview.myshopify.com" shop and returned mock (empty) Admin API
 * results.
 */
export function isDevMode(request) {
  if (process.env.NODE_ENV !== "development") return false;
  const url = new URL(request.url);
  const params = url.searchParams;
  if (params.has("shop") || params.has("host") || params.has("id_token")) return false;
  if (params.get("embedded") === "1") return false;

  const authorization = request.headers.get("authorization") || "";
  if (/^Bearer\s+\S+/i.test(authorization)) return false;

  const fetchDest = (request.headers.get("sec-fetch-dest") || "").toLowerCase();
  if (fetchDest === "iframe" || fetchDest === "frame") return false;

  return true;
}

export async function requireAdmin(request) {
  if (isDevMode(request)) {
    setCurrentShop("dev-preview.myshopify.com");
    return {
      admin: MOCK_ADMIN,
      session: { shop: "dev-preview.myshopify.com" },
      devMode: true,
    };
  }
  const { admin, session } = await authenticate.admin(request);
  setCurrentShop(session.shop);
  return { admin, session, devMode: false };
}
