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

export function isDevMode(request) {
  if (process.env.NODE_ENV !== "development") return false;
  const url = new URL(request.url);
  return !url.searchParams.has("shop");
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
