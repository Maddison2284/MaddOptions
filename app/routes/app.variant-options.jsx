import { useState, useEffect } from "react";
import { useLoaderData, useFetcher } from "react-router";
import {
  Page,
  Layout,
  Card,
  Text,
  Button,
  BlockStack,
  InlineStack,
  InlineGrid,
  Box,
  Divider,
  TextField,
  EmptyState,
  DataTable,
} from "@shopify/polaris";
import prisma from "../db.server";
import { requireAdmin } from "../auth.server";
import { withEmbeddedParams } from "../utils/embedded";

export async function loader({ request }) {
  await requireAdmin(request);

  const fields = await prisma.optionField.findMany({
    where: { type: { in: ["color", "image"] } },
    include: {
      optionSet: { select: { id: true, name: true } },
      choices: {
        where: {
          AND: [
            { linkedVariantId: { not: null } },
            { linkedVariantId: { not: "" } },
          ],
        },
        select: { id: true, label: true, colorHex: true, imageUrl: true, linkedVariantId: true },
      },
    },
  });

  const linkedFields = fields.filter((f) => f.choices.length > 0);
  return { linkedFields };
}

function VariantTable({ product, onBack, copied, onCopy }) {
  const fetcher = useFetcher();

  useEffect(() => {
    fetcher.load(withEmbeddedParams(`/api/variant-lookup?productId=${encodeURIComponent(product.id)}`));
  }, [product.id]);

  const variants = fetcher.data?.variants || [];

  return (
    <BlockStack gap="300">
      <InlineStack gap="200" blockAlign="center">
        <Button variant="plain" onClick={onBack}>← Back to results</Button>
        <Text variant="bodyMd" fontWeight="semibold">{product.title}</Text>
      </InlineStack>
      {fetcher.state !== "idle" && (
        <Text variant="bodySm" tone="subdued">Loading variants…</Text>
      )}
      {variants.length > 0 && (
        <DataTable
          columnContentTypes={["text", "text", "text"]}
          headings={["Variant", "Variant GID", ""]}
          rows={variants.map((v) => [
            <BlockStack key={v.id} gap="050">
              <Text variant="bodyMd" fontWeight="semibold">{v.title}</Text>
              {v.price && <Text variant="bodySm" tone="subdued">from ${v.price}</Text>}
              {v.sku && <Text variant="bodySm" tone="subdued">SKU: {v.sku}</Text>}
            </BlockStack>,
            <Text key={v.id + "id"} variant="bodySm">
              <code style={{ fontFamily: "monospace", fontSize: 11, wordBreak: "break-all" }}>{v.id}</code>
            </Text>,
            <Button
              key={v.id + "copy"}
              size="slim"
              tone={copied === v.id ? "success" : undefined}
              onClick={() => onCopy(v.id, v.id)}
            >
              {copied === v.id ? "✓ Copied" : "Copy ID"}
            </Button>,
          ])}
        />
      )}
      {fetcher.data && variants.length === 0 && (
        <Text variant="bodySm" tone="subdued">No variants found for this product.</Text>
      )}
    </BlockStack>
  );
}

function VariantLookup() {
  const fetcher = useFetcher();
  const [query, setQuery] = useState("");
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [copied, setCopied] = useState(null);

  function searchProducts() {
    if (query.trim()) {
      fetcher.load(withEmbeddedParams(`/api/product-search?q=${encodeURIComponent(query)}&type=product`));
    }
  }

  function copyToClipboard(text, key) {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(null), 2000);
    });
  }

  const products = fetcher.data?.items || [];
  const isSearching = fetcher.state !== "idle";

  return (
    <Card>
      <BlockStack gap="400">
        <BlockStack gap="100">
          <Text variant="headingMd" as="h2">🔍 Variant ID Lookup Tool</Text>
          <Text variant="bodySm" tone="subdued">
            Search for a product to see all its Shopify variant IDs. Copy the IDs and paste them into the Linked Variant ID field on each choice in your option set.
          </Text>
        </BlockStack>

        <InlineStack gap="200" blockAlign="end">
          <div style={{ flex: 1 }}>
            <TextField
              label="Search products"
              labelHidden
              value={query}
              onChange={(v) => setQuery(v)}
              onKeyDown={(e) => e.key === "Enter" && searchProducts()}
              placeholder="Search products by name…"
              autoComplete="off"
            />
          </div>
          <Button
            onClick={searchProducts}
            disabled={isSearching || !query.trim()}
            loading={isSearching}
          >
            Search
          </Button>
        </InlineStack>

        {products.length > 0 && !selectedProduct && (
          <BlockStack gap="200">
            {products.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedProduct(p)}
                style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", border: "1px solid #e1e3e5", borderRadius: 8, background: "#fff", cursor: "pointer", textAlign: "left" }}
              >
                {p.image
                  ? <img src={p.image} alt={p.title} style={{ width: 36, height: 36, objectFit: "cover", borderRadius: 6, border: "1px solid #e1e3e5" }} />
                  : <div style={{ width: 36, height: 36, borderRadius: 6, background: "#f1f2f4", display: "flex", alignItems: "center", justifyContent: "center" }}>📦</div>
                }
                <div style={{ flex: 1 }}>
                  <Text variant="bodyMd" fontWeight="semibold">{p.title}</Text>
                  {p.price && <Text variant="bodySm" tone="subdued">from ${p.price}</Text>}
                </div>
                <Text variant="bodySm" tone="interactive">View variants →</Text>
              </button>
            ))}
          </BlockStack>
        )}

        {selectedProduct && (
          <VariantTable product={selectedProduct} onBack={() => setSelectedProduct(null)} copied={copied} onCopy={copyToClipboard} />
        )}
      </BlockStack>
    </Card>
  );
}

const SETUP_STEPS = [
  { n: 1, title: "Create a Color Swatch or Image Swatch field", desc: "In the Option Set Builder, add a new field of type Color Swatch or Image Swatch — these are the field types that support variant linking." },
  { n: 2, title: "Add your choices", desc: "Add each choice (e.g. Red, Blue, Green). Set the colour hex or swatch image, and optionally a price add-on." },
  { n: 3, title: "Look up and paste the Variant ID", desc: "Use the Variant ID Lookup Tool above to find the Shopify variant GID for each colour, then paste it into the Linked Variant ID field on that choice." },
  { n: 4, title: "Assign the option set to your product", desc: "Go to Assignments and link the option set to the product. Make sure that product already has the matching variants set up in Shopify." },
  { n: 5, title: "Enable variant availability sync (optional)", desc: "In Settings → Advanced, turn on Variant availability — this automatically disables any choice whose linked variant goes out of stock." },
];

const FAQS = [
  { q: "Do I need Shopify Variants to use MaddOptions?", a: "No. Most merchants use MaddOptions without any variant linking — for personalisation fields, swatches, file uploads, and add-on pricing. Variant linking is an optional advanced feature only needed when you want Shopify to track inventory per option choice." },
  { q: "My product has more than 100 combinations. What do I do?", a: "Keep 1–2 core Shopify variants (e.g. Size) and add the remaining options as MaddOptions fields. You avoid Shopify's 100-combination limit while still charging add-on prices per choice." },
  { q: "Can I charge different prices per choice without variant linking?", a: "Yes — every choice has its own Add-on Price field. When a customer picks that choice, the price is added on top of the base product price in the cart." },
  { q: "How do I find a Shopify Variant ID?", a: "Use the Variant ID Lookup Tool above — search for your product and copy the variant GID directly. You can also find it in Shopify Admin → Products → click a variant → the URL contains the numeric ID." },
  { q: "What does 'Enable variant availability' in Settings do?", a: "When turned on, the storefront widget automatically disables (greys out) any choice whose linked Shopify variant is out of stock. This keeps the UI in sync with your Shopify inventory automatically." },
];

export default function VariantOptionsPage() {
  const { linkedFields } = useLoaderData();
  const [faqOpen, setFaqOpen] = useState(null);

  return (
    <Page
      title="Variant Options"
      subtitle="Connect MaddOptions choices to Shopify product variants for per-choice inventory tracking."
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">

            <Card>
              <BlockStack gap="200">
                <Text variant="headingMd" tone="success" as="h2">Most merchants don't need variant linking</Text>
                <Text variant="bodySm">
                  MaddOptions works independently of Shopify variants. Add-on pricing, text inputs, colour swatches, file uploads — all work without touching your variants. Variant linking is only needed when you want Shopify to decrement stock for a specific variant when that choice is selected.
                </Text>
              </BlockStack>
            </Card>

            {/* Current variant links */}
            <BlockStack gap="300">
              <Text variant="headingMd" as="h2">Current variant links in your store</Text>
              {linkedFields.length === 0 ? (
                <Card>
                  <BlockStack gap="400" inlineAlign="center">
                    <Text variant="heading2xl">🔗</Text>
                    <BlockStack gap="200" inlineAlign="center">
                      <Text variant="headingMd" as="p">No variant links set up yet</Text>
                      <Text variant="bodySm" tone="subdued" alignment="center">
                        To link a choice to a Shopify variant, open the Option Set Builder, select a Color Swatch or Image Swatch field, and enter the Linked Variant ID on any choice.
                      </Text>
                    </BlockStack>
                    <Button url="/app/option-sets" variant="primary">Open Option Set Builder →</Button>
                  </BlockStack>
                </Card>
              ) : (
                <BlockStack gap="400">
                  {linkedFields.map((field) => (
                    <Card key={field.id}>
                      <BlockStack gap="300">
                        <InlineStack align="space-between">
                          <InlineStack gap="200">
                            <Text variant="headingSm" fontWeight="semibold">{field.label}</Text>
                            <Text variant="bodySm" tone="subdued">{field.optionSet.name}</Text>
                          </InlineStack>
                          <Button variant="plain" url={`/app/option-sets?id=${field.optionSet.id}`}>Edit →</Button>
                        </InlineStack>
                        <DataTable
                          columnContentTypes={["text", "text"]}
                          headings={["Choice", "Linked Variant ID"]}
                          rows={field.choices.map((c) => [
                            <InlineStack key={c.id} gap="200" blockAlign="center">
                              {c.colorHex && <div style={{ width: 20, height: 20, borderRadius: "50%", background: c.colorHex, border: "1px solid #e1e3e5" }} />}
                              {c.imageUrl && <img src={c.imageUrl} alt={c.label} style={{ width: 24, height: 24, objectFit: "cover", borderRadius: 4 }} />}
                              <Text variant="bodyMd" fontWeight="semibold">{c.label}</Text>
                            </InlineStack>,
                            <code key={c.id + "id"} style={{ fontFamily: "monospace", fontSize: 12 }}>{c.linkedVariantId}</code>,
                          ])}
                        />
                      </BlockStack>
                    </Card>
                  ))}
                </BlockStack>
              )}
            </BlockStack>

            {/* Lookup tool */}
            <BlockStack gap="300">
              <Text variant="headingMd" as="h2">Find Shopify Variant IDs</Text>
              <VariantLookup />
            </BlockStack>

            {/* How to set up */}
            <BlockStack gap="300">
              <Text variant="headingMd" as="h2">How to set up variant linking</Text>
              <Card>
                <BlockStack gap="0">
                  {SETUP_STEPS.map((step, i) => (
                    <Box key={step.n}>
                      {i > 0 && <Divider />}
                      <Box paddingBlock="400">
                        <InlineStack gap="300" blockAlign="start" wrap={false}>
                          <div style={{ width: 30, height: 30, borderRadius: "50%", background: "#008060", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, flexShrink: 0 }}>
                            {step.n}
                          </div>
                          <BlockStack gap="100">
                            <Text variant="bodyMd" fontWeight="semibold">{step.title}</Text>
                            <Text variant="bodySm" tone="subdued">{step.desc}</Text>
                          </BlockStack>
                        </InlineStack>
                      </Box>
                    </Box>
                  ))}
                </BlockStack>
              </Card>
            </BlockStack>

            {/* Comparison */}
            <BlockStack gap="300">
              <Text variant="headingMd" as="h2">Shopify Variants vs MaddOptions — when to use each</Text>
              <InlineGrid columns={2} gap="400">
                {[
                  { label: "Shopify Variants", icon: "📦", points: ["Built into every Shopify product", "Max 3 option types, 100 total combinations", "Each variant has its own SKU, price & stock", "Managed in the Shopify product editor"] },
                  { label: "MaddOptions", icon: "✨", points: ["Unlimited option types and choices", "Works alongside Shopify variants", "Add-on pricing per choice", "Text, file upload, swatches, dropdowns & more", "Optional inventory sync via variant linking"] },
                ].map((side) => (
                  <Card key={side.label}>
                    <BlockStack gap="300">
                      <InlineStack gap="200" blockAlign="center">
                        <Text variant="bodyXl">{side.icon}</Text>
                        <Text variant="headingSm" fontWeight="semibold">{side.label}</Text>
                      </InlineStack>
                      <ul style={{ margin: 0, padding: "0 0 0 18px" }}>
                        {side.points.map((p) => (
                          <li key={p} style={{ marginBottom: 6 }}>
                            <Text variant="bodySm">{p}</Text>
                          </li>
                        ))}
                      </ul>
                    </BlockStack>
                  </Card>
                ))}
              </InlineGrid>
            </BlockStack>

            {/* FAQ */}
            <Card>
              <BlockStack gap="0">
                <Box paddingBlockEnd="400">
                  <Text variant="headingMd" as="h2">Frequently asked questions</Text>
                </Box>
                {FAQS.map((faq, i) => (
                  <Box key={faq.q}>
                    <Divider />
                    <Box paddingBlock="400">
                      <BlockStack gap="200">
                        <button
                          type="button"
                          onClick={() => setFaqOpen(faqOpen === i ? null : i)}
                          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", background: "none", border: "none", cursor: "pointer", textAlign: "left", padding: 0, gap: 16 }}
                        >
                          <Text variant="bodyMd" fontWeight="semibold">{faq.q}</Text>
                          <span style={{ fontSize: 18, color: "#6d7175", flexShrink: 0, transform: faqOpen === i ? "rotate(45deg)" : "none", transition: "transform 0.2s" }}>+</span>
                        </button>
                        {faqOpen === i && <Text variant="bodySm" tone="subdued">{faq.a}</Text>}
                      </BlockStack>
                    </Box>
                  </Box>
                ))}
              </BlockStack>
            </Card>

            <Card>
              <InlineStack align="space-between" blockAlign="center" gap="400" wrap={false}>
                <BlockStack gap="100">
                  <Text variant="headingSm" fontWeight="semibold">Ready to set up your option sets?</Text>
                  <Text variant="bodySm" tone="subdued">Start in the builder — add variant links later when you need per-choice inventory tracking.</Text>
                </BlockStack>
                <Button url="/app/option-sets" variant="primary">Open Builder →</Button>
              </InlineStack>
            </Card>

          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
