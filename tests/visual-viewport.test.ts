import test from "node:test";
import assert from "node:assert/strict";
import { opensKeyboard, viewportMetrics } from "../src/lib/visual-viewport";

test("viewportMetrics: a visible area that fills the layout viewport needs no lift", () => {
  assert.deepEqual(
    viewportMetrics(844, { height: 844, offsetTop: 0, scale: 1 }, false),
    { height: 844, top: 0, bottom: 0, keyboardOpen: false },
  );
});

test("viewportMetrics: a visible area slid below the layout viewport pulls the bars down", () => {
  // iPhone, a field focused while the page scrolls: the screen shows 190 px
  // below the layout viewport, so a bar at bottom: 0 would float 190 px up.
  const m = viewportMetrics(
    844,
    { height: 844, offsetTop: 190, scale: 1 },
    true,
  );
  assert.equal(m.bottom, -190);
  assert.equal(m.top, 190);
  assert.equal(m.keyboardOpen, false);
});

test("viewportMetrics: a keyboard lifts the bottom edge and reads as open while a field is edited", () => {
  const m = viewportMetrics(
    844,
    { height: 508, offsetTop: 40, scale: 1 },
    true,
  );
  assert.equal(m.bottom, 296);
  assert.equal(m.height, 508);
  assert.equal(m.keyboardOpen, true);
});

test("viewportMetrics: with no keyboard field focused, a stale reading is ignored", () => {
  // iPhone (iOS 26) can keep the keyboard's offset and height after it
  // closes; the workout's dock and number pad must stay on the screen.
  assert.deepEqual(
    viewportMetrics(844, { height: 508, offsetTop: 40, scale: 1 }, false),
    { height: 844, top: 0, bottom: 0, keyboardOpen: false },
  );
  assert.deepEqual(
    viewportMetrics(844, { height: 844, offsetTop: 300, scale: 1 }, false),
    { height: 844, top: 0, bottom: 0, keyboardOpen: false },
  );
});

test("viewportMetrics: a short bar under the visible area is not a keyboard", () => {
  const m = viewportMetrics(844, { height: 790, offsetTop: 0, scale: 1 }, true);
  assert.equal(m.bottom, 54);
  assert.equal(m.keyboardOpen, false);
});

test("viewportMetrics: pinch-zoom leaves the bars to the browser", () => {
  assert.deepEqual(
    viewportMetrics(844, { height: 400, offsetTop: 300, scale: 2 }, true),
    { height: 844, top: 0, bottom: 0, keyboardOpen: false },
  );
});

test("viewportMetrics: without visualViewport the layout viewport is the screen", () => {
  assert.deepEqual(viewportMetrics(700, null, true), {
    height: 700,
    top: 0,
    bottom: 0,
    keyboardOpen: false,
  });
});

test("viewportMetrics: subpixel offsets round to whole pixels", () => {
  assert.equal(
    viewportMetrics(844, { height: 843.6, offsetTop: 0.2, scale: 1 }, false)
      .bottom,
    0,
  );
});

// A fake focused element: what opensKeyboard reads from it.
const el = (tag: string, attrs: Record<string, string> = {}) => ({
  matches: (selector: string) =>
    selector.split(",").some((s) => s.trim() === tag),
  getAttribute: (name: string) => attrs[name] ?? null,
  hasAttribute: (name: string) => name in attrs,
});

test("opensKeyboard: text fields bring up the phone's keyboard", () => {
  assert.equal(opensKeyboard(el("input")), true);
  assert.equal(opensKeyboard(el("textarea")), true);
  assert.equal(opensKeyboard(el("input", { inputmode: "decimal" })), true);
});

test("opensKeyboard: a number-pad field (inputmode none) does not, nor a read-only one", () => {
  // The workout's kg and reps fields type on the app's own pad: a stale
  // viewport reading must not hide the dock that holds that pad.
  assert.equal(opensKeyboard(el("input", { inputmode: "none" })), false);
  assert.equal(opensKeyboard(el("input", { readonly: "" })), false);
  assert.equal(opensKeyboard(el("button")), false);
  assert.equal(opensKeyboard(null), false);
});
