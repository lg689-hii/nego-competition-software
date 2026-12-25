import assert from "node:assert/strict";
import test from "node:test";
import { accentShades, contrast } from "../accent.js";

test("any brand colour leaves text, buttons and edges readable", () => {
  for (const accent of [
    "#6b4be5",
    "#ffff00",
    "#ffffff",
    "#000000",
    "#ff0000",
    "#00ff00",
    "#0000ff",
    "#767676",
    "#777777",
    "#f5b301",
    "#0a7d8c",
    "#ffc0cb",
  ]) {
    const x = accentShades(accent);
    assert.equal(x["--purple"], accent);
    assert.ok(contrast(accent, x["--on-accent"]) >= 4.5, accent);
    assert.ok(contrast(x["--accent-hover"], x["--on-accent"]) >= 4.5, accent);
    assert.ok(contrast(x["--accent-text-light"], "#ffffff") >= 4.5, accent);
    assert.ok(contrast(x["--accent-text-dark"], "#16161f") >= 4.5, accent);
    assert.ok(contrast(x["--accent-edge-light"], "#ffffff") >= 3, accent);
    assert.ok(contrast(x["--accent-edge-dark"], "#16161f") >= 3, accent);
  }
});
