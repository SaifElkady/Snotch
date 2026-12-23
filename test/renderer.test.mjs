import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const read = (rel) => readFileSync(new URL(rel, root), "utf8");
const coreSource = read("src/js/core.js");
const viewsSource = read("src/js/views.js");
const appSource = read("src/js/app.js");
const stylesSource = read("src/styles.css");

function makeElement() {
  const el = {
    style: {},
    dataset: {},
    classList: {
      add() {},
      remove() {},
      toggle() {},
      contains() {
        return false;
      },
    },
    setAttribute() {},
    removeAttribute() {},
    querySelector() {
      return makeElement();
    },
    querySelectorAll() {
      return [];
    },
    getBoundingClientRect() {
      return { x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
    },
    appendChild() {},
    addEventListener() {},
    innerHTML: "",
    textContent: "",
  };
  return el;
}

function makeContext({ failSetItem = false } = {}) {
  const store = new Map();
  const localStorage = {
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      if (failSetItem) throw new Error("storage unavailable");
      store.set(k, String(v));
    },
    removeItem(k) {
      store.delete(k);
    },
  };
  const document = {
    documentElement: {},
    querySelector() {
      return makeElement();
    },
    querySelectorAll() {
      return [];
    },
    createElement() {
      const el = makeElement();
      el.getContext = () => ({
        measureText: () => ({ width: 10 }),
        clearRect() {},
        fillText() {},
        fillRect() {},
        drawImage() {},
        createLinearGradient: () => ({ addColorStop() {} }),
        getImageData: () => ({ data: [] }),
      });
      return el;
    },
    addEventListener() {},
    fonts: { ready: Promise.resolve() },
  };
  const ctx = {
    console,
    document,
    localStorage,
    navigator: { getBattery: () => Promise.resolve({ level: 1, charging: false }) },
    window: {},
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    requestAnimationFrame: () => 0,
    getComputedStyle: () => ({ getPropertyValue: () => "" }),
    bridge: {
      setLang() {},
      clipPaused() {},
      tool: () => Promise.resolve(false),
      getDisplays: () => Promise.resolve([]),
      setDisplay: () => Promise.resolve([]),
      onDisplaysChanged() {},
    },
  };
  vm.createContext(ctx);
  return { ctx, store };
}

function loadCore(options) {
  const env = makeContext(options);
  vm.runInContext(coreSource, env.ctx, { filename: "core.js" });
  return env;
}

function loadCoreAndViews(options) {
  const env = loadCore(options);
  vm.runInContext(viewsSource, env.ctx, { filename: "views.js" });
  return env;
}

const evalIn = (ctx, code) => vm.runInContext(code, ctx);
const evalJson = (ctx, body) =>
  JSON.parse(vm.runInContext(`JSON.stringify((() => { ${body} })())`, ctx));

function functionBody(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `function ${name} should exist`);
  const open = source.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === "{") depth++;
    else if (source[i] === "}") {
      depth--;
      if (depth === 0) return source.slice(open + 1, i);
    }
  }
  assert.fail(`function ${name} should have a closing brace`);
}

test("S() tolerates localStorage failures and still saves normally", () => {
  const failing = loadCore({ failSetItem: true });
  assert.doesNotThrow(() => evalIn(failing.ctx, "S('k', { a: 1 })"));

  const ok = loadCore();
  evalIn(ok.ctx, "S('k', { a: 1 })");
  assert.equal(ok.store.get("k"), '{"a":1}');
});

test("ptoday() and methodName() fall back to egypt for invalid methods", () => {
  const { ctx } = loadCore();
  const out = evalJson(
    ctx,
    `
    const sample = (method) => {
      PR.method = method;
      ptc = { k: "", v: null };
      return { list: ptoday().map((x) => [x.id, x.m]), name: methodName(method) };
    };
    return {
      bogus: sample("bogus"),
      inherited: sample("toString"),
      missing: sample(undefined),
      egypt: sample("egypt"),
    };
    `,
  );
  assert.equal(out.bogus.list.length, 6);
  assert.deepEqual(out.bogus.list, out.egypt.list);
  assert.deepEqual(out.inherited.list, out.egypt.list);
  assert.deepEqual(out.missing.list, out.egypt.list);
  assert.equal(out.bogus.name, out.egypt.name);
  assert.equal(out.inherited.name, out.egypt.name);
});

test("pruneNotified keeps today's keys and drops previous days from tick()", () => {
  const { ctx } = loadCore();
  const out = evalJson(
    ctx,
    `
    for (const k of [
      "2026-12-21fajrnow",
      "2026-12-22fajrnow",
      "t42|2026-12-21|5",
      "t42|2026-12-22|5",
      "2026-12-22asru1",
    ]) notified.add(k);
    if (typeof pruneNotified !== "function") throw new Error("pruneNotified missing");
    pruneNotified("2026-12-22");
    return Array.from(notified).sort();
    `,
  );
  assert.deepEqual(out, ["2026-12-22asru1", "2026-12-22fajrnow", "t42|2026-12-22|5"]);
  const body = functionBody(appSource, "tick");
  assert.match(body, /pruneNotified\(ds\)/);
});

test("bar() cache key distinguishes content that collided before", () => {
  const { ctx } = loadCore();
  const out = evalJson(
    ctx,
    `
    if (typeof barCacheKey !== "function") throw new Error("barCacheKey missing");
    const oldKey = (flashOn, ic, tx, eq, content) =>
      (flashOn ? "f" : "") + ic.length + tx + eq + content;
    const ic1 = "<i>";
    const ic2 = ic1 + "x".repeat(28);
    return {
      oldCollides: oldKey(false, ic1, "12abc", false, false) === oldKey(false, ic2, "2abc", false, false),
      newDistinct: barCacheKey(false, ic1, "12abc", false, false) !== barCacheKey(false, ic2, "2abc", false, false),
      stable: barCacheKey(true, ic1, "x", true, false) === barCacheKey(true, ic1, "x", true, false),
      distinctFlash: barCacheKey(true, ic1, "x", false, false) !== barCacheKey(false, ic1, "x", false, false),
      distinctEq: barCacheKey(false, ic1, "x", true, false) !== barCacheKey(false, ic1, "x", false, false),
      distinctContent: barCacheKey(false, ic1, "x", false, true) !== barCacheKey(false, ic1, "x", false, false),
    };
    `,
  );
  assert.equal(out.oldCollides, true);
  assert.equal(out.newDistinct, true);
  assert.equal(out.stable, true);
  assert.equal(out.distinctFlash, true);
  assert.equal(out.distinctEq, true);
  assert.equal(out.distinctContent, true);
  const body = functionBody(appSource, "bar");
  assert.match(body, /barCacheKey\(flashOn, ic, tx, eq, content\)/);
});

test("batteryInfo() returns nothing for explicit null and keeps legacy fallback only for undefined", () => {
  const { ctx } = loadCoreAndViews();
  const out = evalJson(
    ctx,
    `
    bat = { level: 0.5, charging: true };
    stats = { battery: null };
    const withNull = batteryInfo();
    stats = { battery: undefined };
    const withUndefined = batteryInfo();
    stats = { battery: { level: 73, charging: true, minutes: null } };
    const withData = batteryInfo();
    stats = { battery: { level: 0, charging: false, minutes: null } };
    const withZero = batteryInfo();
    return { withNull, withUndefined, withData, withZero };
    `,
  );
  assert.equal(out.withNull, null);
  assert.equal(out.withUndefined.lvl, 50);
  assert.equal(out.withUndefined.sub, "Charging");
  assert.equal(out.withData.lvl, 73);
  assert.equal(out.withData.sub, "Charging");
  assert.equal(out.withZero.lvl, 0);
});

test(".auto theme variables are scoped to the island so the focus checkbox label is unaffected", () => {
  const css = stylesSource.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[2].includes("--bg"));
  assert.ok(rules.length > 0, "theme rules should exist");
  for (const [, prelude, body] of rules) {
    const selectors = prelude.split(",").map((s) => s.trim());
    if (!body.includes("--bg: #000")) continue;
    assert.ok(
      !selectors.includes(".auto"),
      `bare .auto must not receive theme variables: ${selectors.join(", ")}`,
    );
    assert.ok(selectors.includes("#island.auto"), "auto theme should still style #island.auto");
  }
  assert.match(css, /\.frow \.auto\s*\{/);
});

test("@keyframes spin is present, balanced, and referenced by .locbtn.busy", () => {
  const css = stylesSource.replace(/\/\*[\s\S]*?\*\//g, "");
  let depth = 0;
  for (const ch of css) {
    if (ch === "{") depth++;
    else if (ch === "}") depth--;
    assert.ok(depth >= 0, "CSS braces must not close early");
  }
  assert.equal(depth, 0, "CSS braces must be balanced");
  assert.match(css, /\.locbtn\.busy i\s*\{[^}]*animation:\s*spin\b/);
  assert.match(css, /@keyframes spin\s*\{[^{}]*to\s*\{[^{}]*rotate\(360deg\)/);
});

test("performance caps: 24-point histories, 112 px art, 16 px gradient sampling", () => {
  assert.match(appSource, /a\.length > 24\) a\.shift\(\)/);
  assert.match(appSource, /setTimeout\(mediaFrame, 500\)/);
  assert.match(coreSource, /const n = 16,/);
  assert.match(coreSource, /112 \/ Math\.max\(i\.width, i\.height, 1\)/);
});

test("updater wiring: bridge commands, settings controls, and progress events", () => {
  const bridgeSource = read("src/js/bridge.js");
  for (const command of ["update_check", "update_install", "restart_app", "app_version"]) {
    assert.match(bridgeSource, new RegExp(command), `bridge should invoke ${command}`);
  }
  assert.match(bridgeSource, /onUpdateProgress/);
  assert.match(bridgeSource, /onUpdateReady/);
  assert.match(viewsSource, /id="updchk"/);
  assert.match(viewsSource, /id="updgo"/);
  assert.match(viewsSource, /id="updstatus"/);
  assert.match(appSource, /bridge\.onUpdateProgress/);
  assert.match(appSource, /bridge\.onUpdateReady/);
});

test("radio reconnect gives up after three attempts and stops cleanly", () => {
  const { ctx } = loadCore();
  const delays = evalJson(ctx, `return [0, 1, 2, 3, 4].map(radioRetryDelay);`);
  assert.deepEqual(delays, [1500, 3000, 4500, 0, 0]);
  assert.match(read("src/index.html"), /<audio id="radio" preload="none">/);
  assert.match(read("src-tauri/tauri.conf.json"), /media-src https:\/\/backup\.qurango\.net/);
  assert.match(appSource, /window\.addEventListener\("pagehide", radioStop\)/);
  assert.match(appSource, /radioPhase === "playing" \|\| radioPhase === "buffering"/);
});

test("pixel shift stays within bounds and idle steps are additive", () => {
  const { ctx } = loadCore();
  const out = evalJson(
    ctx,
    `
    let s = { x: 0, y: 0, dx: 2, dy: 3 };
    const xs = [], ys = [];
    for (let i = 0; i < 12; i++) {
      s = nextShift(s.x, s.y, s.dx, s.dy, 3);
      xs.push(s.x); ys.push(s.y);
    }
    return { xs, ys, steps: IDLE_STEPS, after: L("idleAfter", 2) };
    `,
  );
  assert.ok(
    out.xs.every((v) => Math.abs(v) <= 3),
    "x stays within ±3 px",
  );
  assert.ok(
    out.ys.every((v) => Math.abs(v) <= 3),
    "y stays within ±3 px",
  );
  assert.deepEqual(out.steps, [1, 2, 5, 10]);
  assert.equal(out.after, 2);
  assert.match(stylesSource, /translate3d\(var\(--psx, 0px\), var\(--psy, 0px\), 0\)/);
  assert.match(appSource, /30000 \+ Math\.random\(\) \* 30000/);
  assert.match(appSource, /idleAfter \* 60000/);
  assert.match(viewsSource, /id="pshift"/);
  assert.match(viewsSource, /id="pidle"/);
});

test("mouseleave uses the shared hover leave delay instead of an immediate close", () => {
  const leave = functionBody(appSource, "leaveHover");
  assert.match(leave, /inside = false/);
  assert.match(leave, /bridge\.ignore\(true\)/);
  assert.match(leave, /ht = setTimeout\(/);
  assert.match(leave, /\b240\b/);
  assert.match(
    functionBody(appSource, "trackHover"),
    /else if \(!z && inside\) \{\s*leaveHover\(\);\s*\}/,
  );
  const handler = appSource.match(
    /document\.addEventListener\("mouseleave",\s*\(\)\s*=>\s*\{([\s\S]*?)\n\}\);/,
  );
  assert.ok(handler, "mouseleave handler should exist");
  assert.match(handler[1], /if \(inside\) leaveHover\(\)/);
  assert.doesNotMatch(handler[1], /hover = false|closePicker\(\)|open\(\)/);
});

test("Font Awesome subset covers every icon class referenced by the app", () => {
  const subset = read("src/vendor/fontawesome/css/subset.min.css");
  const sources = [read("src/index.html"), coreSource, viewsSource, appSource, stylesSource];
  const used = new Set();
  for (const text of sources) {
    for (const [name] of text.matchAll(/fa-[a-z0-9-]+/g)) {
      if (!name.endsWith("-")) used.add(name);
    }
  }
  assert.ok(used.size > 40, `expected many icons, found ${used.size}`);
  for (const name of used) {
    assert.ok(subset.includes(`.${name}`), `missing .${name} in subset.min.css`);
  }
  /* every woff2 referenced by the subset must be vendored (v4 compatibility is legacy-only) */
  for (const [, ref] of subset.matchAll(/url\(\.\.\/webfonts\/([^)]+\.woff2)\)/g)) {
    if (ref === "fa-v4compatibility.woff2") continue;
    assert.ok(
      existsSync(new URL(`src/vendor/fontawesome/webfonts/${ref}`, root)),
      `missing ${ref}`,
    );
  }
});
