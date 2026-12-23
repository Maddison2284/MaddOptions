import { authenticate } from "../shopify.server";

/**
 * GDPR: customers/data_request
 *
 * MaddOptions does NOT store any customer personal data.
 * Customer option selections are passed directly to Shopify as
 * order line item attributes and are not retained in MaddOptions databases.
 *
 * We store only merchant (shop owner) data:
 *   - Shop domain and access token (for authentication)
 *   - Option set configurations created by the merchant
 *   - App settings and preferences chosen by the merchant
 *
 * Therefore, no customer data report can be provided because none is held.
 */
export const action = async ({ request }) => {
  const { shop, payload, topic } = await authenticate.webhook(request);

  const customerId = payload?.customer?.id;

  console.log(`[GDPR] ${topic} webhook received for shop ${shop}, customer ${customerId}`);
  console.log(`[GDPR] MaddOptions holds no customer PII — responding with empty report`);

  return new Response(
    JSON.stringify({
      success: true,
      customer_data: [],
      message:
        "MaddOptions does not store customer personal data. Customer option selections are passed directly to Shopify as order line item attributes.",
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json" },
    },
  );
};
