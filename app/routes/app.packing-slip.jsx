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
import { requireAdmin } from "../auth.server";

export async function loader({ request }) {
  await requireAdmin(request);
  return {};
}

const APPEARS_IN = [
  { icon: "📧", label: "Order confirmation email", note: "Sent to customer right after purchase" },
  { icon: "📦", label: "Packing slip", note: "Print from Admin → Orders → Print" },
  { icon: "🛠️", label: "Admin order view", note: "Visible on every line item in the order" },
  { icon: "🚚", label: "Shipping notifications", note: "Fulfillment & delivery emails" },
  { icon: "📋", label: "Draft orders", note: "Properties carry through automatically" },
  { icon: "🔁", label: "Refund / return view", note: "Properties remain visible" },
];

const PACKING_STEPS = [
  { n: 1, label: "Go to Orders in your Shopify admin", note: "Admin → Orders" },
  { n: 2, label: "Open any order that has custom options", note: "You'll see the properties listed on each line item" },
  { n: 3, label: "Click Print → Print packing slip", note: "The packing slip includes all custom option values automatically" },
];

const ORDER_PREVIEW = [
  ["Engraving text", "Always & forever ❤️"],
  ["Font style", "Script"],
  ["Metal finish", "Rose Gold"],
  ["Gift wrapping", "Yes — please add a ribbon"],
  ["Delivery date", "20 December 2025"],
];

export default function PackingSlipPage() {
  return (
    <Page
      title="Packing Slip / Email"
      subtitle="Custom option values flow automatically to orders, emails, and packing slips."
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">

            <Banner tone="success" title="Nothing to set up — this works automatically">
              <Text as="p">
                Every custom option your customers choose is already stored as a Shopify line item property.
                Shopify automatically includes these properties in order confirmation emails, packing slips, and the
                admin order view — <strong>with zero changes to your theme or templates.</strong>
              </Text>
            </Banner>

            {/* Where it appears */}
            <Card>
              <BlockStack gap="400">
                <Text variant="headingMd" as="h2">Where your option values appear — automatically</Text>
                <InlineGrid columns={{ xs: 2, sm: 3 }} gap="300">
                  {APPEARS_IN.map(({ icon, label, note }) => (
                    <Box key={label} padding="300" background="bg-surface-success" borderRadius="200">
                      <BlockStack gap="100">
                        <Text variant="bodyLg">{icon}</Text>
                        <Text variant="bodyMd" fontWeight="semibold">{label}</Text>
                        <Text variant="bodySm" tone="subdued">{note}</Text>
                        <Text variant="bodySm" tone="success" fontWeight="semibold">✓ Automatic</Text>
                      </BlockStack>
                    </Box>
                  ))}
                </InlineGrid>
              </BlockStack>
            </Card>

            {/* Order mock */}
            <Card>
              <BlockStack gap="400">
                <Text variant="headingMd" as="h2">What your order looks like in the Shopify admin</Text>
                <Text variant="bodySm" tone="subdued">
                  Here's an example of what you'll see in Admin → Orders when you open any order that has custom options:
                </Text>
                <Box
                  borderWidth="025"
                  borderColor="border"
                  borderRadius="200"
                  overflow="hidden"
                >
                  <Box padding="300" background="bg-surface-secondary">
                    <Text variant="bodySm" tone="subdued" fontWeight="semibold">Order #1042 — Jane Smith</Text>
                  </Box>
                  <Divider />
                  <Box padding="400">
                    <BlockStack gap="300">
                      <InlineStack gap="300" blockAlign="start">
                        <Box
                          width="44px"
                          minHeight="44px"
                          background="bg-surface-secondary"
                          borderRadius="100"
                        />
                        <BlockStack gap="050">
                          <Text variant="bodyMd" fontWeight="semibold">Custom Engraved Necklace × 1</Text>
                          <Text variant="bodySm" tone="subdued">£65.00</Text>
                        </BlockStack>
                      </InlineStack>
                      <Box padding="300" background="bg-surface-secondary" borderRadius="100">
                        <BlockStack gap="200">
                          <Text variant="bodySm" fontWeight="semibold">Custom options</Text>
                          {ORDER_PREVIEW.map(([k, v]) => (
                            <InlineStack key={k} gap="300">
                              <Box minWidth="120px">
                                <Text variant="bodySm" tone="subdued">{k}:</Text>
                              </Box>
                              <Text variant="bodySm" fontWeight="semibold">{v}</Text>
                            </InlineStack>
                          ))}
                        </BlockStack>
                      </Box>
                    </BlockStack>
                  </Box>
                </Box>
                <Text variant="bodySm" tone="subdued">
                  Every field your customer filled in appears here automatically — no manual data entry required.
                </Text>
              </BlockStack>
            </Card>

            {/* Packing slip steps */}
            <Card>
              <BlockStack gap="400">
                <Text variant="headingMd" as="h2">How to print a packing slip</Text>
                <BlockStack gap="0">
                  {PACKING_STEPS.map((step, i) => (
                    <Box key={step.n}>
                      {i > 0 && <Divider />}
                      <Box paddingBlock="300">
                        <InlineStack gap="300" blockAlign="start" wrap={false}>
                          <div style={{ width: 28, height: 28, borderRadius: "50%", background: "#1a1a1a", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, flexShrink: 0 }}>
                            {step.n}
                          </div>
                          <BlockStack gap="050">
                            <Text variant="bodyMd" fontWeight="semibold">{step.label}</Text>
                            <Text variant="bodySm" tone="subdued">{step.note}</Text>
                          </BlockStack>
                        </InlineStack>
                      </Box>
                    </Box>
                  ))}
                </BlockStack>
              </BlockStack>
            </Card>

            {/* Email customisation */}
            <Card>
              <BlockStack gap="300">
                <Text variant="headingMd" as="h2">Want to change how options look in emails?</Text>
                <Text variant="bodySm" tone="subdued">
                  The default email layout is fine for most stores — options appear listed under each product. But if you want to customise the formatting, you can edit Shopify's notification template:
                </Text>
                <InlineStack gap="200" wrap>
                  {["Settings", "Notifications", "Order confirmation", "Edit template"].map((s, i, arr) => (
                    <InlineStack key={s} gap="200" blockAlign="center">
                      <Box padding="100" background="bg-surface-secondary" borderRadius="100">
                        <Text variant="bodySm" fontWeight="semibold">{s}</Text>
                      </Box>
                      {i < arr.length - 1 && <Text variant="bodySm" tone="subdued">→</Text>}
                    </InlineStack>
                  ))}
                </InlineStack>
                <Banner tone="warning">
                  <Text as="p">
                    <strong>Note:</strong> This is optional — most merchants never need to change the email template. Only edit it if you want a specific custom layout.
                  </Text>
                </Banner>
              </BlockStack>
            </Card>

            {/* 3PL note */}
            <Card>
              <BlockStack gap="300">
                <Text variant="headingMd" as="h2">Using a warehouse or 3PL system?</Text>
                <Text variant="bodySm" tone="subdued">
                  Custom option values flow automatically to any system that connects to Shopify's Order API. They're available under <code>line_items[].properties</code> on every order webhook and API response.
                </Text>
                <Box padding="400" background="bg-inverse" borderRadius="200">
                  <pre style={{ margin: 0, fontSize: 12, color: "#d4d4d4", fontFamily: "monospace", lineHeight: 1.7, overflowX: "auto" }}>{`"line_items": [
  {
    "title": "Custom Engraved Necklace",
    "properties": [
      { "name": "Engraving text",  "value": "Always & forever" },
      { "name": "Font style",      "value": "Script" },
      { "name": "Metal finish",    "value": "Rose Gold" }
    ]
  }
]`}</pre>
                </Box>
              </BlockStack>
            </Card>

          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
