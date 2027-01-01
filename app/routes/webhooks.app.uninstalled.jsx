import { authenticate } from "../shopify.server";

export const action = async ({ request }) => {
  const { shop, session, topic } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  const { default: db } = await import("../db.server.js");

  // Only this shop's sessions. The shop's option sets, size charts and settings are
  // kept so a merchant who reinstalls within 48h keeps their configuration; they are
  // deleted for this shop only when Shopify sends shop/redact (webhooks.shop.redact).
  if (session) {
    await db.session.deleteMany({ where: { shop } });
  }

  return new Response();
};
