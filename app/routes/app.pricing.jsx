import { useState } from "react";
import { Form, useLoaderData, useNavigation } from "react-router";
import {
  Page,
  Layout,
  Card,
  Text,
  Button,
  Banner,
  BlockStack,
  InlineStack,
  InlineGrid,
  Box,
  Divider,
  Badge,
} from "@shopify/polaris";
import prisma from "../db.server";
import { authenticate } from "../shopify.server";
import { BILLING_PLANS, EARLY_BIRD_LIMIT, TRIAL_DAYS } from "../shopify.server";
import { isDevMode } from "../auth.server";
import { getBillingIsTest, getBillingReturnUrl } from "../billing.server.js";
import { setCurrentShop } from "../shop-context.server.js";

const ALL_PLANS = [
  BILLING_PLANS.PRO_MONTHLY,
  BILLING_PLANS.PRO_ANNUAL,
  BILLING_PLANS.UNLIMITED_MONTHLY,
  BILLING_PLANS.UNLIMITED_ANNUAL,
  BILLING_PLANS.UNLIMITED_EARLY_BIRD_MONTHLY,
  BILLING_PLANS.UNLIMITED_EARLY_BIRD_ANNUAL,
];

function parseJson(v, fallback) {
  try { return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}

function detectActivePlan(appSubscriptions) {
  if (!appSubscriptions?.length) return "free";
  const name = appSubscriptions[0].name;
  if ([BILLING_PLANS.UNLIMITED_MONTHLY, BILLING_PLANS.UNLIMITED_ANNUAL, BILLING_PLANS.UNLIMITED_EARLY_BIRD_MONTHLY, BILLING_PLANS.UNLIMITED_EARLY_BIRD_ANNUAL].includes(name)) return "unlimited";
  if ([BILLING_PLANS.PRO_MONTHLY, BILLING_PLANS.PRO_ANNUAL].includes(name)) return "pro";
  return "free";
}

async function getEarlyBirdCount() {
  const setting = await prisma.appSetting.findUnique({ where: { key: "pricing.unlimited_early_bird_count" } });
  return parseJson(setting?.valueJson, { count: 0 }).count || 0;
}

async function incrementEarlyBirdCount() {
  const current = await getEarlyBirdCount();
  await prisma.appSetting.upsert({
    where: { key: "pricing.unlimited_early_bird_count" },
    update: { valueJson: JSON.stringify({ count: current + 1 }) },
    create: { key: "pricing.unlimited_early_bird_count", valueJson: JSON.stringify({ count: current + 1 }) },
  });
}

async function syncPlanToDb(shop, plan) {
  await prisma.appSetting.upsert({
    where: { key: `pricing.plan.${shop}` },
    update: { valueJson: JSON.stringify({ plan }) },
    create: { key: `pricing.plan.${shop}`, valueJson: JSON.stringify({ plan }) },
  });
  return plan;
}

export async function loader({ request }) {
  const dev = isDevMode(request);
  if (dev) {
    setCurrentShop("dev-preview.myshopify.com");
  } else {
    // Authenticate before touching the database so queries are scoped to this shop.
    await authenticate.admin(request);
  }
  const earlyBirdCount = await getEarlyBirdCount();
  const earlyBirdAvailable = earlyBirdCount < EARLY_BIRD_LIMIT;

  if (dev) {
    const cycleSetting = await prisma.appSetting.findUnique({ where: { key: "pricing.cycle" } });
    const planSetting = await prisma.appSetting.findUnique({ where: { key: "pricing.plan" } });
    return { currentPlan: parseJson(planSetting?.valueJson, { plan: "free" }).plan || "free", currentCycle: parseJson(cycleSetting?.valueJson, { cycle: "monthly" }).cycle || "monthly", devMode: true, activeSubscription: null, earlyBirdCount, earlyBirdAvailable, earlyBirdLimit: EARLY_BIRD_LIMIT, trialDays: TRIAL_DAYS };
  }

  const { admin, billing, session } = await authenticate.admin(request);
  const shop = session.shop;
  const isTest = await getBillingIsTest(admin);
  const { appSubscriptions } = await billing.check({ plans: ALL_PLANS, isTest });
  const currentPlan = detectActivePlan(appSubscriptions);
  await syncPlanToDb(shop, currentPlan);
  const cycleSetting = await prisma.appSetting.findUnique({ where: { key: "pricing.cycle" } });
  const currentCycle = parseJson(cycleSetting?.valueJson, { cycle: "monthly" }).cycle || "monthly";

  return { currentPlan, currentCycle, devMode: false, activeSubscription: appSubscriptions?.[0] || null, earlyBirdCount, earlyBirdAvailable, earlyBirdLimit: EARLY_BIRD_LIMIT, trialDays: TRIAL_DAYS };
}

export async function action(args) {
  try {
    return await pricingAction(args);
  } catch (error) {
    if (error instanceof Response) {
      // Shopify signals embedded redirects (the billing confirmation page) and
      // session-token reauth by throwing a Response, e.g. 401 with the
      // X-Shopify-API-Request-Failure-Reauthorize-Url header that App Bridge
      // reads. With root middleware enabled, React Router turns a thrown
      // non-redirect Response into a route error and drops its headers, so
      // return it unchanged instead.
      return error;
    }
    console.error("[MaddOptions pricing] action failed", error);
    throw error;
  }
}

// Single-fetch responses only carry Set-Cookie from loader/action responses
// unless the route's headers function forwards them. Shopify's embedded
// billing redirect is a 401 Response carrying the App Bridge reauthorize
// header, so forward the action/error headers here.
export function headers({ loaderHeaders, actionHeaders, errorHeaders, parentHeaders }) {
  const headers = new Headers(parentHeaders);
  for (const source of [loaderHeaders, actionHeaders, errorHeaders]) {
    if (!source) continue;
    for (const [k, v] of source.entries()) {
      if (k.toLowerCase() === "set-cookie") headers.append(k, v);
      else headers.set(k, v);
    }
  }
  return headers;
}

async function pricingAction({ request }) {
  const dev = isDevMode(request);
  if (dev) {
    setCurrentShop("dev-preview.myshopify.com");
  } else {
    // Authenticate before touching the database so queries are scoped to this shop.
    await authenticate.admin(request);
  }
  const formData = await request.formData();
  const intent = String(formData.get("intent") || "");

  if (intent === "setCycle") {
    const cycle = String(formData.get("cycle") || "monthly");
    await prisma.appSetting.upsert({ where: { key: "pricing.cycle" }, update: { valueJson: JSON.stringify({ cycle }) }, create: { key: "pricing.cycle", valueJson: JSON.stringify({ cycle }) } });
    return { ok: true };
  }

  if (dev) {
    if (intent === "setPlan") {
      const plan = String(formData.get("plan") || "free");
      await prisma.appSetting.upsert({ where: { key: "pricing.plan" }, update: { valueJson: JSON.stringify({ plan }) }, create: { key: "pricing.plan", valueJson: JSON.stringify({ plan }) } });
      return { ok: true };
    }
    return { ok: false };
  }

  const { admin, billing, session } = await authenticate.admin(request);
  const shop = session.shop;

  if (intent === "subscribe") {
    const isTest = await getBillingIsTest(admin);
    const returnUrl = getBillingReturnUrl(shop);
    const cycle = String(formData.get("cycle") || "monthly");
    const tier = String(formData.get("tier") || "pro");
    const earlyBird = formData.get("earlyBird") === "true";
    let planName;
    if (tier === "unlimited") {
      if (earlyBird) {
        planName = cycle === "annually" ? BILLING_PLANS.UNLIMITED_EARLY_BIRD_ANNUAL : BILLING_PLANS.UNLIMITED_EARLY_BIRD_MONTHLY;
        await incrementEarlyBirdCount();
      } else {
        planName = cycle === "annually" ? BILLING_PLANS.UNLIMITED_ANNUAL : BILLING_PLANS.UNLIMITED_MONTHLY;
      }
    } else {
      planName = cycle === "annually" ? BILLING_PLANS.PRO_ANNUAL : BILLING_PLANS.PRO_MONTHLY;
    }
    await billing.request({ plan: planName, isTest, trialDays: TRIAL_DAYS, returnUrl });
    return { ok: true };
  }

  if (intent === "cancel") {
    const isTest = await getBillingIsTest(admin);
    const { appSubscriptions } = await billing.check({ plans: ALL_PLANS, isTest });
    if (appSubscriptions?.length > 0) {
      await billing.cancel({ subscriptionId: appSubscriptions[0].id, isTest, prorate: true });
    }
    await syncPlanToDb(shop, "free");
    return { ok: true };
  }

  return { ok: false };
}

const COMPARISON = [
  ["Option sets", "2", "Unlimited", "Unlimited"],
  ["Product assignments", "5 products", "Unlimited", "Unlimited"],
  ["Core field types (text, dropdown, etc.)", "✓", "✓", "✓"],
  ["Advanced fields (file upload, color swatch, image)", "—", "✓", "✓"],
  ["Conditional logic", "—", "✓", "✓"],
  ["Price add-ons", "—", "✓", "✓"],
  ["Templates", "3", "10", "20+"],
  ["Import & export", "—", "✓", "✓"],
  ["Multi-language translations", "—", "—", "✓"],
  ["Add-on revenue report", "—", "—", "✓"],
  ["Min / max quantity controls", "—", "—", "✓"],
  ["Advanced features & upsells", "—", "—", "✓"],
];

function Feature({ text, highlight = false }) {
  return (
    <InlineStack gap="200" blockAlign="start" wrap={false}>
      <Text variant="bodySm" tone="success" fontWeight="bold">✓</Text>
      <Text variant="bodySm" fontWeight={highlight ? "semibold" : "regular"}>{text}</Text>
    </InlineStack>
  );
}

export default function PricingPage() {
  const { currentPlan, currentCycle, devMode, earlyBirdCount, earlyBirdAvailable, earlyBirdLimit, trialDays } = useLoaderData();
  const [openFaq, setOpenFaq] = useState(null);
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";

  const isAnnual = currentCycle === "annually";
  const proMonthly = 9.99;
  const proAnnual = 8.99;
  const unlimitedMonthly = earlyBirdAvailable ? 9.99 : 19.99;
  const unlimitedAnnual = earlyBirdAvailable ? 8.99 : 17.99;
  const unlimitedRegularMonthly = 19.99;
  const unlimitedRegularAnnual = 17.99;
  const proPrice = isAnnual ? proAnnual : proMonthly;
  const unlimitedPrice = isAnnual ? unlimitedAnnual : unlimitedMonthly;
  const spotsLeft = earlyBirdLimit - earlyBirdCount;

  const isFree = currentPlan === "free";
  const isPro = currentPlan === "pro";
  const isUnlimited = currentPlan === "unlimited";

  const FAQS = [
    { q: "How does billing work?", a: "Billing is handled entirely by Shopify. When you upgrade, you'll be redirected to Shopify's secure billing confirmation page. Your plan appears on your regular Shopify invoice — no separate payment needed." },
    { q: `Is there a free trial?`, a: `Yes — all paid plans include a ${trialDays}-day free trial. You won't be charged until the trial ends, and you can cancel at any time before that with no obligation.` },
    { q: "What is the Early Bird offer?", a: `The first ${earlyBirdLimit} merchants who subscribe to Unlimited get it at $9.99/mo — the same price as Pro — and keep that rate forever. Once all ${earlyBirdLimit} spots are claimed, Unlimited goes to its regular $19.99/mo price.` },
    { q: "Can I cancel or change plans at any time?", a: "Yes — you can downgrade or switch plans at any time from this page. Shopify prorates any remaining days and applies a credit to your next invoice." },
    { q: "What happens to my data if I downgrade?", a: "Your option sets and assignments are always preserved. On the Free plan, sets beyond your limit are hidden from the storefront but never deleted — they come back instantly if you upgrade again." },
    { q: "Which plan is best for most merchants?", a: earlyBirdAvailable ? `Right now the Early Bird Unlimited deal at $9.99/mo is the best value — you get everything in Pro plus translations, advanced features, and the revenue report, all at the same price. Only ${spotsLeft} spot${spotsLeft !== 1 ? "s" : ""} left.` : "Pro ($9.99/mo) is the right fit for most stores. It unlocks all field types, conditional logic, price add-ons, and unlimited assignments." },
  ];

  return (
    <Page
      title="Pricing & Plan"
      subtitle={devMode ? "Dev mode — billing simulated. Connect to a real Shopify store to activate." : `Billing is handled securely by Shopify. All paid plans include a ${trialDays}-day free trial.`}
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">

            {devMode && (
              <Banner tone="warning" title="Dev preview mode">
                <Text as="p">Billing changes are saved to your local database only. Connect to a live Shopify store to use real Shopify billing.</Text>
              </Banner>
            )}

            {earlyBirdAvailable && (
              <div style={{ background: "linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)", borderRadius: 12, padding: "16px 20px" }}>
                <InlineStack align="space-between" blockAlign="center" gap="400" wrap>
                  <InlineStack gap="300" blockAlign="center">
                    <Text variant="headingLg">🚀</Text>
                    <BlockStack gap="050">
                      <Text variant="headingSm" tone="text-inverse" fontWeight="bold">Early Bird Offer — Unlimited at $9.99/mo</Text>
                      <Text variant="bodySm" tone="text-inverse">Lock in the lowest price forever. Only available to the first {earlyBirdLimit} merchants.</Text>
                    </BlockStack>
                  </InlineStack>
                  <Badge tone={spotsLeft <= 10 ? "critical" : "success"}>{spotsLeft} spot{spotsLeft !== 1 ? "s" : ""} left</Badge>
                </InlineStack>
              </div>
            )}

            {/* Billing cycle toggle */}
            <BlockStack gap="300" inlineAlign="center">
              <Box>
                <div style={{ display: "inline-flex", background: "#f1f2f4", border: "1px solid #e1e3e5", borderRadius: 10, padding: 4, gap: 4 }}>
                  <Form method="post" style={{ display: "contents" }}>
                    <input type="hidden" name="intent" value="setCycle" />
                    <input type="hidden" name="cycle" value="monthly" />
                    <button type="submit" style={{ padding: "8px 20px", borderRadius: 7, border: "none", cursor: "pointer", fontSize: 13, fontWeight: 600, background: !isAnnual ? "#fff" : "transparent", color: !isAnnual ? "#202223" : "#6d7175", boxShadow: !isAnnual ? "0 1px 3px rgba(0,0,0,0.12)" : "none" }}>
                      Monthly
                    </button>
                  </Form>
                  <Form method="post" style={{ display: "contents" }}>
                    <input type="hidden" name="intent" value="setCycle" />
                    <input type="hidden" name="cycle" value="annually" />
                    <button type="submit" style={{ padding: "8px 20px", borderRadius: 7, border: "none", cursor: "pointer", fontSize: 13, fontWeight: 600, background: isAnnual ? "#fff" : "transparent", color: isAnnual ? "#202223" : "#6d7175", boxShadow: isAnnual ? "0 1px 3px rgba(0,0,0,0.12)" : "none" }}>
                      Annual
                    </button>
                  </Form>
                </div>
              </Box>
              <Badge tone="success">Save 10% annually</Badge>
              <Badge tone="success">✓ All paid plans include a {trialDays}-day free trial — no charge until you decide to keep it</Badge>
            </BlockStack>

            {/* Plan cards */}
            <InlineGrid columns={3} gap="400">

              {/* FREE */}
              <Card>
                <BlockStack gap="400">
                  <BlockStack gap="100">
                    <Text variant="bodySm" tone="subdued" fontWeight="semibold">FREE</Text>
                    <InlineStack blockAlign="baseline" gap="100">
                      <Text variant="heading2xl" fontWeight="bold">$0</Text>
                      <Text variant="bodySm" tone="subdued">/month</Text>
                    </InlineStack>
                    <Text variant="bodySm" tone="subdued">Try MaddOptions with no commitment.</Text>
                  </BlockStack>

                  {isFree ? (
                    <Button disabled fullWidth>Current plan</Button>
                  ) : (
                    <Form method="post">
                      <input type="hidden" name="intent" value={devMode ? "setPlan" : "cancel"} />
                      {devMode && <input type="hidden" name="plan" value="free" />}
                      <Button submit fullWidth loading={busy} disabled={busy}>Downgrade to Free</Button>
                    </Form>
                  )}

                  <Divider />
                  <BlockStack gap="150">
                    <Feature text="Up to 2 option sets" />
                    <Feature text="Core field types (text, dropdown, radio, checkbox)" />
                    <Feature text="Up to 5 product assignments" />
                    <Feature text="3 starter templates" />
                    <Feature text="Community support" />
                  </BlockStack>
                </BlockStack>
              </Card>

              {/* PRO */}
              <div style={{ position: "relative" }}>
                <div style={{ position: "absolute", top: -13, left: "50%", transform: "translateX(-50%)", background: "#008060", color: "#fff", fontSize: 11, fontWeight: 800, padding: "3px 14px", borderRadius: 20, whiteSpace: "nowrap", letterSpacing: "0.04em", zIndex: 1 }}>
                  ⭐ MOST POPULAR
                </div>
                <Card background="bg-surface-success">
                  <BlockStack gap="400">
                    <BlockStack gap="100">
                      <Text variant="bodySm" tone="success" fontWeight="semibold">PRO</Text>
                      <InlineStack blockAlign="baseline" gap="100">
                        <Text variant="heading2xl" fontWeight="bold">${proPrice.toFixed(2)}</Text>
                        <Text variant="bodySm" tone="subdued">/month</Text>
                      </InlineStack>
                      <Text variant="bodySm" tone="subdued">
                        {isAnnual ? `$${(proAnnual * 12).toFixed(2)} billed annually` : "Billed monthly. Cancel anytime."}
                      </Text>
                    </BlockStack>

                    {isPro ? (
                      <Button variant="primary" disabled fullWidth>✓ Current plan — Pro</Button>
                    ) : (
                      <Form method="post">
                        <input type="hidden" name="intent" value={devMode ? "setPlan" : "subscribe"} />
                        {devMode && <input type="hidden" name="plan" value="pro" />}
                        <input type="hidden" name="cycle" value={currentCycle} />
                        <input type="hidden" name="tier" value="pro" />
                        <Button submit variant="primary" fullWidth loading={busy} disabled={busy}>
                          {isUnlimited ? "Downgrade to Pro →" : "Upgrade to Pro →"}
                        </Button>
                      </Form>
                    )}

                    <Divider />
                    <Text variant="bodySm" tone="subdued" fontWeight="semibold">Everything in Free, plus</Text>
                    <BlockStack gap="150">
                      <Feature text="Unlimited option sets" highlight />
                      <Feature text="All 15+ field types" highlight />
                      <Feature text="Unlimited product & collection assignments" highlight />
                      <Feature text="Conditional logic (show/hide fields)" highlight />
                      <Feature text="Price add-ons per option choice" highlight />
                      <Feature text="10 professional templates" />
                      <Feature text="Import & export option sets" />
                      <Feature text="Priority email support" />
                    </BlockStack>
                  </BlockStack>
                </Card>
              </div>

              {/* UNLIMITED */}
              <div style={{ position: "relative" }}>
                {earlyBirdAvailable && (
                  <div style={{ position: "absolute", top: -13, left: "50%", transform: "translateX(-50%)", background: "linear-gradient(90deg, #4f46e5, #7c3aed)", color: "#fff", fontSize: 11, fontWeight: 800, padding: "3px 14px", borderRadius: 20, whiteSpace: "nowrap", letterSpacing: "0.04em", zIndex: 1 }}>
                    🔥 EARLY BIRD — {spotsLeft} SPOTS LEFT
                  </div>
                )}
                <Card>
                  <BlockStack gap="400">
                    <BlockStack gap="100">
                      <Text variant="bodySm" fontWeight="semibold" tone="magic">UNLIMITED</Text>
                      {earlyBirdAvailable && (
                        <Text variant="bodySm" tone="subdued">
                          <del>${isAnnual ? unlimitedRegularAnnual.toFixed(2) : unlimitedRegularMonthly.toFixed(2)}/mo regular price</del>
                        </Text>
                      )}
                      <InlineStack blockAlign="baseline" gap="100">
                        <Text variant="heading2xl" fontWeight="bold">${unlimitedPrice.toFixed(2)}</Text>
                        <Text variant="bodySm" tone="subdued">/month</Text>
                        {earlyBirdAvailable && <Badge tone="attention">Early Bird</Badge>}
                      </InlineStack>
                      <Text variant="bodySm" tone={earlyBirdAvailable ? "magic" : "subdued"} fontWeight={earlyBirdAvailable ? "semibold" : "regular"}>
                        {earlyBirdAvailable
                          ? `Lock in $${unlimitedPrice.toFixed(2)}/mo forever — price won't increase`
                          : isAnnual ? `$${(unlimitedRegularAnnual * 12).toFixed(2)} billed annually` : "Billed monthly. Cancel anytime."}
                      </Text>
                    </BlockStack>

                    {isUnlimited ? (
                      <Button variant="primary" disabled fullWidth>✓ Current plan — Unlimited</Button>
                    ) : (
                      <Form method="post">
                        <input type="hidden" name="intent" value={devMode ? "setPlan" : "subscribe"} />
                        {devMode && <input type="hidden" name="plan" value="unlimited" />}
                        <input type="hidden" name="cycle" value={currentCycle} />
                        <input type="hidden" name="tier" value="unlimited" />
                        <input type="hidden" name="earlyBird" value={earlyBirdAvailable ? "true" : "false"} />
                        <div>
                          <button
                            type="submit"
                            disabled={busy}
                            style={{
                              width: "100%", padding: "11px 18px", borderRadius: 7, border: "none",
                              background: earlyBirdAvailable ? "linear-gradient(90deg, #4f46e5, #7c3aed)" : "#008060",
                              color: "#fff", fontWeight: 700, cursor: busy ? "default" : "pointer", fontSize: 14, opacity: busy ? 0.75 : 1,
                            }}
                          >
                            {busy ? "Redirecting to Shopify…" : earlyBirdAvailable ? "Claim Early Bird Spot →" : "Upgrade to Unlimited →"}
                          </button>
                        </div>
                      </Form>
                    )}

                    <Divider />
                    <Text variant="bodySm" tone="subdued" fontWeight="semibold">Everything in Pro, plus</Text>
                    <BlockStack gap="150">
                      <Feature text="Multi-language translations" highlight />
                      <Feature text="20+ premium templates" highlight />
                      <Feature text="Add-on revenue sales report" highlight />
                      <Feature text="Min / max quantity controls" highlight />
                      <Feature text="Advanced features & upsells" highlight />
                      <Feature text="Dedicated priority support" />
                      <Feature text="Early access to new features" />
                    </BlockStack>
                  </BlockStack>
                </Card>
              </div>

            </InlineGrid>

            {/* Feature comparison */}
            <Card padding="0">
              <Box padding="400" borderBlockEndWidth="025" borderColor="border">
                <Text variant="headingMd" as="h2">Feature Comparison</Text>
              </Box>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: "#f9fafb" }}>
                      <th style={{ textAlign: "left", padding: "12px 24px", color: "#6d7175", fontWeight: 600, width: "40%" }}>Feature</th>
                      <th style={{ textAlign: "center", padding: "12px 16px", color: "#6d7175", fontWeight: 600 }}>Free</th>
                      <th style={{ textAlign: "center", padding: "12px 16px", color: "#008060", fontWeight: 700 }}>Pro</th>
                      <th style={{ textAlign: "center", padding: "12px 16px", color: "#5c6ac4", fontWeight: 700 }}>
                        Unlimited
                        {earlyBirdAvailable && <div style={{ fontSize: 10, fontWeight: 700, color: "#6d28d9", marginTop: 2 }}>Early Bird $9.99/mo</div>}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {COMPARISON.map(([feature, free, pro, unlimited], i) => (
                      <tr key={feature} style={{ borderTop: "1px solid #f3f4f6", background: i % 2 === 0 ? "#fff" : "#fafafa" }}>
                        <td style={{ padding: "11px 24px", color: "#374151" }}>{feature}</td>
                        <td style={{ textAlign: "center", padding: "11px 16px", color: free === "—" ? "#d1d5db" : "#374151" }}>{free}</td>
                        <td style={{ textAlign: "center", padding: "11px 16px", color: pro === "—" ? "#d1d5db" : "#008060", fontWeight: pro !== "—" && pro !== "✓" ? 600 : 400 }}>{pro}</td>
                        <td style={{ textAlign: "center", padding: "11px 16px", color: unlimited === "—" ? "#d1d5db" : "#5c6ac4", fontWeight: unlimited !== "—" && unlimited !== "✓" ? 600 : 400 }}>{unlimited}</td>
                      </tr>
                    ))}
                    <tr style={{ borderTop: "1px solid #f3f4f6", background: "#fafafa" }}>
                      <td style={{ padding: "11px 24px", color: "#374151" }}>Free trial</td>
                      <td style={{ textAlign: "center", padding: "11px 16px", color: "#d1d5db" }}>—</td>
                      <td style={{ textAlign: "center", padding: "11px 16px", color: "#008060" }}>{trialDays} days</td>
                      <td style={{ textAlign: "center", padding: "11px 16px", color: "#5c6ac4" }}>{trialDays} days</td>
                    </tr>
                    <tr style={{ borderTop: "1px solid #f3f4f6" }}>
                      <td style={{ padding: "11px 24px", color: "#374151" }}>Support</td>
                      <td style={{ textAlign: "center", padding: "11px 16px", color: "#374151" }}>Community</td>
                      <td style={{ textAlign: "center", padding: "11px 16px", color: "#008060" }}>Priority email</td>
                      <td style={{ textAlign: "center", padding: "11px 16px", color: "#5c6ac4" }}>Dedicated</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </Card>

            {/* FAQ */}
            <Card>
              <BlockStack gap="400">
                <Text variant="headingMd" as="h2">Frequently Asked Questions</Text>
                <BlockStack gap="0">
                  {FAQS.map((item, index) => (
                    <Box key={item.q}>
                      {index > 0 && <Divider />}
                      <Box paddingBlock="300">
                        <BlockStack gap="200">
                          <button
                            type="button"
                            onClick={() => setOpenFaq(openFaq === index ? null : index)}
                            style={{ width: "100%", textAlign: "left", background: "none", border: "none", fontWeight: 600, cursor: "pointer", color: "#111827", fontSize: 14, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, padding: 0 }}
                          >
                            {item.q}
                            <span style={{ fontSize: 11, color: "#babec3", flexShrink: 0 }}>{openFaq === index ? "▲" : "▼"}</span>
                          </button>
                          {openFaq === index && (
                            <Text variant="bodySm" tone="subdued">{item.a}</Text>
                          )}
                        </BlockStack>
                      </Box>
                    </Box>
                  ))}
                </BlockStack>
              </BlockStack>
            </Card>

          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
