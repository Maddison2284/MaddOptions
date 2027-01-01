import "@shopify/shopify-app-react-router/adapters/node";
import { BillingInterval } from "@shopify/shopify-app-react-router/server";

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

function recurringPlan(amount, interval) {
  return {
    trialDays: TRIAL_DAYS,
    lineItems: [{ amount, currencyCode: "USD", interval }],
  };
}

export const BILLING_CONFIG = {
  [BILLING_PLANS.PRO_MONTHLY]: recurringPlan(9.99, BillingInterval.Every30Days),
  [BILLING_PLANS.PRO_ANNUAL]: recurringPlan(107.89, BillingInterval.Annual),
  [BILLING_PLANS.UNLIMITED_MONTHLY]: recurringPlan(19.99, BillingInterval.Every30Days),
  [BILLING_PLANS.UNLIMITED_ANNUAL]: recurringPlan(215.89, BillingInterval.Annual),
  [BILLING_PLANS.UNLIMITED_EARLY_BIRD_MONTHLY]: recurringPlan(9.99, BillingInterval.Every30Days),
  [BILLING_PLANS.UNLIMITED_EARLY_BIRD_ANNUAL]: recurringPlan(107.89, BillingInterval.Annual),
};

/**
 * Test charges are used by non-production servers and by Shopify partner
 * development stores (including those on the production app). Real merchants
 * on the production server always get real charges.
 */
export async function getBillingIsTest(admin) {
  if (process.env.NODE_ENV !== "production") return true;

  const response = await admin.graphql(
    `#graphql
    query MaddOptionsBillingShopPlan {
      shop {
        plan {
          partnerDevelopment
        }
      }
    }`,
  );
  const body = await response.json();
  const partnerDevelopment = body?.data?.shop?.plan?.partnerDevelopment;
  if (body?.errors || typeof partnerDevelopment !== "boolean") {
    // Don't create a charge when we can't tell whether the store is a dev store.
    throw new Error("Could not determine whether the Shopify store is a development store");
  }
  return partnerDevelopment;
}

/**
 * Return to the pricing page inside the Shopify admin for the authenticated store.
 * The app's application URL is the site root, so the path includes /app.
 */
export function getBillingReturnUrl(shop) {
  const match = /^([a-z0-9][a-z0-9-]*)\.myshopify\.com$/i.exec(String(shop || ""));
  const apiKey = process.env.SHOPIFY_API_KEY;
  if (!match || !apiKey) {
    throw new Error("Could not build the embedded billing return URL");
  }
  return `https://admin.shopify.com/store/${match[1]}/apps/${encodeURIComponent(apiKey)}/app/pricing`;
}
