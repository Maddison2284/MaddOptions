import { authenticate } from "../shopify.server";

export const action = async ({ request }) => {
  const { shop, payload, topic } = await authenticate.webhook(request);

  console.log(`[GDPR] ${topic} webhook received for ${shop}`);

  const customerId = payload?.customer?.id;
  const shopDomain = shop;

  console.log(`[GDPR] Redact request for customer ${customerId} at shop ${shopDomain}`);

  return new Response(JSON.stringify({ success: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};
