/* global process */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import { createTestWebSocket } from "./websocket.mjs";

const liquid = fs.readFileSync(path.resolve("extensions/madd-options/blocks/madd-options.liquid"), "utf8");
const cartAsset = fs.readFileSync(path.resolve("extensions/madd-options/assets/madd-options-cart.js"), "utf8");

function extractScript() {
  const start = liquid.indexOf("<script>", liquid.indexOf("madd-options-cart.js"));
  const end = liquid.indexOf("</script>", start);
  assert.ok(start >= 0 && end > start);
  return liquid.slice(start + "<script>".length, end)
    .replace("{{ block.id }}", "test");
}

const chrome = [
  process.env.CHROME_BIN,
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].find((p) => p && fs.existsSync(p));

function renderMarkup() {
  const script = extractScript();
  const helpers = script.slice(script.indexOf("  function esc(v)"), script.indexOf("  /* Fallback when the app proxy"));
  const renderer = script.slice(script.indexOf("  function renderField(field)"), script.indexOf("  /* ── conditional logic"));
  const context = vm.createContext({ window: {} });
  vm.runInContext(helpers + "\n" + renderer, context);
  return context;
}

const available = { id: "10", resolved: true, price: "24.95", available: true };
const soldOut = { id: "20", resolved: true, price: "10.00", available: false };
const types = [
  ["dropdown", 'option[value]'],
  ["select", 'option[value]'],
  ["radio", 'input[type="radio"]'],
  ["radio_button", 'input[type="radio"]'],
  ["checkbox", 'input[type="checkbox"]'],
  ["multi_select", 'input[type="checkbox"]'],
  ["color", ".mo-swatch-item"],
  ["color_swatch", ".mo-swatch-item"],
  ["image", ".mo-swatch-item"],
  ["image_swatch", ".mo-swatch-item"],
  ["bundle", ".mo-btn-choice"],
  ["inline_button", ".mo-btn-choice"],
];

function fields() {
  return types.map(([type], i) => ({
    id: i + 1,
    label: "Field " + type,
    type,
    choices: [
      { label: "Ski Wax", value: "wax", linkedVariantId: "10", linkedVariant: { ...available } },
      { label: "Gift Card $10", value: "gift", linkedVariantId: "20", linkedVariant: { ...soldOut } },
      { label: "Free choice", value: "free", linkedVariantId: "", linkedVariant: null },
      { label: "Deleted", value: "deleted", linkedVariantId: "40", linkedVariant: { id: "40", resolved: true, missing: true, available: false } },
    ],
  }));
}

test("every choice renderer disables and labels unavailable linked variants", () => {
  const context = renderMarkup();
  for (const field of fields()) {
    const html = context.renderField(field);
    assert.equal((html.match(/data-mo-sold-out(?=[ >])/g) || []).length, 2, field.type);
    assert.ok(html.includes("(Sold out)"), field.type);
    assert.ok(html.includes('data-linked-variant="10"'), field.type);
    assert.ok(html.includes("Free choice"), field.type);
  }
});

test("storefront keeps sold-out choices unselectable and preserves cart rejection", { skip: chrome ? false : "Chrome or Chromium is not installed" }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mo-sold-out-"));
  try {
    const data = {
      ok: true,
      optionSet: {
        fields: [
          ...fields(),
          {
            id: 50, label: "Fallback", type: "dropdown",
            choices: [
              { label: "Temporary", value: "temporary", linkedVariantId: "50", linkedVariant: { id: "50", resolved: true, available: false } },
              { label: "Lookup", value: "lookup", linkedVariantId: "60", linkedVariant: { id: "60", resolved: false } },
            ],
          },
          { id: 51, label: "Engraving", type: "text", config: { linkedVariantId: "20" }, linkedVariant: { ...soldOut } },
        ],
      },
    };

    const setup = 
      "window.testCalls=[];window.testErrors=[];" +
      "window.addEventListener('error',function(e){window.testErrors.push(e.message);});" +
      "Element.prototype.scrollIntoView=function(){};" +
      "window.testData=" + JSON.stringify(data) + ";" +
      [
        "window.fetch=async function(url,opts){",
        "  url=String(url); window.testCalls.push({url:url,method:(opts&&opts.method)||'GET'});",
        "  var json=function(body,status){return new Response(JSON.stringify(body),{status:status||200});};",
        "  if(url.indexOf('/apps/')===0)return json(window.testData);",
        "  if(url.indexOf('/variants/60.js')!==-1)return json({price:500,available:false,title:'Lookup'});",
        "  if(url.indexOf('/variants/')!==-1)return json({price:500,available:true,title:'Other'});",
        "  if(url.indexOf('/cart.js')!==-1)return json({items:[]});",
        "  if(url.indexOf('/cart/add')!==-1)return json({description:'Inventory unavailable'},422);",
        "  return json({});",
        "};",
      ].join("\n");

    let script = extractScript();
    const end = script.lastIndexOf("})();");
    script = script.slice(0, end) + "window.testApi={prefill:prefillFromData,collect:collectLinkedAddons};\n" + script.slice(end);

    const browserTest = async function () {
      const check = function (condition, message) { if (!condition) throw new Error(message); };
      const root = document.getElementById("maddoptions-root-test");
      try {
        for (let i = 0; i < 50 && !root.querySelector(".mo-field"); i++) {
          await new Promise(function (r) { setTimeout(r, 10); });
        }
        check(!window.testErrors.length, window.testErrors.join("; "));
        const selectors = window.testTypes;
        selectors.forEach(function (entry, i) {
          const type = entry[0];
          const wrap = root.querySelector('[data-field-wrap="' + (i + 1) + '"]');
          check(wrap, "missing " + type);
          const goods = wrap.querySelector('[data-linked-variant="10"]');
          const bad = wrap.querySelector('[data-linked-variant="20"]');
          const deleted = wrap.querySelector('[data-linked-variant="40"]');
          const free = Array.from(wrap.querySelectorAll(entry[1])).find(function (el) {
            return (el.dataset.value || el.value) === "free";
          });
          check(goods && bad && deleted && free, "missing choices " + type);
          const text = function (el) {
            return el.tagName === "INPUT" ? el.closest("label").textContent : el.textContent;
          };
          [bad, deleted].forEach(function (el) {
            check(text(el).indexOf("(Sold out)") !== -1, "missing label " + type);
            check(el.getAttribute("aria-disabled") === "true", "not disabled " + type);
            if (el.tagName !== "DIV") check(el.disabled, "native control enabled " + type);
          });
          [goods, free].forEach(function (el) {
            check(!el.disabled && !el.hasAttribute("data-mo-sold-out"), "available choice disabled " + type);
            check(text(el).indexOf("(Sold out)") === -1, "incorrect label " + type);
          });

          const choose = function (el) {
            if (el.tagName === "OPTION") {
              el.parentElement.value = el.value;
              el.parentElement.dispatchEvent(new Event("change", { bubbles: true }));
            } else {
              el.click();
            }
          };
          choose(goods);
          if (bad.tagName !== "OPTION") {
            bad.click();
            if (bad.tagName !== "INPUT") bad.dispatchEvent(new MouseEvent("click", { bubbles: true }));
            if (bad.tagName === "INPUT") {
              bad.closest("label").click();
              check(!bad.checked, "sold-out input checked " + type);
            } else {
              check(!bad.classList.contains("selected"), "sold-out choice selected " + type);
            }
          }
          const isGood = goods.tagName === "OPTION" ? goods.selected :
            goods.tagName === "INPUT" ? goods.checked : goods.classList.contains("selected");
          check(isGood, "available selection lost " + type);
        });

        check(root.querySelector('[data-field-wrap="1"] option[value="gift"]').textContent === "Gift Card $10 +$10.00 (Sold out)", "dropdown label");

        const fallback = root.querySelector('[data-field-wrap="50"]');
        check(fallback.querySelector('[value="temporary"]').disabled, "fallback choice enabled");
        check(fallback.querySelector('[value="lookup"]').disabled, "storefront lookup sold-out choice enabled");
        check(!window.testCalls.some(function (c) { return c.url.indexOf("/variants/50.js") !== -1; }), "fallback was re-resolved");

        // Restoring an earlier cart selection must not select a sold-out choice.
        root.querySelectorAll("select").forEach(function (el) { el.value = ""; });
        const restore = {};
        selectors.forEach(function (entry) { restore["Field " + entry[0]] = "Gift Card $10"; });
        window.testApi.prefill(restore);
        check(!root.querySelector("input[data-mo-sold-out]:checked, option[data-mo-sold-out]:checked, .mo-swatch-item[data-mo-sold-out].selected, .mo-btn-choice[data-mo-sold-out].selected"), "prefill selected sold-out choice");

        // Reset all selections.
        root.querySelectorAll("select").forEach(function (el) { el.value = ""; });
        root.querySelectorAll('input[type="radio"],input[type="checkbox"]').forEach(function (el) { el.checked = false; });
        root.querySelectorAll(".selected").forEach(function (el) { el.classList.remove("selected"); });

        const add = function () {
          return window.fetch("/cart/add.js", { method: "POST", body: JSON.stringify({ id: 1, quantity: 1 }) });
        };
        const adds = function () {
          return window.testCalls.filter(function (c) { return c.url.indexOf("/cart/add") !== -1; }).length;
        };

        const select = root.querySelector('[data-field-wrap="1"] select');
        select.value = "gift";
        let res = await add();
        check(res.status === 422, "forced sold-out choice was not rejected");
        check(adds() === 0, "forced sold-out choice reached cart");

        select.value = "";
        const engraving = root.querySelector('[data-field-wrap="51"]');
        check(engraving.querySelector(".mo-label").textContent.indexOf("(Sold out)") !== -1, "field-level label missing");
        engraving.querySelector("input").value = "Hello";
        res = await add();
        check(res.status === 422 && adds() === 0, "sold-out field-level add-on reached cart");
        engraving.querySelector("input").value = "";

        // An item that sells out after the page loaded is still rejected by Shopify.
        select.value = "wax";
        res = await add();
        check(res.status === 422, "Shopify cart rejection was not preserved");
        check(adds() === 1, "available choice did not reach cart");
        const error = root.querySelector(".mo-cart-error");
        check(error && error.textContent.indexOf("Inventory unavailable") !== -1, "cart error missing");
        document.getElementById("result").textContent = JSON.stringify({ ok: true });
      } catch (error) {
        document.getElementById("result").textContent = JSON.stringify({ ok: false, error: error.stack || String(error) });
      }
    };

    const html =
      '<!doctype html><html><body>' +
      '<div id="maddoptions-root-test" data-product-id="1" data-source="auto_product_assignment"></div>' +
      '<form action="/cart/add"><input name="id" value="1"></form><pre id="result">pending</pre>' +
      "<script>" + setup + "window.testTypes=" + JSON.stringify(types) + ";</script>" +
      "<script>" + cartAsset + "</script>" +
      "<script>" + script + "</script>" +
      "<script>(" + browserTest.toString() + ")();</script>" +
      "</body></html>";
    const file = path.join(dir, "index.html");
    fs.writeFileSync(file, html);
    const browser = spawn(chrome, [
      "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
      "--disable-background-networking", "--no-first-run", "--no-default-browser-check",
      "--user-data-dir=" + path.join(dir, "profile"),
      "--remote-debugging-port=0", "about:blank",
    ], { stdio: "ignore", detached: true });
    let ws;
    let spawnError;
    browser.on("error", (error) => { spawnError = error; });
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    try {
      const activePort = path.join(dir, "profile", "DevToolsActivePort");
      const deadline = Date.now() + 15000;
      while (!fs.existsSync(activePort)) {
        if (spawnError) throw spawnError;
        if (Date.now() > deadline) throw new Error("Chrome did not start");
        await wait(50);
      }
      const port = fs.readFileSync(activePort, "utf8").split("\n")[0];
      let page;
      while (!page) {
        const pages = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
        page = pages.find((p) => p.type === "page");
        if (!page) {
          if (Date.now() > deadline) throw new Error("Chrome page did not open");
          await wait(50);
        }
      }
      ws = createTestWebSocket(page.webSocketDebuggerUrl);
      await new Promise((resolve, reject) => {
        ws.addEventListener("open", resolve, { once: true });
        ws.addEventListener("error", reject, { once: true });
      });
      let id = 0;
      const pending = new Map();
      ws.addEventListener("message", (event) => {
        const msg = JSON.parse(String(event.data));
        if (msg.id && pending.has(msg.id)) {
          const p = pending.get(msg.id);
          pending.delete(msg.id);
          clearTimeout(p.timer);
          if (msg.error) p.reject(new Error(msg.error.message));
          else p.resolve(msg.result);
        }
      });
      const send = (method, params = {}) => new Promise((resolve, reject) => {
        const currentId = ++id;
        const timer = setTimeout(() => {
          pending.delete(currentId);
          reject(new Error("Chrome command timed out: " + method));
        }, 10000);
        pending.set(currentId, { resolve, reject, timer });
        ws.send(JSON.stringify({ id: currentId, method, params }));
      });
      await send("Page.navigate", { url: pathToFileURL(file).href });
      let value = "";
      while (Date.now() < deadline) {
        const response = await send("Runtime.evaluate", {
          expression: "document.getElementById('result') && document.getElementById('result').textContent",
          returnByValue: true,
        });
        value = response.result?.value;
        if (value && value !== "pending") break;
        await wait(50);
      }
      assert.ok(value && value !== "pending", "browser test produced no result");
      const result = JSON.parse(value);
      assert.equal(result.ok, true, result.error);
    } finally {
      if (ws) ws.close();
      if (browser.pid && browser.exitCode === null) {
        const exited = new Promise((resolve) => browser.once("exit", resolve));
        try { process.kill(-browser.pid, "SIGTERM"); } catch { /* already exited */ }
        await Promise.race([exited, wait(2000)]);
        if (browser.exitCode === null && browser.signalCode === null) {
          try { process.kill(-browser.pid, "SIGKILL"); } catch { /* already exited */ }
        }
      }
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});
