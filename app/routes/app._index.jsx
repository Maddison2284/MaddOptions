import { useLoaderData } from "react-router";
import {
  Page,
  Layout,
  Card,
  Text,
  Button,
  Badge,
  Banner,
  BlockStack,
  InlineStack,
  InlineGrid,
  Box,
  Divider,
} from "@shopify/polaris";
import prisma from "../db.server";
import { isDevMode, requireAdmin } from "../auth.server";
import { setCurrentShop } from "../shop-context.server.js";

export async function loader({ request }) {
  if (!isDevMode(request)) {
    await requireAdmin(request);
  } else {
    setCurrentShop("dev-preview.myshopify.com");
  }

  const [optionSetCount, assignmentCount, fieldCount] = await Promise.all([
    prisma.optionSet.count(),
    prisma.productOptionSet.count(),
    prisma.optionField.count(),
  ]);

  const recentSets = await prisma.optionSet.findMany({
    take: 5,
    orderBy: { createdAt: "desc" },
    include: { fields: true, assignments: true },
  });

  return { optionSetCount, assignmentCount, fieldCount, recentSets };
}

function CheckCircle({ done }) {
  if (done) {
    return (
      <div
        style={{
          width: 22,
          height: 22,
          borderRadius: "50%",
          background: "#008060",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          marginTop: 2,
        }}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </div>
    );
  }
  return (
    <div
      style={{
        width: 22,
        height: 22,
        borderRadius: "50%",
        border: "2px solid #babec3",
        flexShrink: 0,
        marginTop: 2,
      }}
    />
  );
}

export default function AppIndex() {
  const { optionSetCount, assignmentCount, fieldCount, recentSets } = useLoaderData();

  const hasOptionSets = optionSetCount > 0;
  const hasAssignments = assignmentCount > 0;
  const allDone = hasOptionSets && hasAssignments;

  const checklistItems = [
    { done: true, label: "Install MaddOptions", sub: null, href: null },
    {
      done: false,
      label: "Add app block to your theme",
      sub: "Place the MaddOptions block on your product page template in the theme editor.",
      href: "/app/setup",
    },
    {
      done: hasOptionSets,
      label: "Create your first option set",
      sub: "Define the custom fields customers will see on your product pages.",
      href: "/app/option-sets",
    },
    {
      done: hasAssignments,
      label: "Assign options to products",
      sub: "Link your option sets to the products that need them.",
      href: "/app/assignments",
    },
  ];

  const quickActions = [
    { href: "/app/option-sets", label: "Manage Option Sets", desc: "Create, edit, and organize your option forms" },
    { href: "/app/assignments", label: "Assign to Products", desc: "Link option sets to specific products" },
    { href: "/app/templates", label: "Browse Templates", desc: "Start from pre-built option set templates" },
    { href: "/app/size-charts", label: "Size Charts", desc: "Create measurement tables for your products" },
    { href: "/app/cart-edit", label: "Edit in Cart", desc: "Let customers edit options from the cart" },
    { href: "/app/settings", label: "App Settings", desc: "Configure display and behaviour defaults" },
    { href: "/app/translations", label: "Translations", desc: "Localize option labels for your markets" },
    { href: "/app/pricing", label: "Pricing & Plan", desc: "View or upgrade your current plan" },
  ];

  return (
    <Page
      title="Dashboard"
      subtitle="Manage your product customization options"
      primaryAction={{ content: "Create Option Set", url: "/app/option-sets" }}
    >
      <BlockStack gap="500">

        {/* Welcome banner — new merchants only */}
        {!hasOptionSets && !hasAssignments && (
          <Banner
            title="Welcome to MaddOptions!"
            tone="success"
            action={{ content: "Build your first option set", url: "/app/option-sets" }}
            secondaryAction={{ content: "Start from a template", url: "/app/templates" }}
          >
            <Text as="p">
              You're set up and ready to go. Create your first option set to start adding custom fields — text inputs,
              color swatches, file uploads, and more — directly on your product pages.
            </Text>
          </Banner>
        )}

        {/* Stat cards */}
        <InlineGrid columns={3} gap="400">
          <Card>
            <BlockStack gap="100">
              <Text variant="heading2xl" as="p">{optionSetCount}</Text>
              <Text variant="headingSm" as="p" fontWeight="semibold">Option Sets</Text>
              <Text variant="bodySm" tone="subdued">Total custom option forms</Text>
            </BlockStack>
          </Card>
          <Card>
            <BlockStack gap="100">
              <Text variant="heading2xl" as="p">{assignmentCount}</Text>
              <Text variant="headingSm" as="p" fontWeight="semibold">Product Assignments</Text>
              <Text variant="bodySm" tone="subdued">Products with custom options</Text>
            </BlockStack>
          </Card>
          <Card>
            <BlockStack gap="100">
              <Text variant="heading2xl" as="p">{fieldCount}</Text>
              <Text variant="headingSm" as="p" fontWeight="semibold">Option Fields</Text>
              <Text variant="bodySm" tone="subdued">Individual field definitions</Text>
            </BlockStack>
          </Card>
        </InlineGrid>

        {/* Main layout */}
        <Layout>
          <Layout.Section>
            <BlockStack gap="400">

              {/* Recent Option Sets */}
              <Card>
                <BlockStack gap="400">
                  <InlineStack align="space-between" blockAlign="center">
                    <Text variant="headingMd" as="h2">Recent Option Sets</Text>
                    {recentSets.length > 0 && (
                      <Button variant="plain" url="/app/option-sets">View all</Button>
                    )}
                  </InlineStack>

                  {recentSets.length === 0 ? (
                    <Box paddingBlock="800">
                      <BlockStack gap="300" inlineAlign="center">
                        <Text variant="headingMd" as="p">No option sets yet</Text>
                        <Text variant="bodySm" tone="subdued" as="p">
                          Create your first option set to start adding custom fields to your products.
                        </Text>
                        <Button url="/app/option-sets">Create Option Set</Button>
                      </BlockStack>
                    </Box>
                  ) : (
                    <BlockStack gap="0">
                      {recentSets.map((set, i) => (
                        <Box key={set.id}>
                          {i > 0 && <Divider />}
                          <Box paddingBlock="300">
                            <InlineStack align="space-between" blockAlign="center">
                              <BlockStack gap="050">
                                <Text variant="bodyMd" fontWeight="semibold">{set.name}</Text>
                                <Text variant="bodySm" tone="subdued">
                                  {set.fields.length} field{set.fields.length !== 1 ? "s" : ""}
                                  {set.assignments.length > 0
                                    ? ` · ${set.assignments.length} product${set.assignments.length !== 1 ? "s" : ""}`
                                    : " · Not assigned"}
                                </Text>
                              </BlockStack>
                              <InlineStack gap="200" blockAlign="center">
                                {set.assignments.length === 0 && (
                                  <Badge tone="attention">Unassigned</Badge>
                                )}
                                <Button size="slim" url={`/app/option-sets?id=${set.id}`}>Edit</Button>
                              </InlineStack>
                            </InlineStack>
                          </Box>
                        </Box>
                      ))}
                    </BlockStack>
                  )}
                </BlockStack>
              </Card>

              {/* Getting Started checklist */}
              {!allDone && (
                <Card>
                  <BlockStack gap="400">
                    <InlineStack align="space-between" blockAlign="start">
                      <BlockStack gap="100">
                        <Text variant="headingMd" as="h2">Getting Started</Text>
                        <Text variant="bodySm" tone="subdued">
                          Follow these steps to go live with custom options.
                        </Text>
                      </BlockStack>
                      <Button variant="plain" url="/app/setup">Full guide</Button>
                    </InlineStack>

                    <BlockStack gap="0">
                      {checklistItems.map((item, i) => (
                        <Box key={i}>
                          {i > 0 && <Divider />}
                          <Box paddingBlock="300">
                            <InlineStack align="space-between" blockAlign="start" wrap={false}>
                              <InlineStack gap="300" blockAlign="start" wrap={false}>
                                <CheckCircle done={item.done} />
                                <BlockStack gap="050">
                                  <Text
                                    variant="bodyMd"
                                    fontWeight={item.done ? "regular" : "semibold"}
                                    tone={item.done ? "subdued" : undefined}
                                  >
                                    {item.label}
                                  </Text>
                                  {!item.done && item.sub && (
                                    <Text variant="bodySm" tone="subdued">{item.sub}</Text>
                                  )}
                                </BlockStack>
                              </InlineStack>
                              {!item.done && item.href && (
                                <Button size="slim" url={item.href}>Start</Button>
                              )}
                            </InlineStack>
                          </Box>
                        </Box>
                      ))}
                    </BlockStack>
                  </BlockStack>
                </Card>
              )}
            </BlockStack>
          </Layout.Section>

          {/* Right sidebar */}
          <Layout.Section variant="oneThird">
            <BlockStack gap="400">
              <Card>
                <BlockStack gap="400">
                  <Text variant="headingMd" as="h2">Quick Actions</Text>
                  <BlockStack gap="200">
                    {quickActions.map((action) => (
                      <Box
                        key={action.href}
                        padding="300"
                        background="bg-surface-secondary"
                        borderRadius="200"
                      >
                        <InlineStack align="space-between" blockAlign="center" wrap={false}>
                          <BlockStack gap="025">
                            <Text variant="bodyMd" fontWeight="semibold">{action.label}</Text>
                            <Text variant="bodySm" tone="subdued">{action.desc}</Text>
                          </BlockStack>
                          <Button variant="plain" url={action.href}>→</Button>
                        </InlineStack>
                      </Box>
                    ))}
                  </BlockStack>
                </BlockStack>
              </Card>

              <Box
                padding="400"
                background="bg-surface-secondary"
                borderRadius="200"
              >
                <BlockStack gap="100">
                  <Text variant="headingSm" as="h3">Shopify Integration</Text>
                  <Text variant="bodySm" tone="subdued">
                    This app embeds inside Shopify Admin. Option forms display directly on your product
                    pages via the storefront extension.
                  </Text>
                </BlockStack>
              </Box>
            </BlockStack>
          </Layout.Section>
        </Layout>
      </BlockStack>
    </Page>
  );
}
