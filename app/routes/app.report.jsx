import { useLoaderData, useSearchParams, Link } from "react-router";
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
} from "@shopify/polaris";
import { requireAdmin } from "../auth.server";

const PRICE_RE = /\(\+\$([0-9]+(?:\.[0-9]{1,2})?)\)/;

function parseAddOnPrice(value) {
  const m = String(value || "").match(PRICE_RE);
  return m ? parseFloat(m[1]) : 0;
}

export async function loader({ request }) {
  const { admin } = await requireAdmin(request);
  const url = new URL(request.url);
  const days = parseInt(url.searchParams.get("days") || "30", 10);

  let afterDate = null;
  if (days > 0) {
    const d = new Date();
    d.setDate(d.getDate() - days);
    afterDate = d.toISOString();
  }

  try {
    const queryFilter = afterDate ? `query: "created_at:>=${afterDate.slice(0, 10)}"` : "";
    const response = await admin.graphql(`
      #graphql
      query GetRecentOrders {
        orders(first: 250, sortKey: CREATED_AT, reverse: true, ${queryFilter}) {
          edges {
            node {
              id
              name
              createdAt
              totalPriceSet { shopMoney { amount currencyCode } }
              lineItems(first: 30) {
                edges {
                  node {
                    title
                    quantity
                    customAttributes { key value }
                  }
                }
              }
            }
          }
        }
      }
    `);

    const json = await response.json();
    const rawOrders = json?.data?.orders?.edges?.map((e) => e.node) || [];
    const totalOrdersScanned = rawOrders.length;

    const orders = [];
    const fieldTotals = {};
    const fieldCounts = {};

    for (const order of rawOrders) {
      const lineItems = order.lineItems?.edges?.map((e) => e.node) || [];
      const addOns = [];
      for (const item of lineItems) {
        for (const attr of item.customAttributes || []) {
          const price = parseAddOnPrice(attr.value);
          if (price > 0) {
            const cleanValue = attr.value.replace(PRICE_RE, "").trim();
            addOns.push({ field: attr.key, value: cleanValue, price, product: item.title });
            fieldTotals[attr.key] = (fieldTotals[attr.key] || 0) + price;
            fieldCounts[attr.key] = (fieldCounts[attr.key] || 0) + 1;
          }
        }
      }
      if (addOns.length > 0) {
        orders.push({
          id: order.id,
          name: order.name,
          createdAt: order.createdAt,
          total: parseFloat(order.totalPriceSet?.shopMoney?.amount || 0),
          currency: order.totalPriceSet?.shopMoney?.currencyCode || "USD",
          addOns,
          addOnTotal: addOns.reduce((s, a) => s + a.price, 0),
        });
      }
    }

    const totalAddOnRevenue = Object.values(fieldTotals).reduce((s, v) => s + v, 0);
    const avgAddOnPerOrder = orders.length > 0 ? totalAddOnRevenue / orders.length : 0;
    const totalAddOnItems = Object.values(fieldCounts).reduce((s, v) => s + v, 0);
    const byField = Object.entries(fieldTotals)
      .map(([field, total]) => ({ field, total, count: fieldCounts[field] || 0 }))
      .sort((a, b) => b.total - a.total);
    const currency = orders[0]?.currency || "USD";

    return { orders, totalAddOnRevenue, avgAddOnPerOrder, totalAddOnItems, totalOrdersScanned, byField, currency, days, source: "live" };
  } catch (err) {
    return { orders: [], totalAddOnRevenue: 0, avgAddOnPerOrder: 0, totalAddOnItems: 0, totalOrdersScanned: 0, byField: [], currency: "USD", days, source: "error", error: String(err) };
  }
}

function fmt(n, currency = "USD") {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(n);
}

function fmtDate(iso) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function buildCsv(orders) {
  const rows = [["Order", "Date", "Product", "Field", "Value", "Add-on Price", "Order Total", "Currency"]];
  for (const order of orders) {
    for (const addon of order.addOns) {
      rows.push([order.name, fmtDate(order.createdAt), addon.product, addon.field, addon.value, addon.price.toFixed(2), order.total.toFixed(2), order.currency]);
    }
  }
  return rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
}

function downloadCsv(orders, days) {
  const csv = buildCsv(orders);
  const blob = new Blob([csv], { type: "text/csv" });
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = `addon-sales-${days > 0 ? `last-${days}-days` : "all-time"}.csv`;
  a.click();
  URL.revokeObjectURL(href);
}

const RANGES = [
  { label: "Last 7 days", value: 7 },
  { label: "Last 30 days", value: 30 },
  { label: "Last 90 days", value: 90 },
  { label: "All time", value: 0 },
];

export default function ReportPage() {
  const { orders, totalAddOnRevenue, avgAddOnPerOrder, totalAddOnItems, totalOrdersScanned, byField, currency, days, source, error } = useLoaderData();
  const isError = source === "error";
  const rangeLabel = RANGES.find((r) => r.value === days)?.label || `Last ${days} days`;

  const rangeActions = (
    <InlineStack gap="200">
      <Box background="bg-surface-secondary" borderRadius="200" padding="050">
        <InlineStack gap="100">
          {RANGES.map((r) => (
            <Link
              key={r.value}
              to={`?days=${r.value}`}
              style={{
                display: "inline-block",
                padding: "6px 14px",
                borderRadius: "6px",
                fontSize: 13,
                fontWeight: 600,
                textDecoration: "none",
                background: days === r.value ? "#fff" : "transparent",
                color: days === r.value ? "#202223" : "#6d7175",
                boxShadow: days === r.value ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
              }}
            >
              {r.label}
            </Link>
          ))}
        </InlineStack>
      </Box>
      {orders.length > 0 && (
        <Button onClick={() => downloadCsv(orders, days)} size="slim">⬇ Export CSV</Button>
      )}
    </InlineStack>
  );

  return (
    <Page
      title="Add-on Sales Report"
      subtitle={`Revenue generated from priced option add-ons — ${rangeLabel.toLowerCase()}.`}
      primaryAction={orders.length > 0 ? { content: "⬇ Export CSV", onAction: () => downloadCsv(orders, days) } : undefined}
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">

            {/* Date range tabs */}
            <Box>
              <InlineStack gap="200">
                <Box background="bg-surface-secondary" borderRadius="200" padding="050">
                  <InlineStack gap="050">
                    {RANGES.map((r) => (
                      <Link
                        key={r.value}
                        to={`?days=${r.value}`}
                        style={{
                          display: "inline-block",
                          padding: "6px 14px",
                          borderRadius: "6px",
                          fontSize: 13,
                          fontWeight: 600,
                          textDecoration: "none",
                          background: days === r.value ? "#fff" : "transparent",
                          color: days === r.value ? "#202223" : "#6d7175",
                          boxShadow: days === r.value ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                        }}
                      >
                        {r.label}
                      </Link>
                    ))}
                  </InlineStack>
                </Box>
              </InlineStack>
            </Box>

            {/* Error state */}
            {isError && (
              <Card>
                <BlockStack gap="300">
                  <Banner tone="critical" title="Orders permission not yet granted">
                    <Text as="p">
                      {(error || "").includes("Access denied")
                        ? "The app needs the \"read_orders\" permission but it wasn't included in your last install. This is a one-time Partner Dashboard fix — follow the steps below."
                        : error}
                    </Text>
                  </Banner>
                  {(error || "").includes("Access denied") && (
                    <BlockStack gap="300">
                      <Text variant="headingSm">How to fix this (takes 2 minutes):</Text>
                      <BlockStack gap="0">
                        {[
                          { n: "1", text: "Go to partners.shopify.com → Apps → MaddOptions" },
                          { n: "2", text: "Click Configuration in the left sidebar" },
                          { n: "3", text: 'Under "API access" → "Access scopes", add read_orders to the list and save' },
                          { n: "4", text: "In your dev store, uninstall MaddOptions from Apps, then reinstall it — Shopify will now show the orders permission in the install screen" },
                        ].map((s) => (
                          <Box key={s.n} paddingBlock="200">
                            <InlineStack gap="300" blockAlign="start" wrap={false}>
                              <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#b91c1c", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{s.n}</div>
                              <Text variant="bodySm">{s.text}</Text>
                            </InlineStack>
                          </Box>
                        ))}
                      </BlockStack>
                      <Banner tone="warning">
                        <Text as="p" variant="bodySm">
                          <strong>Why does this happen?</strong> The Shopify Partner Dashboard holds the authoritative list of permissions your app is allowed to request. Updating the local config file isn't enough — the Partner Dashboard must also be updated before Shopify will grant a new scope during install.
                        </Text>
                      </Banner>
                    </BlockStack>
                  )}
                </BlockStack>
              </Card>
            )}

            {/* Stat cards */}
            <InlineGrid columns={{ xs: 2, sm: 4 }} gap="400">
              {[
                { label: "Add-on Revenue", value: fmt(totalAddOnRevenue, currency), sub: rangeLabel, accent: true },
                { label: "Orders with Add-ons", value: orders.length, sub: `of ${totalOrdersScanned} orders scanned` },
                { label: "Avg per Order", value: fmt(avgAddOnPerOrder, currency), sub: "Average add-on value" },
                { label: "Add-on Line Items", value: totalAddOnItems, sub: `${byField.length} unique field${byField.length !== 1 ? "s" : ""}` },
              ].map(({ label, value, sub, accent }) => (
                <Card key={label}>
                  <BlockStack gap="100">
                    <Text variant="bodySm" tone="subdued" fontWeight="semibold">{label}</Text>
                    <Text variant="heading2xl" tone={accent ? "success" : undefined}>{value}</Text>
                    {sub && <Text variant="bodySm" tone="subdued">{sub}</Text>}
                  </BlockStack>
                </Card>
              ))}
            </InlineGrid>

            {orders.length === 0 && !isError ? (
              <Card>
                <BlockStack gap="300" inlineAlign="center">
                  <Box paddingBlock="800">
                    <BlockStack gap="300" inlineAlign="center">
                      <Text variant="heading2xl">📊</Text>
                      <Text variant="headingMd">No add-on revenue yet</Text>
                      <Text variant="bodySm" tone="subdued" alignment="center">
                        Once customers select priced options and check out, their orders will appear here.
                      </Text>
                    </BlockStack>
                  </Box>
                </BlockStack>
              </Card>
            ) : orders.length > 0 ? (
              <InlineGrid columns={{ xs: 1, md: "2fr 1fr" }} gap="400">

                {/* Orders list */}
                <Card padding="0">
                  <BlockStack gap="0">
                    <Box padding="400" borderBlockEndWidth="025" borderColor="border">
                      <InlineStack align="space-between">
                        <Text variant="headingSm" fontWeight="semibold">Orders with add-ons</Text>
                        <Text variant="bodySm" tone="subdued">{orders.length} order{orders.length !== 1 ? "s" : ""}</Text>
                      </InlineStack>
                    </Box>
                    {orders.map((order, i) => (
                      <Box key={order.id} padding="400" borderBlockEndWidth={i < orders.length - 1 ? "025" : "0"} borderColor="border">
                        <BlockStack gap="200">
                          <InlineStack align="space-between" blockAlign="start">
                            <InlineStack gap="200">
                              <Text variant="bodyMd" fontWeight="semibold">{order.name}</Text>
                              <Text variant="bodySm" tone="subdued">{fmtDate(order.createdAt)}</Text>
                            </InlineStack>
                            <BlockStack gap="050" inlineAlign="end">
                              <Text variant="bodyMd" fontWeight="semibold" tone="success">+{fmt(order.addOnTotal, order.currency)}</Text>
                              <Text variant="bodySm" tone="subdued">of {fmt(order.total, order.currency)}</Text>
                            </BlockStack>
                          </InlineStack>
                          <BlockStack gap="100">
                            {order.addOns.map((addon, j) => (
                              <InlineStack key={j} gap="100" wrap={false}>
                                <div style={{ width: 5, height: 5, borderRadius: "50%", background: "#d1d5db", flexShrink: 0, marginTop: 6 }} />
                                <Text variant="bodySm" tone="subdued" truncate>{addon.product}</Text>
                                <Text variant="bodySm" tone="subdued">·</Text>
                                <Text variant="bodySm" fontWeight="semibold">{addon.field}</Text>
                                {addon.value && (
                                  <>
                                    <Text variant="bodySm" tone="subdued">·</Text>
                                    <Text variant="bodySm" truncate>{addon.value}</Text>
                                  </>
                                )}
                                <Text variant="bodySm" fontWeight="semibold" tone="success">+{fmt(addon.price, order.currency)}</Text>
                              </InlineStack>
                            ))}
                          </BlockStack>
                        </BlockStack>
                      </Box>
                    ))}
                  </BlockStack>
                </Card>

                {/* Field breakdown */}
                <Card padding="0">
                  <BlockStack gap="0">
                    <Box padding="400" borderBlockEndWidth="025" borderColor="border">
                      <Text variant="headingSm" fontWeight="semibold">Revenue by field</Text>
                    </Box>
                    {byField.length === 0 ? (
                      <Box padding="400">
                        <Text variant="bodySm" tone="subdued" alignment="center">No data yet.</Text>
                      </Box>
                    ) : byField.map((row, i) => {
                      const pct = totalAddOnRevenue > 0 ? (row.total / totalAddOnRevenue) * 100 : 0;
                      return (
                        <Box key={i} padding="400" borderBlockEndWidth={i < byField.length - 1 ? "025" : "0"} borderColor="border">
                          <BlockStack gap="100">
                            <InlineStack align="space-between" gap="200">
                              <Text variant="bodySm" fontWeight="semibold" truncate>{row.field}</Text>
                              <Text variant="bodySm" fontWeight="semibold">{fmt(row.total, currency)}</Text>
                            </InlineStack>
                            <div style={{ height: 5, borderRadius: 999, background: "#f1f2f4" }}>
                              <div style={{ height: "100%", borderRadius: 999, background: "#008060", width: `${pct}%` }} />
                            </div>
                            <InlineStack align="space-between">
                              <Text variant="bodySm" tone="subdued">{pct.toFixed(0)}% of total</Text>
                              <Text variant="bodySm" tone="subdued">{row.count} time{row.count !== 1 ? "s" : ""}</Text>
                            </InlineStack>
                          </BlockStack>
                        </Box>
                      );
                    })}
                  </BlockStack>
                </Card>

              </InlineGrid>
            ) : null}

          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
