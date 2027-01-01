import { useState, useCallback, useRef } from "react";
import { useLoaderData, useFetcher } from "react-router";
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
} from "@shopify/polaris";
import prisma from "../db.server";
import { requireAdmin } from "../auth.server";
import { withEmbeddedParams } from "../utils/embedded";

export async function loader({ request }) {
  await requireAdmin(request);
  const charts = await prisma.sizeChart.findMany({ orderBy: { createdAt: "desc" } });
  return { charts };
}

export async function action({ request }) {
  await requireAdmin(request);
  const fd = await request.formData();
  const intent = fd.get("intent");

  if (intent === "delete") {
    const id = Number(fd.get("id"));
    await prisma.sizeChart.delete({ where: { id } });
    return { ok: true };
  }

  if (intent === "assign") {
    const id = Number(fd.get("id"));
    const productIds = fd.get("productIds") || "[]";
    await prisma.sizeChart.update({ where: { id }, data: { productIds } });
    return { ok: true };
  }

  if (intent === "save") {
    const id = fd.get("id") ? Number(fd.get("id")) : null;
    const title = String(fd.get("title") || "").trim();
    if (!title) return { ok: false, error: "Title is required" };
    const data = {
      title,
      units: fd.get("units") || "cm",
      showBoth: fd.get("showBoth") === "true",
      columnsJson: fd.get("columnsJson") || "[]",
      rowsJson: fd.get("rowsJson") || "[]",
      productIds: fd.get("productIds") || "[]",
      note: String(fd.get("note") || "").trim(),
    };
    if (id) { await prisma.sizeChart.update({ where: { id }, data }); }
    else { await prisma.sizeChart.create({ data }); }
    return { ok: true };
  }

  return { ok: false, error: "Unknown intent" };
}

function pj(v, fb) {
  try { return JSON.parse(v || "null") ?? fb; } catch { return fb; }
}
function cmToIn(v) {
  const n = parseFloat(v);
  return isNaN(n) ? "" : (n / 2.54).toFixed(1);
}
function isCollection(id) {
  return typeof id === "string" && id.includes("/Collection/");
}

const BLANK_CHART = {
  id: null, title: "", units: "cm", showBoth: false,
  columns: ["Chest", "Waist", "Hip"],
  rows: [{ label: "XS", values: ["", "", ""] }, { label: "S", values: ["", "", ""] }, { label: "M", values: ["", "", ""] }, { label: "L", values: ["", "", ""] }],
  productIds: [], assignType: "all", note: "",
};

function fromDb(chart) {
  const columns = pj(chart.columnsJson, []);
  const rows = pj(chart.rowsJson, []);
  const pids = pj(chart.productIds, []);
  return { id: chart.id, title: chart.title, units: chart.units || "cm", showBoth: !!chart.showBoth, columns, rows, productIds: pids, assignType: pids.length === 0 ? "all" : "specific", note: chart.note || "" };
}

const cellInp = {
  width: "100%", boxSizing: "border-box", padding: "5px 7px", fontSize: "13px",
  border: "1px solid #e5e7eb", borderRadius: "6px", outline: "none", textAlign: "center", fontFamily: "inherit",
};
const inp = {
  width: "100%", boxSizing: "border-box", padding: "8px 11px", fontSize: "14px",
  border: "1px solid #d1d5db", borderRadius: "8px", outline: "none", fontFamily: "inherit",
};
const btnStyle = (variant = "primary") => ({
  display: "inline-flex", alignItems: "center", gap: "6px",
  padding: variant === "sm" ? "5px 10px" : "9px 16px",
  fontSize: variant === "sm" ? "12px" : "13px",
  fontWeight: 600, borderRadius: "8px", cursor: "pointer", border: "1px solid",
  ...(variant === "primary" ? { background: "#1a1a1a", color: "#fff", borderColor: "#1a1a1a" }
    : variant === "danger" ? { background: "#fff", color: "#b91c1c", borderColor: "#fca5a5" }
    : { background: "#f9fafb", color: "#374151", borderColor: "#e5e7eb" }),
});

function TableEditor({ columns, rows, units, onChange }) {
  const setCol = (i, v) => { const c = [...columns]; c[i] = v; onChange({ columns: c, rows }); };
  const addCol = () => { const c = [...columns, "New Column"]; const r = rows.map(row => ({ ...row, values: [...(row.values || []), ""] })); onChange({ columns: c, rows: r }); };
  const removeCol = (i) => { const c = columns.filter((_, ci) => ci !== i); const r = rows.map(row => ({ ...row, values: (row.values || []).filter((_, ci) => ci !== i) })); onChange({ columns: c, rows: r }); };
  const setRow = (ri, key, val) => { const r = rows.map((row, i) => i === ri ? { ...row, [key]: val } : row); onChange({ columns, rows: r }); };
  const setCell = (ri, ci, v) => { const r = rows.map((row, i) => { if (i !== ri) return row; const vals = [...(row.values || [])]; vals[ci] = v; return { ...row, values: vals }; }); onChange({ columns, rows: r }); };
  const addRow = () => { const r = [...rows, { label: "New Size", values: columns.map(() => "") }]; onChange({ columns, rows: r }); };
  const removeRow = (ri) => { onChange({ columns, rows: rows.filter((_, i) => i !== ri) }); };
  const showIn = units === "in";

  return (
    <div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 13 }}>
          <thead>
            <tr>
              <th style={{ padding: "6px 8px", background: "#f9fafb", border: "1px solid #e5e7eb", minWidth: 70, textAlign: "left", fontWeight: 600, color: "#374151" }}>Size</th>
              {columns.map((col, i) => (
                <th key={i} style={{ padding: "4px 6px", background: "#f9fafb", border: "1px solid #e5e7eb", minWidth: 90 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <input value={col} onChange={e => setCol(i, e.target.value)} style={{ ...cellInp, fontWeight: 600 }} />
                    <button type="button" onClick={() => removeCol(i)} style={{ border: "none", background: "none", cursor: "pointer", color: "#9ca3af", fontSize: 14, lineHeight: 1, padding: "0 2px", flexShrink: 0 }} title="Remove column">✕</button>
                  </div>
                  {showIn && <div style={{ fontSize: 10, color: "#9ca3af", textAlign: "center", marginTop: 2 }}>in</div>}
                </th>
              ))}
              <th style={{ padding: "4px 6px", background: "#f9fafb", border: "1px solid #e5e7eb" }}>
                <button type="button" onClick={addCol} style={{ ...btnStyle("ghost"), padding: "3px 10px", fontSize: 12 }}>+ Col</button>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, ri) => (
              <tr key={ri}>
                <td style={{ padding: "4px 6px", border: "1px solid #e5e7eb" }}>
                  <input value={row.label || ""} onChange={e => setRow(ri, "label", e.target.value)} style={{ ...cellInp, fontWeight: 600, textAlign: "left" }} />
                </td>
                {columns.map((_, ci) => (
                  <td key={ci} style={{ padding: "4px 6px", border: "1px solid #e5e7eb" }}>
                    <input value={(row.values || [])[ci] || ""} onChange={e => setCell(ri, ci, e.target.value)} style={cellInp} placeholder={showIn ? "e.g. 34" : "e.g. 86"} />
                  </td>
                ))}
                <td style={{ padding: "4px 6px", border: "1px solid #e5e7eb", textAlign: "center" }}>
                  <button type="button" onClick={() => removeRow(ri)} style={{ border: "none", background: "none", cursor: "pointer", color: "#9ca3af", fontSize: 14, lineHeight: 1 }} title="Remove row">✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" onClick={addRow} style={{ ...btnStyle("ghost"), marginTop: 8, fontSize: 12, padding: "5px 14px" }}>+ Add size row</button>
    </div>
  );
}

function AssignmentPicker({ selected, onChange }) {
  const [tab, setTab] = useState("products");
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const debounceRef = useRef(null);

  const search = useCallback(async (query, type) => {
    if (!query.trim()) { setResults([]); return; }
    setSearching(true);
    try {
      const r = await fetch(withEmbeddedParams(`/api/product-search?q=${encodeURIComponent(query)}&type=${type}`));
      const data = await r.json();
      setResults(data.items || []);
    } catch { setResults([]); }
    setSearching(false);
  }, []);

  const handleInput = (v) => {
    setQ(v);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => search(v, tab === "products" ? "product" : "collection"), 300);
  };

  const add = (item) => {
    const newEntry = tab === "products"
      ? { id: item.id, title: item.title, type: "product", image: item.image || null }
      : { id: item.id, title: item.title, type: "collection", subtitle: item.subtitle };
    if (!selected.find(p => (p.id || p) === item.id)) onChange([...selected, newEntry]);
    setQ(""); setResults([]);
  };

  const remove = (id) => onChange(selected.filter(p => (p.id || p) !== id));
  const switchTab = (t) => { setTab(t); setQ(""); setResults([]); };
  const products = selected.filter(p => !isCollection(p.id || p));
  const collections = selected.filter(p => isCollection(p.id || p));

  return (
    <div>
      <div style={{ display: "flex", gap: 0, marginBottom: 10, border: "1px solid #e5e7eb", borderRadius: 8, overflow: "hidden", width: "fit-content" }}>
        {[{ key: "products", label: "🛍️ Search products" }, { key: "collections", label: "📁 Search collections" }].map(t => (
          <button key={t.key} type="button" onClick={() => switchTab(t.key)}
            style={{ padding: "7px 16px", border: "none", cursor: "pointer", fontSize: 13, fontWeight: 600, background: tab === t.key ? "#1a1a1a" : "#fff", color: tab === t.key ? "#fff" : "#6b7280", borderRight: t.key === "products" ? "1px solid #e5e7eb" : "none" }}>
            {t.label}
          </button>
        ))}
      </div>
      <div style={{ position: "relative", marginBottom: 6 }}>
        <input value={q} onChange={e => handleInput(e.target.value)} placeholder={tab === "products" ? "Search products by name…" : "Search collections…"} style={{ ...inp, paddingRight: 36 }} />
        {searching
          ? <span style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", color: "#9ca3af", fontSize: 13 }}>⏳</span>
          : q && <span style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", color: "#9ca3af", fontSize: 13, cursor: "pointer" }} onClick={() => { setQ(""); setResults([]); }}>✕</span>
        }
      </div>
      {results.length > 0 && (
        <div style={{ border: "1px solid #e5e7eb", borderRadius: 8, background: "#fff", marginBottom: 8, maxHeight: 220, overflowY: "auto", boxShadow: "0 4px 14px rgba(0,0,0,0.10)" }}>
          {results.map(item => (
            <div key={item.id} onClick={() => add(item)}
              style={{ padding: "9px 12px", cursor: "pointer", fontSize: 13, borderBottom: "1px solid #f3f4f6", display: "flex", alignItems: "center", gap: 10 }}
              onMouseEnter={e => e.currentTarget.style.background = "#f9fafb"}
              onMouseLeave={e => e.currentTarget.style.background = "#fff"}>
              {tab === "products"
                ? item.image
                    ? <img src={item.image} alt="" style={{ width: 32, height: 32, borderRadius: 5, objectFit: "cover", flexShrink: 0 }} />
                    : <div style={{ width: 32, height: 32, borderRadius: 5, background: "#f3f4f6", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}>🛍️</div>
                : <div style={{ width: 32, height: 32, borderRadius: 5, background: "#eff6ff", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>📁</div>
              }
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, color: "#111827", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.title}</div>
                {item.subtitle && <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 1 }}>{item.subtitle}</div>}
              </div>
              <span style={{ fontSize: 11, color: "#6b7280", flexShrink: 0 }}>Add +</span>
            </div>
          ))}
        </div>
      )}
      {q && !searching && results.length === 0 && (
        <div style={{ fontSize: 12, color: "#9ca3af", padding: "8px 12px", background: "#f9fafb", borderRadius: 8, marginBottom: 8 }}>No {tab === "products" ? "products" : "collections"} found for "{q}"</div>
      )}
      {(products.length > 0 || collections.length > 0) && (
        <div style={{ marginTop: 10 }}>
          {collections.length > 0 && (
            <div style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 5 }}>Collections ({collections.length})</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {collections.map(p => {
                  const id = p.id || p;
                  return (
                    <span key={id} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px", background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 20, fontSize: 12, color: "#1e40af" }}>
                      📁 {p.title || id}
                      <button type="button" onClick={() => remove(id)} style={{ border: "none", background: "none", cursor: "pointer", color: "#93c5fd", fontSize: 13, lineHeight: 1, padding: 0, marginLeft: 2 }}>✕</button>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
          {products.length > 0 && (
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 5 }}>Products ({products.length})</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {products.map(p => {
                  const id = p.id || p;
                  return (
                    <span key={id} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 8px 3px 4px", background: "#f0fdf4", border: "1px solid #86efac", borderRadius: 20, fontSize: 12, color: "#166534" }}>
                      {p.image && <img src={p.image} alt="" style={{ width: 20, height: 20, borderRadius: 4, objectFit: "cover", flexShrink: 0 }} />}
                      🛍️ {p.title || id}
                      <button type="button" onClick={() => remove(id)} style={{ border: "none", background: "none", cursor: "pointer", color: "#86efac", fontSize: 13, lineHeight: 1, padding: 0, marginLeft: 1 }}>✕</button>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ChartForm({ initial, onCancel, fetcher }) {
  const [form, setForm] = useState(initial || BLANK_CHART);
  const isEdit = !!form.id;
  const set = (key, val) => setForm(f => ({ ...f, [key]: val }));
  const handleTableChange = ({ columns, rows }) => setForm(f => ({ ...f, columns, rows }));
  const saving = fetcher.state !== "idle";

  const handleSubmit = (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.set("intent", "save");
    if (form.id) fd.set("id", form.id);
    fd.set("title", form.title);
    fd.set("units", form.units);
    fd.set("showBoth", String(form.showBoth));
    fd.set("columnsJson", JSON.stringify(form.columns));
    fd.set("rowsJson", JSON.stringify(form.rows));
    fd.set("productIds", JSON.stringify(form.assignType === "all" ? [] : form.productIds));
    fd.set("note", form.note);
    fetcher.submit(fd, { method: "post" });
  };

  return (
    <Card>
      <BlockStack gap="400">
        <Text variant="headingMd" as="h2">{isEdit ? "Edit Size Chart" : "New Size Chart"}</Text>
        <form onSubmit={handleSubmit}>
          <BlockStack gap="400">
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div>
                <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 4 }}>Title *</label>
                <input value={form.title} onChange={e => set("title", e.target.value)} placeholder="e.g. T-Shirt Size Guide" style={inp} required />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 4 }}>Note (shown below chart)</label>
                <input value={form.note} onChange={e => set("note", e.target.value)} placeholder="e.g. All measurements are in centimetres" style={inp} />
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 8 }}>Units</label>
              <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
                {["cm", "in"].map(u => (
                  <label key={u} style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", fontSize: 13 }}>
                    <input type="radio" name="units" value={u} checked={form.units === u} onChange={() => set("units", u)} />
                    {u === "cm" ? "Centimetres (cm)" : "Inches (in)"}
                  </label>
                ))}
                <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", fontSize: 13 }}>
                  <input type="checkbox" checked={form.showBoth} onChange={e => set("showBoth", e.target.checked)} />
                  Show both cm &amp; inches
                </label>
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 8 }}>Size Table</label>
              <div style={{ padding: "4px 0 12px", fontSize: 12, color: "#6b7280" }}>Add columns (measurements) and rows (sizes). Click column headers or row labels to rename them.</div>
              <TableEditor columns={form.columns} rows={form.rows} units={form.units} onChange={handleTableChange} />
            </div>

            <div>
              <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 8 }}>Assign to Products</label>
              <div style={{ display: "flex", gap: 16, marginBottom: 12 }}>
                {["all", "specific"].map(t => (
                  <label key={t} style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", fontSize: 13 }}>
                    <input type="radio" name="assignType" value={t} checked={form.assignType === t} onChange={() => set("assignType", t)} />
                    {t === "all" ? "All products in my store" : "Specific products or collections"}
                  </label>
                ))}
              </div>
              {form.assignType === "specific" && (
                <AssignmentPicker selected={form.productIds} onChange={v => set("productIds", v)} />
              )}
            </div>

            <InlineStack gap="200">
              <button type="submit" style={btnStyle("primary")} disabled={saving}>{saving ? "Saving…" : isEdit ? "Save Changes" : "Create Size Chart"}</button>
              <button type="button" style={btnStyle("ghost")} onClick={onCancel}>Cancel</button>
            </InlineStack>

            {fetcher.data?.error && <Text variant="bodySm" tone="critical">{fetcher.data.error}</Text>}
          </BlockStack>
        </form>
      </BlockStack>
    </Card>
  );
}

function QuickAssignPanel({ chart, fetcher, onClose }) {
  const initial = pj(chart.productIds, []);
  const [assignType, setAssignType] = useState(initial.length === 0 ? "all" : "specific");
  const [selected, setSelected] = useState(initial);
  const saving = fetcher.state !== "idle";

  const save = () => {
    const fd = new FormData();
    fd.set("intent", "assign");
    fd.set("id", chart.id);
    fd.set("productIds", JSON.stringify(assignType === "all" ? [] : selected));
    fetcher.submit(fd, { method: "post" });
  };

  return (
    <Box padding="400" background="bg-surface-secondary" borderRadius="200" borderWidth="025" borderColor="border">
      <BlockStack gap="300">
        <Text variant="headingSm" fontWeight="semibold">Edit product assignment</Text>
        <div style={{ display: "flex", gap: 16 }}>
          {["all", "specific"].map(t => (
            <label key={t} style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", fontSize: 13 }}>
              <input type="radio" name="quickAssignType" value={t} checked={assignType === t} onChange={() => setAssignType(t)} />
              {t === "all" ? "All products in my store" : "Specific products or collections"}
            </label>
          ))}
        </div>
        {assignType === "specific" && <AssignmentPicker selected={selected} onChange={setSelected} />}
        <InlineStack gap="200">
          <button type="button" style={btnStyle("primary")} onClick={save} disabled={saving}>{saving ? "Saving…" : "Save assignment"}</button>
          <button type="button" style={btnStyle("ghost")} onClick={onClose}>Cancel</button>
        </InlineStack>
      </BlockStack>
    </Box>
  );
}

function ChartCard({ chart, onEdit, fetcher }) {
  const [confirmDel, setConfirmDel] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const cols = pj(chart.columnsJson, []);
  const rows = pj(chart.rowsJson, []);
  const pids = pj(chart.productIds, []);
  const products = pids.filter(p => !isCollection(p.id || p));
  const collections = pids.filter(p => isCollection(p.id || p));

  const doDelete = () => {
    const fd = new FormData();
    fd.set("intent", "delete");
    fd.set("id", chart.id);
    fetcher.submit(fd, { method: "post" });
  };

  return (
    <Card>
      <BlockStack gap="300">
        <InlineStack align="space-between" blockAlign="start" gap="300">
          <BlockStack gap="100">
            <Text variant="headingSm" fontWeight="semibold">📏 {chart.title}</Text>
            <Text variant="bodySm" tone="subdued">
              {chart.units}{chart.showBoth ? " + both units" : ""} · {cols.length} col{cols.length !== 1 ? "s" : ""} · {rows.length} size{rows.length !== 1 ? "s" : ""}
            </Text>
            <InlineStack gap="100" wrap>
              {pids.length === 0 ? (
                <span style={{ fontSize: 12, padding: "2px 9px", background: "#fef9c3", border: "1px solid #fde047", borderRadius: 20, color: "#854d0e", fontWeight: 600 }}>🌐 All products</span>
              ) : (
                <>
                  {collections.map(p => (
                    <span key={p.id || p} style={{ fontSize: 12, padding: "2px 9px", background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 20, color: "#1e40af" }}>📁 {p.title || p.id}</span>
                  ))}
                  {products.map(p => (
                    <span key={p.id || p} style={{ fontSize: 12, padding: "2px 9px", background: "#f0fdf4", border: "1px solid #86efac", borderRadius: 20, color: "#166534" }}>🛍️ {p.title || p.id}</span>
                  ))}
                </>
              )}
            </InlineStack>
          </BlockStack>

          <InlineStack gap="200" wrap>
            <button type="button" onClick={() => setAssigning(!assigning)} style={{ ...btnStyle("ghost"), background: assigning ? "#f0fdf4" : "#f9fafb", borderColor: assigning ? "#86efac" : "#e5e7eb", color: assigning ? "#166534" : "#374151" }}>
              {assigning ? "✓ Assigning" : "Assign →"}
            </button>
            <button type="button" onClick={onEdit} style={btnStyle("ghost")}>Edit table</button>
            {confirmDel ? (
              <>
                <button type="button" style={btnStyle("danger")} onClick={doDelete}>Confirm Delete</button>
                <button type="button" style={btnStyle("ghost")} onClick={() => setConfirmDel(false)}>Cancel</button>
              </>
            ) : (
              <button type="button" style={{ ...btnStyle("ghost"), color: "#b91c1c", borderColor: "#fca5a5" }} onClick={() => setConfirmDel(true)}>Delete</button>
            )}
          </InlineStack>
        </InlineStack>

        {assigning && <QuickAssignPanel chart={chart} fetcher={fetcher} onClose={() => setAssigning(false)} />}

        {!assigning && rows.length > 0 && cols.length > 0 && (
          <div style={{ overflowX: "auto" }}>
            <table style={{ borderCollapse: "collapse", fontSize: 12, width: "100%", maxWidth: 500 }}>
              <thead>
                <tr>
                  <th style={{ padding: "4px 8px", background: "#f9fafb", border: "1px solid #e5e7eb", color: "#374151" }}>Size</th>
                  {cols.map((c, i) => <th key={i} style={{ padding: "4px 8px", background: "#f9fafb", border: "1px solid #e5e7eb", color: "#374151" }}>{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 3).map((row, ri) => (
                  <tr key={ri}>
                    <td style={{ padding: "4px 8px", border: "1px solid #e5e7eb", fontWeight: 600 }}>{row.label}</td>
                    {(row.values || []).map((v, ci) => (
                      <td key={ci} style={{ padding: "4px 8px", border: "1px solid #e5e7eb", textAlign: "center" }}>
                        {v || "—"}{chart.showBoth && v ? <span style={{ color: "#9ca3af", marginLeft: 4 }}>/ {cmToIn(v)}"</span> : null}
                      </td>
                    ))}
                  </tr>
                ))}
                {rows.length > 3 && (
                  <tr><td colSpan={cols.length + 1} style={{ padding: "4px 8px", textAlign: "center", color: "#9ca3af", border: "1px solid #e5e7eb", fontStyle: "italic" }}>+{rows.length - 3} more rows…</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </BlockStack>
    </Card>
  );
}

export default function SizeChartsPage() {
  const { charts } = useLoaderData();
  const fetcher = useFetcher();
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState(null);

  if (fetcher.state === "idle" && fetcher.data?.ok) {
    if (creating) setCreating(false);
    if (editingId !== null) setEditingId(null);
  }

  return (
    <Page
      title="Size Charts"
      subtitle='Create size guides that display as a "📏 Size Guide" button on product pages.'
      primaryAction={!creating && editingId === null ? { content: "+ New Size Chart", onAction: () => setCreating(true) } : undefined}
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">

            <Banner tone="success" title="No theme editing required.">
              <Text as="p">
                Create a size chart here and it appears automatically on your storefront — a <strong>"📏 Size Guide"</strong> button shows above your product options. Customers click it to open the measurement table in a popup. Assign to specific products, entire collections, or show it on every product in your store.
              </Text>
            </Banner>

            {creating && (
              <ChartForm initial={null} onCancel={() => setCreating(false)} fetcher={fetcher} />
            )}

            {charts.length === 0 && !creating ? (
              <Card>
                <BlockStack gap="400" inlineAlign="center">
                  <Box paddingBlock="800">
                    <BlockStack gap="300" inlineAlign="center">
                      <Text variant="heading2xl">📏</Text>
                      <Text variant="headingMd">No size charts yet</Text>
                      <Text variant="bodySm" tone="subdued" alignment="center">Create your first size guide to display measurement tables on product pages.</Text>
                      <Button variant="primary" onClick={() => setCreating(true)}>+ New Size Chart</Button>
                    </BlockStack>
                  </Box>
                </BlockStack>
              </Card>
            ) : (
              <BlockStack gap="400">
                {charts.map(chart => {
                  if (editingId === chart.id) {
                    return <ChartForm key={chart.id} initial={fromDb(chart)} onCancel={() => setEditingId(null)} fetcher={fetcher} />;
                  }
                  return <ChartCard key={chart.id} chart={chart} onEdit={() => setEditingId(chart.id)} fetcher={fetcher} />;
                })}
              </BlockStack>
            )}

          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
