/* global process */
// Storefront block fixes: required-field enforcement on Dawn product forms, swatches,
// accepted upload types, and add-on property labels.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import { createTestWebSocket } from "./websocket.mjs";

const liquid = fs.readFileSync(path.resolve("extensions/madd-options/blocks/madd-options.liquid"), "utf8");
const cartAsset = fs.readFileSync(path.resolve("extensions/madd-options/assets/madd-options-cart.js"), "utf8");

function extractScript() {
  const start = liquid.indexOf("<script>", liquid.indexOf("madd-options-cart.js"));
  const end = liquid.indexOf("<\/script>", start);
  return liquid.slice(start + "<script>".length, end).replace("{{ block.id }}", "test");
}

const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && fs.existsSync(p));

test("color swatches are not empty divs and upload accept comes from allowedFileTypes", () => {
  const script = extractScript();
  assert.ok(!script.includes('<div class="mo-color-swatch"'), "color swatch must not be an empty div (Dawn hides div:empty)");
  assert.ok(script.includes("cfg.allowedFileTypes"));
  assert.ok(liquid.includes(".maddoptions-root .mo-color-swatch"));
});

test("storefront enforces required fields, renders swatches, shows labels and accepted types", { skip: chrome ? false : "Chrome not installed" }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mo-fixes-"));
  try {
    const cfg = { allowedFileTypes: ".jpg,.jpeg,.png,.pdf,.ai,.eps,.svg", maxFileSizeMb: "10" };
    const data = {
      ok: true,
      upload: { shop: "test.myshopify.com", token: "t", endpoint: "/apps/maddoptions/upload" },
      optionSet: {
        fields: [
          { id: 1, label: "Add-on", type: "dropdown", choices: [
            { label: "Ski Wax", value: "ski_wax", linkedVariantId: "10", linkedVariant: { id: "10", resolved: true, price: "24.95", available: true } },
            { label: "Gift Card $10", value: "gift_card", linkedVariantId: "20", linkedVariant: { id: "20", resolved: true, price: "10.00", available: true } },
          ] },
          { id: 2, label: "Engraving text", type: "text", isRequired: true },
          { id: 3, label: "Color", type: "color", isRequired: true, choices: [
            { label: "Red", value: "red", colorHex: "#ff0000" }, { label: "Blue", value: "blue", colorHex: "#0000ff" },
          ] },
          { id: 4, label: "Logo upload", type: "file_upload", config: cfg },
          { id: 5, label: "Quantity wanted", type: "number", isRequired: true },
          { id: 6, label: "Delivery date", type: "date", isRequired: true },
          { id: 7, label: "Gift preferences", type: "checkbox", isRequired: true, choices: [
            { label: "Include gift message", value: "include_gift_message" }, { label: "Hide prices", value: "hide_prices" },
          ] },
          { id: 8, label: "Pattern", type: "image_swatch", choices: [
            { label: "Dots", value: "dots", imageUrl: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==" },
          ] },
        ],
      },
    };
    const setup = [
      "window.testCalls=[];window.testErrors=[];window.testUploads=[];",
      "window.addEventListener('error',function(e){window.testErrors.push(e.message);});",
      "Element.prototype.scrollIntoView=function(){};",
      "window.testData=" + JSON.stringify(data) + ";",
      "window.fetch=async function(url,opts){",
      "  url=String(url); var method=(opts&&opts.method)||'GET'; window.testCalls.push({url:url,method:method,body:opts&&opts.body});",
      "  var json=function(body,status){return new Response(JSON.stringify(body),{status:status||200});};",
      "  if(url.indexOf('/apps/maddoptions/upload')===0){ window.testUploads.push(opts.body); return json({ok:true,url:'https://cdn.shopify.com/s/files/1/logo.png'}); }",
      "  if(url.indexOf('/apps/')===0){ return json(window.testData); }",
      "  if(url.indexOf('/cart.js')!==-1)return json({items:[]});",
      "  if(url.indexOf('/cart/add')!==-1)return json({items:[{variant_id:1,quantity:1}]},200);",
      "  return json({});",
      "};",
    ].join("\n");

    const browserTest = async function () {
      const check = function (c, m) { if (!c) throw new Error(m); };
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const root = document.getElementById("maddoptions-root-test");
      const wrap = (id) => root.querySelector('[data-field-wrap="' + id + '"]');
      const visibleError = (id) => { const e = wrap(id).querySelector(".mo-field-error"); return e && e.classList.contains("visible") ? e.textContent : ""; };
      const adds = () => window.testCalls.filter((c) => c.url.indexOf("/cart/add") !== -1);
      const productForm = document.getElementById("product-form-main");
      const submit = () => {
        const ev = new Event("submit", { bubbles: true, cancelable: true });
        productForm.dispatchEvent(ev);
        return ev.defaultPrevented;
      };
      try {
        for (let i = 0; i < 100 && !root.querySelector(".mo-field"); i++) await sleep(10);
        check(!window.testErrors.length, window.testErrors.join("; "));

        const red = wrap(3).querySelectorAll(".mo-swatch-item")[0];
        const circle = red.querySelector(".mo-color-swatch");
        check(circle && circle.tagName === "SPAN", "color swatch should be a span");
        check(getComputedStyle(circle).display !== "none", "color swatch hidden by div:empty");
        check(circle.getBoundingClientRect().width >= 30, "color swatch has no size " + circle.getBoundingClientRect().width + " display=" + getComputedStyle(circle).display + " styles=" + document.querySelectorAll("style").length + " rules=" + Array.from(document.querySelectorAll("style")).map(function(x){return x.textContent.indexOf("mo-color-swatch")}).join(","));
        check(getComputedStyle(circle).backgroundColor === "rgb(255, 0, 0)", "red swatch color " + getComputedStyle(circle).backgroundColor);
        check(red.getAttribute("role") === "radio" && red.getAttribute("aria-checked") === "false", "swatch aria");

        const file = wrap(4).querySelector('input[type="file"]');
        check(file.getAttribute("accept") === ".jpg,.jpeg,.png,.pdf,.ai,.eps,.svg", "accept attr " + file.getAttribute("accept"));
        check(wrap(4).querySelector(".mo-file-hint").textContent.indexOf(".jpg, .jpeg, .png, .pdf") !== -1, "accepted hint");

        check(submit() === true, "submit with empty required fields was not prevented");
        check(visibleError(2), "required text error not shown");
        check(visibleError(3), "required swatch error not shown");
        check(visibleError(5), "required number error not shown");
        check(visibleError(6), "required date error not shown");
        check(visibleError(7), "required checkbox error not shown");

        const click = new MouseEvent("click", { bubbles: true, cancelable: true });
        productForm.querySelector('[name="add"]').dispatchEvent(click);
        check(click.defaultPrevented, "add button click not blocked");

        let res = await window.fetch("/cart/add.js", { method: "POST", body: JSON.stringify({ id: 1, quantity: 1 }) });
        check(res.status === 422, "ajax add not rejected: " + res.status);
        check(adds().length === 0, "ajax add reached cart while invalid");

        wrap(2).querySelector("input").value = "MADD TEST";
        red.click();
        check(red.getAttribute("aria-checked") === "true" && red.classList.contains("selected"), "swatch selected state");
        check(getComputedStyle(circle).boxShadow !== "none", "selected swatch has no visible ring");
        wrap(5).querySelector("input").value = "3";
        wrap(6).querySelector("input").value = "2027-01-15";
        wrap(7).querySelector('input[type="checkbox"]').click();
        const sel = wrap(1).querySelector("select");
        sel.value = "ski_wax";
        sel.dispatchEvent(new Event("change", { bubbles: true }));

        const dt = new DataTransfer();
        dt.items.add(new File(["x"], "notes.txt", { type: "text/plain" }));
        file.files = dt.files;
        file.dispatchEvent(new Event("change", { bubbles: true }));
        await sleep(20);
        check(window.testUploads.length === 0, "disallowed file uploaded");
        check(wrap(4).querySelector(".mo-file-name").textContent.indexOf("not allowed") !== -1, "disallowed file message");

        const dt2 = new DataTransfer();
        dt2.items.add(new File(["x"], "logo.png", { type: "image/png" }));
        file.files = dt2.files;
        file.dispatchEvent(new Event("change", { bubbles: true }));
        for (let i = 0; i < 50 && !wrap(4).querySelector("input[data-upload-url]"); i++) await sleep(10);
        check(wrap(4).querySelector("input[data-upload-url]"), "upload url not stored");
        check(window.testUploads[0].get("field_id") === "4", "upload did not send field_id");

        check(submit() === true, "linked add-on submit should be taken over");
        for (let i = 0; i < 100 && !adds().length; i++) await sleep(10);
        check(adds().length === 1, "valid add did not reach cart: " + adds().length);
        const payload = JSON.parse(adds()[0].body);
        const props = payload.items[0].properties;
        check(props["Add-on"] === "Ski Wax", "add-on property " + JSON.stringify(props));
        check(props["Engraving text"] === "MADD TEST", "engraving property");
        check(props["Color"] === "Red", "color property");
        check(props["Logo upload"] === "https://cdn.shopify.com/s/files/1/logo.png", "upload property");
        document.getElementById("result").textContent = JSON.stringify({ ok: true });
      } catch (error) {
        document.getElementById("result").textContent = JSON.stringify({ ok: false, error: error.stack || String(error) });
      }
    };

    const styleStart = liquid.indexOf("<style>");
    const blockStyle = liquid.slice(styleStart, liquid.indexOf("</style>", styleStart) + 8);
    const html =
      '<!doctype html><html><head><style>a:empty,ul:empty,dl:empty,div:empty,section:empty,p:empty{display:none}</style>' + blockStyle + '</head><body>' +
      '<form method="post" action="/cart/add" id="product-form-installment-template--1__main" class="installment caption-large"><input type="hidden" name="id" value="1"></form>' +
      '<div id="maddoptions-root-test" class="maddoptions-root" data-product-id="1" data-source="auto_product_assignment" data-proxy-path="/apps/maddoptions"></div>' +
      '<product-form><form method="post" action="/cart/add" id="product-form-main" data-type="add-to-cart-form"><input name="id" value="1"><button type="submit" name="add">Add to cart</button></form></product-form>' +
      '<pre id="result">pending</pre>' +
      "<script>" + setup + "<\/script>" +
      "<script>" + cartAsset + "<\/script>" +
      "<script>" + extractScript() + "<\/script>" +
      "<script>(" + browserTest.toString() + ")();<\/script>" +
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
