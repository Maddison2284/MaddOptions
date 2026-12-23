import { useState, useRef } from "react";
import { useFetcher } from "react-router";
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
  RadioButton,
  CalloutCard,
  Divider,
} from "@shopify/polaris";
import prisma from "../db.server";
import { requireAdmin } from "../auth.server";

function parseJson(v, fallback = null) {
  try { return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}

export async function loader({ request }) {
  await requireAdmin(request);
  return {};
}

export async function action({ request }) {
  await requireAdmin(request);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "export") {
    const sets = await prisma.optionSet.findMany({
      where: { status: "active" },
      include: {
        fields: {
          orderBy: { sortOrder: "asc" },
          include: { choices: { orderBy: { sortOrder: "asc" } } },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      optionSets: sets.map((s) => ({
        name: s.name,
        status: s.status,
        fields: s.fields.map((f) => ({
          label: f.label,
          type: f.type,
          isRequired: f.isRequired,
          helpText: f.helpText || "",
          placeholder: f.placeholder || "",
          sortOrder: f.sortOrder,
          priceMode: f.priceMode || "none",
          priceValue: f.priceValue || 0,
          allowMultiple: f.allowMultiple,
          minSelect: f.minSelect,
          maxSelect: f.maxSelect,
          configJson: parseJson(f.configJson, null),
          choices: f.choices.map((c) => ({
            label: c.label,
            value: c.value,
            priceMode: c.priceMode || "none",
            priceValue: c.priceValue || 0,
            imageUrl: c.imageUrl || "",
            colorHex: c.colorHex || "",
            sortOrder: c.sortOrder,
            configJson: parseJson(c.configJson, null),
          })),
        })),
      })),
    };

    return new Response(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="maddoptions-export-${new Date().toISOString().slice(0, 10)}.json"`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (intent === "import") {
    const file = formData.get("file");
    if (!file || typeof file === "string") {
      return { ok: false, error: "No file provided." };
    }
    const text = await file.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, error: "Invalid JSON file. Please upload a MaddOptions export file." };
    }

    if (!parsed.optionSets || !Array.isArray(parsed.optionSets)) {
      return { ok: false, error: "File format not recognised. Expecting a MaddOptions export JSON." };
    }

    const mode = formData.get("mode") || "skip";
    let created = 0;
    let skipped = 0;

    for (const set of parsed.optionSets) {
      if (!set.name) continue;

      if (mode === "skip") {
        const existing = await prisma.optionSet.findFirst({ where: { name: set.name, status: "active" } });
        if (existing) { skipped++; continue; }
      }

      await prisma.optionSet.create({
        data: {
          name: set.name,
          status: "active",
          fields: {
            create: (set.fields || []).map((f) => ({
              label: f.label || "Field",
              type: f.type || "text",
              isRequired: !!f.isRequired,
              helpText: f.helpText || null,
              placeholder: f.placeholder || null,
              sortOrder: f.sortOrder ?? 0,
              priceMode: f.priceMode || null,
              priceValue: f.priceValue || 0,
              allowMultiple: !!f.allowMultiple,
              minSelect: f.minSelect ?? null,
              maxSelect: f.maxSelect ?? null,
              configJson: f.configJson ? JSON.stringify(f.configJson) : null,
              choices: {
                create: (f.choices || []).map((c) => ({
                  label: c.label || "Choice",
                  value: c.value || c.label || "choice",
                  priceMode: c.priceMode || null,
                  priceValue: c.priceValue || 0,
                  imageUrl: c.imageUrl || null,
                  colorHex: c.colorHex || null,
                  sortOrder: c.sortOrder ?? 0,
                  configJson: c.configJson ? JSON.stringify(c.configJson) : null,
                })),
              },
            })),
          },
        },
      });
      created++;
    }

    return { ok: true, created, skipped, total: parsed.optionSets.length };
  }

  return { ok: false, error: "Unknown intent." };
}

export default function ImportExportPage() {
  const exportFetcher = useFetcher();
  const importFetcher = useFetcher();
  const fileRef = useRef(null);
  const [fileName, setFileName] = useState(null);
  const [importMode, setImportMode] = useState("skip");

  const importResult = importFetcher.data;
  const isImporting = importFetcher.state !== "idle";

  function handleFileChange(e) {
    const f = e.target.files?.[0];
    setFileName(f ? f.name : null);
  }

  return (
    <Page
      title="Import & Export"
      subtitle="Back up your option sets or migrate them between stores."
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">

            {/* Migration callout */}
            <CalloutCard
              title="Switching from Infinite Options, Bold, SC Product Options or another app?"
              illustration="https://cdn.shopify.com/s/files/1/0757/9955/files/empty-state.svg"
              primaryAction={{ content: "Open Migration Guide", url: "/app/migrate" }}
            >
              <Text as="p">
                Our step-by-step Migration Guide walks you through each app with field mapping tables and a migration checklist.
              </Text>
            </CalloutCard>

            {/* Export */}
            <Card>
              <BlockStack gap="400">
                <BlockStack gap="100">
                  <Text variant="headingMd" as="h2">Export option sets</Text>
                  <Text variant="bodySm" tone="subdued">
                    Download all your active option sets as a JSON file. Use this to back up your configuration or transfer it to another store.
                  </Text>
                </BlockStack>
                <exportFetcher.Form method="post" encType="multipart/form-data" action="/app/import-export">
                  <input type="hidden" name="intent" value="export" />
                  <Button submit variant="primary">Download export file</Button>
                </exportFetcher.Form>
                <Text variant="bodySm" tone="subdued">
                  Exports all option sets including fields, choices, colours, prices, and settings. Does not include assignments or order data.
                </Text>
              </BlockStack>
            </Card>

            {/* Import */}
            <Card>
              <BlockStack gap="400">
                <BlockStack gap="100">
                  <Text variant="headingMd" as="h2">Import option sets</Text>
                  <Text variant="bodySm" tone="subdued">
                    Upload a MaddOptions export JSON file. Existing option sets with the same name can be skipped or left as-is.
                  </Text>
                </BlockStack>

                <importFetcher.Form method="post" encType="multipart/form-data" action="/app/import-export">
                  <input type="hidden" name="intent" value="import" />
                  <input type="hidden" name="mode" value={importMode} />

                  <BlockStack gap="400">
                    {/* File picker */}
                    <div
                      style={{
                        border: "2px dashed #c9cccf",
                        borderRadius: "8px",
                        padding: "32px 24px",
                        textAlign: "center",
                        background: "#fafafa",
                        cursor: "pointer",
                      }}
                      onClick={() => fileRef.current?.click()}
                    >
                      <input
                        ref={fileRef}
                        type="file"
                        name="file"
                        accept=".json"
                        style={{ display: "none" }}
                        onChange={handleFileChange}
                      />
                      <BlockStack gap="200" inlineAlign="center">
                        <Text variant="bodyLg" as="p">📂</Text>
                        <Text variant="bodyMd" fontWeight="semibold" as="p">
                          {fileName ? fileName : "Click to choose a JSON file"}
                        </Text>
                        <Text variant="bodySm" tone="subdued">
                          Only .json files exported from MaddOptions are supported
                        </Text>
                      </BlockStack>
                    </div>

                    {/* Duplicate handling */}
                    <BlockStack gap="200">
                      <Text variant="bodyMd" fontWeight="semibold">When a name already exists:</Text>
                      <RadioButton
                        label="Skip — keep the existing option set, don't create a duplicate"
                        checked={importMode === "skip"}
                        id="mode-skip"
                        name="mode-ui"
                        onChange={() => setImportMode("skip")}
                      />
                      <RadioButton
                        label="Duplicate — create a new copy with the same name"
                        checked={importMode === "duplicate"}
                        id="mode-duplicate"
                        name="mode-ui"
                        onChange={() => setImportMode("duplicate")}
                      />
                    </BlockStack>

                    {/* Result banner */}
                    {importResult && (
                      <Banner tone={importResult.ok ? "success" : "critical"}>
                        <Text as="p">
                          {importResult.ok
                            ? `Import complete — ${importResult.created} option set${importResult.created !== 1 ? "s" : ""} created${importResult.skipped ? `, ${importResult.skipped} skipped` : ""}.`
                            : importResult.error}
                        </Text>
                      </Banner>
                    )}

                    <InlineStack>
                      <Button
                        submit
                        variant="primary"
                        disabled={!fileName || isImporting}
                        loading={isImporting}
                      >
                        {isImporting ? "Importing…" : "Import option sets"}
                      </Button>
                    </InlineStack>
                  </BlockStack>
                </importFetcher.Form>
              </BlockStack>
            </Card>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
