import { useEffect, useMemo, useRef, useState } from "react";
import { Form, useLoaderData, useLocation, useNavigation, redirect, useFetcher } from "react-router";
import { Page, Layout, Modal, Text } from "@shopify/polaris";
import prisma from "../db.server";
import { requireAdmin } from "../auth.server";
import { useHasResourcePicker, withEmbeddedParams } from "../utils/embedded";
import { SWATCH_CLIP_PATHS, isClippedShape, swatchBorderRadius, swatchDim } from "../utils/swatchShape";
import {
  collectLinkedVariantIds,
  fetchLinkedVariants,
} from "../utils/linked-variant-pricing.server.js";

/** Numeric part of a variant id or GID (client-safe copy of the server helper). */
function numericVariantId(value) {
  if (value === null || value === undefined) return "";
  const m = String(value).trim().match(/(\d+)\s*$/);
  return m ? m[1] : "";
}

function parseJson(value, fallback = {}) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function fieldBaseConfig(type) {
  return {
    showIfField: "",
    showIfValue: "",
    bundleGroup: "",
    flatPrice: "0",
    paragraphText: "",
    headingSize: "h3",
    allowedFileTypes: ".jpg,.jpeg,.png,.pdf,.ai,.eps,.svg",
    maxFileSizeMb: "10",
    checkedIconStyle: "",
    radioDisplayStyle: "",
    dropdownPlaceholder: "",
    dropdownShowClear: "",
    colorShape: "",
    colorSize: "",
    colorBorderStyle: "",
    colorShowLabel: "",
    imageShape: "",
    imageSize: "",
    imageImageFit: "",
    imageShowLabel: "",
  };
}

function supportsChoices(type) {
  return ["dropdown", "radio", "checkbox", "image", "color", "bundle"].includes(type);
}

function choiceBase(type, index = 1) {
  return {
    id: Date.now() + Math.random(),
    label: `Choice ${index}`,
    price: "0",
    imageUrl: "",
    colorHex: "#cccccc",
    defaultSelected: false,
    linkedVariantId: "",
  };
}

function normalizeValue(value) {
  return String(value || "").trim().toLowerCase();
}

function valueMatchesSelection(actualValue, expectedValue) {
  if (!expectedValue) return true;
  const expected = normalizeValue(expectedValue);

  if (Array.isArray(actualValue)) {
    return actualValue.some((item) => normalizeValue(item) === expected);
  }

  return normalizeValue(actualValue) === expected;
}

function isOptionVisible(option, selections) {
  const showIfField = option?.config?.showIfField || "";
  const showIfValue = option?.config?.showIfValue || "";

  if (!showIfField) return true;

  const controllingValue = selections[showIfField];
  return valueMatchesSelection(controllingValue, showIfValue);
}

function getEmptyValueForType(type) {
  return type === "checkbox" ? [] : "";
}

function getDefaultValueForOption(option) {
  if (!supportsChoices(option.type)) {
    return "";
  }

  const defaultChoices = option.choices.filter((choice) => !!choice.defaultSelected);

  if (option.type === "checkbox") {
    return defaultChoices.map((choice) => choice.label);
  }

  return defaultChoices[0]?.label || "";
}

function getDefaultSelections(options) {
  const initial = {};

  options.forEach((option) => {
    initial[option.name] = getDefaultValueForOption(option);
  });

  return initial;
}

/** Admin preview: only a choice linked to a variant charges, at that variant's price. */

/**
 * Linked add-on variant control (Option B). Only a choice or field linked to one
 * of the merchant's own Shopify variants charges extra, at that variant's price.
 */
function LinkedVariantControl({ linkedVariantId, title, price, missing, onPick, onClear, hasResourcePicker, compact = false }) {
  const linked = !!linkedVariantId;
  const priceText = price !== undefined && price !== null && price !== "" ? "$" + Number(price).toFixed(2) : "";
  return (
    <div style={{ border: "1px solid " + (linked ? "#a7f3d0" : "#e1e3e5"), background: linked ? "#f0fdf9" : "#fafbfb", borderRadius: "8px", padding: compact ? "8px 10px" : "10px 12px" }}>
      {linked ? (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px", justifyContent: "space-between" }}>
          <div style={{ fontSize: "12.5px", color: missing ? "#b91c1c" : "#065f46" }}>
            {missing ? (
              <>Linked variant was deleted or is unavailable. This option no longer charges extra. Choose another variant.</>
            ) : (
              <>
                <strong>Charges extra:</strong> {title || "Linked variant"}{priceText ? " (" + priceText + ")" : ""}
                <div style={{ fontSize: "11px", color: "#6d7175", marginTop: "2px" }}>Variant {String(linkedVariantId).split("/").pop()} is added to the cart with this selection.</div>
              </>
            )}
          </div>
          <div style={{ display: "flex", gap: "6px" }}>
            <button type="button" onClick={onPick} style={{ padding: "5px 10px", borderRadius: "6px", border: "1px solid #babec3", background: "#fff", cursor: "pointer", fontSize: "12px", fontWeight: 600 }}>
              Change variant
            </button>
            <button type="button" onClick={onClear} style={{ padding: "5px 10px", borderRadius: "6px", border: "1px solid #fecaca", background: "#fff1f2", color: "#b91c1c", cursor: "pointer", fontSize: "12px", fontWeight: 600 }}>
              Remove
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px", justifyContent: "space-between" }}>
          <div style={{ fontSize: "12px", color: "#6d7175" }}>No linked variant, so this does not charge extra.</div>
          <button type="button" onClick={onPick} style={{ padding: "5px 10px", borderRadius: "6px", border: "1px solid #babec3", background: "#fff", cursor: "pointer", fontSize: "12px", fontWeight: 600 }}>
            Link a variant to charge extra
          </button>
        </div>
      )}
      {!hasResourcePicker && (
        <div style={{ marginTop: "6px", fontSize: "11px", color: "#6d7175" }}>
          Variant picker unavailable here. Paste a variant ID instead:{" "}
          <input
            defaultValue={linkedVariantId || ""}
            placeholder="gid://shopify/ProductVariant/123"
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (v !== (linkedVariantId || "")) onPick(v);
            }}
            style={{ fontSize: "11px", padding: "3px 6px", border: "1px solid #babec3", borderRadius: "6px", width: "240px" }}
          />
        </div>
      )}
    </div>
  );
}

function choicePreviewPrice(choice) {
  if (!choice?.linkedVariantId) return 0;
  return Number(choice.linkedVariantPrice || 0) || 0;
}

function calculatePreviewPrice(basePrice, options, selections) {
  let total = Number(basePrice) || 0;

  options.forEach((option) => {
    if (!isOptionVisible(option, selections)) return;

    const selectedValue = selections[option.name];
    const hasValue = Array.isArray(selectedValue)
      ? selectedValue.length > 0
      : String(selectedValue || "").trim() !== "";

    const fieldFlatPrice = option?.config?.linkedVariantId ? Number(option?.config?.linkedVariantPrice || 0) : 0;
    if (hasValue && fieldFlatPrice) {
      total += fieldFlatPrice;
    }

    if (!supportsChoices(option.type)) return;

    if (option.type === "checkbox") {
      const selectedArray = Array.isArray(selectedValue) ? selectedValue : [];
      option.choices.forEach((choice) => {
        if (selectedArray.includes(choice.label)) {
          total += choicePreviewPrice(choice);
        }
      });
      return;
    }

    const foundChoice = option.choices.find((choice) => choice.label === selectedValue);
    if (foundChoice) {
      total += choicePreviewPrice(foundChoice);
    }
  });

  return total;
}

export async function loader({ request }) {
  const { admin } = await requireAdmin(request);

  const optionSets = await prisma.optionSet.findMany({
    include: {
      fields: {
        include: {
          choices: true,
        },
        orderBy: { sortOrder: "asc" },
      },
      assignments: true,
    },
    orderBy: { createdAt: "desc" },
  });

  const products = [];
  const collections = [];

  const settingKeys = ["settings.theme", "settings.singleCheckbox", "settings.inlineButton", "settings.radioButton", "settings.dropdown", "settings.colorSwatch", "settings.imageSwatch"];
  const settingRows = await prisma.appSetting.findMany({ where: { key: { in: settingKeys } } });
  const settingMap = Object.fromEntries(settingRows.map((r) => [r.key, JSON.parse(r.valueJson)]));

  const theme = settingMap["settings.theme"] || { accentColor: "#008060", accentTextColor: "#ffffff", cornerRadius: "rounded" };
  const fieldSettings = {
    singleCheckbox: settingMap["settings.singleCheckbox"] || { checkedIcon: "check", allowRequired: true },
    inlineButton: settingMap["settings.inlineButton"] || { shape: "rounded", size: "medium", selectedStyle: "outline", selectedColor: "green" },
    radioButton: settingMap["settings.radioButton"] || { displayStyle: "rows", indicatorStyle: "dot", size: "medium" },
    dropdown: settingMap["settings.dropdown"] || { placeholder: "Select an option", showClear: true },
    colorSwatch: settingMap["settings.colorSwatch"] || { shape: "circle", size: "medium", showLabel: true, borderStyle: "outline" },
    imageSwatch: settingMap["settings.imageSwatch"] || { shape: "rounded", size: "medium", showLabel: true, imageFit: "cover" },
  };

  // Show each linked add-on variant's current title and price (live from Shopify when possible).
  const linkedIds = new Set();
  optionSets.forEach((set) => collectLinkedVariantIds(set).forEach((id) => linkedIds.add(id)));
  const linkedVariants = (await fetchLinkedVariants(admin, [...linkedIds])) || {};

  return { optionSets, products, collections, theme, fieldSettings, linkedVariants };
}

export async function action({ request }) {
  const { admin } = await requireAdmin(request);
  const formData = await request.formData();

  const intent = formData.get("intent");
  const optionSetId = formData.get("optionSetId");
  const optionSetName = formData.get("optionSetName");
  const optionsJson = formData.get("optionsJson");
  const shopifyProductId = formData.get("shopifyProductId");
  const shopifyCollectionGid = formData.get("shopifyCollectionGid");
  const assignmentId = formData.get("assignmentId");

  if (intent === "delete" && optionSetId) {
    await prisma.optionSet.delete({
      where: { id: Number(optionSetId) },
    });
    return redirect("/app/option-sets");
  }

  if (intent === "assignProduct" && optionSetId && shopifyProductId) {
    const extractedId =
      String(shopifyProductId).trim().match(/(\d{8,})$/)?.[1] ||
      String(shopifyProductId).trim();

    await prisma.productOptionSet.upsert({
      where: {
        shopifyProductId: extractedId,
      },
      update: {
        optionSetId: Number(optionSetId),
      },
      create: {
        shopifyProductId: extractedId,
        optionSetId: Number(optionSetId),
      },
    });

    return redirect(`/app/option-sets?id=${optionSetId}`);
  }

  if (intent === "assignCollection" && optionSetId && shopifyCollectionGid) {
    const response = await admin.graphql(
      `
        #graphql
        query GetCollectionProducts($id: ID!) {
          collection(id: $id) {
            id
            title
            products(first: 250) {
              edges {
                node {
                  id
                  title
                }
              }
            }
          }
        }
      `,
      {
        variables: {
          id: String(shopifyCollectionGid),
        },
      }
    );

    const json = await response.json();
    const productEdges = json?.data?.collection?.products?.edges || [];

    for (const edge of productEdges) {
      const numericProductId = edge.node.id.split("/").pop();

      await prisma.productOptionSet.upsert({
        where: {
          shopifyProductId: numericProductId,
        },
        update: {
          optionSetId: Number(optionSetId),
        },
        create: {
          shopifyProductId: numericProductId,
          optionSetId: Number(optionSetId),
        },
      });
    }

    return redirect(`/app/option-sets?id=${optionSetId}`);
  }

  if (intent === "deleteAssignment" && assignmentId) {
    const del = await prisma.productOptionSet.delete({
      where: { id: Number(assignmentId) },
    });
    return redirect(`/app/option-sets?id=${del.optionSetId}`);
  }

  if (intent && intent !== "save") {
    return redirect("/app/option-sets");
  }

  if (!optionSetName || !optionsJson) {
    return redirect("/app/option-sets");
  }

  const options = JSON.parse(optionsJson);

  const mappedFields = options.map((option, index) => ({
    label: option.name,
    type: option.type,
    isRequired: option.isRequired ?? false,
    sortOrder: index,
    priceMode: Number(option.config?.flatPrice || 0) !== 0 ? "fixed" : "none",
    priceValue: Number(option.config?.flatPrice || 0),
    allowMultiple: option.type === "checkbox",
    helpText: option.helpText || null,
    placeholder: option.placeholder || null,
    configJson: JSON.stringify(option.config || {}),
    choices: option.choices?.length
      ? {
          create: option.choices.map((choice, choiceIndex) => ({
            label: choice.label,
            value: choice.label.toLowerCase().replace(/\s+/g, "_"),
            priceMode: Number(choice.price) !== 0 ? "fixed" : "none",
            priceValue: Number(choice.price) || 0,
            sortOrder: choiceIndex,
            imageUrl: choice.imageUrl || null,
            colorHex: choice.colorHex || null,
            linkedVariantId: choice.linkedVariantId || null,
            configJson: JSON.stringify({
              defaultSelected: !!choice.defaultSelected,
              linkedVariantTitle: choice.linkedVariantId ? choice.linkedVariantTitle || "" : "",
              linkedVariantPrice: choice.linkedVariantId ? choice.linkedVariantPrice || "" : "",
            }),
          })),
        }
      : undefined,
  }));

  let savedId;

  if (optionSetId) {
    const updated = await prisma.optionSet.update({
      where: { id: Number(optionSetId) },
      data: {
        name: String(optionSetName),
        fields: {
          deleteMany: {},
          create: mappedFields,
        },
      },
    });
    savedId = updated.id;
  } else {
    const created = await prisma.optionSet.create({
      data: {
        name: String(optionSetName),
        status: "active",
        fields: {
          create: mappedFields,
        },
      },
    });
    savedId = created.id;
  }

  return redirect(`/app/option-sets?id=${savedId}`);
}

function card() {
  return {
    background: "#ffffff",
    border: "1px solid #e1e3e5",
    borderRadius: "12px",
    padding: "20px",
  };
}

function inputStyle() {
  return {
    width: "100%",
    padding: "9px 12px",
    borderRadius: "8px",
    border: "1px solid #babec3",
    background: "#fff",
    boxSizing: "border-box",
    fontSize: "13px",
    color: "#202223",
  };
}

function primaryButton() {
  return {
    padding: "9px 16px",
    borderRadius: "6px",
    border: "none",
    background: "#008060",
    color: "#fff",
    fontWeight: 600,
    cursor: "pointer",
    fontSize: "13px",
  };
}

function secondaryButton() {
  return {
    padding: "8px 14px",
    borderRadius: "6px",
    border: "1px solid #babec3",
    background: "#fff",
    color: "#202223",
    fontWeight: 600,
    cursor: "pointer",
    fontSize: "13px",
  };
}

function subtleDangerButton() {
  return {
    padding: "8px 14px",
    borderRadius: "6px",
    border: "1px solid #fecaca",
    background: "#fff1f2",
    color: "#b91c1c",
    fontWeight: 600,
    cursor: "pointer",
    fontSize: "13px",
  };
}

function sectionTitle() {
  return {
    fontWeight: 600,
    marginBottom: "8px",
    color: "#202223",
  };
}

function badge(bg, color) {
  return {
    display: "inline-flex",
    alignItems: "center",
    padding: "6px 10px",
    borderRadius: "999px",
    fontSize: "12px",
    fontWeight: 600,
    background: bg,
    color,
  };
}

function pricePillStyle() {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "6px 10px",
    borderRadius: "999px",
    background: "#ecfeff",
    color: "#155e75",
    fontWeight: 600,
    fontSize: "12px",
  };
}

function ImagePickerModal({ open, onClose, onPick }) {
  const fetcher = useFetcher();
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const prevOpen = useRef(false);

  useEffect(() => {
    if (open && !prevOpen.current) {
      fetcher.load(withEmbeddedParams("/api/shopify-files"));
      setUploadError("");
    }
    prevOpen.current = open;
  }, [open]);

  async function handleModalUpload(file) {
    if (!file) return;
    setUploadingFile(true);
    setUploadError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(withEmbeddedParams("/api/upload"), { method: "POST", body: formData });
      let data;
      try { data = await res.json(); } catch { throw new Error(`Server error (HTTP ${res.status})`); }
      if (!data.ok) {
        throw new Error(data.error || "Upload failed");
      }
      if (data.url) {
        onPick(data.url);
        onClose();
      } else {
        setUploadError("Image uploaded but is still processing — it will appear in the library shortly. Please select it from the list after refreshing.");
        setUploadingFile(false);
        return;
      }
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploadingFile(false);
    }
  }

  if (!open) return null;

  const files = fetcher.data?.files || [];
  const isLoading = fetcher.state !== "idle";

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(17,24,39,0.5)",
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "900px",
          maxHeight: "80vh",
          overflow: "auto",
          background: "#fff",
          borderRadius: "20px",
          border: "1px solid #e5e7eb",
          padding: "20px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "16px", gap: "12px", alignItems: "flex-start" }}>
          <div>
            <div style={{ fontSize: "22px", fontWeight: 900, color: "#111827" }}>Image Library</div>
            <div style={{ color: "#6b7280", marginTop: "4px", fontSize: "13px" }}>Pick an existing Shopify file or upload a new one.</div>
          </div>
          <div style={{ display: "flex", gap: "8px", alignItems: "center", flexShrink: 0 }}>
            <label style={{ ...secondaryButton(), cursor: uploadingFile ? "not-allowed" : "pointer", opacity: uploadingFile ? 0.7 : 1, display: "inline-flex", alignItems: "center", gap: "6px" }}>
              {uploadingFile ? (
                <>
                  <span style={{ display: "inline-block", width: "12px", height: "12px", border: "2px solid #babec3", borderTopColor: "#008060", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
                  Uploading…
                </>
              ) : "⤴ Upload new"}
              <input type="file" accept="image/*" style={{ display: "none" }} disabled={uploadingFile}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleModalUpload(f); e.target.value = ""; }}
              />
            </label>
            <button type="button" onClick={onClose} style={secondaryButton()}>Close</button>
          </div>
        </div>

        {uploadError && (
          <div style={{ marginBottom: "12px", padding: "10px 14px", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", color: "#b91c1c", fontSize: "13px" }}>
            {uploadError}
          </div>
        )}

        {fetcher.data?.error && (
          <div style={{ marginBottom: "12px", padding: "10px 14px", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "8px", color: "#92400e", fontSize: "13px" }}>
            Could not load Shopify files: {fetcher.data.error}
          </div>
        )}

        {isLoading ? (
          <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "#6b7280", padding: "20px 0" }}>
            <span style={{ display: "inline-block", width: "16px", height: "16px", border: "2px solid #e5e7eb", borderTopColor: "#008060", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
            Loading Shopify files…
          </div>
        ) : files.length === 0 ? (
          <div style={{ textAlign: "center", padding: "32px 0", color: "#9ca3af" }}>
            <div style={{ fontSize: "32px", marginBottom: "8px" }}>📭</div>
            <div style={{ fontWeight: 600, marginBottom: "4px" }}>No images in your Shopify library yet</div>
            <div style={{ fontSize: "13px" }}>Use the "Upload new" button above to add your first image.</div>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "14px" }}>
            {files.map((file) => (
              <button
                key={file.id}
                type="button"
                onClick={() => { onPick(file.url); onClose(); }}
                style={{ border: "1px solid #e5e7eb", borderRadius: "14px", padding: "10px", background: "#fff", cursor: "pointer", textAlign: "left", transition: "border-color 0.15s" }}
                onMouseEnter={(e) => e.currentTarget.style.borderColor = "#008060"}
                onMouseLeave={(e) => e.currentTarget.style.borderColor = "#e5e7eb"}
              >
                <div style={{ width: "100%", aspectRatio: "1 / 1", borderRadius: "10px", overflow: "hidden", background: "#f3f4f6", marginBottom: "8px" }}>
                  <img src={file.url} alt={file.alt || "Shopify file"} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                </div>
                <div style={{ fontSize: "12px", fontWeight: 600, color: "#374151", wordBreak: "break-word", lineHeight: 1.4 }}>
                  {file.alt || "Image"}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ClearSelectionButton({ option, onClear }) {
  if (option.isRequired) return null;

  return (
    <button
      type="button"
      onClick={onClear}
      style={{ ...secondaryButton(), padding: "6px 10px", fontSize: "12px" }}
    >
      Clear selection
    </button>
  );
}

function StyledCheckIcon({ checked, accent, accentText, iconStyle }) {
  if (!checked) {
    return (
      <div style={{ width: "18px", height: "18px", borderRadius: "4px", border: "2px solid #d1d5db", background: "#fff", flexShrink: 0 }} />
    );
  }
  if (iconStyle === "dot") {
    return (
      <div style={{ width: "18px", height: "18px", borderRadius: "4px", border: `2px solid ${accent}`, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <div style={{ width: "8px", height: "8px", borderRadius: "999px", background: accent }} />
      </div>
    );
  }
  if (iconStyle === "tick_box") {
    return (
      <div style={{ width: "18px", height: "18px", borderRadius: "2px", border: `2px solid ${accent}`, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <svg width="11" height="9" viewBox="0 0 11 9" fill="none"><path d="M1 4.5L4 7.5L10 1" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
      </div>
    );
  }
  return (
    <div style={{ width: "18px", height: "18px", borderRadius: "4px", border: `2px solid ${accent}`, background: accent, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <svg width="11" height="9" viewBox="0 0 11 9" fill="none"><path d="M1 4.5L4 7.5L10 1" stroke={accentText} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </div>
  );
}

function PreviewField({ option, value, onChange, theme, fieldSettings }) {
  const accent = theme?.accentColor || "#008060";
  const accentText = theme?.accentTextColor || "#ffffff";
  const globalIconStyle = fieldSettings?.singleCheckbox?.checkedIcon || "check";
  const effectiveIconStyle = option.config?.checkedIconStyle || globalIconStyle;
  const canClearSingleSelect =
    !option.isRequired && ["dropdown", "radio", "image", "color", "bundle"].includes(option.type);
  const hasSelectedValue = Array.isArray(value) ? value.length > 0 : String(value || "").trim() !== "";

  if (option.type === "heading") {
    const Tag =
      option.config?.headingSize === "h1"
        ? "h1"
        : option.config?.headingSize === "h2"
          ? "h2"
          : option.config?.headingSize === "h4"
            ? "h4"
            : "h3";

    return (
      <Tag style={{ margin: "0 0 8px", color: "#111827" }}>
        {option.config?.paragraphText || option.name}
      </Tag>
    );
  }

  if (option.type === "paragraph") {
    return (
      <p style={{ margin: "0 0 12px", color: "#4b5563", lineHeight: 1.6 }}>
        {option.config?.paragraphText || option.placeholder || option.helpText || option.name}
      </p>
    );
  }

  return (
    <div style={{ marginBottom: "18px" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          marginBottom: "6px",
        }}
      >
        <label style={{ display: "block", fontWeight: 600, color: "#111827" }}>
          {option.name} {option.isRequired ? "*" : ""}
        </label>

        {canClearSingleSelect && hasSelectedValue ? (
          <ClearSelectionButton option={option} onClear={() => onChange(getEmptyValueForType(option.type))} />
        ) : null}
      </div>

      {option.helpText ? (
        <div style={{ fontSize: "13px", color: "#6b7280", marginBottom: "8px" }}>
          {option.helpText}
        </div>
      ) : null}

      {option.type === "text" && (
        <input
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={option.placeholder || ""}
          style={inputStyle()}
        />
      )}

      {option.type === "textarea" && (
        <textarea
          rows="4"
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={option.placeholder || ""}
          style={inputStyle()}
        />
      )}

      {option.type === "number" && (
        <input
          type="number"
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={option.placeholder || ""}
          style={inputStyle()}
        />
      )}

      {option.type === "date" && (
        <input
          type="date"
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          style={inputStyle()}
        />
      )}

      {option.type === "time" && (
        <input
          type="time"
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          style={inputStyle()}
        />
      )}

      {option.type === "file_upload" && (
        <div
          style={{
            border: "1px dashed #cbd5e1",
            borderRadius: "14px",
            padding: "14px",
            background: "#f8fafc",
          }}
        >
          <input type="file" style={{ width: "100%" }} />
          <div style={{ fontSize: "12px", color: "#6b7280", marginTop: "8px" }}>
            Allowed: {option.config?.allowedFileTypes || "Any"} • Max {option.config?.maxFileSizeMb || "10"} MB
          </div>
        </div>
      )}

      {option.type === "dropdown" && (() => {
        const globalDropdown = fieldSettings?.dropdown || { placeholder: "Select an option", showClear: true };
        const placeholder = option.config?.dropdownPlaceholder || globalDropdown.placeholder || "Select an option";
        const showClear = option.config?.dropdownShowClear !== "" && option.config?.dropdownShowClear != null
          ? option.config.dropdownShowClear !== "false"
          : !!globalDropdown.showClear;
        return (
          <select
            value={value || ""}
            onChange={(e) => onChange(e.target.value)}
            style={inputStyle()}
          >
            <option value="" disabled={!showClear}>{placeholder}</option>
            {option.choices.map((choice) => (
              <option key={choice.id} value={choice.label}>
                {choice.label}
                {choicePreviewPrice(choice) ? ` (+$${choicePreviewPrice(choice).toFixed(2)})` : ""}
              </option>
            ))}
            {showClear && !option.isRequired && <option value="">— None / Clear —</option>}
          </select>
        );
      })()}

      {option.type === "radio" && (() => {
        const globalRadio = fieldSettings?.radioButton || { displayStyle: "rows", indicatorStyle: "dot", size: "medium" };
        const radioDisplayStyle = option.config?.radioDisplayStyle || globalRadio.displayStyle;
        const radioIndicatorStyle = option.config?.checkedIconStyle || globalRadio.indicatorStyle;
        const radioSize = globalRadio.size;
        const ibShape = fieldSettings?.inlineButton?.shape || "rounded";
        const ibRadius = ibShape === "pill" ? "999px" : ibShape === "square" ? "4px" : "10px";
        const pad = radioSize === "large" ? "12px 22px" : radioSize === "small" ? "6px 12px" : "9px 16px";
        const fs = radioSize === "large" ? "15px" : radioSize === "small" ? "12px" : "13px";

        if (radioDisplayStyle === "buttons") {
          return (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              {option.choices.map((choice) => {
                const checked = value === choice.label;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    onClick={() => {
                      if (checked && !option.isRequired) onChange("");
                      else if (!checked) onChange(choice.label);
                    }}
                    style={{
                      padding: pad,
                      fontSize: fs,
                      fontWeight: 600,
                      borderRadius: ibRadius,
                      border: checked ? `2px solid ${accent}` : "1px solid #d1d5db",
                      background: "#fff",
                      color: checked ? accent : "#6d7175",
                      cursor: "pointer",
                    }}
                  >
                    {choice.label}
                    {choicePreviewPrice(choice) ? ` (+$${choicePreviewPrice(choice).toFixed(2)})` : ""}
                  </button>
                );
              })}
            </div>
          );
        }

        return (
          <div style={{ display: "grid", gap: "8px" }}>
            {option.choices.map((choice) => {
              const checked = value === choice.label;
              return (
                <div
                  key={choice.id}
                  role="radio"
                  aria-checked={checked}
                  tabIndex={0}
                  onClick={() => {
                    if (checked && !option.isRequired) onChange("");
                    else if (!checked) onChange(choice.label);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === " " || e.key === "Enter") {
                      e.preventDefault();
                      if (checked && !option.isRequired) onChange("");
                      else if (!checked) onChange(choice.label);
                    }
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    border: `1px solid ${checked ? accent : "#e5e7eb"}`,
                    borderRadius: "12px",
                    padding: "10px 12px",
                    background: "#fff",
                    cursor: "pointer",
                    userSelect: "none",
                  }}
                >
                  {radioIndicatorStyle === "dot" ? (
                    <div style={{ width: "18px", height: "18px", borderRadius: "999px", border: `2px solid ${checked ? accent : "#d1d5db"}`, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      {checked && <div style={{ width: "8px", height: "8px", borderRadius: "999px", background: accent }} />}
                    </div>
                  ) : (
                    <StyledCheckIcon checked={checked} accent={accent} accentText={accentText} iconStyle={radioIndicatorStyle} />
                  )}
                  <span style={{ flex: 1, color: "#111827" }}>{choice.label}</span>
                  {choicePreviewPrice(choice) ? (
                    <span style={pricePillStyle()}>+${choicePreviewPrice(choice).toFixed(2)}</span>
                  ) : null}
                </div>
              );
            })}
          </div>
        );
      })()}

      {option.type === "checkbox" && (
        <div style={{ display: "grid", gap: "8px" }}>
          {option.choices.map((choice) => {
            const current = Array.isArray(value) ? value : [];
            const checked = current.includes(choice.label);

            return (
              <div
                key={choice.id}
                role="checkbox"
                aria-checked={checked}
                tabIndex={0}
                onClick={() => {
                  if (checked) {
                    onChange(current.filter((item) => item !== choice.label));
                  } else {
                    onChange([...current, choice.label]);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === " " || e.key === "Enter") {
                    e.preventDefault();
                    if (checked) {
                      onChange(current.filter((item) => item !== choice.label));
                    } else {
                      onChange([...current, choice.label]);
                    }
                  }
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  border: `1px solid ${checked ? accent : "#e5e7eb"}`,
                  borderRadius: "12px",
                  padding: "10px 12px",
                  background: "#fff",
                  cursor: "pointer",
                  userSelect: "none",
                }}
              >
                <StyledCheckIcon checked={checked} accent={accent} accentText={accentText} iconStyle={effectiveIconStyle} />
                <span style={{ flex: 1, color: "#111827" }}>{choice.label}</span>
                {choicePreviewPrice(choice) ? (
                  <span style={pricePillStyle()}>+${choicePreviewPrice(choice).toFixed(2)}</span>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {option.type === "toggle" && (
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "12px",
            padding: "10px 14px",
            borderRadius: "10px",
            border: "1px solid #e1e3e5",
            background: "#fff",
            cursor: "pointer",
            userSelect: "none",
          }}
          onClick={() => onChange(value === "true" ? "" : "true")}
        >
          <div
            style={{
              width: "42px", height: "24px", borderRadius: "12px",
              background: value === "true" ? accent : "#d1d5db",
              position: "relative",
              transition: "background 0.2s",
              flexShrink: 0,
            }}
          >
            <div
              style={{
                position: "absolute",
                top: "3px",
                left: value === "true" ? "21px" : "3px",
                width: "18px", height: "18px",
                borderRadius: "50%",
                background: "#fff",
                boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
                transition: "left 0.2s",
              }}
            />
          </div>
          <span style={{ fontSize: "13px", color: "#202223", fontWeight: value === "true" ? 600 : 400 }}>
            {option.name || "Toggle option"}
          </span>
          {value === "true" && (
            <span style={{ fontSize: "11px", color: accent, fontWeight: 700 }}>ON</span>
          )}
        </div>
      )}

      {option.type === "image" && (() => {
        const globalImg = fieldSettings?.imageSwatch || { shape: "rounded", size: "medium", imageFit: "cover", showLabel: true };
        const imgCfg = {
          shape: option.config?.imageShape || globalImg.shape,
          size: option.config?.imageSize || globalImg.size,
          imageFit: option.config?.imageImageFit || globalImg.imageFit,
          showLabel: option.config?.imageShowLabel !== "" && option.config?.imageShowLabel != null ? option.config.imageShowLabel !== "false" : globalImg.showLabel,
        };
        const imgShape = imgCfg.shape;
        const imgDim = swatchDim(imgCfg.size) * 1.4;
        const clipped = isClippedShape(imgShape);
        const clipPath = SWATCH_CLIP_PATHS[imgShape];
        const imgRadius = clipped ? "0" : swatchBorderRadius(imgShape);
        const imgFit = imgCfg.imageFit || "cover";

        return (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
            {option.choices.map((choice) => {
              const selected = value === choice.label;
              const bgStyle = choice.imageUrl
                ? { backgroundImage: `url(${choice.imageUrl})`, backgroundSize: imgFit, backgroundPosition: "center", backgroundRepeat: "no-repeat" }
                : { background: "#f3f4f6" };

              return (
                <button
                  key={choice.id}
                  type="button"
                  onClick={() => {
                    if (selected && !option.isRequired) onChange("");
                    else if (!selected) onChange(choice.label);
                  }}
                  style={{ background: "transparent", border: "none", padding: 0, cursor: "pointer", textAlign: "center" }}
                >
                  {clipped ? (
                    <div style={{ display: "inline-block", padding: "3px", clipPath, background: selected ? accent : "#d1d5db" }}>
                      <div style={{ width: imgDim, height: imgDim, clipPath, ...bgStyle }} />
                    </div>
                  ) : (
                    <div style={{ width: imgDim, height: imgDim, borderRadius: imgRadius, border: selected ? `2px solid ${accent}` : "1px solid #d1d5db", ...bgStyle }} />
                  )}
                  {imgCfg.showLabel !== false && (
                    <div style={{ fontWeight: 700, fontSize: "13px", color: "#111827", marginTop: "6px" }}>
                      {choice.label}
                    </div>
                  )}
                  {choicePreviewPrice(choice) ? (
                    <div style={{ fontSize: "12px", color: "#0f766e", marginTop: "2px", fontWeight: 700 }}>
                      +${choicePreviewPrice(choice).toFixed(2)}
                    </div>
                  ) : null}
                </button>
              );
            })}
          </div>
        );
      })()}

      {option.type === "color" && (() => {
        const globalColor = fieldSettings?.colorSwatch || { shape: "circle", size: "medium", borderStyle: "outline", showLabel: true };
        const colorCfg = {
          shape: option.config?.colorShape || globalColor.shape,
          size: option.config?.colorSize || globalColor.size,
          borderStyle: option.config?.colorBorderStyle || globalColor.borderStyle,
          showLabel: option.config?.colorShowLabel !== "" && option.config?.colorShowLabel != null ? option.config.colorShowLabel !== "false" : globalColor.showLabel,
        };
        const cShape = colorCfg.shape;
        const cDim = swatchDim(colorCfg.size);
        const clipped = isClippedShape(cShape);
        const clipPath = SWATCH_CLIP_PATHS[cShape];
        const cRadius = clipped ? "0" : swatchBorderRadius(cShape);
        const borderStyle = colorCfg.borderStyle || "outline";

        return (
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            {option.choices.map((choice) => {
              const selected = value === choice.label;
              const borderColor =
                borderStyle === "none" ? "transparent" :
                borderStyle === "soft" ? "#e5e7eb" :
                selected ? accent : "#d1d5db";

              return (
                <div key={choice.id} style={{ textAlign: "center" }}>
                  <button
                    type="button"
                    title={choice.label}
                    onClick={() => {
                      if (selected && !option.isRequired) onChange("");
                      else if (!selected) onChange(choice.label);
                    }}
                    style={{ background: "transparent", border: "none", padding: 0, cursor: "pointer", display: "block" }}
                  >
                    {clipped ? (
                      <div style={{ display: "inline-block", padding: "3px", clipPath, background: selected ? accent : (borderStyle === "none" ? "transparent" : borderStyle === "soft" ? "#e5e7eb" : "#d1d5db") }}>
                        <div style={{ width: cDim, height: cDim, clipPath, background: choice.colorHex || "#cccccc" }} />
                      </div>
                    ) : (
                      <div style={{ width: cDim, height: cDim, borderRadius: cRadius, border: `2px solid ${borderColor}`, background: choice.colorHex || "#cccccc" }} />
                    )}
                  </button>
                  {colorCfg.showLabel !== false && (
                    <div style={{ fontSize: "11px", color: "#6b7280", marginTop: "4px", textAlign: "center", maxWidth: cDim }}>
                      {choice.label}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })()}

      {option.type === "bundle" && (
        <div style={{ display: "grid", gap: "8px" }}>
          {option.choices.map((choice) => {
            const checked = value === choice.label;

            return (
              <div
                key={choice.id}
                role="radio"
                aria-checked={checked}
                tabIndex={0}
                onClick={() => {
                  if (checked && !option.isRequired) onChange("");
                  else if (!checked) onChange(choice.label);
                }}
                onKeyDown={(e) => {
                  if (e.key === " " || e.key === "Enter") {
                    e.preventDefault();
                    if (checked && !option.isRequired) onChange("");
                    else if (!checked) onChange(choice.label);
                  }
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  border: `1px solid ${checked ? accent : "#e5e7eb"}`,
                  borderRadius: "12px",
                  padding: "10px 12px",
                  background: "#fff",
                  cursor: "pointer",
                  userSelect: "none",
                }}
              >
                <div style={{ width: "18px", height: "18px", borderRadius: "999px", border: `2px solid ${checked ? accent : "#d1d5db"}`, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  {checked && <div style={{ width: "8px", height: "8px", borderRadius: "999px", background: accent }} />}
                </div>
                <span style={{ flex: 1, color: "#111827" }}>{choice.label}</span>
                {choicePreviewPrice(choice) ? (
                  <span style={pricePillStyle()}>+${choicePreviewPrice(choice).toFixed(2)}</span>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function LivePreview({ optionSetName, options, selections, setSelections, basePrice, setBasePrice, theme, fieldSettings }) {
  const accent = theme?.accentColor || "#008060";
  const accentText = theme?.accentTextColor || "#ffffff";
  const themeRadius = theme?.cornerRadius === "pill" ? "999px" : theme?.cornerRadius === "sharp" ? "2px" : "8px";
  const [collapsed, setCollapsed] = useState(false);

  const visibleOptions = useMemo(
    () => options.filter((option) => isOptionVisible(option, selections)),
    [options, selections]
  );

  const totalPrice = useMemo(
    () => calculatePreviewPrice(basePrice, options, selections),
    [basePrice, options, selections]
  );

  useEffect(() => {
    const visibleNames = new Set(visibleOptions.map((option) => option.name));

    setSelections((prev) => {
      const next = { ...prev };
      let changed = false;

      Object.keys(next).forEach((key) => {
        if (!visibleNames.has(key)) {
          const relatedOption = options.find((option) => option.name === key);
          const emptyValue = getEmptyValueForType(relatedOption?.type || "");
          const currentValue = next[key];

          const needsReset = Array.isArray(currentValue)
            ? currentValue.length > 0
            : String(currentValue || "").trim() !== "";

          if (needsReset) {
            next[key] = emptyValue;
            changed = true;
          }
        }
      });

      return changed ? next : prev;
    });
  }, [visibleOptions, options, setSelections]);

  return (
    <div style={{ background: "#fff", border: "1px solid #e1e3e5", borderRadius: "12px", overflow: "hidden" }}>
      {/* Preview header bar */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 20px", borderBottom: collapsed ? "none" : "1px solid #e1e3e5", background: "#f9fafb" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div style={{ ...badge("#eef2ff", "#3730a3") }}>Live Preview</div>
          <span style={{ fontSize: "13px", color: "#6d7175" }}>
            Interactive storefront preview — try clicking your options
          </span>
        </div>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => { setCollapsed((c) => !c); e.currentTarget.blur(); }}
          style={{ background: "none", border: "none", cursor: "pointer", fontSize: "13px", color: "#6d7175", fontWeight: 600, padding: "4px 8px", borderRadius: "6px" }}
        >
          {collapsed ? "Show ▼" : "Hide ▲"}
        </button>
      </div>

      {!collapsed && (
        <div style={{ display: "grid", gridTemplateColumns: "360px 1fr", minHeight: "500px" }}>
          {/* Left: Product image mock */}
          <div style={{ background: "linear-gradient(160deg, #f8fafc 0%, #eef2ff 100%)", borderRight: "1px solid #e5e7eb", padding: "28px 24px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "14px" }}>
            <div style={{ width: "100%", aspectRatio: "1 / 1", borderRadius: "14px", border: "1px solid #dbeafe", background: "#fff", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "#94a3b8", fontSize: "13px", gap: "10px" }}>
              <span style={{ fontSize: "48px" }}>🖼</span>
              <span>Product image</span>
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              {[1, 2, 3].map((i) => (
                <div key={i} style={{ width: "52px", height: "52px", borderRadius: "8px", border: i === 1 ? "2px solid #6366f1" : "1px solid #e2e8f0", background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "18px", color: "#cbd5e1" }}>
                  🖼
                </div>
              ))}
            </div>
          </div>

          {/* Right: Product details + options */}
          <div style={{ padding: "28px 32px", overflowY: "auto" }}>
            <div style={{ fontSize: "12px", color: "#94a3b8", marginBottom: "10px" }}>
              Home › Products › <span style={{ color: "#6366f1" }}>{optionSetName || "New Product"}</span>
            </div>

            <h2 style={{ margin: "0 0 4px", fontSize: "24px", fontWeight: 800, color: "#111827", lineHeight: 1.2 }}>
              {optionSetName || "New Option Set"}
            </h2>

            <div style={{ fontSize: "13px", color: "#f59e0b", marginBottom: "14px" }}>
              ★★★★★ <span style={{ color: "#94a3b8", fontWeight: 400 }}>(48 reviews)</span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "14px", marginBottom: "16px", flexWrap: "wrap" }}>
              <div style={{ fontSize: "26px", fontWeight: 900, color: "#111827" }}>
                ${totalPrice.toFixed(2)}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <span style={{ fontSize: "12px", color: "#6b7280", fontWeight: 600 }}>Base:</span>
                <input
                  type="number"
                  step="0.01"
                  value={basePrice}
                  onChange={(e) => setBasePrice(e.target.value)}
                  style={{ width: "80px", padding: "5px 8px", borderRadius: "6px", border: "1px solid #d1d5db", fontSize: "13px", color: "#374151" }}
                />
              </div>
            </div>

            <div style={{ height: "1px", background: "#f1f2f4", marginBottom: "18px" }} />

            {visibleOptions.length === 0 ? (
              <div style={{ border: "2px dashed #e2e8f0", borderRadius: "10px", padding: "28px 20px", color: "#94a3b8", textAlign: "center", fontSize: "13px", lineHeight: 1.6 }}>
                <div style={{ fontSize: "28px", marginBottom: "8px" }}>🧩</div>
                Add fields in the builder above — they will appear here in real time.
              </div>
            ) : (
              <div>
                {visibleOptions.map((option) => (
                  <PreviewField
                    key={option.id}
                    option={option}
                    value={selections[option.name]}
                    onChange={(nextValue) =>
                      setSelections((prev) => ({ ...prev, [option.name]: nextValue }))
                    }
                    theme={theme}
                    fieldSettings={fieldSettings}
                  />
                ))}
              </div>
            )}

            <div style={{ marginTop: "20px", display: "flex", gap: "10px" }}>
              <button type="button" style={{ flex: 1, padding: "13px 20px", borderRadius: themeRadius, border: "none", background: accent, color: accentText, fontWeight: 700, cursor: "pointer", fontSize: "14px" }}>
                Add to Cart — ${totalPrice.toFixed(2)}
              </button>
              <button type="button" style={{ padding: "13px 16px", borderRadius: "8px", border: "1px solid #e2e8f0", background: "#fff", cursor: "pointer", fontSize: "17px" }}>
                ♡
              </button>
            </div>

            <div style={{ fontSize: "12px", color: "#94a3b8", marginTop: "10px" }}>
              Free shipping on orders over $75 · Easy 30-day returns
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const FIELD_TYPES = [
  { type: "dropdown", icon: "▼", label: "Dropdown", desc: "Pick one from a list" },
  { type: "radio", icon: "⊙", label: "Radio Buttons", desc: "Pick one with visual buttons" },
  { type: "checkbox", icon: "☑", label: "Checkboxes", desc: "Pick one or more" },
  { type: "toggle", icon: "⏻", label: "Toggle (Yes/No)", desc: "Simple on/off switch" },
  { type: "text", icon: "T", label: "Text", desc: "Short single-line input" },
  { type: "textarea", icon: "≡", label: "Long Text", desc: "Multi-line text area" },
  { type: "number", icon: "#", label: "Number", desc: "Numeric value" },
  { type: "date", icon: "📅", label: "Date", desc: "Date picker" },
  { type: "time", icon: "🕐", label: "Time", desc: "Time picker" },
  { type: "color", icon: "🎨", label: "Color Swatch", desc: "Colour choice tiles" },
  { type: "image", icon: "🖼", label: "Image Swatch", desc: "Image choice tiles" },
  { type: "file_upload", icon: "📎", label: "File Upload", desc: "Let customer upload a file" },
  { type: "heading", icon: "H", label: "Heading", desc: "Display text (large)" },
  { type: "paragraph", icon: "¶", label: "Paragraph", desc: "Display text block" },
  { type: "bundle", icon: "📦", label: "Bundle Group", desc: "Group add-on items" },
];

const TYPE_LABELS = Object.fromEntries(FIELD_TYPES.map((f) => [f.type, f.label]));
const TYPE_ICONS = Object.fromEntries(FIELD_TYPES.map((f) => [f.type, f.icon]));

export default function OptionSetsPage() {
  const { optionSets, products, collections, theme, fieldSettings, linkedVariants = {} } = useLoaderData();
  const location = useLocation();
  const navigation = useNavigation();
  const autoLoadedIdRef = useRef(null);
  const wasSavingRef = useRef(false);
  const [savedToast, setSavedToast] = useState(false);
  const savedToastTimer = useRef(null);
  const [deleteModal, setDeleteModal] = useState(null);
  const deleteFetcher = useFetcher();

  const isSaving = navigation.state !== "idle" && navigation.formData?.get("intent") === "save";

  useEffect(() => {
    if (isSaving) {
      wasSavingRef.current = true;
    }
    if (!isSaving && wasSavingRef.current) {
      wasSavingRef.current = false;
      setSavedToast(true);
      autoLoadedIdRef.current = null;
      clearTimeout(savedToastTimer.current);
      savedToastTimer.current = setTimeout(() => setSavedToast(false), 2500);
    }
  }, [isSaving]);

  const [editingId, setEditingId] = useState("");
  const [optionSetName, setOptionSetName] = useState("New Option Set");
  const [optionName, setOptionName] = useState("");
  const [fieldType, setFieldType] = useState("dropdown");
  const [options, setOptions] = useState([]);
  const [pickerTarget, setPickerTarget] = useState(null);
  const [basePrice, setBasePrice] = useState("99.00");
  const [previewSelections, setPreviewSelections] = useState({});
  const [showTypePicker, setShowTypePicker] = useState(false);
  const [expandedOptionId, setExpandedOptionId] = useState(null);
  const [productIdInput, setProductIdInput] = useState("");
  const hasResourcePicker = useHasResourcePicker();
  const [uploadingMap, setUploadingMap] = useState({});
  const fieldCardCtxRef = useRef({});


  // Pick one of the merchant's own variants to charge as an add-on.
  // target: { optionId, choiceId } for a choice, or { optionId, field: true } for a field-level link.
  async function pickLinkedVariant(target, manualId) {
    let picked = null;
    if (typeof manualId === "string") {
      if (!manualId) return;
      picked = { id: manualId, title: "", price: "" };
    } else {
      if (typeof window === "undefined" || typeof window.shopify?.resourcePicker !== "function") return;
      const selected = await window.shopify.resourcePicker({ type: "variant", multiple: false, action: "select" });
      const list = Array.isArray(selected) ? selected : selected?.selection;
      if (!list || !list.length) return;
      const v = list[0];
      const productTitle = v.product?.title || "";
      const variantTitle = v.title && v.title !== "Default Title" ? v.title : "";
      picked = {
        id: v.id,
        title: v.displayName || [productTitle, variantTitle].filter(Boolean).join(" - ") || variantTitle || productTitle,
        price: v.price !== undefined && v.price !== null ? String(v.price) : "",
      };
    }
    if (target.field) {
      updateOptionConfig(target.optionId, "linkedVariantId", picked.id);
      updateOptionConfig(target.optionId, "linkedVariantTitle", picked.title);
      updateOptionConfig(target.optionId, "linkedVariantPrice", picked.price);
      updateOptionConfig(target.optionId, "linkedVariantMissing", false);
      return;
    }
    setOptions((prev) =>
      prev.map((option) =>
        option.id === target.optionId
          ? {
              ...option,
              choices: option.choices.map((choice) =>
                choice.id === target.choiceId
                  ? { ...choice, linkedVariantId: picked.id, linkedVariantTitle: picked.title, linkedVariantPrice: picked.price, linkedVariantMissing: false }
                  : choice
              ),
            }
          : option
      )
    );
  }

  function clearLinkedVariant(target) {
    if (target.field) {
      updateOptionConfig(target.optionId, "linkedVariantId", "");
      updateOptionConfig(target.optionId, "linkedVariantTitle", "");
      updateOptionConfig(target.optionId, "linkedVariantPrice", "");
      updateOptionConfig(target.optionId, "linkedVariantMissing", false);
      return;
    }
    setOptions((prev) =>
      prev.map((option) =>
        option.id === target.optionId
          ? {
              ...option,
              choices: option.choices.map((choice) =>
                choice.id === target.choiceId
                  ? { ...choice, linkedVariantId: "", linkedVariantTitle: "", linkedVariantPrice: "", linkedVariantMissing: false }
                  : choice
              ),
            }
          : option
      )
    );
  }

  const productTitleMap = useMemo(
    () => Object.fromEntries(products.map((p) => [p.id, p.title])),
    [products]
  );

  const variantOptions = useMemo(() => {
    const output = [];

    products.forEach((product) => {
      (product.variants || []).forEach((variant) => {
        output.push({
          id: variant.id,
          label: `${product.title} → ${variant.title} (${variant.price})`,
        });
      });
    });

    return output;
  }, [products]);

  useEffect(() => {
    setPreviewSelections((prev) => {
      const next = {};
      let changed = false;

      options.forEach((option) => {
        const existing = prev[option.name];

        if (existing !== undefined) {
          next[option.name] = existing;
          return;
        }

        next[option.name] = getDefaultValueForOption(option);
        changed = true;
      });

      if (Object.keys(prev).length !== options.length) {
        changed = true;
      }

      return changed ? next : prev;
    });
  }, [options]);

  function addOption() {
    if (!optionName.trim()) return;

    const type = fieldType;
    const base = {
      id: Date.now() + Math.random(),
      name: optionName,
      type,
      isRequired: false,
      helpText: "",
      placeholder: "",
      config: fieldBaseConfig(type),
      choices: supportsChoices(type) ? [choiceBase(type, 1), choiceBase(type, 2)] : [],
    };

    if (type === "color") {
      base.choices[0].colorHex = "#ff0000";
      base.choices[1].colorHex = "#0000ff";
    }

    setOptions((prev) => [...prev, base]);
    setOptionName("");
    setFieldType("dropdown");
  }

  function loadSet(set) {
    const loadedOptions = set.fields.map((field) => {
      const config = { ...fieldBaseConfig(field.type), ...parseJson(field.configJson, {}) };
      const liveField = config.linkedVariantId ? linkedVariants[numericVariantId(config.linkedVariantId)] : null;
      if (liveField && !liveField.missing) {
        config.linkedVariantTitle = liveField.title;
        config.linkedVariantPrice = String(liveField.price ?? "");
      }
      config.linkedVariantMissing = !!(liveField && liveField.missing);
      return {
        id: Date.now() + Math.random(),
        name: field.label,
        type: field.type,
        isRequired: field.isRequired ?? false,
        helpText: field.helpText || "",
        placeholder: field.placeholder || "",
        config,
        choices: field.choices.map((choice) => {
          const choiceConfig = parseJson(choice.configJson, {});
          const liveChoice = choice.linkedVariantId ? linkedVariants[numericVariantId(choice.linkedVariantId)] : null;
          return {
            id: Date.now() + Math.random(),
            label: choice.label,
            price: String(choice.priceValue ?? 0),
            imageUrl: choice.imageUrl || "",
            colorHex: choice.colorHex || "#cccccc",
            defaultSelected: !!choiceConfig.defaultSelected,
            linkedVariantId: choice.linkedVariantId || "",
            linkedVariantTitle: liveChoice && !liveChoice.missing ? liveChoice.title : choiceConfig.linkedVariantTitle || "",
            linkedVariantPrice: liveChoice && !liveChoice.missing ? String(liveChoice.price ?? "") : choiceConfig.linkedVariantPrice || "",
            linkedVariantMissing: !!(liveChoice && liveChoice.missing),
          };
        }),
      };
    });

    setEditingId(String(set.id));
    setOptionSetName(set.name);
    setOptions(loadedOptions);
    setPreviewSelections(getDefaultSelections(loadedOptions));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function clearBuilder() {
    setEditingId("");
    setOptionSetName("New Option Set");
    setOptionName("");
    setFieldType("dropdown");
    setOptions([]);
    setPreviewSelections({});
    setBasePrice("99.00");
    setShowTypePicker(false);
    setExpandedOptionId(null);
    autoLoadedIdRef.current = null;
  }

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const urlId = params.get("id");
    if (!urlId) return;
    if (autoLoadedIdRef.current === urlId) return;
    const found = optionSets.find((s) => String(s.id) === urlId);
    if (found) {
      autoLoadedIdRef.current = urlId;
      loadSet(found);
    }
  }, [location.search, optionSets]);

  function addOptionOfType(type) {
    const defaultNames = {
      dropdown: "Dropdown Option",
      radio: "Radio Buttons",
      checkbox: "Checkboxes",
      text: "Text Input",
      textarea: "Long Text",
      image: "Image Swatch",
      color: "Color Swatch",
      file_upload: "File Upload",
      number: "Number",
      date: "Date",
      time: "Time",
      heading: "Heading",
      paragraph: "Paragraph",
      bundle: "Bundle Group",
    };
    const name = defaultNames[type] || type;
    const base = {
      id: Date.now() + Math.random(),
      name,
      type,
      isRequired: false,
      helpText: "",
      placeholder: "",
      config: fieldBaseConfig(type),
      choices: supportsChoices(type) ? [choiceBase(type, 1), choiceBase(type, 2)] : [],
    };
    if (type === "color") {
      base.choices[0].colorHex = "#ff0000";
      base.choices[1].colorHex = "#0000ff";
    }
    setOptions((prev) => [...prev, base]);
    setExpandedOptionId(base.id);
    setShowTypePicker(false);
  }

  function moveOptionUp(index) {
    if (index === 0) return;
    const updated = [...options];
    [updated[index - 1], updated[index]] = [updated[index], updated[index - 1]];
    setOptions(updated);
  }

  function moveOptionDown(index) {
    if (index === options.length - 1) return;
    const updated = [...options];
    [updated[index], updated[index + 1]] = [updated[index + 1], updated[index]];
    setOptions(updated);
  }

  function deleteOption(id) {
    const optionToDelete = options.find((o) => o.id === id);
    setOptions((prev) => prev.filter((o) => o.id !== id));

    if (optionToDelete) {
      setPreviewSelections((prev) => {
        const next = { ...prev };
        delete next[optionToDelete.name];
        return next;
      });
    }
  }

  function toggleRequired(optionId) {
    setOptions((prev) =>
      prev.map((option) =>
        option.id === optionId ? { ...option, isRequired: !option.isRequired } : option
      )
    );
  }

  function updateChoice(optionId, choiceId, field, value) {
    setOptions((prev) =>
      prev.map((option) =>
        option.id === optionId
          ? {
              ...option,
              choices: option.choices.map((choice) =>
                choice.id === choiceId ? { ...choice, [field]: value } : choice
              ),
            }
          : option
      )
    );
  }

  function addChoice(optionId, type) {
    setOptions((prev) =>
      prev.map((option) =>
        option.id === optionId
          ? {
              ...option,
              choices: [...option.choices, choiceBase(type, option.choices.length + 1)],
            }
          : option
      )
    );
  }

  function deleteChoice(optionId, choiceId) {
    setOptions((prev) =>
      prev.map((option) => {
        if (option.id !== optionId) return option;

        const updatedChoices = option.choices.filter((choice) => choice.id !== choiceId);
        const removedChoice = option.choices.find((choice) => choice.id === choiceId);

        if (removedChoice) {
          setPreviewSelections((prevSelections) => {
            const currentValue = prevSelections[option.name];
            const nextSelections = { ...prevSelections };

            if (option.type === "checkbox") {
              const currentArray = Array.isArray(currentValue) ? currentValue : [];
              nextSelections[option.name] = currentArray.filter((item) => item !== removedChoice.label);
            } else if (currentValue === removedChoice.label) {
              nextSelections[option.name] = "";
            }

            return nextSelections;
          });
        }

        return {
          ...option,
          choices: updatedChoices,
        };
      })
    );
  }

  function updateOptionField(optionId, field, value) {
    const existing = options.find((option) => option.id === optionId);

    setOptions((prev) =>
      prev.map((option) =>
        option.id === optionId ? { ...option, [field]: value } : option
      )
    );

    if (field === "name" && existing && existing.name !== value) {
      setPreviewSelections((prev) => {
        const next = { ...prev };

        if (Object.prototype.hasOwnProperty.call(next, existing.name)) {
          next[value] = next[existing.name];
          delete next[existing.name];
        }

        return next;
      });
    }
  }

  function updateOptionConfig(optionId, field, value) {
    setOptions((prev) =>
      prev.map((option) =>
        option.id === optionId
          ? {
              ...option,
              config: {
                ...option.config,
                [field]: value,
              },
            }
          : option
      )
    );
  }

  async function uploadChoiceImage(file, optionId, choiceId) {
    const key = `${optionId}:${choiceId}`;
    setUploadingMap((prev) => ({ ...prev, [key]: true }));

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch(withEmbeddedParams("/api/upload"), {
        method: "POST",
        body: formData,
      });

      let data;
      try {
        data = await res.json();
      } catch {
        throw new Error(`Server error (HTTP ${res.status})`);
      }

      if (!data.ok) {
        throw new Error(data.error || "Upload failed");
      }
      if (data.url) {
        updateChoice(optionId, choiceId, "imageUrl", data.url);
      } else {
        alert("Image uploaded successfully but is still processing. Refresh the page in a moment and paste the URL from the image library.");
      }
    } catch (err) {
      alert(`Upload failed: ${err.message}`);
    } finally {
      setUploadingMap((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  fieldCardCtxRef.current = {
    expandedOptionId, setExpandedOptionId, options,
    moveOptionUp, moveOptionDown, deleteOption,
    updateOptionField, toggleRequired, updateOptionConfig,
    updateChoice, deleteChoice, addChoice,
    setPickerTarget, uploadChoiceImage, variantOptions,
    uploadingMap, hasResourcePicker, pickLinkedVariant, clearLinkedVariant,
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const FieldCard = useMemo(() => function FieldCard({ option, index }) {
    const {
      expandedOptionId, setExpandedOptionId, options,
      moveOptionUp, moveOptionDown, deleteOption,
      updateOptionField, toggleRequired, updateOptionConfig,
      updateChoice, deleteChoice, addChoice,
      setPickerTarget, uploadChoiceImage, variantOptions,
      uploadingMap, hasResourcePicker, pickLinkedVariant, clearLinkedVariant,
    } = fieldCardCtxRef.current;

    const expanded = expandedOptionId === option.id;
    const toggle = () => setExpandedOptionId(expanded ? null : option.id);
    const typeLabel = TYPE_LABELS[option.type] || option.type;
    const typeIcon = TYPE_ICONS[option.type] || "▪";

    return (
      <div
        style={{
          border: "1px solid #e1e3e5",
          borderRadius: "10px",
          marginBottom: "8px",
          background: "#fff",
          overflow: "hidden",
        }}
      >
        {/* Collapsed header row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            padding: "12px 14px",
            gap: "10px",
            cursor: "pointer",
            userSelect: "none",
          }}
          onClick={toggle}
        >
          <span style={{ fontSize: "16px", width: "22px", textAlign: "center", flexShrink: 0 }}>
            {typeIcon}
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600, color: "#202223", fontSize: "13.5px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {option.name || "(unnamed)"}
            </div>
            <div style={{ fontSize: "11.5px", color: "#6d7175", marginTop: "1px" }}>{typeLabel}</div>
          </div>
          {option.isRequired && (
            <span
              style={{
                padding: "2px 8px",
                borderRadius: "999px",
                background: "#fef3c7",
                color: "#92400e",
                fontSize: "11px",
                fontWeight: 600,
                flexShrink: 0,
              }}
            >
              Required
            </span>
          )}
          <div style={{ display: "flex", gap: "4px", flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => moveOptionUp(index)}
              disabled={index === 0}
              style={{
                ...secondaryButton(),
                padding: "4px 8px",
                fontSize: "12px",
                opacity: index === 0 ? 0.35 : 1,
              }}
            >
              ↑
            </button>
            <button
              type="button"
              onClick={() => moveOptionDown(index)}
              disabled={index === options.length - 1}
              style={{
                ...secondaryButton(),
                padding: "4px 8px",
                fontSize: "12px",
                opacity: index === options.length - 1 ? 0.35 : 1,
              }}
            >
              ↓
            </button>
            <button
              type="button"
              onClick={() => deleteOption(option.id)}
              style={{ ...subtleDangerButton(), padding: "4px 8px", fontSize: "12px" }}
            >
              ✕
            </button>
          </div>
          <span style={{ color: "#6d7175", fontSize: "13px", flexShrink: 0 }}>{expanded ? "▴" : "▾"}</span>
        </div>

        {/* Expanded config */}
        {expanded && (
          <div
            style={{
              borderTop: "1px solid #f0f0f0",
              padding: "16px 14px",
              background: "#fafbfc",
            }}
          >
            {/* Basic fields */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(2, 1fr)",
                gap: "12px",
                marginBottom: "12px",
              }}
            >
              <div>
                <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>
                  Field Label
                </label>
                <input
                  value={option.name}
                  onChange={(e) => updateOptionField(option.id, "name", e.target.value)}
                  style={inputStyle()}
                />
              </div>
              <div>
                <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>
                  Placeholder
                </label>
                <input
                  value={option.placeholder}
                  onChange={(e) => updateOptionField(option.id, "placeholder", e.target.value)}
                  style={inputStyle()}
                />
                <div style={{ marginTop: "4px", fontSize: "11px", color: "#6d7175", lineHeight: 1.4 }}>
                  Ghost text shown inside the input before the customer types anything.
                </div>
              </div>
              <div>
                <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>
                  Help Text
                </label>
                <input
                  value={option.helpText}
                  onChange={(e) => updateOptionField(option.id, "helpText", e.target.value)}
                  style={inputStyle()}
                />
                <div style={{ marginTop: "4px", fontSize: "11px", color: "#6d7175", lineHeight: 1.4 }}>
                  A short hint displayed beneath the field to guide the customer (e.g. "Max 20 characters").
                </div>
              </div>
              <div>
                <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>
                  Add-on charge
                </label>
                <LinkedVariantControl
                  linkedVariantId={option.config.linkedVariantId || ""}
                  title={option.config.linkedVariantTitle || ""}
                  price={option.config.linkedVariantPrice}
                  missing={!!option.config.linkedVariantMissing}
                  hasResourcePicker={hasResourcePicker}
                  onPick={(manualId) => pickLinkedVariant({ optionId: option.id, field: true }, typeof manualId === "string" ? manualId : undefined)}
                  onClear={() => clearLinkedVariant({ optionId: option.id, field: true })}
                />
                <div style={{ marginTop: "4px", fontSize: "11px", color: "#6d7175", lineHeight: 1.4 }}>
                  Only a linked Shopify variant charges extra. When this field has a value, the linked variant is added to the cart at its own price. For per-choice charges, link a variant on each choice below.
                  {Number(option.config.flatPrice || 0) !== 0 && !option.config.linkedVariantId ? " The previously typed price of $" + Number(option.config.flatPrice).toFixed(2) + " is not charged." : ""}
                </div>
              </div>
              <div>
                <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>
                  Conditional Logic — Show Only If
                </label>
                <select
                  value={option.config.showIfField}
                  onChange={(e) => {
                    updateOptionConfig(option.id, "showIfField", e.target.value);
                    updateOptionConfig(option.id, "showIfValue", "");
                  }}
                  style={inputStyle()}
                >
                  <option value="">Always show this field</option>
                  {options
                    .filter((o) => o.id !== option.id)
                    .map((o) => (
                      <option key={o.id} value={o.name}>
                        {o.name} ({TYPE_LABELS[o.type] || o.type})
                      </option>
                    ))}
                </select>
                {!option.config.showIfField && (
                  <div style={{ marginTop: "4px", fontSize: "11px", color: "#6d7175", lineHeight: 1.4 }}>
                    Hide this field until a specific answer is chosen in another field. Select the controlling field above to configure the condition.
                  </div>
                )}
              </div>
              {option.config.showIfField && (() => {
                const ctrlField = options.find((o) => o.id !== option.id && o.name === option.config.showIfField);
                const ctrlType = ctrlField?.type || "";
                const hasChoices = ["dropdown", "radio", "checkbox", "color", "image"].includes(ctrlType);
                const isToggle = ctrlType === "toggle";
                const ctrlChoices = ctrlField?.choices || [];

                return (
                  <div>
                    <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>
                      …Has Value
                    </label>

                    {isToggle ? (
                      <>
                        <select
                          value={option.config.showIfValue}
                          onChange={(e) => updateOptionConfig(option.id, "showIfValue", e.target.value)}
                          style={inputStyle()}
                        >
                          <option value="">– Select –</option>
                          <option value="true">Checked / On ✓</option>
                        </select>
                        <div style={{ marginTop: "6px", padding: "8px 10px", borderRadius: "6px", background: "#fef3c7", border: "1px solid #fde68a", fontSize: "11.5px", color: "#92400e", lineHeight: 1.5 }}>
                          <strong>Tip:</strong> Choose <em>Checked / On</em> to show this field only when the <strong>{option.config.showIfField}</strong> toggle is switched ON by the customer.
                        </div>
                      </>
                    ) : hasChoices && ctrlChoices.length > 0 ? (
                      <>
                        <select
                          value={option.config.showIfValue}
                          onChange={(e) => updateOptionConfig(option.id, "showIfValue", e.target.value)}
                          style={inputStyle()}
                        >
                          <option value="">Select a choice…</option>
                          {ctrlChoices.map((ch) => (
                            <option key={ch.id || ch.label} value={ch.label}>
                              {ch.label}
                            </option>
                          ))}
                        </select>
                        <div style={{ marginTop: "6px", fontSize: "11px", color: "#6d7175", lineHeight: 1.4 }}>
                          This field will appear only when <strong>{ctrlField.name}</strong> is set to the choice selected above.
                        </div>
                      </>
                    ) : (
                      <>
                        <input
                          value={option.config.showIfValue}
                          onChange={(e) => updateOptionConfig(option.id, "showIfValue", e.target.value)}
                          style={inputStyle()}
                          placeholder="Enter the exact value to match…"
                        />
                        <div style={{ marginTop: "6px", fontSize: "11px", color: "#6d7175", lineHeight: 1.4 }}>
                          Enter the exact text the customer must type or select in <strong>{option.config.showIfField}</strong> for this field to appear.
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}
              {(option.type === "heading" || option.type === "paragraph") && (
                <div style={{ gridColumn: "1 / -1" }}>
                  <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>
                    Display Text
                  </label>
                  <input
                    value={option.config.paragraphText}
                    onChange={(e) => updateOptionConfig(option.id, "paragraphText", e.target.value)}
                    style={inputStyle()}
                  />
                </div>
              )}
            </div>

            {/* Required toggle */}
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                marginBottom: "12px",
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={!!option.isRequired}
                onChange={() => toggleRequired(option.id)}
              />
              <span style={{ fontWeight: 600, color: "#202223" }}>Required field</span>
            </label>

            {/* Radio display style override */}
            {option.type === "radio" && (
              <div style={{ marginBottom: "12px" }}>
                <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>
                  Display style
                  <span style={{ fontWeight: 400, color: "#6d7175", marginLeft: "6px" }}>(overrides global setting)</span>
                </label>
                <select
                  value={option.config.radioDisplayStyle || ""}
                  onChange={(e) => updateOptionConfig(option.id, "radioDisplayStyle", e.target.value)}
                  style={inputStyle()}
                >
                  <option value="">Use global setting</option>
                  <option value="rows">Rows — each choice on its own line</option>
                  <option value="buttons">Button Group — inline clickable buttons</option>
                </select>
              </div>
            )}

            {/* Checkbox / radio indicator style override */}
            {(option.type === "checkbox" || option.type === "radio") && (
              <div style={{ marginBottom: "12px" }}>
                <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>
                  {option.type === "checkbox" ? "Checkbox style" : "Radio indicator style"}
                  <span style={{ fontWeight: 400, color: "#6d7175", marginLeft: "6px" }}>(overrides global setting)</span>
                </label>
                <select
                  value={option.config.checkedIconStyle || ""}
                  onChange={(e) => updateOptionConfig(option.id, "checkedIconStyle", e.target.value)}
                  style={inputStyle()}
                >
                  <option value="">Use global setting</option>
                  <option value="check">Check (filled)</option>
                  <option value="tick_box">Tick box (outlined)</option>
                  <option value="dot">Dot</option>
                </select>
              </div>
            )}

            {/* Dropdown overrides */}
            {option.type === "dropdown" && (
              <div style={{ marginBottom: "12px", display: "grid", gap: "10px" }}>
                <div style={{ fontSize: "12px", fontWeight: 700, color: "#6d7175", textTransform: "uppercase", letterSpacing: "0.05em" }}>Style overrides</div>
                <div>
                  <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>
                    Placeholder text
                    <span style={{ fontWeight: 400, color: "#6d7175", marginLeft: "6px" }}>(leave blank to use global)</span>
                  </label>
                  <input
                    value={option.config.dropdownPlaceholder || ""}
                    onChange={(e) => updateOptionConfig(option.id, "dropdownPlaceholder", e.target.value)}
                    style={inputStyle()}
                    placeholder="e.g. Choose a size…"
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>
                    Allow deselection (None / Clear)
                  </label>
                  <select
                    value={option.config.dropdownShowClear || ""}
                    onChange={(e) => updateOptionConfig(option.id, "dropdownShowClear", e.target.value)}
                    style={inputStyle()}
                  >
                    <option value="">Use global setting</option>
                    <option value="true">Show "None / Clear" option</option>
                    <option value="false">Hide "None / Clear" option</option>
                  </select>
                </div>
              </div>
            )}

            {/* Color swatch overrides */}
            {option.type === "color" && (
              <div style={{ marginBottom: "12px", display: "grid", gap: "10px" }}>
                <div style={{ fontSize: "12px", fontWeight: 700, color: "#6d7175", textTransform: "uppercase", letterSpacing: "0.05em" }}>Style overrides</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <div>
                    <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>Shape</label>
                    <select
                      value={option.config.colorShape || ""}
                      onChange={(e) => updateOptionConfig(option.id, "colorShape", e.target.value)}
                      style={inputStyle()}
                    >
                      <option value="">Use global</option>
                      <option value="circle">Circle</option>
                      <option value="rounded">Rounded square</option>
                      <option value="square">Square</option>
                      <option value="hexagon">Hexagon</option>
                      <option value="diamond">Diamond</option>
                      <option value="trapezoid">Trapezoid</option>
                      <option value="parallelogram">Parallelogram</option>
                      <option value="star">Star</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>Size</label>
                    <select
                      value={option.config.colorSize || ""}
                      onChange={(e) => updateOptionConfig(option.id, "colorSize", e.target.value)}
                      style={inputStyle()}
                    >
                      <option value="">Use global</option>
                      <option value="small">Small</option>
                      <option value="medium">Medium</option>
                      <option value="large">Large</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>Border style</label>
                    <select
                      value={option.config.colorBorderStyle || ""}
                      onChange={(e) => updateOptionConfig(option.id, "colorBorderStyle", e.target.value)}
                      style={inputStyle()}
                    >
                      <option value="">Use global</option>
                      <option value="outline">Outline</option>
                      <option value="soft">Soft</option>
                      <option value="none">None</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>Show labels</label>
                    <select
                      value={option.config.colorShowLabel || ""}
                      onChange={(e) => updateOptionConfig(option.id, "colorShowLabel", e.target.value)}
                      style={inputStyle()}
                    >
                      <option value="">Use global</option>
                      <option value="true">Show labels</option>
                      <option value="false">Hide labels</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* Image swatch overrides */}
            {option.type === "image" && (
              <div style={{ marginBottom: "12px", display: "grid", gap: "10px" }}>
                <div style={{ fontSize: "12px", fontWeight: 700, color: "#6d7175", textTransform: "uppercase", letterSpacing: "0.05em" }}>Style overrides</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <div>
                    <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>Shape</label>
                    <select
                      value={option.config.imageShape || ""}
                      onChange={(e) => updateOptionConfig(option.id, "imageShape", e.target.value)}
                      style={inputStyle()}
                    >
                      <option value="">Use global</option>
                      <option value="square">Square</option>
                      <option value="rounded">Rounded square</option>
                      <option value="pill">Pill</option>
                      <option value="circle">Circle</option>
                      <option value="hexagon">Hexagon</option>
                      <option value="diamond">Diamond</option>
                      <option value="trapezoid">Trapezoid</option>
                      <option value="parallelogram">Parallelogram</option>
                      <option value="star">Star</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>Size</label>
                    <select
                      value={option.config.imageSize || ""}
                      onChange={(e) => updateOptionConfig(option.id, "imageSize", e.target.value)}
                      style={inputStyle()}
                    >
                      <option value="">Use global</option>
                      <option value="small">Small</option>
                      <option value="medium">Medium</option>
                      <option value="large">Large</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>Image fit</label>
                    <select
                      value={option.config.imageImageFit || ""}
                      onChange={(e) => updateOptionConfig(option.id, "imageImageFit", e.target.value)}
                      style={inputStyle()}
                    >
                      <option value="">Use global</option>
                      <option value="cover">Cover</option>
                      <option value="contain">Contain</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>Show labels</label>
                    <select
                      value={option.config.imageShowLabel || ""}
                      onChange={(e) => updateOptionConfig(option.id, "imageShowLabel", e.target.value)}
                      style={inputStyle()}
                    >
                      <option value="">Use global</option>
                      <option value="true">Show labels</option>
                      <option value="false">Hide labels</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* File upload config */}
            {option.type === "file_upload" && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, 1fr)",
                  gap: "12px",
                  marginBottom: "12px",
                }}
              >
                <div>
                  <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>
                    Allowed File Types
                  </label>
                  <input
                    value={option.config.allowedFileTypes || ""}
                    onChange={(e) => updateOptionConfig(option.id, "allowedFileTypes", e.target.value)}
                    style={inputStyle()}
                    placeholder=".jpg,.png,.pdf,.svg"
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontWeight: 600, marginBottom: "5px", fontSize: "12.5px" }}>
                    Max File Size (MB)
                  </label>
                  <input
                    value={option.config.maxFileSizeMb || ""}
                    onChange={(e) => updateOptionConfig(option.id, "maxFileSizeMb", e.target.value)}
                    style={inputStyle()}
                    placeholder="10"
                  />
                </div>
              </div>
            )}

            {/* Choices section */}
            {supportsChoices(option.type) && (
              <div>
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "#6d7175",
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    marginBottom: "10px",
                  }}
                >
                  Choices
                </div>
                {option.choices.map((choice) => (
                  <div
                    key={choice.id}
                    style={{
                      border: "1px solid #e1e3e5",
                      borderRadius: "8px",
                      padding: "12px",
                      marginBottom: "8px",
                      background: "#fff",
                    }}
                  >
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 110px 100px auto",
                        gap: "8px",
                        alignItems: "end",
                        marginBottom: "8px",
                      }}
                    >
                      <div>
                        <label style={{ display: "block", fontWeight: 600, marginBottom: "4px", fontSize: "12px" }}>
                          Label
                        </label>
                        <input
                          value={choice.label}
                          onChange={(e) => updateChoice(option.id, choice.id, "label", e.target.value)}
                          style={inputStyle()}
                        />
                      </div>
                      <div>
                        <label style={{ display: "block", fontWeight: 600, marginBottom: "4px", fontSize: "12px" }}>
                          +Price ($)
                        </label>
                        <input
                          value={choice.linkedVariantId ? String(choice.linkedVariantPrice || "0") : "0"}
                          readOnly
                          disabled
                          title="Display only. The charged add-on price comes from the linked variant."
                          style={{ ...inputStyle(), background: "#f1f2f4", color: "#6d7175", cursor: "not-allowed" }}
                        />
                      </div>
                      <div>
                        <label style={{ display: "block", fontWeight: 600, marginBottom: "4px", fontSize: "12px" }}>
                          Default
                        </label>
                        <div style={{ display: "flex", alignItems: "center", height: "38px" }}>
                          <input
                            type="checkbox"
                            checked={!!choice.defaultSelected}
                            onChange={(e) => updateChoice(option.id, choice.id, "defaultSelected", e.target.checked)}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteChoice(option.id, choice.id)}
                        style={{ ...subtleDangerButton(), padding: "6px 10px", fontSize: "12px", alignSelf: "end" }}
                      >
                        ✕
                      </button>
                    </div>

                    {/* Linked variant (Option B: only linked variants charge extra) */}
                    <div style={{ marginBottom: "8px" }}>
                      <label style={{ display: "block", fontWeight: 600, marginBottom: "4px", fontSize: "12px" }}>
                        Linked Shopify variant (charges extra)
                      </label>
                      <LinkedVariantControl
                        compact
                        linkedVariantId={choice.linkedVariantId || ""}
                        title={choice.linkedVariantTitle || ""}
                        price={choice.linkedVariantPrice}
                        missing={!!choice.linkedVariantMissing}
                        hasResourcePicker={hasResourcePicker}
                        onPick={(manualId) => pickLinkedVariant({ optionId: option.id, choiceId: choice.id }, typeof manualId === "string" ? manualId : undefined)}
                        onClear={() => clearLinkedVariant({ optionId: option.id, choiceId: choice.id })}
                      />
                    </div>

                    {/* Image swatch */}
                    {option.type === "image" && (
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 120px",
                          gap: "8px",
                          alignItems: "start",
                        }}
                      >
                        <div>
                          <label style={{ display: "block", fontWeight: 600, marginBottom: "4px", fontSize: "12px" }}>
                            Image URL
                          </label>
                          <input
                            value={choice.imageUrl}
                            onChange={(e) => updateChoice(option.id, choice.id, "imageUrl", e.target.value)}
                            style={inputStyle()}
                            placeholder="https://..."
                          />
                          <div style={{ display: "flex", gap: "6px", marginTop: "6px" }}>
                            <button
                              type="button"
                              onClick={() => setPickerTarget({ optionId: option.id, choiceId: choice.id })}
                              style={{ ...secondaryButton(), fontSize: "12px", padding: "5px 10px" }}
                            >
                              Pick from Shopify
                            </button>
                            {(() => {
                              const uploadKey = `${option.id}:${choice.id}`;
                              const isUploading = !!uploadingMap?.[uploadKey];
                              return (
                                <label
                                  style={{
                                    ...secondaryButton(),
                                    fontSize: "12px",
                                    padding: "5px 10px",
                                    cursor: isUploading ? "not-allowed" : "pointer",
                                    opacity: isUploading ? 0.7 : 1,
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "5px",
                                  }}
                                >
                                  {isUploading ? (
                                    <>
                                      <span style={{ display: "inline-block", width: "10px", height: "10px", border: "2px solid #babec3", borderTopColor: "#008060", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
                                      Uploading…
                                    </>
                                  ) : "Upload"}
                                  <input
                                    type="file"
                                    accept="image/*"
                                    style={{ display: "none" }}
                                    disabled={isUploading}
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file && !isUploading) uploadChoiceImage(file, option.id, choice.id);
                                      e.target.value = "";
                                    }}
                                  />
                                </label>
                              );
                            })()}
                          </div>
                        </div>
                        {choice.imageUrl && (
                          <img
                            src={choice.imageUrl}
                            alt={choice.label}
                            style={{
                              width: "100%",
                              height: "80px",
                              objectFit: "cover",
                              borderRadius: "8px",
                              border: "1px solid #e1e3e5",
                            }}
                          />
                        )}
                      </div>
                    )}

                    {/* Color swatch */}
                    {option.type === "color" && (
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 80px", gap: "8px" }}>
                        <div>
                          <label style={{ display: "block", fontWeight: 600, marginBottom: "4px", fontSize: "12px" }}>
                            Colour Hex
                          </label>
                          <input
                            value={choice.colorHex}
                            onChange={(e) => updateChoice(option.id, choice.id, "colorHex", e.target.value)}
                            style={inputStyle()}
                            placeholder="#000000"
                          />
                        </div>
                        <div>
                          <label style={{ display: "block", fontWeight: 600, marginBottom: "4px", fontSize: "12px" }}>
                            Pick Colour
                          </label>
                          <input
                            type="color"
                            value={choice.colorHex || "#cccccc"}
                            onChange={(e) => updateChoice(option.id, choice.id, "colorHex", e.target.value)}
                            style={{ width: "100%", height: "38px", border: "1px solid #babec3", borderRadius: "8px", cursor: "pointer", padding: "2px" }}
                          />
                        </div>
                        <div>
                          <label style={{ display: "block", fontWeight: 600, marginBottom: "4px", fontSize: "12px" }}>
                            Preview
                          </label>
                          <div
                            style={{
                              width: "100%",
                              height: "38px",
                              borderRadius: "8px",
                              border: "1px solid #d1d5db",
                              background: choice.colorHex || "#cccccc",
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => addChoice(option.id, option.type)}
                  style={{ ...secondaryButton(), fontSize: "12.5px" }}
                >
                  + Add Choice
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Page
      title="Option Sets"
      subtitle="Build your option fields, then assign the set to products or collections."
    >
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <ImagePickerModal
        open={!!pickerTarget}
        onClose={() => setPickerTarget(null)}
        onPick={(url) => {
          if (!pickerTarget) return;
          updateChoice(pickerTarget.optionId, pickerTarget.choiceId, "imageUrl", url);
        }}
      />

      <Layout>
        <Layout.Section>
      {/* Stacked: Builder then Live Preview */}
      <div style={{ display: "flex", flexDirection: "column", gap: "20px", marginBottom: "24px" }}>

        {/* Builder card */}
        <div style={card()}>

          {/* Name + Save row */}
          <Form method="post">
            <input type="hidden" name="intent" value="save" />
            <input type="hidden" name="optionSetId" value={editingId} />
            <input type="hidden" name="optionsJson" value={JSON.stringify(options)} />
            <div style={{ display: "flex", gap: "10px", alignItems: "flex-end", marginBottom: "20px" }}>
              <div style={{ flex: 1 }}>
                <label style={{ display: "block", fontWeight: 600, marginBottom: "6px", fontSize: "13px" }}>
                  Option Set Name
                </label>
                <input
                  name="optionSetName"
                  value={optionSetName}
                  onChange={(e) => setOptionSetName(e.target.value)}
                  style={{ ...inputStyle(), fontSize: "15px" }}
                  placeholder="e.g. Gift Box Options"
                />
              </div>
              <div style={{ display: "flex", gap: "8px", alignItems: "center", paddingBottom: "1px" }}>
                {editingId && (
                  <button type="button" onClick={clearBuilder} style={secondaryButton()}>
                    New Set
                  </button>
                )}
                <button type="submit" disabled={isSaving} style={{ ...primaryButton(), opacity: isSaving ? 0.7 : 1, cursor: isSaving ? "default" : "pointer" }}>
                  {isSaving ? "Saving…" : editingId ? "Update Set" : "Save Set"}
                </button>
                {savedToast && (
                  <span style={{ fontSize: "13px", color: "#008060", fontWeight: 600, display: "flex", alignItems: "center", gap: "5px" }}>
                    <span style={{ fontSize: "16px" }}>✓</span> Saved
                  </span>
                )}
              </div>
            </div>
          </Form>

          <div style={{ borderTop: "1px solid #e1e3e5", marginBottom: "18px" }} />

          {/* Fields header */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
            <div style={{ fontWeight: 600, fontSize: "14px", color: "#202223" }}>
              Fields
              {options.length > 0 && (
                <span style={{ marginLeft: "6px", fontWeight: 400, color: "#6d7175" }}>({options.length})</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowTypePicker(!showTypePicker)}
              style={showTypePicker ? secondaryButton() : primaryButton()}
            >
              {showTypePicker ? "✕ Cancel" : "+ Add Field"}
            </button>
          </div>

          {/* Inline type picker */}
          {showTypePicker && (
            <div
              style={{
                marginBottom: "16px",
                border: "1px solid #c5d8f7",
                borderRadius: "12px",
                padding: "16px",
                background: "#f0f5ff",
              }}
            >
              <div style={{ fontSize: "12px", fontWeight: 600, color: "#2c6ecb", marginBottom: "12px", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Choose a field type
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px" }}>
                {FIELD_TYPES.map((ft) => (
                  <button
                    key={ft.type}
                    type="button"
                    onClick={() => addOptionOfType(ft.type)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      padding: "10px 12px",
                      border: "1px solid #e1e3e5",
                      borderRadius: "8px",
                      background: "#fff",
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.borderColor = "#2c6ecb")}
                    onMouseLeave={(e) => (e.currentTarget.style.borderColor = "#e1e3e5")}
                  >
                    <span style={{ fontSize: "17px", width: "24px", textAlign: "center", flexShrink: 0 }}>
                      {ft.icon}
                    </span>
                    <div>
                      <div style={{ fontSize: "12.5px", fontWeight: 600, color: "#202223" }}>{ft.label}</div>
                      <div style={{ fontSize: "11px", color: "#8c9196", marginTop: "1px" }}>{ft.desc}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Empty state */}
          {options.length === 0 && !showTypePicker && (
            <div
              style={{
                textAlign: "center",
                padding: "48px 20px",
                border: "2px dashed #e1e3e5",
                borderRadius: "10px",
                color: "#6d7175",
              }}
            >
              <div style={{ fontSize: "36px", marginBottom: "12px" }}>🧩</div>
              <div style={{ fontWeight: 600, fontSize: "15px", color: "#202223", marginBottom: "6px" }}>
                No fields yet
              </div>
              <div style={{ fontSize: "13px" }}>
                Click <strong>+ Add Field</strong> above and pick a field type to get started.
              </div>
            </div>
          )}

          {/* Field cards */}
          {options.length > 0 && (
            <div>
              {options.map((option, index) => (
                <FieldCard key={option.id} option={option} index={index} />
              ))}
            </div>
          )}

          {/* Product Assignment Section — shown only when editing an existing set */}
          {editingId && (() => {
            const currentSet = optionSets.find((s) => String(s.id) === editingId);
            const assignments = currentSet?.assignments || [];
            return (
              <div style={{ marginTop: "24px", borderTop: "1px solid #e1e3e5", paddingTop: "20px" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
                  <div>
                    <div style={{ fontSize: "14px", fontWeight: 700, color: "#202223" }}>Assign to Products</div>
                    <div style={{ fontSize: "12px", color: "#6d7175", marginTop: "2px" }}>
                      {assignments.length === 0
                        ? "No products assigned yet. Add a product below."
                        : `${assignments.length} product${assignments.length !== 1 ? "s" : ""} assigned`}
                    </div>
                  </div>
                </div>

                {/* Current assignments list */}
                {assignments.length > 0 && (
                  <div style={{ border: "1px solid #e1e3e5", borderRadius: "8px", marginBottom: "14px", overflow: "hidden" }}>
                    {assignments.map((a, i) => (
                      <div
                        key={a.id}
                        style={{
                          display: "flex", alignItems: "center", justifyContent: "space-between",
                          padding: "10px 14px",
                          borderBottom: i < assignments.length - 1 ? "1px solid #f1f2f4" : "none",
                          background: "#fff",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <span style={{ fontSize: "14px" }}>📦</span>
                          <div>
                            <div style={{ fontSize: "13px", fontWeight: 500, color: "#202223" }}>
                              Product ID: {a.shopifyProductId}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          style={{ padding: "4px 10px", borderRadius: "6px", border: "1px solid #fecaca", background: "#fff1f2", color: "#b91c1c", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
                          onClick={() => setDeleteModal({ type: "assignment", id: a.id })}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add product */}
                <div style={{ display: "flex", gap: "8px" }}>
                  {hasResourcePicker ? (
                    <button
                      type="button"
                      style={{ flex: 1, padding: "9px 14px", borderRadius: "8px", border: "1px solid #babec3", background: "#fff", cursor: "pointer", fontSize: "13px", fontWeight: 500, color: "#202223", textAlign: "left" }}
                      onClick={async () => {
                        const selected = await window.shopify.resourcePicker({ type: "product", multiple: true });
                        if (!selected?.selection?.length) return;
                        for (const product of selected.selection) {
                          const fd = new FormData();
                          fd.append("intent", "assignProduct");
                          fd.append("optionSetId", editingId);
                          fd.append("shopifyProductId", product.id);
                          await fetch(withEmbeddedParams("/app/option-sets"), { method: "POST", body: fd });
                        }
                        window.location.reload();
                      }}
                    >
                      🔍 Pick products from your store
                    </button>
                  ) : (
                    <Form method="post" style={{ flex: 1, display: "flex", gap: "8px" }}>
                      <input type="hidden" name="intent" value="assignProduct" />
                      <input type="hidden" name="optionSetId" value={editingId} />
                      <input
                        name="shopifyProductId"
                        placeholder="Enter Shopify product ID or GID"
                        value={productIdInput}
                        onChange={(e) => setProductIdInput(e.target.value)}
                        style={{ ...inputStyle(), flex: 1 }}
                      />
                      <button type="submit" style={secondaryButton()} disabled={!productIdInput.trim()}>
                        Assign
                      </button>
                    </Form>
                  )}
                </div>
                <div style={{ fontSize: "11.5px", color: "#8c9196", marginTop: "6px" }}>
                  Products assigned here will show this option set on their storefront page.
                </div>
              </div>
            );
          })()}
        </div>

        {/* Live Preview */}
        <LivePreview
          optionSetName={optionSetName}
          options={options}
          selections={previewSelections}
          setSelections={setPreviewSelections}
          basePrice={basePrice}
          setBasePrice={setBasePrice}
          theme={theme}
          fieldSettings={fieldSettings}
        />
      </div>

      {/* Saved option sets list */}
      <div style={card()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
          <div>
            <div style={{ fontSize: "16px", fontWeight: 700, color: "#202223" }}>Your Option Sets</div>
            <div style={{ fontSize: "13px", color: "#6d7175", marginTop: "2px" }}>
              Click <strong>Edit</strong> to load a set into the builder above.
            </div>
          </div>
          {optionSets.length > 0 && (
            <span style={{ padding: "3px 12px", borderRadius: "999px", background: "#f1f2f4", fontSize: "12px", fontWeight: 600, color: "#6d7175" }}>
              {optionSets.length} set{optionSets.length !== 1 ? "s" : ""}
            </span>
          )}
        </div>

        {optionSets.length === 0 ? (
          <div style={{ textAlign: "center", padding: "40px 20px", border: "2px dashed #e1e3e5", borderRadius: "10px", color: "#6d7175" }}>
            <div style={{ fontSize: "30px", marginBottom: "10px" }}>📋</div>
            <div style={{ fontWeight: 600, fontSize: "14px", color: "#202223", marginBottom: "6px" }}>No option sets saved yet</div>
            <div style={{ fontSize: "13px" }}>Name your set, add fields, then click <strong>Save Set</strong>.</div>
          </div>
        ) : (
          <div>
            {optionSets.map((set, i) => (
              <div
                key={set.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "14px 0",
                  borderBottom: i < optionSets.length - 1 ? "1px solid #f0f0f0" : "none",
                  gap: "12px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
                  <div
                    style={{
                      width: "38px",
                      height: "38px",
                      borderRadius: "9px",
                      background: editingId === String(set.id) ? "#f0fdf4" : "#f1f2f4",
                      border: editingId === String(set.id) ? "1px solid #bbf7d0" : "1px solid #e1e3e5",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "16px",
                      flexShrink: 0,
                    }}
                  >
                    🧩
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, color: editingId === String(set.id) ? "#008060" : "#202223", fontSize: "14px", display: "flex", alignItems: "center", gap: "8px" }}>
                      {set.name}
                      {editingId === String(set.id) && (
                        <span style={{ fontSize: "11px", background: "#f0fdf4", color: "#008060", border: "1px solid #bbf7d0", borderRadius: "999px", padding: "1px 7px", fontWeight: 600 }}>
                          Editing
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: "12px", color: "#6d7175", marginTop: "2px" }}>
                      {set.fields.length} field{set.fields.length !== 1 ? "s" : ""}
                      {set.assignments.length > 0 && ` • ${set.assignments.length} product${set.assignments.length !== 1 ? "s" : ""} assigned`}
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: "8px", flexShrink: 0 }}>
                  <button type="button" onClick={() => loadSet(set)} style={secondaryButton()}>
                    Edit
                  </button>
                  <button
                    type="button"
                    style={subtleDangerButton()}
                    onClick={() => setDeleteModal({ type: "set", id: set.id, name: set.name })}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
        </Layout.Section>
      </Layout>

      <Modal
        open={!!deleteModal}
        onClose={() => setDeleteModal(null)}
        title={
          deleteModal?.type === "set"
            ? `Delete "${deleteModal.name}"?`
            : "Remove this assignment?"
        }
        primaryAction={{
          content: "Delete",
          tone: "critical",
          loading: deleteFetcher.state !== "idle",
          onAction: () => {
            const fd = new FormData();
            if (deleteModal.type === "set") {
              fd.append("intent", "delete");
              fd.append("optionSetId", String(deleteModal.id));
            } else {
              fd.append("intent", "deleteAssignment");
              fd.append("assignmentId", String(deleteModal.id));
            }
            deleteFetcher.submit(fd, { method: "post", action: "/app/option-sets" });
            setDeleteModal(null);
          },
        }}
        secondaryActions={[{ content: "Cancel", onAction: () => setDeleteModal(null) }]}
      >
        <Modal.Section>
          <Text as="p">
            {deleteModal?.type === "set"
              ? "This will permanently delete the option set and all its fields. This cannot be undone."
              : "This product will no longer have this option set applied."}
          </Text>
        </Modal.Section>
      </Modal>

    </Page>
  );
}
