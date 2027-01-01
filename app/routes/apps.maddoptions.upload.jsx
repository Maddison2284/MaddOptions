import crypto from "crypto";
import prisma from "../db.server";
import { setCurrentShop } from "../shop-context.server.js";

function jsonResp(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store",
    },
  });
}

/* ── token helpers (15-min rolling windows) ──────────────── */
const SECRET = () => process.env.SHOPIFY_API_SECRET || "dev-secret-key";

function makeToken(shop, period) {
  return crypto.createHmac("sha256", SECRET()).update(`${shop}|${period}`).digest("hex");
}

export function generateUploadToken(shop) {
  const period = Math.floor(Date.now() / (15 * 60 * 1000));
  return makeToken(shop, period);
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

function validateToken(shop, token) {
  const period = Math.floor(Date.now() / (15 * 60 * 1000));
  return safeEqual(token, makeToken(shop, period)) || safeEqual(token, makeToken(shop, period - 1));
}

/* ── limits ──────────────────────────────────────────────── */
const HARD_MAX_BYTES = 25 * 1024 * 1024;
const SHOP_DOMAIN = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i;

/* Never accept these, even when a field allows "any" file type. */
const BLOCKED_EXTENSIONS = new Set([
  ".html", ".htm", ".xhtml", ".shtml", ".js", ".mjs", ".exe", ".dll", ".bat", ".cmd",
  ".com", ".sh", ".php", ".jar", ".msi", ".scr", ".vbs",
]);

function parseAllowedExtensions(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (!raw || raw === "*") return [];
  const out = [];
  for (const part of raw.split(/[\s,]+/)) {
    let ext = part.trim();
    if (!ext || ext === "*" || ext.endsWith("/*")) continue;
    if (ext.includes("/")) {
      // MIME type such as image/png or image/svg+xml
      ext = ext.split("/")[1].replace("+", ".").replace("jpeg", "jpg");
      if (ext === "svg.xml") ext = "svg";
    }
    if (!ext.startsWith(".")) ext = "." + ext;
    if (/^\.[a-z0-9]+$/.test(ext) && !out.includes(ext)) out.push(ext);
  }
  return out;
}

function fileExtension(name) {
  const m = String(name || "").toLowerCase().match(/(\.[a-z0-9]+)\s*$/);
  return m ? m[1] : "";
}

function parseJson(value, fallback = {}) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

/*
 * Resolve the upload field this file belongs to, scoped to the shop, and return
 * its configured limits. Returns { error, status } when the upload is not allowed.
 */
async function resolveUploadRules(shop, fieldId) {
  const id = Number(fieldId);
  if (!fieldId || !Number.isInteger(id) || id <= 0) {
    return { error: "Missing upload field", status: 400 };
  }
  const field = await prisma.optionField.findUnique({
    where: { id },
    include: { optionSet: { select: { shop: true } } },
  });
  if (!field || !["file_upload", "file"].includes(String(field.type || "").toLowerCase())) {
    return { error: "Upload field not found", status: 404 };
  }
  const owner = field.optionSet?.shop || null;
  if (owner && owner !== shop) {
    return { error: "Upload field not found", status: 404 };
  }
  if (!owner) {
    // Legacy option set without a shop: only allow it if this shop assigned it.
    const assigned = await prisma.productOptionSet.findFirst({
      where: { optionSetId: field.optionSetId, shop },
      select: { id: true },
    });
    if (!assigned) return { error: "Upload field not found", status: 404 };
  }
  const cfg = parseJson(field.configJson, {});
  const allowed = parseAllowedExtensions(cfg.allowedFileTypes || cfg.accept || "");
  const mb = Number(cfg.maxFileSizeMb);
  const maxBytes = Math.min(
    HARD_MAX_BYTES,
    Number.isFinite(mb) && mb > 0 ? Math.floor(mb * 1024 * 1024) : HARD_MAX_BYTES,
  );
  return { allowed, maxBytes };
}

function checkFileAgainstRules(file, rules) {
  const ext = fileExtension(file.name);
  if (!ext || BLOCKED_EXTENSIONS.has(ext)) {
    return "This file type is not allowed";
  }
  if (rules.allowed.length && !rules.allowed.includes(ext)) {
    return `File type not allowed. Accepted: ${rules.allowed.join(", ")}`;
  }
  if ((file.size || 0) <= 0) return "The file is empty";
  if ((file.size || 0) > rules.maxBytes) {
    const mb = Math.round((rules.maxBytes / (1024 * 1024)) * 10) / 10;
    return `File exceeds ${mb} MB limit`;
  }
  return "";
}

/* ── Shopify Files upload ─────────────────────────────────── */
const FILE_FIELDS = `
  id alt fileStatus
  ... on MediaImage { image { url } preview { image { url } } }
  ... on GenericFile { url preview { image { url } } }
`;

function permanentFileUrl(file) {
  if (!file) return "";
  const candidates = [file.image?.url, file.url, file.preview?.image?.url];
  for (const url of candidates) {
    if (!url || typeof url !== "string") continue;
    if (/staged-uploads|\/tmp\//i.test(url)) continue;
    if (!/^https:\/\//i.test(url)) continue;
    return url;
  }
  return "";
}

/* node(id:) returns the Node interface, which only has id; File fields need inline fragments. */
const NODE_FILE_FIELDS = `
  id
  ... on File { alt fileStatus preview { image { url } } }
  ... on MediaImage { image { url } }
  ... on GenericFile { url }
`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function adminGraphql(apiUrl, headers, query, variables) {
  const res = await fetch(apiUrl, { method: "POST", headers, body: JSON.stringify({ query, variables }) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Shopify API error: HTTP ${res.status}`);
  if (body?.errors?.length) throw new Error(body.errors[0]?.message || "Shopify API error");
  return body;
}

async function shopifyUpload(accessToken, shop, file, options = {}) {
  const apiUrl = `https://${shop}/admin/api/2025-10/graphql.json`;
  const headers = {
    "X-Shopify-Access-Token": accessToken,
    "Content-Type": "application/json",
  };
  const pollAttempts = options.pollAttempts ?? 20;
  const pollDelayMs = options.pollDelayMs ?? 750;

  const filename = file.name || "upload";
  const mimeType = file.type || "application/octet-stream";
  const fileSize = String(file.size || 0);
  const contentType = mimeType.startsWith("image/") ? "IMAGE" : "FILE";
  const resource = contentType;

  /* 1. Stage upload */
  const stageJson = await adminGraphql(apiUrl, headers, `mutation stagedUploadsCreate($input:[StagedUploadInput!]!) {
    stagedUploadsCreate(input:$input) {
      stagedTargets { url resourceUrl parameters { name value } }
      userErrors { field message }
    }
  }`, { input: [{ filename, mimeType, httpMethod: "POST", resource, fileSize }] });
  const target = stageJson?.data?.stagedUploadsCreate?.stagedTargets?.[0];
  const stageErrors = stageJson?.data?.stagedUploadsCreate?.userErrors || [];
  if (!target || stageErrors.length) {
    throw new Error(stageErrors[0]?.message || "Stage upload failed");
  }

  /* 2. Upload to staged URL */
  const form = new FormData();
  for (const p of target.parameters || []) form.append(p.name, p.value);
  form.append("file", file);
  const uploadRes = await fetch(target.url, { method: "POST", body: form });
  if (!uploadRes.ok) throw new Error(`Upload failed: HTTP ${uploadRes.status}`);

  /* 3. Create the permanent file in Shopify Files */
  const createJson = await adminGraphql(apiUrl, headers, `mutation fileCreate($files:[FileCreateInput!]!) {
    fileCreate(files:$files) {
      files { ${FILE_FIELDS} }
      userErrors { field message }
    }
  }`, { files: [{ contentType, originalSource: target.resourceUrl, alt: filename }] });
  const created = createJson?.data?.fileCreate?.files?.[0];
  const createErrors = createJson?.data?.fileCreate?.userErrors || [];
  if (!created?.id || createErrors.length) {
    throw new Error(createErrors[0]?.message || "File create failed");
  }

  /* 4. Poll until Shopify finishes processing and exposes a permanent URL.
        The staged resourceUrl is temporary and must never be stored. */
  let current = created;
  for (let attempt = 0; ; attempt++) {
    const status = String(current.fileStatus || "").toUpperCase();
    if (status === "FAILED") throw new Error("Shopify could not process the uploaded file");
    const url = permanentFileUrl(current);
    if (url && (status === "READY" || (!status && attempt > 0))) {
      return { id: created.id, url, filename, contentType, fileStatus: status || "READY" };
    }
    if (attempt >= pollAttempts) break;
    await sleep(pollDelayMs);
    const pollJson = await adminGraphql(apiUrl, headers, `query MaddOptionsFileStatus($id: ID!) {
      node(id: $id) { ${NODE_FILE_FIELDS} }
    }`, { id: created.id });
    if (pollJson?.data?.node) current = { ...current, ...pollJson.data.node };
  }
  const err = new Error("The file is still processing. Please try again in a moment.");
  err.status = 504;
  throw err;
}

/* ── CORS pre-flight ─────────────────────────────────────── */
export async function loader() {
  return new Response(null, {
    status: 204,
    headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" },
  });
}

/* ── action ──────────────────────────────────────────────── */
export async function action({ request }) {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" },
    });
  }

  try {
    const url = new URL(request.url);
    const formData = await request.formData();
    const shop  = String(formData.get("shop")  || "").trim().toLowerCase();
    const token = String(formData.get("token") || "");
    const file  = formData.get("file");
    const fieldId = String(formData.get("field_id") || "");

    if (!shop || !token) return jsonResp({ ok: false, error: "Missing shop or token" }, 400);
    if (!SHOP_DOMAIN.test(shop)) return jsonResp({ ok: false, error: "Invalid shop" }, 400);
    /* When the request came through the app proxy, its signed shop must match. */
    const proxyShop = (url.searchParams.get("shop") || "").trim().toLowerCase();
    if (proxyShop && proxyShop !== shop) return jsonResp({ ok: false, error: "Shop mismatch" }, 403);
    if (!validateToken(shop, token)) return jsonResp({ ok: false, error: "Invalid or expired upload token" }, 401);
    /* Scope all database reads below to the shop proven by the upload token. */
    setCurrentShop(shop);
    if (!file || typeof file === "string") return jsonResp({ ok: false, error: "No file provided" }, 400);

    const rules = await resolveUploadRules(shop, fieldId);
    if (rules.error) return jsonResp({ ok: false, error: rules.error }, rules.status);
    const problem = checkFileAgainstRules(file, rules);
    if (problem) return jsonResp({ ok: false, error: problem }, 400);

    /* Load offline session for this shop */
    const session = await prisma.session.findFirst({
      where: { shop, isOnline: false },
      orderBy: { expires: "desc" },
    });

    if (!session?.accessToken) {
      return jsonResp({ ok: false, error: "No active session for this store" }, 401);
    }

    const result = await shopifyUpload(session.accessToken, shop, file);
    return jsonResp({ ok: true, ...result });
  } catch (err) {
    console.error("[MaddOptions upload] failed", err);
    return jsonResp({ ok: false, error: err?.message ? String(err.message) : "Upload failed" }, err?.status || 500);
  }
}
