import { useState } from "react";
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
  Badge,
  Divider,
  DataTable,
  InlineGrid,
} from "@shopify/polaris";
import { requireAdmin } from "../auth.server";

export async function loader({ request }) {
  await requireAdmin(request);
  return {};
}

const FIELD_MAP = [
  { theirs: "Dropdown / Select",        ours: "Dropdown",       icon: "▾" },
  { theirs: "Text / Short answer",       ours: "Text",           icon: "T" },
  { theirs: "Textarea / Long answer",    ours: "Text area",      icon: "¶" },
  { theirs: "Radio buttons",             ours: "Radio buttons",  icon: "◉" },
  { theirs: "Checkbox / Multi-select",   ours: "Checkboxes",     icon: "☑" },
  { theirs: "Color swatch",              ours: "Color swatch",   icon: "◈" },
  { theirs: "Image swatch / Thumbnail",  ours: "Image swatch",   icon: "🖼" },
  { theirs: "File upload",               ours: "File upload",    icon: "📎" },
  { theirs: "Date picker",               ours: "Date",           icon: "📅" },
  { theirs: "Number / Quantity",         ours: "Number",         icon: "#" },
  { theirs: "Yes / No toggle",           ours: "Toggle",         icon: "⇌" },
  { theirs: "Header / Divider",          ours: "Heading",        icon: "━" },
  { theirs: "Instructions / Note",       ours: "Paragraph",      icon: "ℹ" },
];

const APPS = [
  {
    id: "infinite",
    name: "Infinite Options",
    by: "ShopPad",
    popular: true,
    steps: [
      { title: "Document your current option groups", body: "In Infinite Options, go to Option Sets. For each set, take a screenshot or note down the field types, labels, choices, and which products/collections it applies to. There is no native export — screenshots are the quickest method." },
      { title: "Recreate each option set in MaddOptions", body: "Go to Option Builder → New Option Set. Add the same fields, matching types using the mapping table below. Tip: browse our Templates first — many common setups (clothing sizes, personalisation, bundles) are already built for you." },
      { title: "Assign to the same products", body: "Go to Assignments and link each option set to the same products or collections you had in Infinite Options. You can assign by individual product, collection, or tag." },
      { title: "Add the MaddOptions block to your theme", body: "If you haven't done this yet, follow Setup Guide → Step 2. You only need to do this once — the block automatically shows/hides per product based on your assignments." },
      { title: "Test on a product page", body: "Open a product page in your storefront and confirm the MaddOptions form appears correctly. Add to cart and check that your option selections appear as order attributes in the cart." },
      { title: "Disable Infinite Options", body: "Once you're happy everything is working, go to your Shopify admin → Apps and disable Infinite Options. Wait a week before fully uninstalling it — this preserves any historical order data it may have stored." },
    ],
    tip: { tone: "info", title: "Easy migration", body: "Infinite Options uses \"Option Sets\" — exactly the same model as MaddOptions. Each Option Set = one MaddOptions Option Set. The field types are almost 1:1, making this one of the easiest migrations." },
  },
  {
    id: "bold",
    name: "Bold Product Options",
    by: "Bold Commerce",
    popular: true,
    steps: [
      { title: "Export your options from Bold", body: "In Bold Product Options, go to Options → Option Sets. Use the Export button to download a CSV file. Open it in Excel or Google Sheets — each row represents a field within an option set. Keep this spreadsheet open as your reference." },
      { title: "Map field types using the table below", body: "Bold uses different naming conventions. Use the field type mapping table to identify the equivalent MaddOptions field for each of your Bold option types before you start building." },
      { title: "Recreate option sets in MaddOptions", body: "Create a new Option Set for each Bold Option Set. Use the CSV as your guide — add fields in the same order, with the same choices and prices. Our Templates page has pre-built sets that may save you time." },
      { title: "Assign to products or collections", body: "Go to Assignments and link each option set to the same products or collections defined in your Bold CSV (look for the product_id or collection_handle columns)." },
      { title: "Add the theme block and test", body: "Follow Setup Guide → Step 2 to add the MaddOptions block to your theme if you haven't already. Then test on a live product page." },
      { title: "Deactivate Bold Product Options", body: "In your Shopify admin, go to Apps → Bold Product Options and click Disable. Bold charges a monthly fee even when disabled, so remember to uninstall once you've confirmed everything is working in MaddOptions." },
    ],
    tip: { tone: "success", title: "CSV tip", body: "Bold's CSV export is very detailed. The key columns to look at are: option_set_name, option_name (= field label), option_type, and values (comma-separated choices). Each unique option_set_name in the CSV becomes one Option Set in MaddOptions." },
  },
  {
    id: "sc",
    name: "SC Product Options",
    by: "formerly Powerful Product Options",
    popular: false,
    steps: [
      { title: "List all your option templates", body: "In SC Product Options, go to Option Templates. Write down or screenshot each template — the name, each option (field), its type, and its values (choices). SC doesn't have a bulk export, so this needs to be done manually." },
      { title: "Recreate as Option Sets in MaddOptions", body: "Each SC template = one MaddOptions Option Set. Create them in Option Builder, matching field labels and types. Use the field mapping table below to translate SC field types to MaddOptions equivalents." },
      { title: "Re-assign to products", body: "In SC, check which products or collections each template is applied to (via Product Customizations). Recreate those assignments in MaddOptions → Assignments." },
      { title: "Add the MaddOptions theme block", body: "Follow Setup Guide → Step 2. SC Product Options likely injected its own theme code — the MaddOptions block is separate and will not conflict, but you should add it before disabling SC." },
      { title: "Test and then uninstall SC", body: "After confirming options appear correctly on your store, disable SC Product Options from Apps. Their options widget may still appear until fully removed — check their documentation for how to remove the theme liquid snippet they installed." },
    ],
    tip: { tone: "warning", title: "Check your theme files", body: "SC Product Options often injects custom Liquid code directly into your theme (usually in product.liquid or theme.liquid). After disabling SC, check your theme code for any leftover SC snippets to keep your theme clean." },
  },
  {
    id: "hulk",
    name: "Hulk Product Options",
    by: "HulkApps",
    popular: false,
    steps: [
      { title: "Review your current option sets", body: "Open Hulk Product Options and go to Option Sets. Note the name of each set, the fields it contains, types, and choices. There is no export — document this manually." },
      { title: "Recreate in MaddOptions Option Builder", body: "Build a matching Option Set in MaddOptions for each Hulk option set. The field types are very similar — use the mapping table below to match types. Hulk's \"Date\" and \"Time\" fields map to MaddOptions Date and Text respectively." },
      { title: "Assign to the same products", body: "Check which products or collections each Hulk option set covers and replicate those assignments in MaddOptions → Assignments." },
      { title: "Add the MaddOptions theme block", body: "Follow Setup Guide → Step 2 to add the block to your product page template in the theme editor." },
      { title: "Disable Hulk Product Options", body: "Once confirmed working, disable Hulk via Apps in your Shopify admin. Like most option apps, Hulk may have added Liquid snippets to your theme — check your theme files for any hulk_product_options references and remove them." },
    ],
    tip: { tone: "info", title: "Straightforward migration", body: "Hulk uses a very similar structure to MaddOptions — Option Sets with Fields and Choices. The concepts translate directly. Most Hulk migrations take under an hour depending on the number of option sets." },
  },
  {
    id: "customizer",
    name: "Product Customizer",
    by: "Product Customizer",
    popular: false,
    steps: [
      { title: "Document your customization groups", body: "In Product Customizer, go to Customizations and list all your groups — the title, each option in the group (type + choices), and which products it's applied to." },
      { title: "Recreate as Option Sets in MaddOptions", body: "Create one Option Set per customization group. Match field types using the table below. Product Customizer's \"Image\" type maps to MaddOptions' Image Swatch; \"List\" maps to Radio or Dropdown depending on how many items it has." },
      { title: "Assign to products", body: "In MaddOptions → Assignments, assign each option set to the same products. Product Customizer is product-level only, so this should be a direct 1:1 mapping." },
      { title: "Add block, test, then uninstall", body: "Follow Setup Guide → Step 2, then test on a product page. Once confirmed, uninstall Product Customizer from your Shopify admin. They inject a script tag via their app — it will be removed automatically when you uninstall." },
    ],
    tip: { tone: "info", title: "Product-level only", body: "Product Customizer is product-level only (no collection-level option sets). Your migration is straightforward: one customization group in Product Customizer = one option set in MaddOptions, assigned to that same product." },
  },
];

const GENERAL_STEPS = [
  { n: "1", icon: "📸", label: "Document", desc: "Screenshot or export your existing option sets from your current app." },
  { n: "2", icon: "🔨", label: "Recreate", desc: "Build matching option sets in MaddOptions using our Option Builder or Templates." },
  { n: "3", icon: "🔗", label: "Assign", desc: "Link option sets to the same products or collections." },
  { n: "4", icon: "🧩", label: "Add block", desc: "Add the MaddOptions theme block to your product page (once, in the theme editor)." },
  { n: "5", icon: "✅", label: "Test", desc: "Confirm options appear correctly on a live product page before switching over." },
  { n: "6", icon: "🗑️", label: "Disable old app", desc: "Pause then uninstall your old app. Don't rush — overlap for a few days while testing." },
];

export default function MigratePage() {
  const [openApp, setOpenApp] = useState("infinite");
  const activeApp = APPS.find((a) => a.id === openApp);

  return (
    <Page
      title="Switching from another app?"
      subtitle="Step-by-step migration guides for the most popular product options apps on Shopify."
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="600">

            {/* General process */}
            <Card>
              <BlockStack gap="400">
                <Text variant="headingMd" as="h2">The general process — works for any app</Text>
                <InlineGrid columns={{ xs: 2, md: 3 }} gap="400">
                  {GENERAL_STEPS.map((s) => (
                    <InlineStack key={s.n} gap="300" blockAlign="start" wrap={false}>
                      <div
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: "50%",
                          background: "#008060",
                          color: "#fff",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 11,
                          fontWeight: 700,
                          flexShrink: 0,
                        }}
                      >
                        {s.n}
                      </div>
                      <BlockStack gap="050">
                        <Text variant="bodyMd" fontWeight="semibold">{s.icon} {s.label}</Text>
                        <Text variant="bodySm" tone="subdued">{s.desc}</Text>
                      </BlockStack>
                    </InlineStack>
                  ))}
                </InlineGrid>
              </BlockStack>
            </Card>

            {/* App-specific guides */}
            <BlockStack gap="300">
              <Text variant="headingSm" tone="subdued" as="h2">APP-SPECIFIC GUIDES</Text>

              {/* Tab buttons */}
              <InlineStack gap="200" wrap>
                {APPS.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => setOpenApp(app.id)}
                    style={{
                      padding: "8px 16px",
                      borderRadius: "8px",
                      border: openApp === app.id ? "2px solid #008060" : "1px solid #e1e3e5",
                      background: openApp === app.id ? "#f0fdf9" : "#fff",
                      color: openApp === app.id ? "#008060" : "#6d7175",
                      fontWeight: openApp === app.id ? 700 : 500,
                      fontSize: 13,
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    {app.name}
                    {app.popular && (
                      <span
                        style={{
                          fontSize: 9,
                          fontWeight: 700,
                          padding: "1px 6px",
                          borderRadius: 999,
                          background: "#f0fdf9",
                          color: "#008060",
                          border: "1px solid #86efac",
                        }}
                      >
                        Popular
                      </span>
                    )}
                  </button>
                ))}
              </InlineStack>

              {/* Active guide */}
              {activeApp && (
                <Card>
                  <BlockStack gap="400">
                    <BlockStack gap="050">
                      <Text variant="headingLg" as="h2">{activeApp.name}</Text>
                      <Text variant="bodySm" tone="subdued">by {activeApp.by}</Text>
                    </BlockStack>

                    {activeApp.tip && (
                      <Banner tone={activeApp.tip.tone} title={activeApp.tip.title}>
                        <Text as="p">{activeApp.tip.body}</Text>
                      </Banner>
                    )}

                    <BlockStack gap="0">
                      {activeApp.steps.map((s, i) => (
                        <Box key={i}>
                          {i > 0 && <Divider />}
                          <Box paddingBlock="400">
                            <InlineStack gap="300" blockAlign="start" wrap={false}>
                              <div
                                style={{
                                  width: 26,
                                  height: 26,
                                  borderRadius: "50%",
                                  background: "#008060",
                                  color: "#fff",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  fontSize: 12,
                                  fontWeight: 700,
                                  flexShrink: 0,
                                  marginTop: 2,
                                }}
                              >
                                {i + 1}
                              </div>
                              <BlockStack gap="100">
                                <Text variant="bodyMd" fontWeight="semibold">{s.title}</Text>
                                <Text variant="bodySm" tone="subdued">{s.body}</Text>
                              </BlockStack>
                            </InlineStack>
                          </Box>
                        </Box>
                      ))}
                    </BlockStack>
                  </BlockStack>
                </Card>
              )}
            </BlockStack>

            {/* Field type mapping */}
            <BlockStack gap="300">
              <Text variant="headingSm" tone="subdued" as="h2">
                FIELD TYPE REFERENCE — WHAT'S THE EQUIVALENT IN MADDOPTIONS?
              </Text>
              <Card padding="0">
                <DataTable
                  columnContentTypes={["text", "text"]}
                  headings={["Other app field type", "MaddOptions equivalent"]}
                  rows={FIELD_MAP.map((row) => [
                    row.theirs,
                    <Box key={row.ours}>
                      <Badge tone="success">{row.icon} {row.ours}</Badge>
                    </Box>,
                  ])}
                />
              </Card>
            </BlockStack>

            {/* Next steps */}
            <Card>
              <BlockStack gap="400">
                <Text variant="headingMd" as="h2">Ready to start? Here's where to go next</Text>
                <InlineGrid columns={{ xs: 2, md: 4 }} gap="300">
                  {[
                    { icon: "📋", label: "Browse Templates", desc: "Start from a pre-built option set to save setup time.", href: "/app/templates" },
                    { icon: "🔨", label: "Option Builder", desc: "Create and edit option sets from scratch.", href: "/app/option-sets" },
                    { icon: "🔗", label: "Assign to Products", desc: "Link your option sets to specific products or collections.", href: "/app/assignments" },
                    { icon: "🧭", label: "Setup Guide", desc: "Full walkthrough from install to live — including adding the theme block.", href: "/app/setup" },
                  ].map((item) => (
                    <Box
                      key={item.href}
                      padding="300"
                      background="bg-surface-secondary"
                      borderRadius="200"
                    >
                      <BlockStack gap="200">
                        <Text variant="bodyLg">{item.icon}</Text>
                        <Text variant="bodyMd" fontWeight="semibold">{item.label}</Text>
                        <Text variant="bodySm" tone="subdued">{item.desc}</Text>
                        <Button url={item.href} size="slim" variant="plain">{item.label} →</Button>
                      </BlockStack>
                    </Box>
                  ))}
                </InlineGrid>
              </BlockStack>
            </Card>

          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
