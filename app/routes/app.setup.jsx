import { useLoaderData, useFetcher } from "react-router";
import {
  Page,
  Layout,
  Card,
  Text,
  Button,
  Banner,
  BlockStack,
  InlineStack,
  Box,
  ProgressBar,
  Divider,
  InlineGrid,
  Badge,
} from "@shopify/polaris";
import prisma from "../db.server";
import { requireAdmin } from "../auth.server";

export async function loader({ request }) {
  const { admin } = await requireAdmin(request);

  const [optionSetCount, assignmentCount, themeBlockSetting] = await Promise.all([
    prisma.optionSet.count(),
    prisma.productOptionSet.count(),
    prisma.appSetting.findUnique({ where: { key: "setup.theme_block_done" } }),
  ]);

  const themeBlockDone = themeBlockSetting?.valueJson === "true";

  let themeEditorUrl = "";
  try {
    const res = await admin.graphql(`#graphql
      query { shop { myshopifyDomain } }
    `);
    const json = await res.json();
    const shopDomain = json?.data?.shop?.myshopifyDomain || "";
    themeEditorUrl = shopDomain ? `https://${shopDomain}/admin/themes/current/editor` : "";
  } catch {}

  return { optionSetCount, assignmentCount, themeEditorUrl, themeBlockDone };
}

export async function action({ request }) {
  await requireAdmin(request);
  const fd = await request.formData();
  const intent = fd.get("intent");
  if (intent === "mark_theme_done") {
    await prisma.appSetting.upsert({
      where: { key: "setup.theme_block_done" },
      update: { valueJson: "true" },
      create: { key: "setup.theme_block_done", valueJson: "true" },
    });
    return { ok: true };
  }
  if (intent === "unmark_theme_done") {
    await prisma.appSetting.upsert({
      where: { key: "setup.theme_block_done" },
      update: { valueJson: "false" },
      create: { key: "setup.theme_block_done", valueJson: "false" },
    });
    return { ok: true };
  }
  return { ok: false };
}

function StepCircle({ n, done }) {
  if (done) {
    return (
      <div
        style={{
          width: 36,
          height: 36,
          borderRadius: "50%",
          background: "#008060",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </div>
    );
  }
  return (
    <div
      style={{
        width: 36,
        height: 36,
        borderRadius: "50%",
        background: "#f3f4f6",
        border: "2px solid #d1d5db",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        fontSize: 13,
        fontWeight: 700,
        color: "#6d7175",
      }}
    >
      {n}
    </div>
  );
}

function SubStep({ n, label, children }) {
  return (
    <InlineStack gap="300" blockAlign="start" wrap={false}>
      <div
        style={{
          width: 22,
          height: 22,
          borderRadius: "50%",
          background: "#e0f2fe",
          color: "#0284c7",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 11,
          fontWeight: 700,
          flexShrink: 0,
          marginTop: 2,
        }}
      >
        {n}
      </div>
      <BlockStack gap="050">
        <Text variant="bodyMd" fontWeight="semibold">{label}</Text>
        <Text as="div" variant="bodySm" tone="subdued">{children}</Text>
      </BlockStack>
    </InlineStack>
  );
}

export default function SetupPage() {
  const { optionSetCount, assignmentCount, themeEditorUrl, themeBlockDone } = useLoaderData();
  const themeFetcher = useFetcher();

  const steps = [
    { done: true },
    { done: themeBlockDone },
    { done: optionSetCount > 0 },
    { done: assignmentCount > 0 },
    { done: false },
  ];
  const completedCount = steps.filter((s) => s.done).length;
  const pct = Math.round((completedCount / steps.length) * 100);

  const optionalItems = [
    {
      icon: "🔄",
      title: "Switching apps?",
      badge: "Migration guide",
      badgeTone: "info",
      desc: "Coming from Infinite Options, Bold, SC Product Options or another app? Step-by-step guides with field mapping tables.",
      href: "/app/migrate",
      cta: "Open Migration Guide",
    },
    {
      icon: "📏",
      title: "Size Charts",
      badge: "Automatic",
      badgeTone: "success",
      desc: "Create measurement tables. A 📏 Size Guide button appears on your product pages automatically — no theme editing needed.",
      href: "/app/size-charts",
      cta: "Set up Size Charts",
    },
    {
      icon: "✏️",
      title: "Edit Options in Cart",
      badge: "One-time setup",
      badgeTone: "attention",
      desc: "Let customers edit their custom selections from the cart. Requires pasting one small code snippet into your theme.",
      href: "/app/cart-edit",
      cta: "Set up Edit in Cart",
    },
    {
      icon: "📦",
      title: "Packing Slip / Email",
      badge: "Already working",
      badgeTone: "success",
      desc: "Option values automatically appear in order emails, packing slips, and your admin order view. Nothing to configure.",
      href: "/app/packing-slip",
      cta: "Learn more",
    },
  ];

  return (
    <Page
      title="Setup Guide"
      subtitle="Follow these steps to go live with custom options on your store."
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">

            {/* Progress */}
            <Card>
              <BlockStack gap="300">
                <InlineStack align="space-between">
                  <Text variant="headingMd" as="h2">Your progress</Text>
                  <Text variant="bodyMd" fontWeight="semibold" tone={pct === 100 ? "success" : "subdued"}>
                    {completedCount}/{steps.length} steps complete
                  </Text>
                </InlineStack>
                <ProgressBar progress={pct} tone="success" size="small" />
                {pct === 100 && (
                  <Banner tone="success">
                    <Text as="p">🎉 All set! Your store is fully configured and ready for customers.</Text>
                  </Banner>
                )}
              </BlockStack>
            </Card>

            {/* Steps */}
            <Card>
              <BlockStack gap="0">

                {/* Step 1 – Install */}
                <Box padding="500">
                  <InlineStack gap="400" blockAlign="start" wrap={false}>
                    <StepCircle n={1} done={steps[0].done} />
                    <BlockStack gap="100">
                      <Text variant="headingMd" as="h3">
                        {steps[0].done && <span style={{ color: "#008060", marginRight: 6 }}>✓</span>}
                        Install MaddOptions
                      </Text>
                      <Text variant="bodySm" tone="subdued">
                        The app is installed and connected to your Shopify store. You're good to go.
                      </Text>
                    </BlockStack>
                  </InlineStack>
                </Box>

                <Divider />

                {/* Step 2 – Theme block */}
                <Box padding="500" opacity={steps[1].done ? "0.6" : "1"}>
                  <InlineStack gap="400" blockAlign="start" wrap={false}>
                    <StepCircle n={2} done={steps[1].done} />
                    <BlockStack gap="300">
                      <InlineStack align="space-between" wrap={false}>
                        <Text variant="headingMd" as="h3">
                          {steps[1].done && <span style={{ color: "#008060", marginRight: 6 }}>✓</span>}
                          Add the app block to your product pages
                        </Text>
                        <InlineStack gap="200">
                          {!steps[1].done && themeEditorUrl && (
                            <Button url={themeEditorUrl} external size="slim">Open Theme Editor</Button>
                          )}
                          {steps[1].done ? (
                            <themeFetcher.Form method="post">
                              <input type="hidden" name="intent" value="unmark_theme_done" />
                              <Button submit size="slim" variant="plain" tone="critical">Undo</Button>
                            </themeFetcher.Form>
                          ) : (
                            <themeFetcher.Form method="post">
                              <input type="hidden" name="intent" value="mark_theme_done" />
                              <Button submit size="slim" variant="primary">✓ Mark as done</Button>
                            </themeFetcher.Form>
                          )}
                        </InlineStack>
                      </InlineStack>
                      <Text variant="bodySm" tone="subdued">
                        MaddOptions renders custom option forms through a Shopify Theme App Extension. Add the block once in your theme editor — it will then appear on every product page you assign options to.
                      </Text>
                      {!steps[1].done && (
                        <BlockStack gap="400">
                          <SubStep n="1" label="Open your theme editor">
                            Go to <strong>Online Store → Themes</strong> in your Shopify admin, then click <strong>Customize</strong> on your active theme.
                            {themeEditorUrl && " Or use the button above to jump straight there."}
                          </SubStep>
                          <SubStep n="2" label="Navigate to a Product page template">
                            In the theme editor, use the top dropdown to switch to a <strong>Product</strong> page template (e.g. <em>Default product</em>).
                          </SubStep>
                          <SubStep n="3" label="Add the MaddOptions block">
                            Click <strong>Add block</strong> inside the product section. Select <strong>MaddOptions</strong> from the Apps section. Drag it to position below the Add to Cart button or wherever you want the options to appear.
                          </SubStep>
                          <SubStep n="4" label="Save and preview">
                            Click <strong>Save</strong> in the theme editor. The block is now live on all products that have an option set assigned.
                          </SubStep>
                          <Banner tone="info">
                            <Text as="p" variant="bodySm">
                              <strong>You only need to do this once.</strong> Once placed, the block automatically shows or hides based on whether you have assigned an option set to that specific product. There's nothing else to configure in the theme editor.
                            </Text>
                          </Banner>
                        </BlockStack>
                      )}
                    </BlockStack>
                  </InlineStack>
                </Box>

                <Divider />

                {/* Step 3 – Create option set */}
                <Box padding="500" opacity={steps[2].done ? "0.6" : "1"}>
                  <InlineStack gap="400" blockAlign="start" wrap={false}>
                    <StepCircle n={3} done={steps[2].done} />
                    <BlockStack gap="200">
                      <InlineStack align="space-between" wrap={false}>
                        <Text variant="headingMd" as="h3">
                          {steps[2].done && <span style={{ color: "#008060", marginRight: 6 }}>✓</span>}
                          Create your first option set {optionSetCount > 0 ? `(${optionSetCount} created)` : ""}
                        </Text>
                        {!steps[2].done && (
                          <Button url="/app/option-sets" size="slim" variant="primary">Create Option Set</Button>
                        )}
                        {steps[2].done && (
                          <Button url="/app/option-sets" size="slim">Manage Option Sets</Button>
                        )}
                      </InlineStack>
                      <Text variant="bodySm" tone="subdued">
                        {optionSetCount > 0
                          ? `You have ${optionSetCount} option set${optionSetCount !== 1 ? "s" : ""}. Create more anytime, or assign existing ones to products.`
                          : "Define the custom fields customers will see when viewing your products — text inputs, colour swatches, file uploads, dropdowns, and more."}
                      </Text>
                      {optionSetCount === 0 && (
                        <Button variant="plain" url="/app/templates">📋 Or start from a template</Button>
                      )}
                    </BlockStack>
                  </InlineStack>
                </Box>

                <Divider />

                {/* Step 4 – Assign */}
                <Box padding="500" opacity={steps[3].done ? "0.6" : "1"}>
                  <InlineStack gap="400" blockAlign="start" wrap={false}>
                    <StepCircle n={4} done={steps[3].done} />
                    <BlockStack gap="200">
                      <InlineStack align="space-between" wrap={false}>
                        <Text variant="headingMd" as="h3">
                          {steps[3].done && <span style={{ color: "#008060", marginRight: 6 }}>✓</span>}
                          Assign options to products {assignmentCount > 0 ? `(${assignmentCount} assigned)` : ""}
                        </Text>
                        {!steps[3].done && (
                          <Button url="/app/assignments" size="slim" variant="primary">Assign to Products</Button>
                        )}
                      </InlineStack>
                      <Text variant="bodySm" tone="subdued">
                        {assignmentCount > 0
                          ? `${assignmentCount} product${assignmentCount !== 1 ? "s have" : " has"} an option set assigned and will show the form in your store.`
                          : "Link your option sets to specific products. The app block you added in Step 2 will show the correct form for each product automatically."}
                      </Text>
                    </BlockStack>
                  </InlineStack>
                </Box>

                <Divider />

                {/* Step 5 – Preview */}
                <Box padding="500">
                  <InlineStack gap="400" blockAlign="start" wrap={false}>
                    <StepCircle n={5} done={false} />
                    <BlockStack gap="300">
                      <Text variant="headingMd" as="h3">Preview and test on your storefront</Text>
                      <Text variant="bodySm" tone="subdued">
                        Visit a product page on your store to confirm the custom options form appears and works correctly. Test filling in all fields and adding to cart — the selections should appear in the order as custom line item attributes.
                      </Text>
                      <Banner tone="info">
                        <BlockStack gap="100">
                          <Text as="p" variant="bodySm" fontWeight="semibold">What to check:</Text>
                          <Text as="p" variant="bodySm">
                            • Option form appears below the product description<br />
                            • All fields (dropdowns, text, colour swatches, etc.) are visible and functional<br />
                            • Selecting options and clicking Add to Cart passes the values to the cart<br />
                            • The cart / order confirmation shows the custom attributes
                          </Text>
                        </BlockStack>
                      </Banner>
                    </BlockStack>
                  </InlineStack>
                </Box>

              </BlockStack>
            </Card>

            {/* Optional features */}
            <BlockStack gap="300">
              <Text variant="headingSm" tone="subdued" as="h2">
                OPTIONAL FEATURES — SET UP WHEN YOU'RE READY
              </Text>
              <InlineGrid columns={{ xs: 1, sm: 2 }} gap="400">
                {optionalItems.map((item) => (
                  <Card key={item.href}>
                    <BlockStack gap="300">
                      <InlineStack align="space-between" blockAlign="start">
                        <Text variant="bodyLg">{item.icon}</Text>
                        <Badge tone={item.badgeTone}>{item.badge}</Badge>
                      </InlineStack>
                      <Text variant="headingSm" fontWeight="semibold" as="h3">{item.title}</Text>
                      <Text variant="bodySm" tone="subdued">{item.desc}</Text>
                      <Button url={item.href} size="slim">{item.cta} →</Button>
                    </BlockStack>
                  </Card>
                ))}
              </InlineGrid>
            </BlockStack>

            {/* Help links */}
            <BlockStack gap="300">
              <Text variant="headingSm" tone="subdued" as="h2">EXPLORE</Text>
              <InlineGrid columns={3} gap="400">
                {[
                  { icon: "📋", title: "Templates", desc: "Start from one of our pre-built option set templates to save time.", href: "/app/templates", cta: "Browse Templates" },
                  { icon: "⚙️", title: "Settings", desc: "Customise colours, fonts, and field styles to match your brand.", href: "/app/settings", cta: "Open Settings" },
                  { icon: "💳", title: "Pricing & Plans", desc: "Unlock unlimited option sets, advanced fields, and priority support.", href: "/app/pricing", cta: "View Plans" },
                ].map((item) => (
                  <Card key={item.href}>
                    <BlockStack gap="300">
                      <Text variant="bodyLg">{item.icon}</Text>
                      <Text variant="headingSm" fontWeight="semibold" as="h3">{item.title}</Text>
                      <Text variant="bodySm" tone="subdued">{item.desc}</Text>
                      <Button url={item.href} size="slim">{item.cta}</Button>
                    </BlockStack>
                  </Card>
                ))}
              </InlineGrid>
            </BlockStack>

          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
