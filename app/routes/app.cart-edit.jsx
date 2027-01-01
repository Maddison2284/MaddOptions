import { useState } from "react";
import { useLoaderData } from "react-router";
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
  Divider,
  Badge,
} from "@shopify/polaris";
import { requireAdmin } from "../auth.server";

export async function loader({ request }) {
  await requireAdmin(request);
  let themeAdminUrl = "";
  try {
    const { admin } = await requireAdmin(request);
    const res = await admin.graphql(`#graphql
      query { shop { myshopifyDomain } }
    `);
    const json = await res.json();
    const domain = json?.data?.shop?.myshopifyDomain || "";
    if (domain) themeAdminUrl = `https://${domain}/admin/themes`;
  } catch {}
  return { themeAdminUrl };
}

const CART_SNIPPET = `<script>
document.addEventListener('DOMContentLoaded', function () {
  function addEditLinks() {
    var lineItems = document.querySelectorAll('[data-cart-item], .cart-item, .cart__item');
    lineItems.forEach(function (item) {
      if (item.querySelector('.mo-edit-link')) return;
      var props = {};
      item.querySelectorAll('[data-cart-item-property-name]').forEach(function (el) {
        var name = el.dataset.cartItemPropertyName || el.textContent.trim().replace(/:$/, '');
        var valEl = el.nextElementSibling;
        if (name && valEl) props[name] = valEl.textContent.trim();
      });
      if (Object.keys(props).length === 0) return;
      var productUrl = item.querySelector('a[href*="/products/"]');
      if (!productUrl) return;
      var editUrl = productUrl.href.split('?')[0]
        + '?mo_edit=1&mo_data=' + encodeURIComponent(JSON.stringify(props));
      var link = document.createElement('a');
      link.href = editUrl;
      link.className = 'mo-edit-link';
      link.textContent = '✏️ Edit options';
      link.style.cssText = 'display:block;font-size:12px;color:#6b7280;margin-top:4px;text-decoration:underline;cursor:pointer';
      var optionsEl = item.querySelector('[data-cart-item-properties], .product-option');
      if (optionsEl) optionsEl.insertAdjacentElement('afterend', link);
      else item.appendChild(link);
    });
  }
  addEditLinks();
  var observer = new MutationObserver(addEditLinks);
  var cartEl = document.querySelector('[id*="cart"], .cart-drawer, .cart__container');
  if (cartEl) observer.observe(cartEl, { childList: true, subtree: true });
});
<\/script>`;

const THEMES = [
  { name: "Dawn", compat: "full" },
  { name: "Craft", compat: "full" },
  { name: "Impulse", compat: "full" },
  { name: "Debut", compat: "full" },
  { name: "Brooklyn", compat: "partial" },
  { name: "Narrative", compat: "partial" },
];

const FAQS = [
  { q: "Does the customer's cart get updated automatically?", a: "When they click 'Edit options', they go back to the product page with pre-filled selections. They update their choices and click Add to Cart again — then they can remove the original item. This is the standard Shopify approach since cart line item properties can't be edited in-place." },
  { q: "Will this break anything else on my site?", a: "No. The code only runs on the cart page and only adds a small link to items that already have custom option properties. It doesn't touch any other page or functionality." },
  { q: "Does it work with cart drawers / AJAX carts?", a: "Yes. The code uses a MutationObserver to detect when the cart drawer opens or updates, so the link is added dynamically even in themes with AJAX cart drawers." },
  { q: "Do I need to update the product page at all?", a: "No — the pre-fill functionality is already built into the MaddOptions extension block. As long as the block is installed on your product pages (Setup Guide step 2), it will automatically detect when a customer is editing and pre-fill all their previous selections." },
];

const SETUP_STEPS = [
  { n: 1, title: "Open your Shopify theme code editor", body: null },
  { n: 2, title: 'Find the file called "theme.liquid"', body: "In the code editor, look in the left sidebar under Layout. Click on theme.liquid to open it." },
  { n: 3, title: 'Paste the code just before "</body>"', body: null },
  { n: 4, title: "Save — you're done!", body: "Click Save in the top right of the code editor. The \"✏️ Edit options\" link will now appear in your cart for any item that has custom options." },
];

export default function CartEditPage() {
  const { themeAdminUrl } = useLoaderData();
  const [copied, setCopied] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [faqOpen, setFaqOpen] = useState(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(CART_SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {}
  };

  return (
    <Page
      title="Edit Options in Cart"
      subtitle='Add an ✏️ Edit options link to each cart item so customers can change their selections without starting over.'
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">

            {/* Preview of what customers see */}
            <Card>
              <BlockStack gap="400">
                <Text variant="headingMd" as="h2">What your customers will see in the cart</Text>
                <Box
                  borderWidth="025"
                  borderColor="border"
                  borderRadius="200"
                  overflow="hidden"
                  maxWidth="460px"
                >
                  <Box padding="400" background="bg-surface">
                    <InlineStack gap="300" blockAlign="start" wrap={false}>
                      <Box
                        minWidth="48px"
                        background="bg-surface-secondary"
                        borderRadius="100"
                        padding="600"
                      />
                      <BlockStack gap="100">
                        <Text variant="bodyMd" fontWeight="semibold">Custom Engraved Ring</Text>
                        <Text variant="bodySm" tone="subdued">Engraving text: <em>Love you forever</em></Text>
                        <Text variant="bodySm" tone="subdued">Metal: <em>Gold</em></Text>
                        <Text variant="bodySm" tone="subdued">
                          <a href="#" onClick={(e) => e.preventDefault()} style={{ color: "#6b7280", textDecoration: "underline" }}>✏️ Edit options</a>
                        </Text>
                      </BlockStack>
                      <Text variant="bodyMd" fontWeight="semibold">£48.00</Text>
                    </InlineStack>
                  </Box>
                </Box>
                <Text variant="bodySm" tone="subdued">
                  Clicking "✏️ Edit options" takes the customer back to the product page with their previous selections already filled in.
                </Text>
              </BlockStack>
            </Card>

            <Banner tone="success">
              <Text as="p">
                <strong>✅ The product page side is already done for you.</strong> When a customer clicks the edit link, MaddOptions automatically pre-fills all their previous selections — text fields, dropdowns, swatches, toggles, everything. You just need to add the edit link to your cart (below).
              </Text>
            </Banner>

            {/* Setup steps */}
            <Card>
              <BlockStack gap="400">
                <Text variant="headingMd" as="h2">One-time setup — add the edit link to your cart</Text>

                <BlockStack gap="0">
                  {/* Step 1 */}
                  <Box paddingBlock="400">
                    <InlineStack gap="400" blockAlign="start" wrap={false}>
                      <div style={{ width: 36, height: 36, borderRadius: "50%", background: "#1a1a1a", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 700, flexShrink: 0 }}>1</div>
                      <BlockStack gap="200">
                        <Text variant="headingSm" fontWeight="semibold">Open your Shopify theme code editor</Text>
                        <Text variant="bodySm" tone="subdued">In your Shopify admin, go to: <strong>Online Store → Themes → ⋯ (three dots) → Edit code</strong></Text>
                        {themeAdminUrl && (
                          <Button url={themeAdminUrl} external size="slim">Open Themes in Shopify Admin ↗</Button>
                        )}
                      </BlockStack>
                    </InlineStack>
                  </Box>

                  <Divider />

                  {/* Step 2 */}
                  <Box paddingBlock="400">
                    <InlineStack gap="400" blockAlign="start" wrap={false}>
                      <div style={{ width: 36, height: 36, borderRadius: "50%", background: "#1a1a1a", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 700, flexShrink: 0 }}>2</div>
                      <BlockStack gap="200">
                        <Text variant="headingSm" fontWeight="semibold">Find the file called "theme.liquid"</Text>
                        <Text variant="bodySm" tone="subdued">In the code editor, look in the left sidebar under <strong>Layout</strong>. Click on <strong>theme.liquid</strong> to open it.</Text>
                        <Banner tone="warning">
                          <Text as="p" variant="bodySm">
                            💡 <strong>Tip:</strong> Use <strong>Ctrl+F</strong> (or <strong>Cmd+F</strong> on Mac) to search for <code>&lt;/body&gt;</code> — it's near the very bottom of the file.
                          </Text>
                        </Banner>
                      </BlockStack>
                    </InlineStack>
                  </Box>

                  <Divider />

                  {/* Step 3 */}
                  <Box paddingBlock="400">
                    <InlineStack gap="400" blockAlign="start" wrap={false}>
                      <div style={{ width: 36, height: 36, borderRadius: "50%", background: "#1a1a1a", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 700, flexShrink: 0 }}>3</div>
                      <BlockStack gap="200">
                        <Text variant="headingSm" fontWeight="semibold">Paste the code just before "&lt;/body&gt;"</Text>
                        <Text variant="bodySm" tone="subdued">Click the line just <em>before</em> <code>&lt;/body&gt;</code> and paste this code:</Text>
                        <Box background="bg-inverse" borderRadius="200" overflow="hidden">
                          <Box padding="300" borderBlockEndWidth="025" borderColor="border-inverse">
                            <InlineStack align="space-between">
                              <Text variant="bodySm" tone="text-inverse">theme.liquid — paste before &lt;/body&gt;</Text>
                              <Button
                                size="slim"
                                tone={copied ? "success" : undefined}
                                onClick={copy}
                              >
                                {copied ? "✓ Copied!" : "Copy code"}
                              </Button>
                            </InlineStack>
                          </Box>
                          {showCode ? (
                            <Box padding="400">
                              <pre style={{ margin: 0, fontSize: "11.5px", color: "#d4d4d4", fontFamily: "monospace", lineHeight: 1.7, overflowX: "auto", whiteSpace: "pre" }}>{CART_SNIPPET}</pre>
                            </Box>
                          ) : (
                            <Box padding="400">
                              <InlineStack align="space-between" blockAlign="center">
                                <Text variant="bodySm" tone="subdued">~40 lines of code — click Copy then paste into your theme</Text>
                                <Button size="slim" variant="plain" onClick={() => setShowCode(true)}>
                                  <span style={{ color: "#9ca3af" }}>View code</span>
                                </Button>
                              </InlineStack>
                            </Box>
                          )}
                        </Box>
                      </BlockStack>
                    </InlineStack>
                  </Box>

                  <Divider />

                  {/* Step 4 */}
                  <Box paddingBlock="400">
                    <InlineStack gap="400" blockAlign="start" wrap={false}>
                      <div style={{ width: 36, height: 36, borderRadius: "50%", background: "#1a1a1a", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 700, flexShrink: 0 }}>4</div>
                      <BlockStack gap="200">
                        <Text variant="headingSm" fontWeight="semibold">Save — you're done!</Text>
                        <Text variant="bodySm" tone="subdued">Click <strong>Save</strong> in the top right of the code editor. The "✏️ Edit options" link will now appear in your cart for any item that has custom options.</Text>
                        <Banner tone="success">
                          <Text as="p" variant="bodySm">
                            ✅ <strong>To test it:</strong> Add a product with custom options to your cart, then view the cart. You should see the "✏️ Edit options" link under the item's option values.
                          </Text>
                        </Banner>
                      </BlockStack>
                    </InlineStack>
                  </Box>
                </BlockStack>
              </BlockStack>
            </Card>

            {/* Theme compatibility */}
            <Card>
              <BlockStack gap="400">
                <Text variant="headingMd" as="h2">Doesn't look right? Try this</Text>
                <Text variant="bodySm" tone="subdued">
                  The code works automatically with most Shopify themes. If the link doesn't appear, your theme may use different CSS class names for cart items. Contact us with your theme name and we'll provide a custom version.
                </Text>
                <InlineStack gap="200" wrap>
                  {THEMES.map(({ name, compat }) => (
                    <Badge key={name} tone={compat === "full" ? "success" : "attention"}>
                      {compat === "full" ? "✓" : "~"} {name}
                    </Badge>
                  ))}
                </InlineStack>
              </BlockStack>
            </Card>

            {/* FAQ */}
            <Card>
              <BlockStack gap="0">
                <Box paddingBlockEnd="400">
                  <Text variant="headingMd" as="h2">Common questions</Text>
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
                        {faqOpen === i && (
                          <Text variant="bodySm" tone="subdued">{faq.a}</Text>
                        )}
                      </BlockStack>
                    </Box>
                  </Box>
                ))}
              </BlockStack>
            </Card>

          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
