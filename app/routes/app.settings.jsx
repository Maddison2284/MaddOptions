import { useEffect, useMemo, useRef, useState } from "react";
import { useFetcher, useLoaderData } from "react-router";
import { Page, Layout } from "@shopify/polaris";
import prisma from "../db.server";
import { requireAdmin } from "../auth.server";
import { SWATCH_CLIP_PATHS, isClippedShape, swatchBorderRadius, swatchDim } from "../utils/swatchShape";

const DEFAULTS = {
  theme: {
    accentColor: "#008060",
    accentTextColor: "#ffffff",
    cornerRadius: "rounded",
  },
  general: {
    formHeight: "full",
    deselectAction: "click_again",
    showSelectedOptionValueOnLabel: true,
  },
  dropdown: {
    placeholder: "Select an option",
    showClear: true,
  },
  text: {
    singleLineMax: 100,
    multiLineMax: 300,
    placeholderTone: "soft",
  },
  toggle: {
    defaultOn: false,
    style: "pill",
  },
  radioButton: {
    displayStyle: "rows",
    indicatorStyle: "dot",
    size: "medium",
  },
  singleCheckbox: {
    checkedIcon: "check",
    allowRequired: true,
  },
  colorSwatch: {
    shape: "circle",
    size: "medium",
    showLabel: true,
    borderStyle: "outline",
  },
  imageSwatch: {
    shape: "square",
    size: "medium",
    showLabel: true,
    imageFit: "cover",
  },
  uploadPhoto: {
    accept: ".jpg,.jpeg,.png",
    maxFileSizeMb: 10,
    buttonText: "Choose file",
  },
  inlineButton: {
    shape: "rounded",
    size: "medium",
    selectedStyle: "outline",
    selectedColor: "green",
  },
  addonPrice: {
    displayMode: "suffix",
    prefix: "+",
    decimals: 2,
  },
  cartSettings: {
    showOptionSummary: true,
    showTotalPrice: true,
    editInCart: true,
  },
  checkoutSettings: {
    syncToNote: false,
    syncToPackingSlip: false,
  },
  advancedSettings: {
    conditionalLogic: true,
    minMaxSelections: true,
    quantitySelector: true,
  },
};

const SECTIONS = [
  { key: "theme", label: "Theme & Branding", icon: "🎨" },
  { key: "dropdown", label: "Dropdown", icon: "▾" },
  { key: "text", label: "Single & Multi-line Text", icon: "A" },
  { key: "toggle", label: "Toggle", icon: "◉" },
  { key: "radioButton", label: "Radio Button", icon: "⊙" },
  { key: "singleCheckbox", label: "Checkboxes", icon: "☑" },
  { key: "colorSwatch", label: "Color Swatch", icon: "◌" },
  { key: "imageSwatch", label: "Image Swatch", icon: "▣" },
  { key: "uploadPhoto", label: "Upload Photo", icon: "⤴" },
  { key: "inlineButton", label: "Button Group", icon: "⬜" },
  { key: "addonPrice", label: "Add-on Price", icon: "+" },
  { key: "cartSettings", label: "Cart settings", icon: "🛒" },
  { key: "checkoutSettings", label: "Checkout settings", icon: "⇢" },
  { key: "advancedSettings", label: "Advanced settings", icon: "⚙" },
];

function parseJson(value, fallback) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

async function getSetting(key, fallback) {
  const found = await prisma.appSetting.findUnique({ where: { key } });
  return found ? parseJson(found.valueJson, fallback) : fallback;
}

export async function loader({ request }) {
  await requireAdmin(request);

  const settings = {
    theme: await getSetting("settings.theme", DEFAULTS.theme),
    general: await getSetting("settings.general", DEFAULTS.general),
    dropdown: await getSetting("settings.dropdown", DEFAULTS.dropdown),
    text: await getSetting("settings.text", DEFAULTS.text),
    toggle: await getSetting("settings.toggle", DEFAULTS.toggle),
    radioButton: await getSetting("settings.radioButton", DEFAULTS.radioButton),
    singleCheckbox: await getSetting("settings.singleCheckbox", DEFAULTS.singleCheckbox),
    colorSwatch: await getSetting("settings.colorSwatch", DEFAULTS.colorSwatch),
    imageSwatch: await getSetting("settings.imageSwatch", DEFAULTS.imageSwatch),
    uploadPhoto: await getSetting("settings.uploadPhoto", DEFAULTS.uploadPhoto),
    inlineButton: await getSetting("settings.inlineButton", DEFAULTS.inlineButton),
    addonPrice: await getSetting("settings.addonPrice", DEFAULTS.addonPrice),
    cartSettings: await getSetting("settings.cartSettings", DEFAULTS.cartSettings),
    checkoutSettings: await getSetting("settings.checkoutSettings", DEFAULTS.checkoutSettings),
    advancedSettings: await getSetting("settings.advancedSettings", DEFAULTS.advancedSettings),
  };

  return { settings };
}

export async function action({ request }) {
  await requireAdmin(request);
  const formData = await request.formData();
  const sectionKey = String(formData.get("sectionKey") || "");
  const sectionJson = String(formData.get("sectionJson") || "{}");

  if (!sectionKey) {
    return { ok: false };
  }

  await prisma.appSetting.upsert({
    where: { key: `settings.${sectionKey}` },
    update: { valueJson: sectionJson },
    create: {
      key: `settings.${sectionKey}`,
      valueJson: sectionJson,
    },
  });

  return { ok: true, section: sectionKey };
}

function shellCard() {
  return {
    background: "#fff",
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

function buttonStyle(primary = false) {
  return {
    padding: "9px 16px",
    borderRadius: "6px",
    border: primary ? "none" : "1px solid #babec3",
    background: primary ? "#008060" : "#fff",
    color: primary ? "#fff" : "#202223",
    fontWeight: 600,
    cursor: "pointer",
    fontSize: "13px",
  };
}

function SectionField({ label, children, help }) {
  return (
    <div style={{ marginBottom: "18px" }}>
      <div style={{ fontWeight: 800, color: "#111827", marginBottom: "8px" }}>{label}</div>
      {children}
      {help ? (
        <div style={{ fontSize: "13px", color: "#6b7280", marginTop: "8px", lineHeight: 1.5 }}>
          {help}
        </div>
      ) : null}
    </div>
  );
}

export default function SettingsPage() {
  const { settings: loadedSettings } = useLoaderData();
  const fetcher = useFetcher();
  const [activeSection, setActiveSection] = useState("general");
  const [settings, setSettings] = useState(loadedSettings);
  const [savedSection, setSavedSection] = useState(null);
  const toastTimerRef = useRef(null);

  useEffect(() => {
    if (fetcher.data?.ok) {
      setSavedSection(fetcher.data?.section || activeSection);
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setSavedSection(null), 2500);
    }
  }, [fetcher.data]);

  const preview = useMemo(() => {
    return settings;
  }, [settings]);

  function update(section, field, value) {
    setSettings((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        [field]: value,
      },
    }));
  }

  function previewBox(children) {
    return (
      <div style={{ marginTop: "16px", background: "#f9fafb", border: "1px solid #e1e3e5", borderRadius: "10px", padding: "14px 16px" }}>
        <div style={{ fontSize: "12px", fontWeight: 700, color: "#6d7175", marginBottom: "12px", textTransform: "uppercase", letterSpacing: "0.05em" }}>Preview</div>
        {children}
      </div>
    );
  }

  function renderSectionEditor() {
    const accent = settings.theme?.accentColor || "#008060";
    const accentText = settings.theme?.accentTextColor || "#ffffff";
    const cr = settings.theme?.cornerRadius || "rounded";
    const themeRadius = cr === "pill" ? "999px" : cr === "sharp" ? "2px" : "8px";

    if (activeSection === "theme") {
      return (
        <>
          <SectionField
            label="Accent colour"
            help="Used for selected states, borders, fills, and interactive highlights across all option widgets."
          >
            <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
              <input
                type="color"
                value={settings.theme.accentColor}
                onChange={(e) => update("theme", "accentColor", e.target.value)}
                style={{ width: "48px", height: "38px", borderRadius: "8px", border: "1px solid #babec3", padding: "2px", cursor: "pointer" }}
              />
              <input
                value={settings.theme.accentColor}
                onChange={(e) => update("theme", "accentColor", e.target.value)}
                style={{ ...inputStyle(), fontFamily: "monospace", flex: 1 }}
                placeholder="#008060"
                maxLength={7}
              />
            </div>
          </SectionField>

          <SectionField
            label="Text on filled backgrounds"
            help="Colour of text/icons when placed on a filled accent background (e.g. filled inline button). Use white for dark accents, black for light ones."
          >
            <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
              <input
                type="color"
                value={settings.theme.accentTextColor}
                onChange={(e) => update("theme", "accentTextColor", e.target.value)}
                style={{ width: "48px", height: "38px", borderRadius: "8px", border: "1px solid #babec3", padding: "2px", cursor: "pointer" }}
              />
              <input
                value={settings.theme.accentTextColor}
                onChange={(e) => update("theme", "accentTextColor", e.target.value)}
                style={{ ...inputStyle(), fontFamily: "monospace", flex: 1 }}
                placeholder="#ffffff"
                maxLength={7}
              />
            </div>
          </SectionField>

          <SectionField
            label="Corner radius"
            help="Overall roundness style applied to buttons, inputs, and widget containers — matching your store theme."
          >
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px" }}>
              {[
                { value: "sharp", label: "Sharp", radius: "2px", desc: "0 px" },
                { value: "rounded", label: "Rounded", radius: "8px", desc: "8 px" },
                { value: "pill", label: "Pill", radius: "999px", desc: "Full" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update("theme", "cornerRadius", opt.value)}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "8px",
                    padding: "14px 10px",
                    border: cr === opt.value ? `2px solid ${settings.theme.accentColor}` : "1px solid #e1e3e5",
                    borderRadius: "10px",
                    background: cr === opt.value ? "#f0fdf4" : "#fff",
                    cursor: "pointer",
                  }}
                >
                  <div
                    style={{
                      width: "48px",
                      height: "26px",
                      border: `2px solid ${cr === opt.value ? settings.theme.accentColor : "#6d7175"}`,
                      borderRadius: opt.radius,
                      background: "transparent",
                    }}
                  />
                  <div style={{ fontSize: "12px", fontWeight: 600, color: cr === opt.value ? settings.theme.accentColor : "#202223" }}>{opt.label}</div>
                  <div style={{ fontSize: "11px", color: "#6d7175" }}>{opt.desc}</div>
                </button>
              ))}
            </div>
          </SectionField>
          {previewBox(
            <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
              <button type="button" style={{ padding: "9px 18px", background: accent, color: accentText, border: `2px solid ${accent}`, borderRadius: themeRadius, fontWeight: 600, fontSize: "13px", cursor: "default" }}>Selected</button>
              <button type="button" style={{ padding: "9px 18px", background: "#fff", color: "#202223", border: "1px solid #d1d5db", borderRadius: themeRadius, fontWeight: 600, fontSize: "13px", cursor: "default" }}>Option</button>
              <div style={{ display: "flex", gap: "7px", alignItems: "center", flex: 1, minWidth: "140px" }}>
                <div style={{ width: "18px", height: "18px", borderRadius: cr === "sharp" ? "2px" : "4px", border: `2px solid ${accent}`, background: accent, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <svg width="10" height="8" viewBox="0 0 11 9" fill="none"><path d="M1 4.5L4 7.5L10 1" stroke={accentText} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                </div>
                <span style={{ fontSize: "13px" }}>Checked item</span>
              </div>
            </div>
          )}
        </>
      );
    }

    if (activeSection === "general") {
      return (
        <>
          <SectionField label="Form height">
            <div style={{ display: "grid", gap: "10px" }}>
              <label style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}>
                <input
                  type="radio"
                  checked={settings.general.formHeight === "full"}
                  onChange={() => update("general", "formHeight", "full")}
                />
                <div>
                  <div style={{ fontWeight: 700 }}>Show full</div>
                  <div style={{ fontSize: "13px", color: "#6b7280" }}>Show full height of the form.</div>
                </div>
              </label>
              <label style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}>
                <input
                  type="radio"
                  checked={settings.general.formHeight === "scrollable"}
                  onChange={() => update("general", "formHeight", "scrollable")}
                />
                <div>
                  <div style={{ fontWeight: 700 }}>Fixed height & scrollable</div>
                  <div style={{ fontSize: "13px", color: "#6b7280" }}>
                    Limit the height and let customers scroll for the rest.
                  </div>
                </div>
              </label>
            </div>
          </SectionField>

          <SectionField label="Deselect action (for optional fields)">
            <div style={{ display: "grid", gap: "10px" }}>
              <label style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                <input
                  type="radio"
                  checked={settings.general.deselectAction === "button"}
                  onChange={() => update("general", "deselectAction", "button")}
                />
                Show a deselect button
              </label>
              <label style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                <input
                  type="radio"
                  checked={settings.general.deselectAction === "click_again"}
                  onChange={() => update("general", "deselectAction", "click_again")}
                />
                Click again to deselect
              </label>
            </div>
          </SectionField>

          <SectionField label="Option labels">
            <label style={{ display: "flex", gap: "10px", alignItems: "center" }}>
              <input
                type="checkbox"
                checked={!!settings.general.showSelectedOptionValueOnLabel}
                onChange={(e) =>
                  update("general", "showSelectedOptionValueOnLabel", e.target.checked)
                }
              />
              Show selected option value on option label
            </label>
          </SectionField>
          {previewBox(
            <div style={{ display: "grid", gap: "14px" }}>
              <div>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "#9ca3af", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "6px" }}>Form height</div>
                <div style={{ border: "1px solid #e1e3e5", borderRadius: "8px", overflow: "hidden", maxHeight: settings.general.formHeight === "scrollable" ? "70px" : "auto", position: "relative" }}>
                  {["Option A", "Option B", "Option C", "Option D"].map((label, i) => (
                    <div key={label} style={{ padding: "8px 12px", borderBottom: i < 3 ? "1px solid #f3f4f6" : "none", fontSize: "13px", color: "#374151", background: i === 0 ? "#f0fdf4" : "#fff" }}>{label}</div>
                  ))}
                  {settings.general.formHeight === "scrollable" && (
                    <div style={{ position: "absolute", right: "4px", top: "4px", bottom: "4px", width: "4px", borderRadius: "4px", background: "#d1d5db" }}>
                      <div style={{ width: "4px", height: "50%", borderRadius: "4px", background: "#9ca3af" }} />
                    </div>
                  )}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "#9ca3af", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "6px" }}>Option label</div>
                <div style={{ fontSize: "13px", fontWeight: 700, color: "#202223" }}>
                  {settings.general.showSelectedOptionValueOnLabel ? "Colour: Red" : "Colour"}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "#9ca3af", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "6px" }}>Deselect action</div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <div style={{ padding: "6px 14px", borderRadius: "8px", border: `2px solid ${accent}`, background: "#fff", color: accent, fontWeight: 700, fontSize: "13px" }}>Red</div>
                  {settings.general.deselectAction === "button" ? (
                    <button type="button" style={{ padding: "5px 10px", borderRadius: "6px", border: "1px solid #e1e3e5", background: "#fff", fontSize: "12px", color: "#6b7280", cursor: "default" }}>× Clear</button>
                  ) : (
                    <span style={{ fontSize: "12px", color: "#9ca3af" }}>click again to deselect</span>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      );
    }

    if (activeSection === "dropdown") {
      return (
        <>
          <SectionField label="Default placeholder text" help="The prompt shown before the customer makes a selection.">
            <input
              value={settings.dropdown.placeholder}
              onChange={(e) => update("dropdown", "placeholder", e.target.value)}
              style={inputStyle()}
              placeholder="Select an option"
            />
          </SectionField>
          <SectionField label="Allow deselection" help="Adds a 'None / Clear' option to optional dropdown fields so customers can unselect.">
            <label style={{ display: "flex", gap: "10px", alignItems: "center" }}>
              <input
                type="checkbox"
                checked={!!settings.dropdown.showClear}
                onChange={(e) => update("dropdown", "showClear", e.target.checked)}
              />
              Show a "None" / clear option for optional dropdowns
            </label>
          </SectionField>
          {previewBox(
            <select style={inputStyle()} defaultValue="">
              <option value="" disabled={!settings.dropdown.showClear}>
                {settings.dropdown.showClear ? `— ${settings.dropdown.placeholder} —` : settings.dropdown.placeholder}
              </option>
              <option value="a">Option A</option>
              <option value="b">Option B</option>
              {settings.dropdown.showClear && <option value="">None / Clear</option>}
            </select>
          )}
        </>
      );
    }

    if (activeSection === "text") {
      return (
        <>
          <SectionField label="Single line max characters">
            <input
              value={settings.text.singleLineMax}
              onChange={(e) => update("text", "singleLineMax", Number(e.target.value || 0))}
              style={inputStyle()}
            />
          </SectionField>
          <SectionField label="Multi-line max characters">
            <input
              value={settings.text.multiLineMax}
              onChange={(e) => update("text", "multiLineMax", Number(e.target.value || 0))}
              style={inputStyle()}
            />
          </SectionField>
          <SectionField label="Placeholder tone">
            <select
              value={settings.text.placeholderTone}
              onChange={(e) => update("text", "placeholderTone", e.target.value)}
              style={inputStyle()}
            >
              <option value="soft">Soft</option>
              <option value="standard">Standard</option>
              <option value="bold">Bold</option>
            </select>
          </SectionField>
          {previewBox(
            <div style={{ display: "grid", gap: "10px" }}>
              {(() => {
                const tone = settings.text.placeholderTone;
                const textColor = tone === "bold" ? "#111827" : tone === "standard" ? "#4b5563" : "#9ca3af";
                return (
                  <>
                    <div>
                      <input readOnly value="Enter text here…" style={{ ...inputStyle(), color: textColor }} />
                      <div style={{ fontSize: "11px", color: "#9ca3af", textAlign: "right", marginTop: "4px" }}>0 / {settings.text.singleLineMax}</div>
                    </div>
                    <div>
                      <textarea readOnly rows={2} value="Enter your text here…" style={{ ...inputStyle(), resize: "none", color: textColor }} />
                      <div style={{ fontSize: "11px", color: "#9ca3af", textAlign: "right", marginTop: "4px" }}>0 / {settings.text.multiLineMax}</div>
                    </div>
                  </>
                );
              })()}
            </div>
          )}
        </>
      );
    }

    if (activeSection === "toggle") {
      return (
        <>
          <SectionField label="Default toggle state">
            <label style={{ display: "flex", gap: "10px", alignItems: "center" }}>
              <input
                type="checkbox"
                checked={!!settings.toggle.defaultOn}
                onChange={(e) => update("toggle", "defaultOn", e.target.checked)}
              />
              Toggle starts enabled
            </label>
          </SectionField>
          <SectionField label="Toggle style">
            <select
              value={settings.toggle.style}
              onChange={(e) => update("toggle", "style", e.target.value)}
              style={inputStyle()}
            >
              <option value="pill">Pill</option>
              <option value="square">Square</option>
              <option value="minimal">Minimal</option>
            </select>
          </SectionField>
          {previewBox(
            <div style={{ display: "flex", gap: "28px", alignItems: "center", flexWrap: "wrap" }}>
              {["pill", "square", "minimal"].map((style) => settings.toggle.style === style && (
                <>
                  {[false, true].map((on) => (
                    <div key={String(on)} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      {style === "pill" && <div style={{ width: "46px", height: "26px", borderRadius: "999px", background: on ? accent : "#d1d5db", position: "relative", flexShrink: 0 }}><div style={{ position: "absolute", top: "4px", left: on ? "22px" : "4px", width: "18px", height: "18px", borderRadius: "999px", background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,0.2)", transition: "left 0.15s" }} /></div>}
                      {style === "square" && <div style={{ width: "46px", height: "26px", borderRadius: "5px", background: on ? accent : "#d1d5db", position: "relative", flexShrink: 0 }}><div style={{ position: "absolute", top: "4px", left: on ? "22px" : "4px", width: "18px", height: "18px", borderRadius: "3px", background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,0.2)" }} /></div>}
                      {style === "minimal" && <div style={{ width: "36px", height: "4px", borderRadius: "999px", background: on ? accent : "#d1d5db", position: "relative", flexShrink: 0 }}><div style={{ position: "absolute", top: "-8px", left: on ? "18px" : "0px", width: "20px", height: "20px", borderRadius: "999px", background: on ? accent : "#9ca3af", border: "2px solid #fff", boxShadow: "0 1px 4px rgba(0,0,0,0.25)" }} /></div>}
                      <span style={{ fontSize: "13px", color: on ? "#202223" : "#6b7280", marginLeft: style === "minimal" ? "8px" : 0 }}>{on ? "On" : "Off"}</span>
                    </div>
                  ))}
                </>
              ))}
            </div>
          )}
        </>
      );
    }

    if (activeSection === "radioButton") {
      const indicatorStyle = settings.radioButton.indicatorStyle;
      const displayStyle = settings.radioButton.displayStyle;
      const size = settings.radioButton.size;
      const pad = size === "large" ? "12px 22px" : size === "small" ? "6px 12px" : "9px 16px";
      const fs = size === "large" ? "15px" : size === "small" ? "12px" : "13px";
      return (
        <>
          <SectionField label="Display style" help="How radio choices appear to the customer on the product page.">
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              {[
                { value: "rows", label: "Rows", desc: "Each choice on its own line with an indicator" },
                { value: "buttons", label: "Button Group", desc: "Inline clickable button for each choice" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update("radioButton", "displayStyle", opt.value)}
                  style={{
                    padding: "12px 10px",
                    border: displayStyle === opt.value ? `2px solid ${accent}` : "1px solid #e1e3e5",
                    borderRadius: "10px",
                    background: displayStyle === opt.value ? "#f0fdf4" : "#fff",
                    cursor: "pointer",
                    textAlign: "center",
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: "13px", color: displayStyle === opt.value ? accent : "#202223" }}>{opt.label}</div>
                  <div style={{ fontSize: "12px", color: "#6d7175", marginTop: "4px" }}>{opt.desc}</div>
                </button>
              ))}
            </div>
          </SectionField>

          {displayStyle === "rows" && (
            <SectionField label="Selected indicator style" help="What appears inside each row when that option is selected.">
              <select
                value={indicatorStyle}
                onChange={(e) => update("radioButton", "indicatorStyle", e.target.value)}
                style={inputStyle()}
              >
                <option value="dot">Dot — classic radio button look</option>
                <option value="check">Check — filled box with a checkmark</option>
                <option value="tick_box">Tick box — outlined box with a checkmark</option>
              </select>
            </SectionField>
          )}

          {displayStyle === "buttons" && (
            <SectionField label="Size">
              <select
                value={size}
                onChange={(e) => update("radioButton", "size", e.target.value)}
                style={inputStyle()}
              >
                <option value="small">Small</option>
                <option value="medium">Medium</option>
                <option value="large">Large</option>
              </select>
            </SectionField>
          )}

          <div style={{ marginTop: "16px", background: "#f9fafb", border: "1px solid #e1e3e5", borderRadius: "10px", padding: "14px 16px" }}>
            <div style={{ fontSize: "12px", fontWeight: 700, color: "#6d7175", marginBottom: "10px", textTransform: "uppercase", letterSpacing: "0.05em" }}>Preview</div>
            {displayStyle === "rows" ? (
              <div style={{ display: "grid", gap: "8px" }}>
                {["Small", "Medium", "Large"].map((label, i) => {
                  const selected = i === 1;
                  return (
                    <label key={label} style={{ display: "flex", alignItems: "center", gap: "10px", cursor: "pointer" }}>
                      {indicatorStyle === "dot" && (
                        <div style={{ width: "18px", height: "18px", borderRadius: "999px", border: `2px solid ${selected ? accent : "#d1d5db"}`, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                          {selected && <div style={{ width: "8px", height: "8px", borderRadius: "999px", background: accent }} />}
                        </div>
                      )}
                      {indicatorStyle === "check" && (
                        <div style={{ width: "18px", height: "18px", borderRadius: "4px", border: `2px solid ${selected ? accent : "#d1d5db"}`, background: selected ? accent : "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                          {selected && <svg width="11" height="9" viewBox="0 0 11 9" fill="none"><path d="M1 4.5L4 7.5L10 1" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                        </div>
                      )}
                      {indicatorStyle === "tick_box" && (
                        <div style={{ width: "18px", height: "18px", borderRadius: "2px", border: `2px solid ${selected ? accent : "#d1d5db"}`, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                          {selected && <svg width="11" height="9" viewBox="0 0 11 9" fill="none"><path d="M1 4.5L4 7.5L10 1" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                        </div>
                      )}
                      <span style={{ fontSize: "14px", color: selected ? "#202223" : "#6d7175", fontWeight: selected ? 600 : 400 }}>{label}</span>
                    </label>
                  );
                })}
              </div>
            ) : (
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                {["Small", "Medium", "Large"].map((label, i) => {
                  const selected = i === 1;
                  return (
                    <button key={label} type="button" style={{
                      padding: pad,
                      borderRadius: themeRadius,
                      fontSize: fs,
                      fontWeight: 600,
                      border: selected ? `2px solid ${accent}` : "1px solid #d1d5db",
                      background: "#fff",
                      color: selected ? accent : "#202223",
                      cursor: "pointer",
                    }}>{label}</button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      );
    }

    if (activeSection === "singleCheckbox") {
      return (
        <>
          <SectionField label="Checked icon">
            <select
              value={settings.singleCheckbox.checkedIcon}
              onChange={(e) => update("singleCheckbox", "checkedIcon", e.target.value)}
              style={inputStyle()}
            >
              <option value="check">Check</option>
              <option value="tick_box">Tick box</option>
              <option value="dot">Dot</option>
            </select>
          </SectionField>
          <SectionField label="Required single checkbox">
            <label style={{ display: "flex", gap: "10px", alignItems: "center" }}>
              <input
                type="checkbox"
                checked={!!settings.singleCheckbox.allowRequired}
                onChange={(e) => update("singleCheckbox", "allowRequired", e.target.checked)}
              />
              Allow required mode
            </label>
          </SectionField>
          {previewBox(
            <div style={{ display: "grid", gap: "10px" }}>
              {["Checked option", "Unchecked option"].map((label, i) => {
                const checked = i === 0;
                const icon = settings.singleCheckbox.checkedIcon;
                return (
                  <label key={label} style={{ display: "flex", alignItems: "center", gap: "9px", cursor: "pointer" }}>
                    {icon === "check" && (
                      <div style={{ width: "18px", height: "18px", borderRadius: "4px", border: `2px solid ${checked ? accent : "#d1d5db"}`, background: checked ? accent : "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                        {checked && <svg width="11" height="9" viewBox="0 0 11 9" fill="none"><path d="M1 4.5L4 7.5L10 1" stroke={accentText} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                      </div>
                    )}
                    {icon === "tick_box" && (
                      <div style={{ width: "18px", height: "18px", borderRadius: "2px", border: `2px solid ${checked ? accent : "#d1d5db"}`, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                        {checked && <svg width="11" height="9" viewBox="0 0 11 9" fill="none"><path d="M1 4.5L4 7.5L10 1" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                      </div>
                    )}
                    {icon === "dot" && (
                      <div style={{ width: "18px", height: "18px", borderRadius: "4px", border: `2px solid ${checked ? accent : "#d1d5db"}`, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                        {checked && <div style={{ width: "8px", height: "8px", borderRadius: "999px", background: accent }} />}
                      </div>
                    )}
                    <span style={{ fontSize: "14px", color: checked ? "#202223" : "#6d7175", fontWeight: checked ? 600 : 400 }}>{label}</span>
                  </label>
                );
              })}
            </div>
          )}
        </>
      );
    }

    if (activeSection === "colorSwatch") {
      return (
        <>
          <SectionField label="Swatch shape">
            <select
              value={settings.colorSwatch.shape}
              onChange={(e) => update("colorSwatch", "shape", e.target.value)}
              style={inputStyle()}
            >
              <option value="circle">Circle</option>
              <option value="rounded">Rounded square</option>
              <option value="square">Square</option>
              <option value="hexagon">Hexagon</option>
              <option value="diamond">Diamond</option>
              <option value="trapezoid">Trapezoid</option>
              <option value="parallelogram">Parallelogram</option>
              <option value="star">Star</option>
            </select>
          </SectionField>
          <SectionField label="Swatch size">
            <select
              value={settings.colorSwatch.size}
              onChange={(e) => update("colorSwatch", "size", e.target.value)}
              style={inputStyle()}
            >
              <option value="small">Small</option>
              <option value="medium">Medium</option>
              <option value="large">Large</option>
            </select>
          </SectionField>
          <SectionField label="Border style">
            <select
              value={settings.colorSwatch.borderStyle}
              onChange={(e) => update("colorSwatch", "borderStyle", e.target.value)}
              style={inputStyle()}
            >
              <option value="outline">Outline</option>
              <option value="soft">Soft</option>
              <option value="none">None</option>
            </select>
          </SectionField>
          <SectionField label="Show labels">
            <label style={{ display: "flex", gap: "10px", alignItems: "center" }}>
              <input
                type="checkbox"
                checked={!!settings.colorSwatch.showLabel}
                onChange={(e) => update("colorSwatch", "showLabel", e.target.checked)}
              />
              Show swatch labels under the color
            </label>
          </SectionField>
          {previewBox(
            (() => {
              const cs = settings.colorSwatch;
              const dim = swatchDim(cs.size);
              const cShape = cs.shape;
              const clipped = isClippedShape(cShape);
              const clipPath = SWATCH_CLIP_PATHS[cShape];
              const cRadius = clipped ? "0" : swatchBorderRadius(cShape);
              const bStyle = cs.borderStyle;
              const SAMPLE_COLORS = ["#e57373", "#64b5f6", "#81c784", "#ffb74d"];
              return (
                <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "flex-end" }}>
                  {SAMPLE_COLORS.map((color, i) => {
                    const sel = i === 0;
                    const borderColor = bStyle === "none" ? "transparent" : bStyle === "soft" ? "#e5e7eb" : sel ? accent : "#d1d5db";
                    const clippedRing = sel ? accent : (bStyle === "none" ? "transparent" : bStyle === "soft" ? "#e5e7eb" : "#d1d5db");
                    return (
                      <div key={color} style={{ textAlign: "center" }}>
                        {clipped ? (
                          <div style={{ display: "inline-block", padding: "3px", clipPath, background: clippedRing }}>
                            <div style={{ width: dim, height: dim, clipPath, background: color }} />
                          </div>
                        ) : (
                          <div style={{ width: dim, height: dim, borderRadius: cRadius, border: `2px solid ${borderColor}`, background: color }} />
                        )}
                        {cs.showLabel && <div style={{ fontSize: "11px", color: "#6b7280", marginTop: "5px" }}>{["Red", "Blue", "Green", "Orange"][i]}</div>}
                      </div>
                    );
                  })}
                </div>
              );
            })()
          )}
        </>
      );
    }

    if (activeSection === "imageSwatch") {
      return (
        <>
          <SectionField label="Image swatch shape">
            <select
              value={settings.imageSwatch.shape}
              onChange={(e) => update("imageSwatch", "shape", e.target.value)}
              style={inputStyle()}
            >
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
          </SectionField>
          <SectionField label="Image swatch size">
            <select
              value={settings.imageSwatch.size}
              onChange={(e) => update("imageSwatch", "size", e.target.value)}
              style={inputStyle()}
            >
              <option value="small">Small</option>
              <option value="medium">Medium</option>
              <option value="large">Large</option>
            </select>
          </SectionField>
          <SectionField label="Image fit">
            <select
              value={settings.imageSwatch.imageFit}
              onChange={(e) => update("imageSwatch", "imageFit", e.target.value)}
              style={inputStyle()}
            >
              <option value="cover">Cover</option>
              <option value="contain">Contain</option>
            </select>
          </SectionField>
          <SectionField label="Show labels">
            <label style={{ display: "flex", gap: "10px", alignItems: "center" }}>
              <input
                type="checkbox"
                checked={!!settings.imageSwatch.showLabel}
                onChange={(e) => update("imageSwatch", "showLabel", e.target.checked)}
              />
              Show swatch labels under images
            </label>
          </SectionField>
          {previewBox(
            (() => {
              const is = settings.imageSwatch;
              const dim = swatchDim(is.size) * 1.4;
              const imgShape = is.shape;
              const clipped = isClippedShape(imgShape);
              const clipPath = SWATCH_CLIP_PATHS[imgShape];
              const imgRadius = clipped ? "0" : swatchBorderRadius(imgShape);
              const SAMPLE_LABELS = ["Natural", "Ocean", "Midnight"];
              const SAMPLE_COLORS = ["#d2b48c", "#4a9ebe", "#2d3748"];
              return (
                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "flex-end" }}>
                  {SAMPLE_COLORS.map((color, i) => {
                    const sel = i === 0;
                    return (
                      <div key={color} style={{ textAlign: "center" }}>
                        {clipped ? (
                          <div style={{ display: "inline-block", padding: "3px", clipPath, background: sel ? accent : "#d1d5db" }}>
                            <div style={{ width: dim, height: dim, clipPath, background: color }} />
                          </div>
                        ) : (
                          <div style={{ width: dim, height: dim, borderRadius: imgRadius, border: sel ? `2px solid ${accent}` : "1px solid #d1d5db", background: color }} />
                        )}
                        {is.showLabel && <div style={{ fontSize: "11px", color: "#6b7280", marginTop: "5px" }}>{SAMPLE_LABELS[i]}</div>}
                      </div>
                    );
                  })}
                </div>
              );
            })()
          )}
        </>
      );
    }

    if (activeSection === "uploadPhoto") {
      return (
        <>
          <SectionField label="Accepted file types">
            <input
              value={settings.uploadPhoto.accept}
              onChange={(e) => update("uploadPhoto", "accept", e.target.value)}
              style={inputStyle()}
            />
          </SectionField>
          <SectionField label="Max file size (MB)">
            <input
              value={settings.uploadPhoto.maxFileSizeMb}
              onChange={(e) => update("uploadPhoto", "maxFileSizeMb", Number(e.target.value || 0))}
              style={inputStyle()}
            />
          </SectionField>
          <SectionField label="Upload button text">
            <input
              value={settings.uploadPhoto.buttonText}
              onChange={(e) => update("uploadPhoto", "buttonText", e.target.value)}
              style={inputStyle()}
            />
          </SectionField>
          {previewBox(
            <div style={{ border: "1px dashed #d1d5db", borderRadius: themeRadius, padding: "20px 16px", textAlign: "center", background: "#fff" }}>
              <button type="button" style={{ padding: "9px 18px", borderRadius: themeRadius, border: "1px solid #d1d5db", background: "#fff", fontWeight: 600, fontSize: "13px", cursor: "default" }}>
                {settings.uploadPhoto.buttonText || "Choose file"}
              </button>
              <div style={{ fontSize: "12px", color: "#9ca3af", marginTop: "10px" }}>
                Accepts {settings.uploadPhoto.accept} · Max {settings.uploadPhoto.maxFileSizeMb} MB
              </div>
            </div>
          )}
        </>
      );
    }

    if (activeSection === "inlineButton") {
      return (
        <>
          <SectionField label="Button shape">
            <select
              value={settings.inlineButton.shape}
              onChange={(e) => update("inlineButton", "shape", e.target.value)}
              style={inputStyle()}
            >
              <option value="square">Square</option>
              <option value="rounded">Rounded</option>
              <option value="pill">Pill</option>
            </select>
          </SectionField>
          <SectionField label="Button size">
            <select
              value={settings.inlineButton.size}
              onChange={(e) => update("inlineButton", "size", e.target.value)}
              style={inputStyle()}
            >
              <option value="small">Small</option>
              <option value="medium">Medium</option>
              <option value="large">Large</option>
            </select>
          </SectionField>
          <SectionField label="Selected style">
            <select
              value={settings.inlineButton.selectedStyle}
              onChange={(e) => update("inlineButton", "selectedStyle", e.target.value)}
              style={inputStyle()}
            >
              <option value="outline">Outline (border highlight)</option>
              <option value="filled">Filled (solid background)</option>
              <option value="underline">Underline</option>
            </select>
          </SectionField>
          <SectionField label="Selected colour">
            <select
              value={settings.inlineButton.selectedColor}
              onChange={(e) => update("inlineButton", "selectedColor", e.target.value)}
              style={inputStyle()}
            >
              <option value="green">Green</option>
              <option value="blue">Blue</option>
              <option value="dark">Dark</option>
            </select>
          </SectionField>
          {previewBox(
            (() => {
              const ib = settings.inlineButton;
              const ibRadius = ib.shape === "pill" ? "999px" : ib.shape === "square" ? "4px" : "10px";
              const pad = ib.size === "large" ? "12px 22px" : ib.size === "small" ? "6px 12px" : "9px 16px";
              const fs = ib.size === "large" ? "15px" : ib.size === "small" ? "12px" : "13px";
              const baseBtn = { padding: pad, borderRadius: ibRadius, fontSize: fs, fontWeight: 600, cursor: "default", fontFamily: "inherit" };
              const unselBtnStyle = { ...baseBtn, border: "1px solid #d1d5db", background: "#fff", color: "#202223" };
              const selBtnStyle = ib.selectedStyle === "filled"
                ? { ...baseBtn, border: `1px solid ${accent}`, background: accent, color: accentText }
                : ib.selectedStyle === "underline"
                ? { ...baseBtn, border: "1px solid #d1d5db", background: "#fff", color: accent, borderBottom: `2px solid ${accent}`, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }
                : { ...baseBtn, border: `2px solid ${accent}`, background: "#fff", color: accent };
              return (
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {["Small", "Medium", "Large"].map((label, i) => (
                    <button key={label} type="button" style={i === 1 ? selBtnStyle : unselBtnStyle}>{label}</button>
                  ))}
                </div>
              );
            })()
          )}
        </>
      );
    }

    if (activeSection === "addonPrice") {
      return (
        <>
          <SectionField label="Display mode">
            <select
              value={settings.addonPrice.displayMode}
              onChange={(e) => update("addonPrice", "displayMode", e.target.value)}
              style={inputStyle()}
            >
              <option value="suffix">Suffix</option>
              <option value="prefix">Prefix</option>
              <option value="inline">Inline</option>
            </select>
          </SectionField>
          <SectionField label="Price prefix">
            <input
              value={settings.addonPrice.prefix}
              onChange={(e) => update("addonPrice", "prefix", e.target.value)}
              style={inputStyle()}
            />
          </SectionField>
          <SectionField label="Decimals">
            <input
              value={settings.addonPrice.decimals}
              onChange={(e) => update("addonPrice", "decimals", Number(e.target.value || 0))}
              style={inputStyle()}
            />
          </SectionField>
          {previewBox(
            (() => {
              const ap = settings.addonPrice;
              const prefix = ap.prefix || "+";
              return (
                <div style={{ display: "grid", gap: "8px" }}>
                  {["Custom engraving", "Gift wrapping", "Rush processing"].map((label, i) => {
                    const addon = [2, 5, 10][i];
                    const formatted = addon.toFixed(ap.decimals);
                    const display =
                      ap.displayMode === "prefix" ? `${prefix}$${formatted} ${label}` :
                      ap.displayMode === "inline" ? `${label} — ${prefix}$${formatted}` :
                      `${label} (${prefix}$${formatted})`;
                    return (
                      <div key={label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 10px", borderRadius: "6px", background: i === 0 ? "#f0fdf4" : "#fff", border: `1px solid ${i === 0 ? accent : "#e5e7eb"}` }}>
                        <span style={{ fontSize: "13px", color: "#202223", fontWeight: i === 0 ? 600 : 400 }}>{display}</span>
                        {i === 0 && <span style={{ fontSize: "11px", color: accent, fontWeight: 700 }}>Selected</span>}
                      </div>
                    );
                  })}
                </div>
              );
            })()
          )}
        </>
      );
    }

    if (activeSection === "cartSettings") {
      return (
        <>
          <SectionField label="Cart summary">
            <label style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "10px" }}>
              <input
                type="checkbox"
                checked={!!settings.cartSettings.showOptionSummary}
                onChange={(e) => update("cartSettings", "showOptionSummary", e.target.checked)}
              />
              Show option summary
            </label>
            <label style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "10px" }}>
              <input
                type="checkbox"
                checked={!!settings.cartSettings.showTotalPrice}
                onChange={(e) => update("cartSettings", "showTotalPrice", e.target.checked)}
              />
              Show total price
            </label>
            <label style={{ display: "flex", gap: "10px", alignItems: "center" }}>
              <input
                type="checkbox"
                checked={!!settings.cartSettings.editInCart}
                onChange={(e) => update("cartSettings", "editInCart", e.target.checked)}
              />
              Allow editing in cart
            </label>
          </SectionField>
          {previewBox(
            <div style={{ border: "1px solid #e5e7eb", borderRadius: themeRadius, overflow: "hidden" }}>
              <div style={{ padding: "12px 14px", background: "#f9fafb", borderBottom: "1px solid #e5e7eb", fontWeight: 700, fontSize: "13px", color: "#202223" }}>Cart</div>
              <div style={{ padding: "12px 14px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
                  <div>
                    <div style={{ fontSize: "13px", fontWeight: 600, color: "#202223" }}>Custom T-Shirt</div>
                    {settings.cartSettings.showOptionSummary && (
                      <div style={{ fontSize: "12px", color: "#6b7280", marginTop: "4px" }}>Colour: Red · Size: M · Engraving: "Hello"</div>
                    )}
                  </div>
                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    <div style={{ fontSize: "13px", fontWeight: 600 }}>$39.99</div>
                    {settings.cartSettings.showTotalPrice && <div style={{ fontSize: "11px", color: accent, marginTop: "2px" }}>Incl. $2.00 add-ons</div>}
                  </div>
                </div>
                {settings.cartSettings.editInCart && (
                  <button type="button" style={{ marginTop: "8px", fontSize: "12px", color: accent, background: "none", border: "none", padding: 0, cursor: "default", fontWeight: 600 }}>Edit options</button>
                )}
              </div>
            </div>
          )}
        </>
      );
    }

    if (activeSection === "checkoutSettings") {
      return (
        <>
          <SectionField label="Checkout sync">
            <label style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "10px" }}>
              <input
                type="checkbox"
                checked={!!settings.checkoutSettings.syncToNote}
                onChange={(e) => update("checkoutSettings", "syncToNote", e.target.checked)}
              />
              Sync options to order note
            </label>
            <label style={{ display: "flex", gap: "10px", alignItems: "center" }}>
              <input
                type="checkbox"
                checked={!!settings.checkoutSettings.syncToPackingSlip}
                onChange={(e) => update("checkoutSettings", "syncToPackingSlip", e.target.checked)}
              />
              Sync options to packing slip
            </label>
          </SectionField>
          {previewBox(
            <div style={{ display: "grid", gap: "8px" }}>
              {[
                { label: "Order note", active: !!settings.checkoutSettings.syncToNote, desc: "Options sent to the customer order note at checkout" },
                { label: "Packing slip", active: !!settings.checkoutSettings.syncToPackingSlip, desc: "Options printed on the packing slip for fulfillment" },
              ].map(({ label, active, desc }) => (
                <div key={label} style={{ display: "flex", alignItems: "center", gap: "10px", padding: "10px 12px", borderRadius: "8px", border: `1px solid ${active ? accent : "#e5e7eb"}`, background: active ? "#f0fdf4" : "#fff" }}>
                  <div style={{ width: "10px", height: "10px", borderRadius: "999px", background: active ? accent : "#d1d5db", flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: "13px", fontWeight: 600, color: "#202223" }}>{label} <span style={{ fontWeight: 400, color: active ? accent : "#9ca3af" }}>{active ? "Active" : "Off"}</span></div>
                    <div style={{ fontSize: "11px", color: "#6b7280" }}>{desc}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      );
    }

    return (
      <>
        <SectionField label="Advanced features">
          <label style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "10px" }}>
            <input
              type="checkbox"
              checked={!!settings.advancedSettings.conditionalLogic}
              onChange={(e) => update("advancedSettings", "conditionalLogic", e.target.checked)}
            />
            Conditional logic
          </label>
          <label style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "10px" }}>
            <input
              type="checkbox"
              checked={!!settings.advancedSettings.minMaxSelections}
              onChange={(e) => update("advancedSettings", "minMaxSelections", e.target.checked)}
            />
            Min/max selections
          </label>
          <label style={{ display: "flex", gap: "10px", alignItems: "center" }}>
            <input
              type="checkbox"
              checked={!!settings.advancedSettings.quantitySelector}
              onChange={(e) => update("advancedSettings", "quantitySelector", e.target.checked)}
            />
            Quantity selector
          </label>
        </SectionField>
        {previewBox(
          <div style={{ display: "grid", gap: "8px" }}>
            {[
              { key: "conditionalLogic", label: "Conditional logic", desc: "Show/hide fields based on other selections", icon: "⇢" },
              { key: "minMaxSelections", label: "Min / max selections", desc: "Enforce a minimum or maximum number of choices", icon: "⇥" },
              { key: "quantitySelector", label: "Quantity selector", desc: "Let customers choose a quantity per option choice", icon: "#" },
            ].map(({ key, label, desc, icon }) => {
              const on = !!settings.advancedSettings[key];
              return (
                <div key={key} style={{ display: "flex", alignItems: "center", gap: "12px", padding: "10px 12px", borderRadius: "8px", border: `1px solid ${on ? accent : "#e5e7eb"}`, background: on ? "#f0fdf4" : "#fff" }}>
                  <div style={{ width: "30px", height: "30px", borderRadius: "8px", background: on ? accent : "#f3f4f6", color: on ? accentText : "#9ca3af", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: "14px", flexShrink: 0 }}>{icon}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: "13px", fontWeight: 600, color: on ? "#202223" : "#6b7280" }}>{label}</div>
                    <div style={{ fontSize: "11px", color: "#9ca3af" }}>{desc}</div>
                  </div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: on ? accent : "#d1d5db", textTransform: "uppercase" }}>{on ? "On" : "Off"}</div>
                </div>
              );
            })}
          </div>
        )}
      </>
    );
  }

  function saveSection() {
    fetcher.submit(
      { sectionKey: activeSection, sectionJson: JSON.stringify(settings[activeSection] || {}), section: activeSection },
      { method: "post" }
    );
  }

  const accent = preview.theme?.accentColor || "#008060";
  const accentText = preview.theme?.accentTextColor || "#ffffff";
  const themeRadius = preview.theme?.cornerRadius === "pill" ? "999px" : preview.theme?.cornerRadius === "sharp" ? "2px" : "8px";

  const swatchRadius = isClippedShape(preview.colorSwatch.shape)
    ? "0"
    : swatchBorderRadius(preview.colorSwatch.shape);

  const imageRadius = isClippedShape(preview.imageSwatch.shape)
    ? "0"
    : swatchBorderRadius(preview.imageSwatch.shape);

  return (
    <Page
      title="Settings"
      subtitle="Control how your fields behave across the storefront. Changes persist in your app database."
    >
      <Layout>
        <Layout.Section>
          <div style={{ display: "grid", gridTemplateColumns: "240px 1fr 360px", gap: "18px", alignItems: "start" }}>

            {/* Left nav sidebar */}
            <div style={shellCard()}>
              <div style={{ display: "grid", gap: "6px" }}>
                <button
                  type="button"
                  onClick={() => setActiveSection("general")}
                  style={{
                    ...buttonStyle(false),
                    textAlign: "left",
                    background: activeSection === "general" ? "#f0f5ff" : "#fff",
                    borderLeft: activeSection === "general" ? "3px solid #2c6ecb" : "3px solid transparent",
                    paddingLeft: "13px",
                    color: activeSection === "general" ? "#2c6ecb" : "#202223",
                    fontWeight: activeSection === "general" ? 600 : 400,
                    borderRadius: "6px",
                  }}
                >
                  General
                </button>

                {SECTIONS.map((section) => (
                  <button
                    key={section.key}
                    type="button"
                    onClick={() => setActiveSection(section.key)}
                    style={{
                      ...buttonStyle(false),
                      textAlign: "left",
                      background: activeSection === section.key ? "#f0f5ff" : "#fff",
                      borderLeft: activeSection === section.key ? "3px solid #2c6ecb" : "3px solid transparent",
                      paddingLeft: "13px",
                      color: activeSection === section.key ? "#2c6ecb" : "#202223",
                      fontWeight: activeSection === section.key ? 600 : 400,
                      borderRadius: "6px",
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                    }}
                  >
                    <span style={{ width: "20px", opacity: 0.7 }}>{section.icon}</span>
                    {section.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Center section editor */}
            <div style={shellCard()}>
              <div style={{ fontSize: "24px", fontWeight: 900, color: "#111827", marginBottom: "16px" }}>
                {activeSection === "general"
                  ? "General"
                  : SECTIONS.find((s) => s.key === activeSection)?.label || "Settings"}
              </div>

              {renderSectionEditor()}

              <div style={{ marginTop: "20px", display: "flex", gap: "12px", alignItems: "center" }}>
                <button
                  type="button"
                  onClick={saveSection}
                  disabled={fetcher.state !== "idle"}
                  style={{ ...buttonStyle(true), opacity: fetcher.state !== "idle" ? 0.7 : 1, cursor: fetcher.state !== "idle" ? "default" : "pointer" }}
                >
                  {fetcher.state !== "idle" ? "Saving…" : "Save section"}
                </button>
                {savedSection ? (
                  <span style={{ fontSize: "13px", color: "#008060", fontWeight: 600, display: "flex", alignItems: "center", gap: "5px" }}>
                    <span style={{ fontSize: "16px" }}>✓</span> Saved
                  </span>
                ) : fetcher.data && !fetcher.data.ok ? (
                  <span style={{ fontSize: "13px", color: "#d82c0d", fontWeight: 600 }}>Save failed — please try again.</span>
                ) : null}
              </div>
            </div>

            {/* Right live preview panel */}
            <div style={{ ...shellCard(), minHeight: "720px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "18px" }}>
                <div style={{ fontSize: "18px", fontWeight: 900, color: "#111827" }}>Preview</div>
                <span style={{ fontSize: "11px", fontWeight: 600, color: "#6d7175", background: "#f1f2f4", border: "1px solid #e1e3e5", borderRadius: "999px", padding: "2px 9px", letterSpacing: "0.04em" }}>
                  Read-only
                </span>
              </div>

              <div style={{ pointerEvents: "none", userSelect: "none" }}>

                <div style={{ marginBottom: "16px" }}>
                  <div style={{ fontWeight: 700, marginBottom: "8px" }}>Dropdown</div>
                  <select style={inputStyle()} defaultValue="">
                    <option value="" disabled={!preview.dropdown.showClear}>
                      {preview.dropdown.showClear ? `— ${preview.dropdown.placeholder} —` : preview.dropdown.placeholder}
                    </option>
                    <option value="a">Option A</option>
                    <option value="b">Option B</option>
                  </select>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "16px" }}>
                  <div>
                    <div style={{ fontWeight: 700, marginBottom: "8px" }}>Single-line text</div>
                    <div style={{ position: "relative" }}>
                      <input
                        readOnly
                        style={{
                          ...inputStyle(),
                          color:
                            preview.text.placeholderTone === "bold"
                              ? "#111827"
                              : preview.text.placeholderTone === "standard"
                                ? "#4b5563"
                                : "#9ca3af",
                        }}
                        value="Enter text here…"
                      />
                      <div style={{ fontSize: "11px", color: "#9ca3af", marginTop: "4px", textAlign: "right" }}>
                        0 / {preview.text.singleLineMax}
                      </div>
                    </div>
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, marginBottom: "8px" }}>Multi-line text</div>
                    <div>
                      <textarea
                        readOnly
                        rows={3}
                        style={{
                          ...inputStyle(),
                          resize: "none",
                          color:
                            preview.text.placeholderTone === "bold"
                              ? "#111827"
                              : preview.text.placeholderTone === "standard"
                                ? "#4b5563"
                                : "#9ca3af",
                        }}
                        value="Enter your text here…"
                      />
                      <div style={{ fontSize: "11px", color: "#9ca3af", marginTop: "4px", textAlign: "right" }}>
                        0 / {preview.text.multiLineMax}
                      </div>
                    </div>
                  </div>
                </div>

                <div style={{ marginBottom: "16px" }}>
                  <div style={{ fontWeight: 700, marginBottom: "8px" }}>Toggle</div>
                  {preview.toggle.style === "pill" && (
                    <div style={{ width: "46px", height: "26px", borderRadius: "999px", background: preview.toggle.defaultOn ? accent : "#d1d5db", position: "relative" }}>
                      <div style={{ position: "absolute", top: "4px", left: preview.toggle.defaultOn ? "22px" : "4px", width: "18px", height: "18px", borderRadius: "999px", background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,0.2)" }} />
                    </div>
                  )}
                  {preview.toggle.style === "square" && (
                    <div style={{ width: "46px", height: "26px", borderRadius: "5px", background: preview.toggle.defaultOn ? accent : "#d1d5db", position: "relative" }}>
                      <div style={{ position: "absolute", top: "4px", left: preview.toggle.defaultOn ? "22px" : "4px", width: "18px", height: "18px", borderRadius: "3px", background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,0.2)" }} />
                    </div>
                  )}
                  {preview.toggle.style === "minimal" && (
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <div style={{ width: "36px", height: "4px", borderRadius: "999px", background: preview.toggle.defaultOn ? accent : "#d1d5db", position: "relative" }}>
                        <div style={{ position: "absolute", top: "-8px", left: preview.toggle.defaultOn ? "18px" : "0px", width: "20px", height: "20px", borderRadius: "999px", background: preview.toggle.defaultOn ? accent : "#9ca3af", border: "2px solid #fff", boxShadow: "0 1px 4px rgba(0,0,0,0.25)" }} />
                      </div>
                      <span style={{ fontSize: "12px", color: "#6b7280", marginLeft: "10px" }}>{preview.toggle.defaultOn ? "On" : "Off"}</span>
                    </div>
                  )}
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "16px" }}>
                  <div>
                    <div style={{ fontWeight: 700, marginBottom: "8px" }}>Radio button</div>
                    {preview.radioButton.displayStyle === "rows" ? (
                      <div style={{ display: "grid", gap: "7px" }}>
                        {["Option 1", "Option 2"].map((label, i) => {
                          const sel = i === 1;
                          const indStyle = preview.radioButton.indicatorStyle;
                          return (
                            <label key={label} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                              {indStyle === "dot" && (
                                <div style={{ width: "16px", height: "16px", borderRadius: "999px", border: `2px solid ${sel ? accent : "#d1d5db"}`, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                                  {sel && <div style={{ width: "7px", height: "7px", borderRadius: "999px", background: accent }} />}
                                </div>
                              )}
                              {indStyle === "check" && (
                                <div style={{ width: "16px", height: "16px", borderRadius: "3px", border: `2px solid ${sel ? accent : "#d1d5db"}`, background: sel ? accent : "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                                  {sel && <svg width="10" height="8" viewBox="0 0 11 9" fill="none"><path d="M1 4.5L4 7.5L10 1" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                                </div>
                              )}
                              {indStyle === "tick_box" && (
                                <div style={{ width: "16px", height: "16px", borderRadius: "2px", border: `2px solid ${sel ? accent : "#d1d5db"}`, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                                  {sel && <svg width="10" height="8" viewBox="0 0 11 9" fill="none"><path d="M1 4.5L4 7.5L10 1" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                                </div>
                              )}
                              <span style={{ fontSize: "13px", color: sel ? "#202223" : "#6d7175", fontWeight: sel ? 600 : 400 }}>{label}</span>
                            </label>
                          );
                        })}
                      </div>
                    ) : (
                      <div style={{ display: "flex", gap: "6px" }}>
                        {["Option 1", "Option 2"].map((label, i) => {
                          const sel = i === 1;
                          const sz = preview.radioButton.size;
                          return (
                            <button key={label} type="button" style={{
                              padding: sz === "large" ? "10px 18px" : sz === "small" ? "5px 10px" : "7px 14px",
                              fontSize: sz === "large" ? "14px" : sz === "small" ? "11px" : "12px",
                              fontWeight: 600,
                              borderRadius: themeRadius,
                              border: sel ? `2px solid ${accent}` : "1px solid #d1d5db",
                              background: "#fff",
                              color: sel ? accent : "#6d7175",
                              cursor: "pointer",
                            }}>{label}</button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div>
                    <div style={{ fontWeight: 700, marginBottom: "8px" }}>Checkboxes</div>
                    {preview.singleCheckbox.checkedIcon === "check" && (
                      <label style={{ display: "flex", alignItems: "center", gap: "7px" }}>
                        <div style={{ width: "18px", height: "18px", borderRadius: "4px", border: `2px solid ${accent}`, background: accent, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                          <svg width="11" height="9" viewBox="0 0 11 9" fill="none"><path d="M1 4.5L4 7.5L10 1" stroke={accentText} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                        </div>
                        Checked
                      </label>
                    )}
                    {preview.singleCheckbox.checkedIcon === "tick_box" && (
                      <label style={{ display: "flex", alignItems: "center", gap: "7px" }}>
                        <div style={{ width: "18px", height: "18px", borderRadius: "2px", border: `2px solid ${accent}`, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                          <svg width="11" height="9" viewBox="0 0 11 9" fill="none"><path d="M1 4.5L4 7.5L10 1" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                        </div>
                        Tick box
                      </label>
                    )}
                    {preview.singleCheckbox.checkedIcon === "dot" && (
                      <label style={{ display: "flex", alignItems: "center", gap: "7px" }}>
                        <div style={{ width: "18px", height: "18px", borderRadius: "4px", border: `2px solid ${accent}`, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                          <div style={{ width: "8px", height: "8px", borderRadius: "999px", background: accent }} />
                        </div>
                        Dot
                      </label>
                    )}
                  </div>
                </div>

                <div style={{ marginBottom: "16px" }}>
                  <div style={{ fontWeight: 700, marginBottom: "8px" }}>Inline button</div>
                  {(() => {
                    const ib = preview.inlineButton;
                    const ibRadius = ib.shape === "pill" ? "999px" : ib.shape === "square" ? "4px" : "10px";
                    const pad = ib.size === "large" ? "12px 22px" : ib.size === "small" ? "6px 12px" : "9px 16px";
                    const fs = ib.size === "large" ? "15px" : ib.size === "small" ? "12px" : "13px";
                    const baseBtn = { padding: pad, borderRadius: ibRadius, fontSize: fs, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" };
                    const unselected = { ...baseBtn, border: "1px solid #d1d5db", background: "#fff", color: "#202223" };
                    const selected =
                      ib.selectedStyle === "filled"
                        ? { ...baseBtn, border: `1px solid ${accent}`, background: accent, color: accentText }
                        : ib.selectedStyle === "underline"
                        ? { ...baseBtn, border: "1px solid #d1d5db", background: "#fff", color: accent, borderBottom: `2px solid ${accent}`, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }
                        : { ...baseBtn, border: `2px solid ${accent}`, background: "#fff", color: accent };
                    return (
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        {["Option 1", "Option 2", "Option 3"].map((label, i) => (
                          <button key={label} type="button" style={i === 1 ? selected : unselected}>{label}</button>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "16px" }}>
                  <div>
                    <div style={{ fontWeight: 700, marginBottom: "8px" }}>Color swatch</div>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      {["#e57373", "#64b5f6", "#81c784", "#ffb74d"].map((color, i) => {
                        const sel = i === 0;
                        const cs = preview.colorSwatch;
                        const clipped = isClippedShape(cs.shape);
                        const clipPath = SWATCH_CLIP_PATHS[cs.shape];
                        const bStyle = cs.borderStyle;
                        const borderColor = bStyle === "none" ? "transparent" : bStyle === "soft" ? "#e5e7eb" : sel ? accent : "#d1d5db";
                        const clippedRing = sel ? accent : (bStyle === "none" ? "transparent" : bStyle === "soft" ? "#e5e7eb" : "#d1d5db");
                        const dim = swatchDim(cs.size);
                        return (
                          <div key={color} style={{ textAlign: "center" }}>
                            {clipped ? (
                              <div style={{ display: "inline-block", padding: "3px", clipPath, background: clippedRing }}>
                                <div style={{ width: dim, height: dim, clipPath, background: color }} />
                              </div>
                            ) : (
                              <div style={{ width: dim, height: dim, borderRadius: swatchRadius, border: `2px solid ${borderColor}`, background: color }} />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontWeight: 700, marginBottom: "8px" }}>Image swatch</div>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      {["#d2b48c", "#4a9ebe", "#2d3748"].map((color, i) => {
                        const sel = i === 0;
                        const is = preview.imageSwatch;
                        const clipped = isClippedShape(is.shape);
                        const clipPath = SWATCH_CLIP_PATHS[is.shape];
                        const dim = swatchDim(is.size) * 1.3;
                        return (
                          <div key={color} style={{ textAlign: "center" }}>
                            {clipped ? (
                              <div style={{ display: "inline-block", padding: "3px", clipPath, background: sel ? accent : "#d1d5db" }}>
                                <div style={{ width: dim, height: dim, clipPath, background: color }} />
                              </div>
                            ) : (
                              <div style={{ width: dim, height: dim, borderRadius: imageRadius, border: sel ? `2px solid ${accent}` : "1px solid #d1d5db", background: color }} />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div style={{ marginBottom: "16px" }}>
                  <div style={{ fontWeight: 700, marginBottom: "8px" }}>Upload</div>
                  <div style={{ border: "1px dashed #d1d5db", borderRadius: themeRadius, padding: "12px 16px", textAlign: "center", background: "#fff" }}>
                    <button type="button" style={{ padding: "7px 16px", borderRadius: themeRadius, border: "1px solid #d1d5db", background: "#fff", fontWeight: 600, fontSize: "12px", cursor: "default" }}>
                      {preview.uploadPhoto.buttonText || "Choose file"}
                    </button>
                    <div style={{ fontSize: "11px", color: "#9ca3af", marginTop: "8px" }}>
                      {preview.uploadPhoto.accept} · Max {preview.uploadPhoto.maxFileSizeMb} MB
                    </div>
                  </div>
                </div>

                <div>
                  <div style={{ fontWeight: 700, marginBottom: "8px" }}>Add-on price</div>
                  {(() => {
                    const ap = preview.addonPrice;
                    const prefix = ap.prefix || "+";
                    const formatted = Number(2).toFixed(ap.decimals);
                    const display =
                      ap.displayMode === "prefix" ? `${prefix}$${formatted} Gift wrapping` :
                      ap.displayMode === "inline" ? `Gift wrapping — ${prefix}$${formatted}` :
                      `Gift wrapping (${prefix}$${formatted})`;
                    return (
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 10px", borderRadius: "6px", background: "#f0fdf4", border: `1px solid ${accent}` }}>
                        <span style={{ fontSize: "13px", color: "#202223", fontWeight: 600 }}>{display}</span>
                        <span style={{ fontSize: "11px", color: accent, fontWeight: 700 }}>Selected</span>
                      </div>
                    );
                  })()}
                </div>

              </div>
            </div>

          </div>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
