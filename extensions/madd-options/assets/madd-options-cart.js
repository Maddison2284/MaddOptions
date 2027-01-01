/*
 * MaddOptions add-on cart helpers (Option B: only merchant-linked variants charge extra).
 *
 * Plain ES5-style script with no DOM access so the same file can be
 *   - loaded by the storefront theme app block (window.MaddOptionsCart), and
 *   - imported by the Node tests (tests/addon-pricing.test.mjs evaluates it).
 *
 * A choice charges extra only when it has a linkedVariantId AND the app proxy
 * resolved that variant's real price (linkedVariant.price). Free-typed prices
 * (choice.price / field.flatPrice) are never charged and never displayed.
 */
(function (root) {
  "use strict";

  var GROUP_PROPERTY = "_mo_group";

  function numericVariantId(value) {
    if (value === null || value === undefined) return "";
    var s = String(value).trim();
    if (!s) return "";
    var m = s.match(/(\d+)\s*$/);
    return m ? m[1] : "";
  }

  function toGid(value) {
    var n = numericVariantId(value);
    return n ? "gid://shopify/ProductVariant/" + n : "";
  }

  /* Real add-on price for a choice, or 0 when it has no resolved linked variant. */
  function choiceAddonPrice(choice) {
    if (!choice || !numericVariantId(choice.linkedVariantId)) return 0;
    var lv = choice.linkedVariant;
    if (!lv || lv.price === null || lv.price === undefined || lv.price === "") return 0;
    var p = Number(lv.price);
    return isFinite(p) && p > 0 ? p : 0;
  }

  /* Real add-on price for a field-level link (stored in field.config.linkedVariantId). */
  function fieldAddonPrice(field) {
    if (!field) return 0;
    var id = field.config && field.config.linkedVariantId;
    if (!numericVariantId(id)) return 0;
    var lv = field.linkedVariant;
    if (!lv || lv.price === null || lv.price === undefined || lv.price === "") return 0;
    var p = Number(lv.price);
    return isFinite(p) && p > 0 ? p : 0;
  }

  function newGroupId() {
    return "mo-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  }

  function copyProps(props) {
    var out = {};
    if (!props) return out;
    Object.keys(props).forEach(function (k) { out[k] = props[k]; });
    return out;
  }

  /*
   * Build the /cart/add.js payload.
   *   main:   { id, quantity, properties, selling_plan }
   *   addons: [{ id, label }]  (linked variants of the selected choices)
   * Without add-ons the payload keeps the theme's single-item shape.
   * With add-ons it uses the items array: main product first, then one line per
   * distinct add-on variant, each with the main quantity and a shared _mo_group.
   */
  function buildCartPayload(main, addons, groupId) {
    var quantity = parseInt(main && main.quantity, 10);
    if (!isFinite(quantity) || quantity < 1) quantity = 1;
    var mainId = numericVariantId(main && main.id);
    var mainProps = copyProps(main && main.properties);

    var merged = [];
    (addons || []).forEach(function (a) {
      var id = numericVariantId(a && a.id);
      if (!id) return;
      for (var i = 0; i < merged.length; i++) {
        if (merged[i].id === id) {
          if (a.label && merged[i].labels.indexOf(a.label) === -1) merged[i].labels.push(a.label);
          return;
        }
      }
      merged.push({ id: id, labels: a.label ? [a.label] : [] });
    });

    if (!merged.length) {
      var single = { id: mainId, quantity: quantity, properties: mainProps };
      if (main && main.selling_plan) single.selling_plan = main.selling_plan;
      return single;
    }

    var group = groupId || newGroupId();
    mainProps[GROUP_PROPERTY] = group;
    var mainItem = { id: mainId, quantity: quantity, properties: mainProps };
    if (main && main.selling_plan) mainItem.selling_plan = main.selling_plan;

    var items = [mainItem];
    merged.forEach(function (a) {
      var props = {};
      props[GROUP_PROPERTY] = group;
      if (a.labels.length) props["_mo_addon_for"] = a.labels.join(", ");
      items.push({ id: a.id, quantity: quantity, properties: props });
    });
    return { items: items, _mo_group: group };
  }

  /* Parse a theme's /cart/add request body (JSON string, FormData, URLSearchParams, object). */
  function parseAddBody(body) {
    var out = { id: "", quantity: 1, properties: {}, selling_plan: "", items: null };
    if (body === null || body === undefined) return out;
    var entries = [];
    if (typeof body === "string") {
      var trimmed = body.trim();
      if (trimmed.charAt(0) === "{") {
        try {
          return parseAddBody(JSON.parse(trimmed));
        } catch (e) { return out; }
      }
      trimmed.replace(/^\?/, "").split("&").forEach(function (pair) {
        if (!pair) return;
        var eq = pair.indexOf("=");
        var k = eq === -1 ? pair : pair.slice(0, eq);
        var v = eq === -1 ? "" : pair.slice(eq + 1);
        try {
          entries.push([decodeURIComponent(k.replace(/\+/g, " ")), decodeURIComponent(v.replace(/\+/g, " "))]);
        } catch (e2) {
          entries.push([k, v]);
        }
      });
    } else if (typeof FormData !== "undefined" && body instanceof FormData) {
      body.forEach(function (v, k) { if (typeof v === "string") entries.push([k, v]); });
    } else if (typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams) {
      body.forEach(function (v, k) { entries.push([k, v]); });
    } else if (typeof body === "object") {
      if (Array.isArray(body.items)) out.items = body.items;
      if (body.id !== undefined) out.id = String(body.id);
      if (body.quantity !== undefined) out.quantity = body.quantity;
      if (body.selling_plan) out.selling_plan = String(body.selling_plan);
      if (body.properties && typeof body.properties === "object") out.properties = copyProps(body.properties);
      return out;
    }
    entries.forEach(function (pair) {
      var k = pair[0], v = pair[1];
      var pm = k.match(/^properties\[(.*)\]$/);
      if (k === "id") out.id = v;
      else if (k === "quantity") out.quantity = v;
      else if (k === "selling_plan") out.selling_plan = v;
      else if (pm) out.properties[pm[1]] = v;
    });
    return out;
  }

  function readForm(form) {
    var out = { id: "", quantity: 1, properties: {}, selling_plan: "" };
    if (!form) return out;
    var idEl = form.querySelector('[name="id"]');
    var qEl = form.querySelector('[name="quantity"]');
    var spEl = form.querySelector('[name="selling_plan"]');
    if (idEl) out.id = idEl.value;
    if (qEl && qEl.value) out.quantity = qEl.value;
    if (spEl && spEl.value) out.selling_plan = spEl.value;
    Array.prototype.forEach.call(form.querySelectorAll('[name^="properties["]'), function (el) {
      var m = el.getAttribute("name").match(/^properties\[(.*)\]$/);
      if (!m) return;
      if ((el.type === "checkbox" || el.type === "radio") && !el.checked) return;
      if (el.disabled) return;
      out.properties[m[1]] = el.value;
    });
    return out;
  }

  /*
   * Compare the cart before and after a failed multi-item add. Returns
   * /cart/change.js operations (by line key) that restore the previous cart:
   * lines that are new are removed, lines whose quantity grew are reduced.
   */
  function rollbackChanges(beforeCart, afterCart) {
    var before = {};
    ((beforeCart && beforeCart.items) || []).forEach(function (it) { before[it.key] = it.quantity; });
    var ops = [];
    ((afterCart && afterCart.items) || []).forEach(function (it) {
      var prev = Object.prototype.hasOwnProperty.call(before, it.key) ? before[it.key] : 0;
      if (it.quantity > prev) ops.push({ id: it.key, quantity: prev });
    });
    return ops;
  }

  /* Did the add response include every requested line at the requested quantity? */
  function addResponseComplete(payload, data) {
    if (!payload || !payload.items) return true;
    var got = (data && data.items) || [];
    return payload.items.every(function (want) {
      var id = numericVariantId(want.id);
      return got.some(function (g) {
        return numericVariantId(g.variant_id || g.id) === id && Number(g.quantity) >= Number(want.quantity);
      });
    });
  }

  var api = {
    GROUP_PROPERTY: GROUP_PROPERTY,
    numericVariantId: numericVariantId,
    toGid: toGid,
    choiceAddonPrice: choiceAddonPrice,
    fieldAddonPrice: fieldAddonPrice,
    newGroupId: newGroupId,
    buildCartPayload: buildCartPayload,
    parseAddBody: parseAddBody,
    readForm: readForm,
    rollbackChanges: rollbackChanges,
    addResponseComplete: addResponseComplete,
  };

  if (root) root.MaddOptionsCart = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : typeof globalThis !== "undefined" ? globalThis : this);
