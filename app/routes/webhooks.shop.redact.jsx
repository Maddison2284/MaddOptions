import { authenticate } from "../shopify.server";
import { deleteShopData } from "../shop-data.server.js";

export const action = async ({ request }) => {
  const { shop, topic } = await authenticate.webhook(request);

  console.log(`[GDPR] ${topic} webhook received for ${shop} — deleting this shop's data`);

  try {
    const deleted = await deleteShopData(shop);
    console.log(`[GDPR] Shop redact complete for ${shop}`, deleted);
  } catch (err) {
    console.error(`[GDPR] Shop redact error for ${shop}:`, err);
  }

  return new Response(JSON.stringify({ success: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};
