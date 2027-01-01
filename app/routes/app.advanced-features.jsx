import { requireAdmin } from "../auth.server";
import {
  Page,
  Layout,
  Card,
  Text,
  Button,
  Badge,
  BlockStack,
  InlineStack,
  InlineGrid,
  Box,
} from "@shopify/polaris";

export async function loader({ request }) {
  await requireAdmin(request);
  return {};
}

const FEATURES = [
  { icon: "🔀", title: "Conditional Logic", desc: "Show or hide option fields based on the customer's selections — create dynamic, intelligent forms.", status: "available" },
  { icon: "🧮", title: "Min / Max Selections", desc: "Require a minimum or cap a maximum number of choices for checkbox and bundle fields.", status: "available" },
  { icon: "🔢", title: "Quantity Selector", desc: "Let customers specify a quantity for individual option choices in a bundle or add-on.", status: "available" },
  { icon: "📊", title: "Add-on Sales Report", desc: "Track revenue from priced option add-ons across your orders with a built-in report.", status: "available", href: "/app/report" },
  { icon: "📤", title: "Import / Export Option Sets", desc: "Bulk import option sets from a JSON backup or export your current sets for migration.", status: "available", href: "/app/import-export" },
  { icon: "📐", title: "Size Charts", desc: "Create measurement tables with a 📏 Size Guide button that opens a modal on your product pages.", status: "available", href: "/app/size-charts" },
  { icon: "🛒", title: "Edit Options in Cart", desc: "Let customers click 'Edit options' in the cart to return to the product page with selections pre-filled.", status: "available", href: "/app/cart-edit" },
  { icon: "🖨️", title: "Packing Slip / Email", desc: "Custom option values are automatically included in Shopify order emails and packing slips — no setup needed.", status: "available", href: "/app/packing-slip" },
];

export default function AdvancedFeaturesPage() {
  const available = FEATURES.filter((f) => f.status === "available");
  const coming = FEATURES.filter((f) => f.status === "coming");

  return (
    <Page
      title="Advanced Features"
      subtitle="Powerful controls for conditional logic, smart rules, bundles, and enterprise workflows."
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">

            <BlockStack gap="300">
              <Text variant="headingSm" tone="subdued" as="h2">AVAILABLE NOW</Text>
              <InlineGrid columns={{ xs: 1, sm: 2 }} gap="400">
                {available.map((f) => (
                  <Card key={f.title}>
                    <BlockStack gap="300">
                      <InlineStack align="space-between" blockAlign="start">
                        <Text variant="bodyXl">{f.icon}</Text>
                        <Badge tone="success">Available</Badge>
                      </InlineStack>
                      <Text variant="headingSm" fontWeight="semibold" as="h3">{f.title}</Text>
                      <Text variant="bodySm" tone="subdued">{f.desc}</Text>
                      {f.href && (
                        <Button variant="plain" url={f.href} size="slim">Open →</Button>
                      )}
                    </BlockStack>
                  </Card>
                ))}
              </InlineGrid>
            </BlockStack>

            {coming.length > 0 && (
              <BlockStack gap="300">
                <Text variant="headingSm" tone="subdued" as="h2">COMING SOON</Text>
                <InlineGrid columns={{ xs: 1, sm: 2 }} gap="400">
                  {coming.map((f) => (
                    <Box key={f.title} opacity="0.7">
                      <Card>
                        <BlockStack gap="300">
                          <InlineStack align="space-between" blockAlign="start">
                            <Text variant="bodyXl">{f.icon}</Text>
                            <Badge tone="attention">Coming Soon</Badge>
                          </InlineStack>
                          <Text variant="headingSm" fontWeight="semibold" as="h3">{f.title}</Text>
                          <Text variant="bodySm" tone="subdued">{f.desc}</Text>
                        </BlockStack>
                      </Card>
                    </Box>
                  ))}
                </InlineGrid>
              </BlockStack>
            )}

            <Card>
              <InlineStack align="space-between" blockAlign="center" gap="400" wrap={false}>
                <BlockStack gap="100">
                  <Text variant="headingSm" fontWeight="semibold">Configure feature behaviour in Settings</Text>
                  <Text variant="bodySm" tone="subdued">
                    Features like conditional logic and min/max selections can be toggled globally from the app Settings page.
                  </Text>
                </BlockStack>
                <Button url="/app/settings" variant="primary">Open Settings →</Button>
              </InlineStack>
            </Card>

          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
