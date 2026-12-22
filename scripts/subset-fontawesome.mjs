/* Regenerates src/vendor/fontawesome/css/subset.min.css.
 *
 * Reads Font Awesome from node_modules (devDependency), keeps only the
 * icon rules referenced by the app sources, and preserves all base/utility
 * rules and @font-face declarations. Dynamic icon names that cannot be found
 * by scanning are listed in EXTRA.
 *
 * Run with: node scripts/subset-fontawesome.mjs
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const sourceCss = join(root, "node_modules/@fortawesome/fontawesome-free/css/all.min.css");
const fallbackCss = join(root, "src/vendor/fontawesome/css/all.min.css");
const outputCss = join(root, "src/vendor/fontawesome/css/subset.min.css");

/* Icon names assembled at runtime (e.g. `fa-chevron-${dir}`). */
const EXTRA = ["fa-chevron-down", "fa-chevron-right"];

const read = existsSync(sourceCss) ? sourceCss : fallbackCss;

/* Collect the `fa-*` classes referenced by app sources. */
const used = new Set(EXTRA);
const scan = (path) => {
  if (statSync(path).isDirectory()) {
    for (const entry of readdirSync(path)) scan(join(path, entry));
    return;
  }
  if (!/\.(html|js|css)$/.test(path)) return;
  for (const match of readFileSync(path, "utf8").matchAll(/fa-[a-z0-9-]+/g)) {
    if (!match[0].endsWith("-")) used.add(match[0]);
  }
};
scan(join(root, "src/index.html"));
scan(join(root, "src/styles.css"));
scan(join(root, "src/js"));

/* Split minified CSS into top-level rules (braces are balanced). */
function splitRules(css) {
  const rules = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}") {
      depth--;
      if (depth === 0) {
        rules.push(css.slice(start, i + 1));
        start = i + 1;
      }
    }
  }
  if (start < css.length) rules.push(css.slice(start));
  return rules;
}

const css = readFileSync(read, "utf8");
const header = css.slice(0, css.indexOf("*/") + 2);
const body = css.slice(header.length);
const kept = [];

for (const rule of splitRules(body)) {
  const brace = rule.indexOf("{");
  if (brace < 0) continue;
  const selector = rule.slice(0, brace);
  const classes = [...selector.matchAll(/\.(fa-[a-z0-9-]+)/g)].map((m) => m[1]);
  if (!classes.length) {
    /* base rules, @font-face, @keyframes, @media… */
    kept.push(rule);
    continue;
  }
  const declaresGlyph = rule.includes("--fa:");
  if (!declaresGlyph || classes.some((name) => used.has(name))) kept.push(rule);
}

writeFileSync(outputCss, `${header}\n${kept.join("")}\n`);
console.log(`kept ${kept.length} rules for ${used.size} icons → ${outputCss}`);
