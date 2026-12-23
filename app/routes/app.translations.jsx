import { useMemo, useState } from "react";
import { Form, useLoaderData } from "react-router";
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
  Select,
  TextField,
  Box,
  Divider,
  Badge,
} from "@shopify/polaris";
import prisma from "../db.server";
import { requireAdmin } from "../auth.server";

const DEFAULT_TRANSLATION_KEYS = [
  { namespace: "general", key: "customize_product", label: "Customize product" },
  { namespace: "general", key: "choose_options_below", label: "Choose your options below" },
  { namespace: "buttons", key: "add_to_cart", label: "Add to cart" },
  { namespace: "buttons", key: "choose_file", label: "Choose file" },
  { namespace: "labels", key: "quantity", label: "Quantity" },
  { namespace: "labels", key: "preview_total", label: "Preview total" },
  { namespace: "labels", key: "select_option", label: "Select an option" },
  { namespace: "messages", key: "required_field", label: "This field is required" },
  { namespace: "messages", key: "upload_failed", label: "Upload failed" },
  { namespace: "messages", key: "uploaded", label: "Uploaded" },
];

function parseJson(v, fallback) {
  try { return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}

export async function loader({ request }) {
  await requireAdmin(request);
  const planSetting = await prisma.appSetting.findUnique({ where: { key: "pricing.plan" } });

  let locales = await prisma.translationLocale.findMany({
    include: { entries: true },
    orderBy: [{ isDefault: "desc" }, { label: "asc" }],
  });

  if (locales.length === 0) {
    await prisma.translationLocale.create({
      data: { code: "en", label: "English", isDefault: true, enabled: true },
    });
    locales = await prisma.translationLocale.findMany({
      include: { entries: true },
      orderBy: [{ isDefault: "desc" }, { label: "asc" }],
    });
  }

  return {
    locales,
    currentPlan: parseJson(planSetting?.valueJson, { plan: "free" }).plan || "free",
    translationKeys: DEFAULT_TRANSLATION_KEYS,
  };
}

export async function action({ request }) {
  await requireAdmin(request);
  const formData = await request.formData();
  const intent = String(formData.get("intent") || "");

  if (intent === "addLocale") {
    const code = String(formData.get("code") || "").trim().toLowerCase();
    const label = String(formData.get("label") || "").trim();
    if (!code || !label) return { ok: false };
    await prisma.translationLocale.upsert({
      where: { code },
      update: { label, enabled: true },
      create: { code, label, enabled: true },
    });
    return { ok: true };
  }

  if (intent === "setDefault") {
    const localeId = Number(formData.get("localeId"));
    if (!localeId) return { ok: false };
    await prisma.translationLocale.updateMany({ data: { isDefault: false } });
    await prisma.translationLocale.update({ where: { id: localeId }, data: { isDefault: true } });
    return { ok: true };
  }

  if (intent === "toggleLocale") {
    const localeId = Number(formData.get("localeId"));
    const enabled = String(formData.get("enabled")) === "true";
    await prisma.translationLocale.update({ where: { id: localeId }, data: { enabled } });
    return { ok: true };
  }

  if (intent === "saveTranslations") {
    const localeId = Number(formData.get("localeId"));
    const entries = parseJson(String(formData.get("entriesJson") || "[]"), []);
    if (!localeId) return { ok: false };
    for (const entry of entries) {
      await prisma.translationEntry.upsert({
        where: { localeId_namespace_key: { localeId, namespace: entry.namespace, key: entry.key } },
        update: { value: entry.value },
        create: { localeId, namespace: entry.namespace, key: entry.key, value: entry.value },
      });
    }
    return { ok: true };
  }

  return { ok: false };
}

export default function TranslationsPage() {
  const { locales, currentPlan, translationKeys } = useLoaderData();
  const [selectedCode, setSelectedCode] = useState(locales[0]?.code || "en");
  const [newCode, setNewCode] = useState("");
  const [newLabel, setNewLabel] = useState("");

  const selectedLocale = useMemo(
    () => locales.find((l) => l.code === selectedCode) || locales[0],
    [locales, selectedCode],
  );

  const entryMap = useMemo(() => {
    const map = {};
    (selectedLocale?.entries || []).forEach((e) => { map[`${e.namespace}.${e.key}`] = e.value; });
    return map;
  }, [selectedLocale]);

  const [draftValues, setDraftValues] = useState(() => {
    const base = {};
    translationKeys.forEach((item) => {
      base[`${item.namespace}.${item.key}`] = entryMap[`${item.namespace}.${item.key}`] || item.label;
    });
    return base;
  });

  function refreshDrafts(nextLocale) {
    const map = {};
    (nextLocale?.entries || []).forEach((e) => { map[`${e.namespace}.${e.key}`] = e.value; });
    const base = {};
    translationKeys.forEach((item) => {
      base[`${item.namespace}.${item.key}`] = map[`${item.namespace}.${item.key}`] || item.label;
    });
    setDraftValues(base);
  }

  function onChangeLocale(code) {
    setSelectedCode(code);
    refreshDrafts(locales.find((l) => l.code === code));
  }

  const savePayload = translationKeys.map((item) => ({
    namespace: item.namespace,
    key: item.key,
    value: draftValues[`${item.namespace}.${item.key}`] || "",
  }));

  const isFree = currentPlan === "free";

  return (
    <Page
      title="Translations"
      subtitle="Manage storefront labels, buttons, and customer-facing messages for each locale."
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">

            {isFree && (
              <Banner tone="warning" title="Translations require Unlimited plan">
                <Text as="p">Upgrade to Unlimited to customise language translations for your storefront.</Text>
              </Banner>
            )}

            {/* Locale controls */}
            <Card>
              <BlockStack gap="400">
                <Text variant="headingMd" as="h2">Active locale</Text>
                <InlineStack gap="300" blockAlign="end" wrap>
                  <div style={{ minWidth: 220 }}>
                    <Select
                      label="Select locale"
                      labelHidden
                      options={locales.map((l) => ({ label: `${l.label} (${l.code})`, value: l.code }))}
                      value={selectedCode}
                      onChange={onChangeLocale}
                    />
                  </div>
                  {selectedLocale?.isDefault && <Badge tone="info">Default</Badge>}
                  {selectedLocale && !selectedLocale.isDefault && (
                    <Form method="post">
                      <input type="hidden" name="intent" value="setDefault" />
                      <input type="hidden" name="localeId" value={selectedLocale.id} />
                      <Button submit size="slim">Set as default</Button>
                    </Form>
                  )}
                  {selectedLocale && (
                    <Form method="post">
                      <input type="hidden" name="intent" value="toggleLocale" />
                      <input type="hidden" name="localeId" value={selectedLocale.id} />
                      <input type="hidden" name="enabled" value={selectedLocale.enabled ? "false" : "true"} />
                      <Button submit size="slim" tone={selectedLocale.enabled ? "critical" : undefined}>
                        {selectedLocale.enabled ? "Disable locale" : "Enable locale"}
                      </Button>
                    </Form>
                  )}
                </InlineStack>
              </BlockStack>
            </Card>

            <InlineGrid columns={{ xs: 1, md: "2fr 1fr" }} gap="400">

              {/* Translation editor */}
              <div style={{ opacity: isFree ? 0.55 : 1 }}>
                <Card>
                  <BlockStack gap="400">
                    <BlockStack gap="100" inlineAlign="center">
                      <Text variant="heading2xl">🌐</Text>
                      <Text variant="headingLg" fontWeight="bold" alignment="center">
                        Translate and manage your option set
                      </Text>
                      <Text variant="bodySm" tone="subdued" alignment="center">
                        Manage languages and tailor custom content for each locale.
                      </Text>
                    </BlockStack>

                    <Form method="post">
                      <input type="hidden" name="intent" value="saveTranslations" />
                      <input type="hidden" name="localeId" value={selectedLocale?.id || ""} />
                      <input type="hidden" name="entriesJson" value={JSON.stringify(savePayload)} />

                      <BlockStack gap="300">
                        {translationKeys.map((item) => {
                          const composite = `${item.namespace}.${item.key}`;
                          return (
                            <Box key={composite} padding="300" borderWidth="025" borderColor="border" borderRadius="200">
                              <BlockStack gap="200">
                                <Text variant="bodySm" fontWeight="semibold" tone="subdued">
                                  {item.namespace.toUpperCase()}
                                </Text>
                                <Text variant="bodyMd" fontWeight="semibold">{item.label}</Text>
                                <TextField
                                  label={item.label}
                                  labelHidden
                                  value={draftValues[composite] || ""}
                                  onChange={(v) => setDraftValues((prev) => ({ ...prev, [composite]: v }))}
                                  disabled={isFree}
                                  autoComplete="off"
                                />
                              </BlockStack>
                            </Box>
                          );
                        })}

                        <InlineStack gap="200" align="center">
                          <Button type="button" onClick={() => refreshDrafts(selectedLocale)} disabled={isFree}>
                            Reload
                          </Button>
                          <Button submit variant="primary" disabled={isFree}>
                            Save translations
                          </Button>
                        </InlineStack>
                      </BlockStack>
                    </Form>
                  </BlockStack>
                </Card>
              </div>

              {/* Sidebar: Add language + locale list */}
              <BlockStack gap="400">
                <Card>
                  <BlockStack gap="300">
                    <Text variant="headingMd" as="h2">Add language</Text>
                    <Form method="post">
                      <input type="hidden" name="intent" value="addLocale" />
                      <BlockStack gap="300">
                        <TextField
                          label="Language name"
                          name="label"
                          value={newLabel}
                          onChange={setNewLabel}
                          placeholder="Spanish"
                          disabled={isFree}
                          autoComplete="off"
                        />
                        <TextField
                          label="Language code"
                          name="code"
                          value={newCode}
                          onChange={setNewCode}
                          placeholder="es"
                          disabled={isFree}
                          autoComplete="off"
                        />
                        <Button submit variant="primary" disabled={isFree} fullWidth>
                          Add language
                        </Button>
                      </BlockStack>
                    </Form>
                  </BlockStack>
                </Card>

                <Card>
                  <BlockStack gap="300">
                    <Text variant="headingMd" as="h2">Available locales</Text>
                    <BlockStack gap="0">
                      {locales.map((locale, i) => (
                        <Box key={locale.id}>
                          {i > 0 && <Divider />}
                          <Box paddingBlock="300">
                            <BlockStack gap="050">
                              <Text variant="bodyMd" fontWeight="semibold">{locale.label}</Text>
                              <Text variant="bodySm" tone="subdued">
                                {locale.code} · {locale.isDefault ? "Default" : "Secondary"} · {locale.enabled ? "Enabled" : "Disabled"}
                              </Text>
                            </BlockStack>
                          </Box>
                        </Box>
                      ))}
                    </BlockStack>
                  </BlockStack>
                </Card>
              </BlockStack>

            </InlineGrid>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
