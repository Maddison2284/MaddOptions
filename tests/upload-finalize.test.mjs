// Storefront upload endpoint: permanent Shopify Files URLs, shop scoping, type/size limits.
// Needs DATABASE_URL pointing at a disposable Postgres database with the schema pushed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import * as upload from "../app/routes/apps.maddoptions.upload.jsx";

const prisma = new PrismaClient();
const SHOP = "upload-a.myshopify.com";
const OTHER = "upload-b.myshopify.com";
let fieldId;
let otherFieldId;
let textFieldId;

async function cleanup() {
  await prisma.optionSet.deleteMany({ where: { shop: { in: [SHOP, OTHER] } } });
  await prisma.session.deleteMany({ where: { shop: { in: [SHOP, OTHER] } } });
}

async function seed() {
  await cleanup();
  const set = await prisma.optionSet.create({
    data: {
      shop: SHOP, name: "Upload set", status: "active",
      fields: { create: [
        { label: "Logo", type: "file_upload", sortOrder: 0, configJson: JSON.stringify({ allowedFileTypes: ".jpg,.jpeg,.png,.pdf,.ai,.eps,.svg", maxFileSizeMb: "1" }) },
        { label: "Text", type: "text", sortOrder: 1 },
      ] },
    },
    include: { fields: true },
  });
  fieldId = set.fields.find((f) => f.type === "file_upload").id;
  textFieldId = set.fields.find((f) => f.type === "text").id;
  const other = await prisma.optionSet.create({
    data: { shop: OTHER, name: "Other upload", status: "active", fields: { create: [{ label: "Logo", type: "file_upload" }] } },
    include: { fields: true },
  });
  otherFieldId = other.fields[0].id;
  await prisma.session.create({ data: { id: "offline_" + SHOP, shop: SHOP, state: "", isOnline: false, accessToken: "test-token" } });
}


/*
 * Shopify's node(id:) field returns the Node interface, which only defines id.
 * Selecting File fields (alt, fileStatus, preview) directly on it is rejected with
 * "Field 'alt' doesn't exist on type 'Node'", so they must sit in "... on File"
 * (or a concrete file type) inline fragments. The mocked fetch can't run Shopify's
 * validator, so check the selection shape here.
 */
function assertValidNodeSelection(query) {
  const start = query.indexOf("node(id: $id)");
  assert.ok(start >= 0, "poll query selects node(id: $id)");
  const open = query.indexOf("{", start);
  let depth = 0, end = open;
  for (let i = open; i < query.length; i++) {
    if (query[i] === "{") depth++;
    if (query[i] === "}") { depth--; if (depth === 0) { end = i; break; } }
  }
  const selection = query.slice(open + 1, end);
  // Remove inline fragments (with their nested selections) to leave fields selected directly on Node.
  let direct = "";
  let i = 0;
  while (i < selection.length) {
    if (selection.startsWith("...", i)) {
      const fragOpen = selection.indexOf("{", i);
      let d = 0, j = fragOpen;
      for (; j < selection.length; j++) {
        if (selection[j] === "{") d++;
        if (selection[j] === "}") { d--; if (d === 0) break; }
      }
      i = j + 1;
      continue;
    }
    direct += selection[i++];
  }
  // Drop nested selections of direct fields.
  let flat = "", d = 0;
  for (const ch of direct) {
    if (ch === "{") { d++; continue; }
    if (ch === "}") { d--; continue; }
    if (d === 0) flat += ch;
  }
  for (const f of flat.split(/\s+/).filter(Boolean)) {
    assert.equal(f, "id", "field '" + f + "' selected directly on Node; Node only has 'id'");
  }
}

// Other test files clear every option set in the shared scratch DB, and node runs
// test files in parallel, so reseed right before each test that reads fixtures.
before(seed);

after(async () => {
  await cleanup();
  await prisma.$disconnect();
});

function form(fields, file) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  if (file) fd.append("file", file);
  return fd;
}

async function post(fields, file, query = "") {
  const res = await upload.action({ request: new Request("http://localhost/apps/maddoptions/upload" + query, { method: "POST", body: form(fields, file) }) });
  return { status: res.status, body: await res.json() };
}

test("upload rejects bad tokens, other shops' fields, disallowed types and oversize files", async () => {
  await seed();
  const token = upload.generateUploadToken(SHOP);
  const png = new File([new Uint8Array(10)], "logo.png", { type: "image/png" });
  let r = await post({ shop: SHOP, token: "bad", field_id: String(fieldId) }, png);
  assert.equal(r.status, 401);

  r = await post({ shop: SHOP, token, field_id: String(otherFieldId) }, png);
  assert.equal(r.status, 404, "field owned by another shop");

  r = await post({ shop: SHOP, token, field_id: String(textFieldId) }, png);
  assert.equal(r.status, 404, "not an upload field");

  r = await post({ shop: SHOP, token }, png);
  assert.equal(r.status, 400, "missing field id");

  r = await post({ shop: SHOP, token, field_id: String(fieldId) }, png, "?shop=" + OTHER);
  assert.equal(r.status, 403, "proxy shop mismatch");

  r = await post({ shop: SHOP, token, field_id: String(fieldId) }, new File(["x"], "virus.exe", { type: "application/octet-stream" }));
  assert.equal(r.status, 400);
  assert.match(r.body.error, /not allowed/);

  r = await post({ shop: SHOP, token, field_id: String(fieldId) }, new File(["x"], "notes.txt", { type: "text/plain" }));
  assert.equal(r.status, 400);
  assert.match(r.body.error, /Accepted: \.jpg/);

  r = await post({ shop: SHOP, token, field_id: String(fieldId) }, new File([new Uint8Array(1024 * 1024 + 1)], "big.png", { type: "image/png" }));
  assert.equal(r.status, 400);
  assert.match(r.body.error, /1 MB/);
});

test("upload finalizes with fileCreate and polls until READY, returning the permanent CDN URL", async () => {
  await seed();
  const token = upload.generateUploadToken(SHOP);
  const calls = [];
  const realFetch = globalThis.fetch;
  let polls = 0;
  globalThis.fetch = async (url, opts = {}) => {
    url = String(url);
    if (url.includes("staged-uploads")) {
      calls.push("staged-post");
      return new Response("", { status: 201 });
    }
    const body = JSON.parse(opts.body);
    if (body.query.includes("stagedUploadsCreate")) {
      calls.push("stage");
      return Response.json({ data: { stagedUploadsCreate: { stagedTargets: [{ url: "https://shopify-staged-uploads.storage.googleapis.com/upload", resourceUrl: "https://shopify-staged-uploads.storage.googleapis.com/tmp/1/logo.png", parameters: [{ name: "key", value: "tmp/1/logo.png" }] }], userErrors: [] } } });
    }
    if (body.query.includes("fileCreate")) {
      calls.push("fileCreate");
      assert.equal(body.variables.files[0].originalSource, "https://shopify-staged-uploads.storage.googleapis.com/tmp/1/logo.png");
      return Response.json({ data: { fileCreate: { files: [{ id: "gid://shopify/MediaImage/9", fileStatus: "UPLOADED" }], userErrors: [] } } });
    }
    if (body.query.includes("MaddOptionsFileStatus")) {
      assertValidNodeSelection(body.query);
      polls++;
      calls.push("poll");
      if (polls < 2) return Response.json({ data: { node: { id: "gid://shopify/MediaImage/9", fileStatus: "PROCESSING" } } });
      return Response.json({ data: { node: { id: "gid://shopify/MediaImage/9", fileStatus: "READY", image: { url: "https://cdn.shopify.com/s/files/1/0001/files/logo.png" } } } });
    }
    throw new Error("unexpected fetch " + url);
  };
  try {
    const r = await post({ shop: SHOP, token, field_id: String(fieldId) }, new File([new Uint8Array(20)], "logo.png", { type: "image/png" }), "?shop=" + SHOP);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.ok, true);
    assert.equal(r.body.url, "https://cdn.shopify.com/s/files/1/0001/files/logo.png");
    assert.deepEqual(calls, ["stage", "staged-post", "fileCreate", "poll", "poll"]);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("upload reports an error instead of a temporary URL when processing fails", async () => {
  await seed();
  const token = upload.generateUploadToken(SHOP);
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    url = String(url);
    if (url.includes("staged-uploads")) return new Response("", { status: 201 });
    const body = JSON.parse(opts.body);
    if (body.query.includes("stagedUploadsCreate")) {
      return Response.json({ data: { stagedUploadsCreate: { stagedTargets: [{ url: "https://shopify-staged-uploads.storage.googleapis.com/upload", resourceUrl: "https://shopify-staged-uploads.storage.googleapis.com/tmp/1/a.pdf", parameters: [] }], userErrors: [] } } });
    }
    if (body.query.includes("fileCreate")) {
      return Response.json({ data: { fileCreate: { files: [{ id: "gid://shopify/GenericFile/3", fileStatus: "PROCESSING" }], userErrors: [] } } });
    }
    assertValidNodeSelection(body.query);
    return Response.json({ data: { node: { id: "gid://shopify/GenericFile/3", fileStatus: "FAILED" } } });
  };
  try {
    const r = await post({ shop: SHOP, token, field_id: String(fieldId) }, new File(["x"], "a.pdf", { type: "application/pdf" }));
    assert.equal(r.body.ok, false);
    assert.match(r.body.error, /could not process/);
    assert.equal(r.body.url, undefined);
  } finally {
    globalThis.fetch = realFetch;
  }
});
