import { test } from "node:test";
import assert from "node:assert/strict";
import { stateValue, parseValue, serialize, moveItem, selectedIds, resolveItems, localize, withDefaults } from "../dist/ordered-selection-card.js";

const ids = ["kitchen", "living_room", "bathroom", "office"];

test("parses order and switched-off items", () => {
  const { items, unknown } = parseValue("living_room,-bathroom,kitchen", ids);
  assert.deepEqual(items, [
    { id: "living_room", on: true },
    { id: "bathroom", on: false },
    { id: "kitchen", on: true },
    { id: "office", on: false },
  ]);
  assert.deepEqual(unknown, []);
});

test("empty or missing value lists every item switched off", () => {
  for (const value of ["", undefined, null, "unknown"]) {
    const { items } = parseValue(value, ids);
    assert.deepEqual(items.map((i) => i.on), [false, false, false, false]);
    assert.deepEqual(items.map((i) => i.id), ids);
  }
});

test("keeps unknown tokens and ignores duplicates and blanks", () => {
  const { items, unknown } = parseValue(" kitchen , garage,,kitchen,-attic ", ids);
  assert.deepEqual(items[0], { id: "kitchen", on: true });
  assert.deepEqual(unknown, ["garage", "-attic"]);
  assert.equal(serialize(items, unknown), "kitchen,-living_room,-bathroom,-office,garage,-attic");
});

test("round-trips through serialize", () => {
  const value = "office,-kitchen,living_room,-bathroom";
  const { items, unknown } = parseValue(value, ids);
  assert.equal(serialize(items, unknown), value);
});

test("custom separator and prefix", () => {
  const options = { separator: ";", disabled_prefix: "!" };
  const { items } = parseValue("office;!kitchen", ids, options);
  assert.equal(serialize(items, [], options), "office;!kitchen;!living_room;!bathroom");
});

test("moves items and clamps the target", () => {
  const list = ids.map((id) => ({ id, on: true }));
  assert.deepEqual(moveItem(list, 3, 0).map((i) => i.id), ["office", "kitchen", "living_room", "bathroom"]);
  assert.deepEqual(moveItem(list, 0, 99).map((i) => i.id), ["living_room", "bathroom", "office", "kitchen"]);
  assert.deepEqual(moveItem(list, 9, 0), list);
});

test("selectedIds returns the switched-on ids in order", () => {
  assert.deepEqual(selectedIds("office,-kitchen,living_room", ids), ["office", "living_room"]);
});

test("resolves items from config, areas or all areas", () => {
  const hass = { areas: {
    kitchen: { area_id: "kitchen", name: "Kitchen", icon: "mdi:stove" },
    bathroom: { area_id: "bathroom", name: "Bathroom", icon: null },
  } };
  assert.deepEqual(resolveItems({ items: ["kitchen", { id: "x", name: "Extra", icon: "mdi:star" }, {}] }, hass), [
    { id: "kitchen", name: "Kitchen", icon: "mdi:stove" },
    { id: "x", name: "Extra", icon: "mdi:star" },
  ]);
  assert.deepEqual(resolveItems({ areas: ["bathroom"] }, hass), [{ id: "bathroom", name: "Bathroom", icon: "" }]);
  assert.deepEqual(resolveItems({}, hass).map((i) => i.id), ["bathroom", "kitchen"]);
});

test("localizes with fallback to English", () => {
  assert.equal(localize({ locale: { language: "fr" } }, "include", { name: "WC" }), "Inclure WC");
  assert.equal(localize({ language: "de" }, "include", { name: "WC" }), "Include WC");
  assert.equal(localize(undefined, "missing_key"), "missing_key");
});

test("defaults", () => {
  assert.deepEqual(withDefaults({ entity: "input_text.x" }), {
    entity: "input_text.x", separator: ",", disabled_prefix: "-", show_numbers: true, show_toggles: true,
  });
});

test("unknown and unavailable states are read as an empty value", () => {
  for (const state of ["unknown", "unavailable"]) {
    assert.equal(stateValue({ state }), "");
  }
  assert.equal(stateValue(undefined), "");
  assert.equal(stateValue({ state: "kitchen,-office" }), "kitchen,-office");
});

test("a new helper saves no unknown or unavailable token", () => {
  for (const state of ["unknown", "unavailable"]) {
    const { items, unknown } = parseValue(stateValue({ state }), ids);
    assert.deepEqual(unknown, []);
    items[0].on = true;
    assert.equal(serialize(items, unknown), "kitchen,-living_room,-bathroom,-office");
  }
});
