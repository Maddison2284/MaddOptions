import { useState, useEffect, useRef, useCallback } from "react";
import { useLoaderData, useFetcher, useRevalidator } from "react-router";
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
  Select,
  TextField,
} from "@shopify/polaris";
import prisma from "../db.server";
import { requireAdmin } from "../auth.server";

export async function loader({ request }) {
  await requireAdmin(request);
  const [assignments, optionSets] = await Promise.all([
    prisma.productOptionSet.findMany({ include: { optionSet: true }, orderBy: { createdAt: "desc" } }),
    prisma.optionSet.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return { assignments, optionSets };
}

export async function action({ request }) {
  await requireAdmin(request);
  const fd = await request.formData();
  const intent = fd.get("intent");

  if (intent === "create") {
    const optionSetId = parseInt(fd.get("optionSetId"), 10);
    const assignmentType = fd.get("assignmentType") || "product";
    const shopifyProductId = fd.get("shopifyProductId") || "";
    const displayTitle = fd.get("displayTitle") || shopifyProductId;
    if (!optionSetId || !shopifyProductId) return { ok: false, error: "Option set and target are required." };
    try {
      await prisma.productOptionSet.upsert({
        where: { shopifyProductId },
        update: { optionSetId, assignmentType, displayTitle },
        create: { shopifyProductId, optionSetId, assignmentType, displayTitle },
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  }

  if (intent === "delete") {
    const id = parseInt(fd.get("assignmentId"), 10);
    await prisma.productOptionSet.delete({ where: { id } });
    return { ok: true };
  }

  return { ok: false, error: "Unknown intent" };
}

const TYPE_META = {
  product: { label: "Product", icon: "📦", tone: "info" },
  collection: { label: "Collection", icon: "📂", tone: "attention" },
  all_products: { label: "All Products", icon: "🌐", tone: "warning" },
};

function SearchPicker({ type, value, onPick, placeholder }) {
  const fetcher = useFetcher();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const debounceRef = useRef(null);
  const wrapRef = useRef(null);

  const search = useCallback((q, t) => {
    fetcher.load(`/api/product-search?q=${encodeURIComponent(q)}&type=${t}`);
  }, []);

  useEffect(() => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { if (open) search(query, type); }, 320);
  }, [query, type, open, search]);

  useEffect(() => { if (open) search("", type); }, [open, type]);

  useEffect(() => {
    function handleClick(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const items = fetcher.data?.items || [];
  const loading = fetcher.state !== "idle";

  if (value) {
    return (
      <InlineStack gap="200" blockAlign="center" wrap={false}>
        <Box padding="300" background="bg-surface-secondary" borderRadius="200" flex="1">
          <InlineStack gap="200" blockAlign="center">
            <Text variant="bodyXl">{TYPE_META[type]?.icon || "📦"}</Text>
            <Text variant="bodyMd" fontWeight="semibold">{value.title}</Text>
          </InlineStack>
        </Box>
        <Button size="slim" onClick={() => onPick(null)}>✕ Change</Button>
      </InlineStack>
    );
  }

  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      <TextField
        label={placeholder}
        labelHidden
        value={query}
        onChange={(v) => { setQuery(v); setOpen(true); }}
        onFocus={() => setOpen(true)}
        placeholder={placeholder}
        prefix={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>}
        loading={loading}
        autoComplete="off"
      />
      {open && (
        <div style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, background: "#fff", border: "1px solid #e1e3e5", borderRadius: 10, boxShadow: "0 8px 24px rgba(0,0,0,0.12)", zIndex: 1000, maxHeight: 280, overflow: "auto" }}>
          {items.length === 0 && !loading && (
            <div style={{ padding: "20px", textAlign: "center", color: "#9ca3af", fontSize: 13 }}>
              {query ? `No ${type === "collection" ? "collections" : "products"} found for "${query}"` : "Start typing to search…"}
            </div>
          )}
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => { onPick(item); setOpen(false); setQuery(""); }}
              style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "10px 14px", border: "none", background: "transparent", cursor: "pointer", textAlign: "left" }}
              onMouseEnter={(e) => e.currentTarget.style.background = "#f6f6f7"}
              onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
            >
              {item.image
                ? <img src={item.image} alt={item.title} style={{ width: 32, height: 32, objectFit: "cover", borderRadius: 6, flexShrink: 0, border: "1px solid #e1e3e5" }} />
                : <div style={{ width: 32, height: 32, borderRadius: 6, background: "#f1f2f4", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, flexShrink: 0 }}>{TYPE_META[type]?.icon}</div>
              }
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "#202223", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.title}</div>
                {item.price && <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 1 }}>${item.price}</div>}
              </div>
              {item.status && item.status !== "ACTIVE" && (
                <span style={{ fontSize: 10, fontWeight: 700, color: "#856404", background: "#fff3cd", padding: "2px 6px", borderRadius: 4, flexShrink: 0 }}>{item.status}</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const ASSIGNMENT_TYPES = [
  { id: "product", label: "Specific Product", icon: "📦", desc: "Show this option set on one product" },
  { id: "collection", label: "Collection", icon: "📂", desc: "Apply to all products in a collection" },
  { id: "all_products", label: "All Products", icon: "🌐", desc: "Show on every product in your store" },
];

function NewAssignmentPanel({ optionSets, onClose, onSaved }) {
  const fetcher = useFetcher();
  const [optionSetId, setOptionSetId] = useState(String(optionSets[0]?.id || ""));
  const [assignmentType, setAssignmentType] = useState("product");
  const [picked, setPicked] = useState(null);
  const [hasResourcePicker, setHasResourcePicker] = useState(false);

  useEffect(() => {
    setHasResourcePicker(typeof window !== "undefined" && typeof window.shopify?.resourcePicker === "function");
  }, []);

  useEffect(() => {
    if (fetcher.data?.ok) { onSaved(); onClose(); }
  }, [fetcher.data]);

  async function openResourcePicker() {
    const resourceTypes = { product: "product", collection: "collection" };
    const result = await window.shopify.resourcePicker({ type: resourceTypes[assignmentType], action: "select" });
    if (result?.length > 0) {
      const r = result[0];
      setPicked({ id: r.id, title: r.title });
    }
  }

  const isSubmitting = fetcher.state !== "idle";
  const canSubmit = optionSetId && (assignmentType === "all_products" || picked);
  const shopifyProductId = assignmentType === "all_products" ? "ALL_PRODUCTS" : picked?.id || "";
  const displayTitle = assignmentType === "all_products" ? "All Products" : picked?.title || "";

  return (
    <Card>
      <BlockStack gap="400">
        <InlineStack align="space-between">
          <Text variant="headingMd" as="h2">New Assignment</Text>
          <Button variant="plain" onClick={onClose}>✕</Button>
        </InlineStack>

        <fetcher.Form method="post">
          <input type="hidden" name="intent" value="create" />
          <input type="hidden" name="shopifyProductId" value={shopifyProductId} />
          <input type="hidden" name="displayTitle" value={displayTitle} />
          <input type="hidden" name="assignmentType" value={assignmentType} />

          <BlockStack gap="400">
            <BlockStack gap="200">
              <Text variant="headingSm">Option Set <span style={{ color: "#d72c0d" }}>*</span></Text>
              <Select
                label="Option Set"
                labelHidden
                name="optionSetId"
                options={optionSets.map((os) => ({ label: os.name, value: String(os.id) }))}
                value={optionSetId}
                onChange={setOptionSetId}
              />
              {optionSets.length === 0 && (
                <Text variant="bodySm" tone="critical">
                  No option sets yet. <a href="/app/option-sets" style={{ color: "#2c6ecb" }}>Create one first →</a>
                </Text>
              )}
            </BlockStack>

            <BlockStack gap="200">
              <Text variant="headingSm">Assign to <span style={{ color: "#d72c0d" }}>*</span></Text>
              <InlineGrid columns={3} gap="300">
                {ASSIGNMENT_TYPES.map((t) => (
                  <label
                    key={t.id}
                    style={{
                      display: "flex", flexDirection: "column", gap: 4,
                      padding: "12px 14px", borderRadius: 10, cursor: "pointer",
                      border: `2px solid ${assignmentType === t.id ? "#008060" : "#e1e3e5"}`,
                      background: assignmentType === t.id ? "#f0fdf4" : "#fff",
                    }}
                  >
                    <input type="radio" name="_assignType" value={t.id} checked={assignmentType === t.id} onChange={() => { setAssignmentType(t.id); setPicked(null); }} style={{ display: "none" }} />
                    <span style={{ fontSize: 18 }}>{t.icon}</span>
                    <Text variant="bodySm" fontWeight="semibold">{t.label}</Text>
                    <Text variant="bodySm" tone="subdued">{t.desc}</Text>
                  </label>
                ))}
              </InlineGrid>
            </BlockStack>

            {assignmentType !== "all_products" && (
              <BlockStack gap="200">
                <InlineStack align="space-between">
                  <Text variant="headingSm">
                    {assignmentType === "collection" ? "Collection" : "Product"} <span style={{ color: "#d72c0d" }}>*</span>
                  </Text>
                  {hasResourcePicker && (
                    <Button variant="plain" size="slim" onClick={openResourcePicker}>Browse with picker →</Button>
                  )}
                </InlineStack>
                <SearchPicker
                  type={assignmentType}
                  value={picked}
                  onPick={setPicked}
                  placeholder={assignmentType === "collection" ? "Search collections…" : "Search products by name…"}
                />
              </BlockStack>
            )}

            {assignmentType === "all_products" && (
              <Banner tone="warning">
                <Text as="p" variant="bodySm">
                  <strong>Heads up:</strong> This will display the selected option set on every product in your store. You can still override this with product-specific or collection-specific assignments.
                </Text>
              </Banner>
            )}

            {fetcher.data?.error && (
              <Banner tone="critical">
                <Text as="p">{fetcher.data.error}</Text>
              </Banner>
            )}

            <InlineStack gap="200">
              <Button submit variant="primary" disabled={!canSubmit || isSubmitting || optionSets.length === 0} loading={isSubmitting}>
                Save Assignment
              </Button>
              <Button onClick={onClose}>Cancel</Button>
            </InlineStack>
          </BlockStack>
        </fetcher.Form>
      </BlockStack>
    </Card>
  );
}

export default function AssignmentsPage() {
  const { assignments, optionSets } = useLoaderData();
  const deleteFetcher = useFetcher();
  const { revalidate } = useRevalidator();
  const [showForm, setShowForm] = useState(false);
  const [filterType, setFilterType] = useState("all");
  const showToast = (msg) => window.shopify?.toast?.show(msg);

  useEffect(() => {
    if (deleteFetcher.state === "idle" && deleteFetcher.data?.ok) {
      showToast("Assignment removed");
    }
  }, [deleteFetcher.state, deleteFetcher.data]);

  const filtered = filterType === "all" ? assignments : assignments.filter((a) => a.assignmentType === filterType);
  const grouped = {};
  filtered.forEach((a) => {
    const key = a.optionSet.id;
    if (!grouped[key]) grouped[key] = { optionSet: a.optionSet, items: [] };
    grouped[key].items.push(a);
  });
  const groupList = Object.values(grouped);

  const counts = { product: 0, collection: 0, all_products: 0 };
  assignments.forEach((a) => { counts[a.assignmentType] = (counts[a.assignmentType] || 0) + 1; });

  const FILTER_OPTIONS = [
    { key: "all", label: `All (${assignments.length})` },
    { key: "product", label: `Products (${counts.product})` },
    { key: "collection", label: `Collections (${counts.collection})` },
    { key: "all_products", label: `Store-wide (${counts.all_products})` },
  ];

  return (
    <Page
      title="Assignments"
      subtitle="Link option sets to specific products, collections, or your entire store."
      primaryAction={{ content: "+ New Assignment", onAction: () => setShowForm(true), disabled: showForm }}
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">

            {showForm && (
              <NewAssignmentPanel
                optionSets={optionSets}
                onClose={() => setShowForm(false)}
                onSaved={() => { revalidate(); setShowForm(false); showToast("Assignment saved"); }}
              />
            )}

            {assignments.length > 0 && (
              <InlineStack gap="200" wrap>
                {FILTER_OPTIONS.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setFilterType(f.key)}
                    style={{
                      padding: "5px 14px", borderRadius: 20,
                      border: `1px solid ${filterType === f.key ? "#008060" : "#e1e3e5"}`,
                      background: filterType === f.key ? "#008060" : "#fff",
                      color: filterType === f.key ? "#fff" : "#374151",
                      fontSize: 12, fontWeight: 600, cursor: "pointer",
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </InlineStack>
            )}

            {assignments.length === 0 && !showForm ? (
              <Card>
                <BlockStack gap="400" inlineAlign="center">
                  <Box paddingBlock="800">
                    <BlockStack gap="400" inlineAlign="center">
                      <Text variant="heading2xl">🔗</Text>
                      <Text variant="headingMd">No assignments yet</Text>
                      <Text variant="bodySm" tone="subdued" alignment="center">
                        Create an assignment to show an option set on a specific product, an entire collection, or every product in your store.
                      </Text>
                      <InlineStack gap="200">
                        <Button variant="primary" onClick={() => setShowForm(true)}>+ New Assignment</Button>
                        {optionSets.length === 0 && (
                          <Button url="/app/option-sets">Create Option Set first →</Button>
                        )}
                      </InlineStack>
                    </BlockStack>
                  </Box>
                </BlockStack>
              </Card>
            ) : (
              <BlockStack gap="400">
                {groupList.map(({ optionSet, items }) => (
                  <Card key={optionSet.id} padding="0">
                    <Box padding="400" borderBlockEndWidth="025" borderColor="border">
                      <InlineStack align="space-between" blockAlign="center">
                        <InlineStack gap="300" blockAlign="center">
                          <Box padding="300" background="bg-surface-success" borderRadius="200">
                            <Text variant="bodyLg">🗂</Text>
                          </Box>
                          <BlockStack gap="050">
                            <Text variant="headingSm" fontWeight="semibold">{optionSet.name}</Text>
                            <Text variant="bodySm" tone="subdued">{items.length} assignment{items.length !== 1 ? "s" : ""}</Text>
                          </BlockStack>
                        </InlineStack>
                        <Button size="slim" url={`/app/option-sets?id=${optionSet.id}`}>Edit Option Set</Button>
                      </InlineStack>
                    </Box>

                    <BlockStack gap="0">
                      {items.map((a, i) => {
                        const meta = TYPE_META[a.assignmentType] || TYPE_META.product;
                        const isDeleting = deleteFetcher.state !== "idle" && deleteFetcher.formData?.get("assignmentId") === String(a.id);
                        return (
                          <Box key={a.id} padding="400" borderBlockEndWidth={i < items.length - 1 ? "025" : "0"} borderColor="border">
                            <InlineStack align="space-between" blockAlign="center">
                              <InlineStack gap="300" blockAlign="center">
                                <Box padding="200" borderRadius="100" background="bg-surface-secondary">
                                  <Text variant="bodyLg">{meta.icon}</Text>
                                </Box>
                                <BlockStack gap="100">
                                  <Text variant="bodyMd" fontWeight="semibold">{a.displayTitle || a.shopifyProductId}</Text>
                                  <Badge tone={meta.tone}>{meta.label}</Badge>
                                </BlockStack>
                              </InlineStack>
                              <deleteFetcher.Form method="post">
                                <input type="hidden" name="intent" value="delete" />
                                <input type="hidden" name="assignmentId" value={a.id} />
                                <Button
                                  submit
                                  tone="critical"
                                  variant="plain"
                                  size="slim"
                                  loading={isDeleting}
                                  disabled={isDeleting}
                                >
                                  Remove
                                </Button>
                              </deleteFetcher.Form>
                            </InlineStack>
                          </Box>
                        );
                      })}
                    </BlockStack>
                  </Card>
                ))}
              </BlockStack>
            )}

          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
