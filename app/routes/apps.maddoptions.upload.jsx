import crypto from "crypto";
import prisma from "../db.server";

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

function validateToken(shop, token) {
  const period = Math.floor(Date.now() / (15 * 60 * 1000));
  return token === makeToken(shop, period) || token === makeToken(shop, period - 1);
}

/* ── Shopify Files upload ─────────────────────────────────── */
async function shopifyUpload(accessToken, shop, file) {
  const apiUrl = `https://${shop}/admin/api/2025-10/graphql.json`;
  const headers = {
    "X-Shopify-Access-Token": accessToken,
    "Content-Type": "application/json",
  };

  const filename = file.name || "upload";
  const mimeType = file.type || "application/octet-stream";
  const fileSize = String(file.size || 0);
  const contentType = mimeType.startsWith("image/") ? "IMAGE" : "FILE";
  const resource = contentType;

  /* 1. Stage upload */
  const stageRes = await fetch(apiUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({
      query: `mutation stagedUploadsCreate($input:[StagedUploadInput!]!) {
        stagedUploadsCreate(input:$input) {
          stagedTargets { url resourceUrl parameters { name value } }
          userErrors { field message }
        }
      }`,
      variables: { input: [{ filename, mimeType, httpMethod: "POST", resource, fileSize }] },
    }),
  });

  const stageJson = await stageRes.json();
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

  /* 3. Create file in Shopify */
  const createRes = await fetch(apiUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({
      query: `mutation fileCreate($files:[FileCreateInput!]!) {
        fileCreate(files:$files) {
          files {
            id alt fileStatus
            ... on MediaImage { image { url } }
            ... on GenericFile { url }
          }
          userErrors { field message }
        }
      }`,
      variables: { files: [{ contentType, originalSource: target.resourceUrl, alt: filename }] },
    }),
  });

  const createJson = await createRes.json();
  const created = createJson?.data?.fileCreate?.files?.[0];
  const createErrors = createJson?.data?.fileCreate?.userErrors || [];
  if (!created || createErrors.length) {
    throw new Error(createErrors[0]?.message || "File create failed");
  }

  const url = created.image?.url || created.url || target.resourceUrl;
  return { id: created.id, url, filename, contentType };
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
    const formData = await request.formData();
    const shop  = String(formData.get("shop")  || "");
    const token = String(formData.get("token") || "");
    const file  = formData.get("file");

    if (!shop || !token) return jsonResp({ ok: false, error: "Missing shop or token" }, 400);
    if (!validateToken(shop, token)) return jsonResp({ ok: false, error: "Invalid or expired upload token" }, 401);
    if (!file || typeof file === "string") return jsonResp({ ok: false, error: "No file provided" }, 400);

    const maxBytes = 25 * 1024 * 1024;
    if ((file.size || 0) > maxBytes) return jsonResp({ ok: false, error: "File exceeds 25 MB limit" }, 400);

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
    return jsonResp({ ok: false, error: String(err) }, 500);
  }
}
