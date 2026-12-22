/* Fails if Tauri code reintroduces PowerShell, Add-Type, or keybd_event.
 *
 * Scans the Rust backend and the renderer sources (vendored assets, docs and
 * build output are skipped). Run with: npm run check:source
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const PATTERNS = [
  { name: "PowerShell", re: /powershell(?:\.exe)?/i },
  { name: "Add-Type", re: /add-type/i },
  { name: "keybd_event", re: /\bkeybd_event\b/i },
];
const SKIP_DIRS = new Set(["node_modules", "target", ".git", "vendor", "docs", ".superpowers"]);
const EXTENSIONS = /\.(rs|js|mjs|html|css|json|toml)$/;

const hits = [];
const scan = (dir) => {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      scan(path);
      continue;
    }
    if (!EXTENSIONS.test(entry)) continue;
    readFileSync(path, "utf8")
      .split(/\r?\n/)
      .forEach((line, i) => {
        for (const p of PATTERNS) {
          if (p.re.test(line))
            hits.push(`${relative(root, path)}:${i + 1}: ${p.name}: ${line.trim()}`);
        }
      });
  }
};

scan(join(root, "src-tauri/src"));
scan(join(root, "src"));

if (hits.length) {
  console.error(hits.join("\n"));
  process.exit(1);
}
console.log("Source check passed: no PowerShell, Add-Type, or keybd_event in Tauri code.");
